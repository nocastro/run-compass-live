// The overlay window (public/overlay.html): gets what to show from the main window, tells how tall it is.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("hud", {
  onModel: (cb) => ipcRenderer.on("overlay-model", (e, m) => cb(m)),
  onMode: (cb) => ipcRenderer.on("overlay-mode", (e, m) => cb(m)),
  size: (height) => ipcRenderer.send("overlay-size", height),
  mouse: (on) => ipcRenderer.send("overlay-mouse", on),
  onMap: (cb) => ipcRenderer.on("map", () => cb()), // Ctrl+Shift+K: the map of the area
  onNav: (cb) => ipcRenderer.on("nav", (e, line) => cb(line)), // the markers window: where you and the cameras are (JSON lines)
});
