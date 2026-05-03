import { contextBridge, ipcRenderer } from 'electron';

// Expose a secure API surface to the renderer (UI).
// The renderer never gets direct Node/Electron access — only these methods.
contextBridge.exposeInMainWorld('iswi', {
  // Auth
  login:     (creds)  => ipcRenderer.invoke('auth:login', creds),
  logout:    ()       => ipcRenderer.invoke('auth:logout'),
  getUser:   ()       => ipcRenderer.invoke('auth:getUser'),

  // Chain
  chainStatus:    ()      => ipcRenderer.invoke('chain:status'),
  myRecords:      ()      => ipcRenderer.invoke('chain:myRecords'),
  verifyBlock:    (idx)   => ipcRenderer.invoke('chain:verifyBlock', idx),
  verifyAll:      ()      => ipcRenderer.invoke('chain:verifyAll'),

  // Sync
  syncNow: () => ipcRenderer.invoke('sync:now'),

  // Explorer
  openExplorer: (path) => ipcRenderer.invoke('explorer:open', path),

  // Events from main process
  on: (channel, fn) => {
    const allowed = ['updater:available', 'updater:ready', 'updater:progress', 'sync:progress'];
    if (allowed.includes(channel)) ipcRenderer.on(channel, (_e, ...args) => fn(...args));
  },
});
