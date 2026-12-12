const { contextBridge, ipcRenderer, webFrame } = require('electron');
const inv = (c, ...a) => ipcRenderer.invoke(c, ...a);
contextBridge.exposeInMainWorld('api', {
  onOpenUrl: (cb) => ipcRenderer.on('open-url', (_e, u) => cb(u)),
  onShortcut: (cb) => ipcRenderer.on('shortcut', (_e, d) => cb(d)),
  onBlocked: (cb) => ipcRenderer.on('blocked', (_e, d) => cb(d)),
  setTitleBar: (c, s) => ipcRenderer.send('titlebar', c, s),
  setZoom: (f) => webFrame.setZoomFactor(Math.min(1.5, Math.max(0.7, +f || 1))),
  saveSession: (urls) => ipcRenderer.send('session:save', urls),
  getCfg: () => inv('cfg:get'),
  setCfg: (scope, patch) => inv('cfg:set', scope, patch),
  removePerm: (h, k) => inv('perm:remove', h, k),
  clearData: () => inv('data:clear'),
  updateList: () => inv('list:update'),
  checkEngine: () => inv('engine:check'),
  newWindow: (priv) => inv('window:new', !!priv)
});
