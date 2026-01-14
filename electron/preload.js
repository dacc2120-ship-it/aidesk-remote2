const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electron', {
  moveMouse: (x, y) => ipcRenderer.send('move-mouse', { x, y }),
  clickMouse: (button) => ipcRenderer.send('click-mouse', { button }),
  typeKey: (key) => ipcRenderer.send('type-key', { key }),
});