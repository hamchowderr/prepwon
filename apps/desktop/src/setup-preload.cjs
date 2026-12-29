// All the setup page can reach of the computer. Plain JavaScript, because a sandboxed preload is not compiled.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('setup', {
  view: () => ipcRenderer.invoke('setup', 'view'),
  press: (what, which) => ipcRenderer.invoke('setup', what, which),
  onChange: (listener) => ipcRenderer.on('setup-changed', (_event, view) => listener(view)),
});
