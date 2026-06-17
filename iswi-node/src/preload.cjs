const { contextBridge, ipcRenderer } = require('electron');

const isDev = process.argv.includes('--dev');

contextBridge.exposeInMainWorld('iswi', {
  apiUrl: isDev ? 'http://localhost:3001/api/v1' : 'https://api.iswi.co.za/api/v1',

  login:     (creds)  => ipcRenderer.invoke('auth:login', creds),
  logout:    ()       => ipcRenderer.invoke('auth:logout'),
  getUser:   ()       => ipcRenderer.invoke('auth:getUser'),

  chainStatus:    ()      => ipcRenderer.invoke('chain:status'),
  myRecords:      ()      => ipcRenderer.invoke('chain:myRecords'),
  verifyBlock:    (idx)   => ipcRenderer.invoke('chain:verifyBlock', idx),
  verifyAll:      ()      => ipcRenderer.invoke('chain:verifyAll'),

  syncNow: () => ipcRenderer.invoke('sync:now'),

  openExplorer: (path) => ipcRenderer.invoke('explorer:open', path),

  on: (channel, fn) => {
    const allowed = ['updater:available', 'updater:ready', 'updater:progress', 'sync:progress'];
    if (allowed.includes(channel)) ipcRenderer.on(channel, (_e, ...args) => fn(...args));
  },
});
