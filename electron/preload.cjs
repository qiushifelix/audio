const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('prismDesktop', {
  isElectron: true,
  platform: process.platform,
  arch: process.arch,
});
