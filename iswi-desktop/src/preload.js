'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Signal to main that preload ran and on which URL
ipcRenderer.send('preload-ready', { href: window.location?.href || 'unknown' });

// Bridge for the first-launch agreement page
contextBridge.exposeInMainWorld('iswiFirstLaunch', {
  complete: (data) => ipcRenderer.send('agreements-complete', data),
});

// Bridge for the incoming call popup window
contextBridge.exposeInMainWorld('iswiCall', {
  accept:  (data) => ipcRenderer.send('call-accept',  data),
  decline: (data) => ipcRenderer.send('call-decline', data),
});

// Bridge for the main Iswi-Linc web app
contextBridge.exposeInMainWorld('iswiDesktop', {
  platform:        process.platform,
  focusWindow:     () => ipcRenderer.send('focus-window'),
  incomingCall:    (info) => ipcRenderer.send('incoming-call', info),
  getNodeStatus:   () => ipcRenderer.invoke('desktop-node:get-status'),
  setNodeEnabled:  (enabled) => ipcRenderer.invoke('desktop-node:set-enabled', Boolean(enabled)),
  syncNodeNow:     () => ipcRenderer.invoke('desktop-node:sync-now'),
  openExternal:    (url) => ipcRenderer.invoke('desktop-open-external', url),
  onShowIncomingCall: (cb) =>
    ipcRenderer.on('show-incoming-call', (_e, caller) => cb(caller)),
  onNavigate: (cb) => {
    ipcRenderer.removeAllListeners('navigate');
    ipcRenderer.on('navigate', (_e, path) => cb(path));
  },
});
