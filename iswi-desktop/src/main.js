'use strict';

const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell, Notification } = require('electron');
const path = require('path');
const fs   = require('fs');
const { DesktopNodeService } = require('./node-service');

const LOG_PATH = path.join(require('os').homedir(), 'iswi-debug.log');
function log(...args) {
  const line = `[${new Date().toISOString()}] ${args.join(' ')}\n`;
  try { fs.appendFileSync(LOG_PATH, line); } catch {}
  console.log(...args);
}

// ── Native SetWindowPos (double-call pattern) ─────────────────────────────────
// Windows focus-stealing prevention blocks SetForegroundWindow for background
// processes. SetWindowPos with SWP_NOACTIVATE bypasses this entirely — it
// makes the window visually topmost without requesting foreground rights.
// Two calls: HWND_TOPMOST to surface it, then HWND_NOTOPMOST so it doesn't
// permanently sit above every other window.
const SWP_NOSIZE     = 0x0001;
const SWP_NOMOVE     = 0x0002;
const SWP_SHOWWINDOW = 0x0040;
const SWP_NOACTIVATE = 0x0010;
const HWND_TOPMOST   = -1;
const HWND_NOTOPMOST = -2;

let _setWindowPos = null;
function getSetWindowPos() {
  if (_setWindowPos !== null) return _setWindowPos;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    _setWindowPos = user32.func('bool SetWindowPos(intptr_t hWnd, intptr_t hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags)');
  } catch {
    _setWindowPos = false;
  }
  return _setWindowPos;
}

function showWindowNoActivate(win) {
  if (!win || win.isDestroyed()) return;
  const fn = getSetWindowPos();
  if (fn) {
    const buf  = win.getNativeWindowHandle();
    const hwnd = process.arch === 'x64' ? Number(buf.readBigInt64LE(0)) : buf.readInt32LE(0);
    log('showWindowNoActivate: koffi SetWindowPos hwnd=', hwnd);
    const r1 = fn(hwnd, HWND_TOPMOST,   0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_SHOWWINDOW | SWP_NOACTIVATE);
    const r2 = fn(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE);
    log('showWindowNoActivate: SetWindowPos results:', r1, r2);
  } else {
    log('showWindowNoActivate: koffi unavailable — using fallback showInactive');
    win.showInactive();
    win.setAlwaysOnTop(true);
  }
}

const isDev       = process.argv.includes('--dev');
const isStaging   = process.argv.includes('--staging') || process.env.ISWI_ENV === 'staging';
const ISWI_URL    = process.env.ISWI_URL || (isDev ? 'http://localhost:3000' : (isStaging ? 'https://staging.iswi.co.za' : 'https://home.iswi.co.za'));
const API_URL     = process.env.ISWI_API_URL || (isDev ? 'http://localhost:3001/api/v1' : (isStaging ? 'https://api-staging.iswi.co.za/api/v1' : 'https://api.iswi.co.za/api/v1'));
const SOCKET_URL  = process.env.ISWI_SOCKET_URL || API_URL.replace(/\/api\/v1$/, '');
const CHAIN_URL   = process.env.ISWI_CHAIN_URL || (isDev ? 'http://localhost:4444' : (isStaging ? 'https://staging-chain.iswi.co.za' : 'https://chain.iswi.co.za'));
const EXPLORER_URL = process.env.ISWI_EXPLORER_URL || (isDev ? 'http://localhost:3002' : (isStaging ? 'https://staging-chain.iswi.co.za' : 'https://chain.iswi.co.za'));
const FIRST_LAUNCH = path.join(__dirname, 'first-launch.html');

let mainWindow  = null;
let tray        = null;
let callPopup   = null;
let callDismiss = null; // auto-dismiss timer
let nodeService = null;

// Lazy-load agreements (needs app ready for userData path)
function agreements() { return require('./agreements'); }

// ── Protocol activation (iswi:// deep links from toast action buttons) ────────
function handleProtocolUrl(url) {
  if (!url || !url.startsWith('iswi://')) return;
  try {
    const parsed = new URL(url);
    const action = parsed.searchParams.get('action');
    const cid    = parsed.searchParams.get('cid') || '';
    const uid    = parsed.searchParams.get('uid') || '';
    if (action === 'accept') {
      dismissCallPopup();
      const emitAccept = () => {
        if (mainSocket && mainSocket.connected) {
          mainSocket.emit('call:accept', { toUserId: uid, conversationId: cid });
          log('protocol accept: emitted call:accept');
        }
      };
      if (mainSocket && mainSocket.connected) {
        emitAccept();
      } else if (mainSocket) {
        mainSocket.once('connect', emitAccept);
        log('protocol accept: queued call:accept for socket connect');
      }
      if (!mainWindow) return;
      // Write pending call to sessionStorage so the memos page picks it up
      const payload = JSON.stringify({
        conversationId: cid,
        fromUserId:     uid,
        mode:           'voice',
        createdAt:      new Date().toISOString(),
      });
      mainWindow.webContents.executeJavaScript(
        `sessionStorage.setItem('iswi_pending_call', ${JSON.stringify(payload)}); true`
      ).catch(() => {});
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
      mainWindow.loadURL(`${ISWI_URL}/memos?user=${encodeURIComponent(uid)}&call=1`);
    } else if (action === 'decline') {
      dismissCallPopup();
      if (mainSocket && mainSocket.connected) {
        mainSocket.emit('call:reject', { toUserId: uid, conversationId: cid });
        log('protocol decline: emitted call:reject via mainSocket');
      }
      if (mainWindow) mainWindow.webContents.send('call-declined', { conversationId: cid, toUserId: uid });
    }
  } catch { /* ignore malformed URLs */ }
}

// ── Window ────────────────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width:     1280,
    height:    800,
    minWidth:  375,
    minHeight: 600,
    title:     'Iswi-Linc',
    icon:      path.join(__dirname, '..', 'assets', 'icon.png'),
    backgroundColor: '#0c1410',
    webPreferences: {
      nodeIntegration:      false,
      contextIsolation:     true,
      preload:              path.join(__dirname, 'preload.js'),
      backgroundThrottling: false,
    },
  });

  // Pre-grant notification + media permissions
  mainWindow.webContents.session.setPermissionRequestHandler(
    (_wc, permission, callback) => callback(permission === 'notifications' || permission === 'media')
  );
  mainWindow.webContents.session.setPermissionCheckHandler(
    (_wc, permission) => permission === 'notifications' || permission === 'media'
  );

  // Show first-launch docs if not yet agreed (cleared on uninstall)
  if (!isDev && !agreements().hasAgreed()) {
    mainWindow.loadFile(FIRST_LAUNCH);
  } else {
    mainWindow.loadURL(isDev ? 'http://localhost:3000' : ISWI_URL);
  }

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.executeJavaScript('typeof window.iswiDesktop + "|" + window.location.href')
      .then(result => log('renderer check — iswiDesktop:', result))
      .catch(err  => log('renderer check failed:', String(err)));
    // Connect (or reconnect) the main-process socket after every page load so
    // we pick up a fresh token after login/navigation.
    connectMainSocket();
  });

  // Minimize to tray on close
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
      if (process.platform === 'win32' && tray) {
        tray.displayBalloon({
          title:    'Iswi-Linc is running in the background',
          content:  'You will still receive message and call notifications.',
          iconType: 'info',
        });
      }
    }
  });

  if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' });
}

// ── IPC ───────────────────────────────────────────────────────────────────────

ipcMain.on('preload-ready', (_event, info) => log('preload ran in renderer:', JSON.stringify(info)));

// Docs acknowledged — save agreement, optionally install linc, load app
ipcMain.on('agreements-complete', (_event, data) => {
  agreements().save({ tcAccepted: true, installLinc: data.installLinc });
  if (data.installLinc) {
    nodeService.setEnabled(true);
    refreshTrayMenu();
  }
  mainWindow.loadURL(ISWI_URL);
});

// Web app requests window focus (notification click, call)
ipcMain.on('focus-window', () => {
  if (!mainWindow) return;
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
  if (process.platform === 'win32') {
    mainWindow.setAlwaysOnTop(true);
    mainWindow.setAlwaysOnTop(false);
    mainWindow.flashFrame(false);
  }
});

ipcMain.handle('desktop-node:get-status', () => nodeService.getStatus());
ipcMain.handle('desktop-node:set-enabled', (_event, enabled) => {
  const status = nodeService.setEnabled(Boolean(enabled));
  refreshTrayMenu();
  setDesktopMenu();
  return status;
});
ipcMain.handle('desktop-node:sync-now', () => nodeService.syncNow());
ipcMain.handle('desktop-open-external', (_event, url) => {
  if (typeof url !== 'string') return false;
  if (!/^https:\/\/(staging-chain|chain)\.iswi\.co\.za(\/.*)?$/.test(url)) return false;
  shell.openExternal(url);
  return true;
});

// ── Incoming call ─────────────────────────────────────────────────────────────

// Dedup guard — if both the main socket and the web app IPC fire for the same
// call, only the first one through is handled.
const recentCallIds = new Set();
function markCallSeen(cid) {
  if (!cid) return false;
  if (recentCallIds.has(cid)) return true;
  recentCallIds.add(cid);
  setTimeout(() => recentCallIds.delete(cid), 60000);
  return false;
}

function handleIncomingCall(caller) {
  if (markCallSeen(caller.conversationId)) {
    log('duplicate call ignored:', caller.conversationId);
    return;
  }

  if (callPopup && !callPopup.isDestroyed()) {
    log('popup already open — focusing');
    callPopup.focus();
    callPopup.moveTop();
    return;
  }

  const { screen } = require('electron');
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  const name = caller.callerName || 'Unknown';
  const mode = caller.mode       || 'voice';
  const cid  = caller.conversationId || '';
  const uid  = caller.callerId       || '';

  log(`handleIncomingCall from="${name}" mode="${mode}" cid="${cid}" uid="${uid}"`);
  log(`screen workArea: ${width}x${height}`);

  // ── 1. OS toast with scenario="incomingCall" ──────────────────────────────
  // Pre-expanded, loops ringtone, never auto-dismisses, bypasses DND.
  // toastXml passes raw WinRT XML to Windows.UI.Notifications — same mechanism
  // Teams and WhatsApp use. Answer/Decline buttons activate via iswi:// protocol.
  log('Notification.isSupported():', Notification.isSupported());
  if (Notification.isSupported()) {
    const safe = (s) => String(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const args = (action) =>
      `iswi://call?action=${action}&amp;cid=${encodeURIComponent(cid)}&amp;uid=${encodeURIComponent(uid)}`;
    const toastXml = [
      `<toast scenario="incomingCall" duration="long">`,
      `  <visual><binding template="ToastGeneric">`,
      `    <text hint-style="base">${safe(name)}</text>`,
      `    <text hint-style="captionSubtle">Incoming ${safe(mode)} call</text>`,
      `  </binding></visual>`,
      `  <actions>`,
      `    <action activationType="protocol" arguments="${args('accept')}" content="Answer" />`,
      `    <action activationType="protocol" arguments="${args('decline')}" content="Decline" />`,
      `  </actions>`,
      `  <audio src="ms-winsoundevent:Notification.Ringtone" loop="true" />`,
      `</toast>`,
    ].join('\n');
    log('firing toastXml notification');
    log('toastXml:', toastXml);
    const notice = new Notification({ toastXml });
    notice.on('show',  () => log('toast: show event fired'));
    notice.on('click', () => {
      if (callPopup && !callPopup.isDestroyed()) {
        callPopup.show();
        callPopup.focus();
        callPopup.moveTop();
      } else if (mainWindow && !mainWindow.isDestroyed()) {
        if (!mainWindow.isVisible()) mainWindow.show();
        mainWindow.focus();
      }
    });
    notice.show();
  }

  // ── 2. BrowserWindow popup ──────────────────────────────────────────────────
  // show: false — we show via showWindowNoActivate once ready, so Electron
  // never tries to call SetForegroundWindow (which Windows blocks for tray apps).
  callPopup = new BrowserWindow({
    width:           320,
    height:          160,
    x:               width  - 340,
    y:               height - 180,
    frame:           false,
    show:            false,
    alwaysOnTop:     false,
    resizable:       false,
    skipTaskbar:     true,
    backgroundColor: '#0e1a14',
    webPreferences: {
      nodeIntegration:  false,
      contextIsolation: true,
      preload:          path.join(__dirname, 'preload.js'),
    },
  });

  // Show via native SetWindowPos double-call once the page is rendered.
  callPopup.once('ready-to-show', () => {
    log('popup ready-to-show — calling showWindowNoActivate');
    showWindowNoActivate(callPopup);
  });
  callPopup.webContents.on('did-fail-load', (_e, code, desc) =>
    log('popup load failed:', code, desc)
  );

  // Re-apply on blur — Windows can silently demote z-order after focus changes.
  callPopup.on('blur', () => showWindowNoActivate(callPopup));

  callPopup.loadFile(
    path.join(__dirname, 'incoming-call.html'),
    { query: { name, mode, cid, uid } }
  );

  // ── 3. Tray balloon ─────────────────────────────────────────────────────────
  if (tray) {
    tray.once('balloon-click', () => {
      if (callPopup && !callPopup.isDestroyed()) {
        callPopup.show();
        callPopup.focus();
        callPopup.moveTop();
      }
    });
    tray.displayBalloon({
      title:    `Incoming ${mode} call`,
      content:  `${name} is calling`,
      iconType: 'info',
    });
  }

  if (mainWindow && process.platform === 'win32') {
    mainWindow.flashFrame(true);
  }

  callDismiss = setTimeout(() => { dismissCallPopup(); }, 30000);
}

// ── Direct Socket.IO from main process ────────────────────────────────────────
// Listens for call:invite without depending on VPS-deployed web app code.
let mainSocket = null;

async function connectMainSocket() {
  if (mainSocket) { mainSocket.disconnect(); mainSocket = null; }
  let token;
  try {
    token = await mainWindow.webContents.executeJavaScript('localStorage.getItem("accessToken")');
  } catch { return; }
  if (!token) { log('connectMainSocket: no auth token'); return; }
  try {
    const { io } = require('socket.io-client');
    mainSocket = io(SOCKET_URL, {
      auth:         { token },
      transports:   ['polling', 'websocket'],
      reconnection: true,
      timeout:      15000,
    });
    mainSocket.on('connect',       ()  => log('main socket connected:', mainSocket.id));
    mainSocket.on('disconnect',    (r) => log('main socket disconnected:', r));
    mainSocket.on('connect_error', (e) => log('main socket connect_error:', e.message));
    mainSocket.on('call:invite', async (data) => {
      log('main socket call:invite:', JSON.stringify(data));
      if (!data?.conversationId || !data?.fromUserId) return;
      // App is visible and focused — web app's own UI will handle it
      if (mainWindow && mainWindow.isVisible()) {
        log('main socket: app visible, skipping Electron popup');
        return;
      }
      let callerName = data.fromUserId;
      try {
        const t = await mainWindow.webContents.executeJavaScript('localStorage.getItem("accessToken")');
        const resp = await fetch(`${API_URL}/users/${data.fromUserId}`, {
          headers: { Authorization: `Bearer ${t}` },
        });
        if (resp.ok) {
          const json = await resp.json();
          const u = json?.data || json;
          callerName = String(u?.displayName || u?.username || data.fromUserId);
        }
      } catch {}
      handleIncomingCall({
        callerName,
        callerId:       data.fromUserId,
        conversationId: data.conversationId,
        mode:           data.mode || 'voice',
      });
    });
  } catch (err) {
    log('connectMainSocket error:', err.message);
  }
}

ipcMain.on('incoming-call', (_event, caller) => {
  log('incoming-call IPC received', JSON.stringify(caller));
  handleIncomingCall(caller);
});

function dismissCallPopup() {
  if (callDismiss) { clearTimeout(callDismiss); callDismiss = null; }
  if (mainWindow && process.platform === 'win32') mainWindow.flashFrame(false);
  if (callPopup && !callPopup.isDestroyed()) { callPopup.destroy(); callPopup = null; }
}

// User accepted call from popup
ipcMain.on('call-accept', async (_event, data) => {
  dismissCallPopup();
  if (mainSocket && mainSocket.connected) {
    mainSocket.emit('call:accept', {
      toUserId:       data.fromUserId,
      conversationId: data.conversationId,
    });
    log('call-accept IPC: emitted call:accept via mainSocket');
  } else {
    log('call-accept IPC: mainSocket not connected');
  }
  if (!mainWindow) return;
  // Write pending call to sessionStorage so the memos page picks it up
  try {
    const payload = JSON.stringify({
      conversationId: data.conversationId,
      fromUserId:     data.fromUserId,
      mode:           data.mode || 'voice',
      createdAt:      data.createdAt || new Date().toISOString(),
    });
    await mainWindow.webContents.executeJavaScript(
      `sessionStorage.setItem('iswi_pending_call', ${JSON.stringify(payload)}); true`
    );
    log('call-accept IPC: wrote iswi_pending_call to sessionStorage');
  } catch (e) {
    log('call-accept IPC: sessionStorage write failed:', String(e));
  }
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
  mainWindow.loadURL(
    `${ISWI_URL}/memos?user=${encodeURIComponent(data.fromUserId || '')}&call=1`
  );
});

// User declined call from popup
ipcMain.on('call-decline', (_event, data) => {
  dismissCallPopup();
  if (mainSocket && mainSocket.connected) {
    mainSocket.emit('call:reject', {
      toUserId:       data.fromUserId || data.toUserId,
      conversationId: data.conversationId,
    });
    log('call-decline IPC: emitted call:reject via mainSocket');
  } else {
    log('call-decline IPC: mainSocket not connected');
  }
  if (mainWindow) mainWindow.webContents.send('call-declined', data);
});

// ── Tray ──────────────────────────────────────────────────────────────────────
function createTray() {
  const iconPath = path.join(__dirname, '..', 'assets', 'tray.png');
  const icon     = nativeImage.createFromPath(iconPath);

  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
  tray.setToolTip('Iswi-Linc — A Safe Place to use your Voice');

  const menu = Menu.buildFromTemplate([
    { label: 'Open Iswi-Linc',     click: () => { mainWindow.show(); mainWindow.focus(); } },
    { type: 'separator' },
    { label: 'Open Chain Explorer', click: () => shell.openExternal(EXPLORER_URL) },
    { type: 'separator' },
    { label: 'Quit Iswi-Linc',      click: () => { app.isQuitting = true; app.quit(); } },
  ]);

  tray.setContextMenu(menu);
  refreshTrayMenu();
  tray.on('click', () => {
    if (mainWindow.isVisible() && mainWindow.isFocused()) { mainWindow.hide(); }
    else { mainWindow.show(); mainWindow.focus(); }
  });
  tray.on('double-click', () => { mainWindow.show(); mainWindow.focus(); });
}

// ── App lifecycle ─────────────────────────────────────────────────────────────

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.show();
  mainWindow.focus();
}

function openVerificationNodeSettings() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  showMainWindow();
  mainWindow.loadURL(`${ISWI_URL}/settings?tab=node`);
}

function setDesktopMenu() {
  const nodeStatus = nodeService ? nodeService.getStatus() : { enabled: false };
  const menu = Menu.buildFromTemplate([
    {
      label: 'Iswi-Linc',
      submenu: [
        { label: 'Open Iswi-Linc', click: showMainWindow },
        { label: 'Settings', click: () => { showMainWindow(); mainWindow.loadURL(`${ISWI_URL}/settings`); } },
        { type: 'separator' },
        { label: 'Quit Iswi-Linc', click: () => { app.isQuitting = true; app.quit(); } },
      ],
    },
    {
      label: 'Verification Node',
      submenu: [
        { label: 'Open Verification Node Settings', click: openVerificationNodeSettings },
        {
          label: nodeStatus.enabled ? 'Disable Node Function' : 'Enable Node Function',
          click: () => {
            if (!nodeService) return;
            nodeService.setEnabled(!nodeStatus.enabled);
            refreshTrayMenu();
            setDesktopMenu();
          },
        },
        { label: 'Sync Now', enabled: Boolean(nodeStatus.enabled), click: () => nodeService && nodeService.syncNow() },
        { label: 'Open Node Explorer', click: () => shell.openExternal(`${EXPLORER_URL}/nodes`) },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);
}

function refreshTrayMenu() {
  if (!tray) return;
  const nodeStatus = nodeService ? nodeService.getStatus() : { enabled: false };
  const menu = Menu.buildFromTemplate([
    { label: 'Open Iswi-Linc', click: showMainWindow },
    { label: 'Open Verification Node Settings', click: openVerificationNodeSettings },
    { type: 'separator' },
    {
      label: nodeStatus.enabled ? 'Disable Iswi-Linc Node' : 'Enable Iswi-Linc Node',
      click: () => {
        nodeService.setEnabled(!nodeStatus.enabled);
        refreshTrayMenu();
        setDesktopMenu();
      },
    },
    { label: 'Sync Iswi-Linc Node Now', enabled: Boolean(nodeStatus.enabled), click: () => nodeService.syncNow() },
    { label: 'Open Chain Explorer', click: () => shell.openExternal(EXPLORER_URL) },
    { type: 'separator' },
    { label: 'Quit Iswi-Linc', click: () => { app.isQuitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu);
}

// Single-instance lock is required for second-instance to fire when the user
// clicks an Answer/Decline button in the toast and the app is already running.
if (!app.requestSingleInstanceLock()) {
  // Another instance is running — hand off and exit cleanly
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const url = commandLine.find(arg => arg.startsWith('iswi://'));
    if (url) handleProtocolUrl(url);
    if (mainWindow) {
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    log('app ready — pid:', process.pid, 'exe:', process.execPath);
    nodeService = new DesktopNodeService({
      userDataPath: app.getPath('userData'),
      apiUrl: API_URL,
      chainUrl: CHAIN_URL,
      version: app.getVersion(),
      logger: log,
    });
    if (nodeService.getStatus().enabled) nodeService.start();
    if (process.platform === 'win32') {
      // electron-builder registers the AUMID via the NSIS installer (shortcut +
      // registry). Calling setAppUserModelId here overrides that and causes a
      // mismatch that shows the wrong taskbar icon. Only set it in dev mode
      // where no installer registration exists.
      if (isDev) app.setAppUserModelId('co.iswi.app');
      app.setAsDefaultProtocolClient('iswi');
      log('protocol registered' + (isDev ? ', AUMID set (dev)' : ''));
    }
    createWindow();
    setDesktopMenu();
    createTray();
    // Handle iswi:// protocol URL if the app was launched by clicking a toast button
    const launchUrl = process.argv.find(arg => arg.startsWith('iswi://'));
    if (launchUrl) handleProtocolUrl(launchUrl);
    if (!isDev) {
      try {
        const { autoUpdater } = require('electron-updater');
        autoUpdater.checkForUpdatesAndNotify();
      } catch { /* skip */ }
    }
  });

  app.on('window-all-closed', () => {});
  app.on('activate', () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } });
  app.on('before-quit', () => {
    app.isQuitting = true;
    if (nodeService) nodeService.shutdown();
  });
}
