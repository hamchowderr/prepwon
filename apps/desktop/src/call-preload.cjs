// All the call window can reach of the computer. Plain JavaScript, because a sandboxed preload is not compiled.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('call', {
  view: () => ipcRenderer.invoke('call', 'view'),
  press: (what, which) => ipcRenderer.invoke('call', what, which),
  onChange: (listener) => ipcRenderer.on('call-changed', (_event, view) => listener(view)),
});
