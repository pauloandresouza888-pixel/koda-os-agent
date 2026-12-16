const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kodaDesktop", {
  getConfig: () => ipcRenderer.invoke("koda:get-config"),
  saveAndOpen: (payload) => ipcRenderer.invoke("koda:save-and-open", payload),
  startBridge: () => ipcRenderer.invoke("koda:start-bridge"),
  stopBridge: () => ipcRenderer.invoke("koda:stop-bridge"),
  openExternal: (url) => ipcRenderer.invoke("koda:open-external", url),
});
