const { contextBridge, ipcRenderer } = require('electron');
const CH = ['cfg:get','cfg:set','versions','install','uninstall','launch','pickDir','pickJava','logs','logs:clear','logs:export','update','open','sys'];
const EV = ['log','progress','status'];
contextBridge.exposeInMainWorld('orvane', {
  invoke: (ch, ...a) => CH.includes(ch) ? ipcRenderer.invoke(ch, ...a) : Promise.reject(new Error('blocked')),
  on: (ev, cb) => { if (EV.includes(ev)) ipcRenderer.on(ev, (_, d) => cb(d)); }
});
