// What the pages (ui/) get and what they can ask for. The panel and the marks use hud.js; the small window only gets "home".
const { contextBridge, ipcRenderer } = require("electron");
const on = (ch) => (cb) => ipcRenderer.on(ch, (e, x) => cb(x));

contextBridge.exposeInMainWorld("hud", {
  onHome: on("home"), // how it's going: state, place, keys
  onBuild: on("build"), // the build next to what you have (build.js), or null
  onNames: on("names"), // every item's name, to add one by hand
  build: (what, id, value) => ipcRenderer.send("build", what, id, value), // read, want, remove, back, forget, add
  onModel: on("overlay-model"), // what to do (guide.js)
  onMode: on("overlay-mode"), // { mouse, fight, prefs, taken }
  onNav: on("nav"), // the memory reader's lines
  onScreen: on("screen"), // what to click in the game's open screen
  onTip: on("tip"), // an item's card beside the panel, or none
  tip: (id, y) => ipcRenderer.send("overlay-tip", id, y),
  item: (id) => ipcRenderer.invoke("item", id), // its card (src/item.js)
  items: () => ipcRenderer.invoke("items"), // everything there is
  homeDo: (what, id) => ipcRenderer.send("home-do", what, id), // from the program's window: skip, pin, restore
  homeSet: (key, value) => ipcRenderer.send("home-set", key, value),
  onMap: on("map"), // the map key
  size: (height) => ipcRenderer.send("overlay-size", height),
  mouse: (yes) => ipcRenderer.send("overlay-mouse", yes),
  set: (key, value) => ipcRenderer.send("overlay-set", key, value),
  capture: (yes) => ipcRenderer.send("overlay-capture", yes), // waiting for a new key: let go of the current ones
  fight: (yes) => ipcRenderer.send("overlay-fight", yes),
  act: (what, id) => ipcRenderer.send("overlay-do", what, id), // skip, pin, restore
});
