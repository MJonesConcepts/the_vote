import { app, BrowserWindow, ipcMain, shell, Tray, Menu, nativeImage } from 'electron';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import { fileURLToPath } from 'url';
import { ChainStore }    from './chain-store.js';
import { Verifier }      from './verifier.js';
import { SyncManager }   from './sync-manager.js';
import { AuthStore }     from './auth-store.js';
import pkg from 'electron-updater';

const { autoUpdater } = pkg;

const __dirname  = path.dirname(fileURLToPath(import.meta.url));
const isDev      = process.argv.includes('--dev');
const API_URL      = isDev ? 'http://localhost:3001/api/v1'       : 'https://api.iswi.co.za/api/v1';
const CHAIN_URL    = isDev ? 'http://localhost:4444'               : 'https://api.iswi.co.za/blockchain';
const EXPLORER_URL = isDev ? 'http://localhost:3002'               : 'https://chain.iswi.co.za';

// ── Node identity ─────────────────────────────────────────────────────────────
function getOrCreateNodeId() {
  const file = path.join(app.getPath('userData'), 'node-id.json');
  try { return JSON.parse(fs.readFileSync(file, 'utf8')).nodeId; } catch { /* new node */ }
  const nodeId = randomUUID();
  fs.writeFileSync(file, JSON.stringify({ nodeId }));
  return nodeId;
}

async function sendNodeHeartbeat() {
  try {
    await fetch(`${API_URL}/nodes/heartbeat`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nodeId:      getOrCreateNodeId(),
        computeType: 'desktop',
        version:     app.getVersion(),
        timezone:    Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    });
  } catch { /* silent — server may be unreachable */ }
}

// ── Singletons ────────────────────────────────────────────────────────────────
const chainStore  = new ChainStore(path.join(app.getPath('userData'), 'chain.db'));
const verifier    = new Verifier();
const syncManager = new SyncManager(chainStore, verifier, CHAIN_URL);
const authStore   = new AuthStore(app.getPath('userData'));

let mainWindow = null;
let tray       = null;

// ── Window ────────────────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width:  1100,
    height: 750,
    minWidth:  800,
    minHeight: 600,
    title: 'Iswi-linc',
    backgroundColor: '#f9fafb',
    webPreferences: {
      preload:         path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration:  false,
    },
    // macOS vibrancy / title bar
    ...(process.platform === 'darwin' ? {
      titleBarStyle: 'hiddenInset',
      vibrancy: 'sidebar',
    } : {}),
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'ui', 'index.html'));

  if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' });

  mainWindow.on('closed', () => { mainWindow = null; });
}

// ── Tray ──────────────────────────────────────────────────────────────────────
function createTray() {
  const trayIconPath = path.join(__dirname, '..', 'assets', 'iswi-linc-icon.png');
  const icon = nativeImage.createFromPath(trayIconPath);
  if (icon.isEmpty()) return; // no tray icon asset yet — skip silently
  tray = new Tray(icon);
  tray.setToolTip('Iswi-linc — verification node active');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Iswi-linc', click: () => { if (mainWindow) mainWindow.focus(); else createWindow(); } },
    { type: 'separator' },
    { label: 'Quit',      click: () => app.quit() },
  ]));
  tray.on('click', () => {
    if (mainWindow) mainWindow.focus(); else createWindow();
  });
}

// ── App lifecycle ─────────────────────────────────────────────────────────────
app.whenReady().then(async () => {
  createWindow();
  createTray();

  // Restore persisted userId so the first sync fetches user records
  const persistedUser = authStore.getUser();
  if (persistedUser) syncManager.setUserId(persistedUser.id);

  // Start background sync
  await syncManager.start();

  // Register this node and keep heartbeat alive
  sendNodeHeartbeat();
  setInterval(sendNodeHeartbeat, 5 * 60 * 1000);

  // Auto-update check (production only)
  if (!isDev) autoUpdater.checkForUpdatesAndNotify();
});

app.on('window-all-closed', () => {
  // Keep running in tray on all platforms when window is closed
  // (user must quit explicitly from tray or dock menu)
});

app.on('activate', () => {
  if (!mainWindow) createWindow();
});

app.on('before-quit', () => {
  syncManager.stop();
  chainStore.close();
});

// ── IPC handlers ──────────────────────────────────────────────────────────────

// Auth
ipcMain.handle('auth:login', async (_e, { emailOrUsername, password }) => {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ emailOrUsername, password }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || 'Login failed');
  authStore.save(json.data);
  syncManager.setUserId(json.data.user.id);
  syncManager.syncNow();
  return json.data.user;
});

ipcMain.handle('auth:logout', () => {
  authStore.clear();
  syncManager.setUserId(null);
  return true;
});

ipcMain.handle('auth:getUser', () => authStore.getUser());

// Chain status
ipcMain.handle('chain:status', () => ({
  tip:       chainStore.getTip(),
  count:     chainStore.getCount(),
  verified:  verifier.getLastResult(),
  syncing:   syncManager.isSyncing(),
  syncError: syncManager.getLastError(),
}));

// My records — returns all on-chain records for the logged-in user
ipcMain.handle('chain:myRecords', async () => {
  const user = authStore.getUser();
  if (!user) return [];
  return chainStore.getRecordsForUser(user.id);
});

// Verify a specific block locally
ipcMain.handle('chain:verifyBlock', (_e, index) => {
  return chainStore.verifyBlock(index);
});

// Full local chain verification
ipcMain.handle('chain:verifyAll', () => {
  const result = verifier.verifyFull(chainStore.getAllHeaders());
  return result;
});

// Open chain explorer in browser
ipcMain.handle('explorer:open', (_e, path_) => {
  shell.openExternal(`${EXPLORER_URL}${path_ ?? ''}`);
});

// Force sync now
ipcMain.handle('sync:now', () => syncManager.syncNow());

// Auto-updater events → renderer
autoUpdater.on('update-available',     () => mainWindow?.webContents.send('updater:available'));
autoUpdater.on('update-downloaded',    () => mainWindow?.webContents.send('updater:ready'));
autoUpdater.on('download-progress', p => mainWindow?.webContents.send('updater:progress', p));
ipcMain.handle('updater:install', () => autoUpdater.quitAndInstall());
