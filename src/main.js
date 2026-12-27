"use strict";
/* Starts everything: a small window that says how it's going, the overlay (hud.js), and, while the game runs, the memory
   reader (reader/live-reader.ps1). Once a second the guide (guide.js) works out what to do from what the reader said. */
const { app, BrowserWindow, ipcMain, net, protocol } = require("electron");
const { execFile, spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");
const Guide = require("./guide");
const Build = require("./build");
const { words } = require("../ui/words");
const { createHud } = require("./hud");

const ROOT = path.join(__dirname, ".."), GAME = "Remnant2-Win64-Shipping.exe", ORIGIN = "rc://app";
const TRY = process.argv.includes("--try"); // starts, checks that every window loads, and stops (tests)
app.setName("Run Compass Live");
app.setPath("userData", TRY ? fs.mkdtempSync(path.join(os.tmpdir(), "rc-live-")) : path.join(app.getPath("appData"), "Run Compass Live"));
app.setAppUserModelId("local.run-compass-live");
const DIR = path.join(app.getPath("userData"), "live"); // what the reader writes: the world, the game's texts, the ways walked, its log
fs.mkdirSync(DIR, { recursive: true });
const LIVE = path.join(DIR, "RunCompassLive.json"), TEXTS = path.join(DIR, "RunCompassText.json"), LOG = path.join(DIR, "RunCompassReader.log");

// ---- the pages: only ui/ and data/, from this folder
protocol.registerSchemesAsPrivileged([{ scheme: "rc", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
function serve(req) {
  const p = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url).pathname)));
  if (![path.join(ROOT, "ui"), path.join(ROOT, "data")].some((d) => p.startsWith(d + path.sep)) || !fs.existsSync(p)) return new Response("", { status: 404 });
  return net.fetch(pathToFileURL(p).href);
}

// ---- files the reader rewrites: read again when they change
function watched(file) { let at = -1, value = null; return () => { try { const m = fs.statSync(file).mtimeMs; if (m !== at) { value = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); at = m; } } catch { /* not there, or being written: what it was */ } return value; }; }
const live = watched(LIVE), texts = watched(TEXTS), enemies = watched(path.join(ROOT, "data", "enemies.json"));

let home = null, hud = null, reader = null, running = false, readerFailed = false, startedAt = 0;
const last = { nav: "", poi: null, navAt: 0 };

// ---- the game's own screens (menu, map, trader, talk, cutscene): nothing is drawn over them. It only counts once you were seen
// playing, so a screen the game would always keep open can't keep the guide away
let played = false;
function inMenu(open) { if (!open) played = true; if (hud) hud.menu(open && played); }

// ---- the reader
function startReader() {
  if (reader || readerFailed) return;
  startedAt = Date.now(); played = false;
  reader = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(ROOT, "reader", "live-reader.ps1"), "-Out", LIVE], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
  let rest = "";
  reader.stdout.setEncoding("utf8");
  reader.stdout.on("data", (d) => {
    const lines = (rest + d).split(/\r?\n/); rest = lines.pop();
    for (const l of lines) {
      if (l[0] !== "{") continue;
      if (hud) hud.line(l);
      if (l.startsWith('{"t":"nav"')) { last.nav = l; last.navAt = Date.now(); inMenu(l.includes('"menu":1')); } else if (l.startsWith('{"t":"poi"')) try { last.poi = JSON.parse(l); } catch { /* half a line */ }
    }
  });
  reader.on("close", () => { if (hud) hud.menu(false); }); // after its last line: closed from a menu, the guide would stay away
  reader.on("error", () => { reader = null; readerFailed = true; });
  reader.on("exit", (code) => { reader = null; if (code) readerFailed = true; }); // it gave up: its log says why. Tried again with the next start of the game
}
function lookForGame() {
  execFile("tasklist", ["/FI", `IMAGENAME eq ${GAME}`, "/FO", "CSV", "/NH"], { windowsHide: true, timeout: 8000 }, (err, out) => {
    if (err) return;
    running = out.includes(GAME); if (running) startReader(); else { readerFailed = false; last.poi = null; }
  });
}

// ---- once a second: what to do
const ways = new Map(); // where the ways out of each area are, once seen: the game forgets the far ones
const HAD = path.join(DIR, "carried.json"); let had = {}; try { had = JSON.parse(fs.readFileSync(HAD, "utf8")) || {}; } catch { /* none yet */ }
/** The quest items you've carried in this world, also those you gave away since (Tal'Ratha takes the cylinder before the fight). */
function carriedIn(w, seed) {
  const now = ((((w.meta || {}).components || {}).RemnantPlayerInventory || {}).Items || []).map((i) => String(i.ItemBP || "")), was = had[seed] || [], all = [...new Set([...was, ...now])];
  if (all.length > was.length) { had[seed] = all; try { fs.writeFileSync(HAD, JSON.stringify(had)); } catch { /* not important */ } }
  return all;
}
const BUILD = path.join(app.getPath("userData"), "build.json"); let build = null; try { build = Build.clean(JSON.parse(fs.readFileSync(BUILD, "utf8"))); } catch { /* none yet */ }
/** What the Build tab asks for. A text with nothing known in it leaves the build as it was, and says so. */
function onBuild(what, id, value) {
  const t = texts(), L = words(language(), t && t.texts); let b;
  if (what === "read") { const r = Build.parse(String(id || ""), L); b = Build.clean({ ...r, off: [] }); if (!b) return home.webContents.send("build", { failed: /^\s*https?:\/\/\S+\s*$/.test(id) ? "link" : "empty" }); }
  else b = Build.change(build, what, String(id || ""), value, L);
  build = b; try { fs.writeFileSync(BUILD, JSON.stringify(build)); } catch (err) { fs.appendFileSync(LOG, `${new Date().toISOString()} build: ${err.message}\n`); }
  shown = ""; answer = what === "read"; tick(); answer = false;
}
let shown = "", named = "", answer = false;
let sent = "", skipped = [], pinned = "", current = "", world = "";
const language = () => { const t = texts(); return /^pt/i.test((t && t.culture) || app.getLocale()) ? "pt" : "en"; };
function tick() {
  const t = texts(), L = words(language(), t && t.texts), on = running && Date.now() - last.navAt < 5000;
  // the world as the reader last wrote it, once it wrote it for this start of the game
  let fresh = false; try { fresh = fs.statSync(LIVE).mtimeMs >= startedAt; } catch { /* none yet */ }
  const w = on && fresh ? live() : null, key = w ? String(((w.meta || {}).props || {}).Seed) : "";
  if (w && key !== world) { world = key; skipped = []; pinned = ""; ways.clear(); last.poi = null; } // another world: what you skipped was about the last one, and so may its marks still be
  let me = null; try { me = JSON.parse(last.nav).me; } catch { /* none yet */ }
  const poi = last.poi && { ...last.poi, links: [...(last.poi.links || [])] };
  if (poi) { for (const l of poi.links) ways.set(`${poi.zone} ${l.name}`, { zone: poi.zone, l }); for (const { zone, l } of ways.values()) if (zone === poi.zone && !poi.links.some((x) => x.name === l.name)) poi.links.push(l); }
  let m;
  try { m = Guide.model({ live: w, poi, me, L, enemies: enemies(), skipped, pinned, current, had: w ? carriedIn(w, key) : [], status: !running ? "closed" : w ? "game" : "loading" }); }
  catch (err) { fs.appendFileSync(LOG, `${new Date().toISOString()} guide: ${err.stack}\n`); return; }
  let st = null;
  try { st = Build.status({ build, live: w || (running ? null : live()), L, playing: !!w }); m = Build.mark(m, st, w); } // with the game closed: how it was when you last played
  catch (err) { fs.appendFileSync(LOG, `${new Date().toISOString()} build: ${err.stack}\n`); }
  current = m.nav ? m.nav.id : "";
  const json = JSON.stringify(m);
  if (json !== sent) { sent = json; if (hud) hud.model(m); }
  if (home && !home.isDestroyed() && !home.webContents.isLoading()) {
    const b = JSON.stringify([L.lang, st]); if (b !== shown) { shown = b; home.webContents.send("build", { lang: L.lang, status: st, live: !!w, read: answer }); }
    const n = L.lang + !!L.known("Vigor"); if (n !== named) { named = n; home.webContents.send("names", Build.names(L)); }
  }
  if (home && !home.isDestroyed()) home.webContents.send("home", { lang: L.lang, state: readerFailed ? "failed" : running ? (w ? "following" : "open") : "waiting", place: m.place, world: m.world, log: LOG, data: fs.existsSync(path.join(ROOT, "data", "map.bin")), keys: hud ? hud.get().prefs.keys : {} });
}
function step(what, id) {
  if (what === "skip" && !skipped.includes(id)) { skipped.push(id); if (pinned === id) pinned = ""; }
  else if (what === "pin") pinned = id;
  else if (what === "restore") { skipped = []; pinned = ""; }
  tick();
}

function openHome() {
  home = new BrowserWindow({ width: 620, height: 760, minWidth: 460, minHeight: 470, title: "Run Compass Live", backgroundColor: "#12110f", autoHideMenuBar: true, show: false, webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true } });
  home.setMenu(null);
  home.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  home.webContents.on("will-navigate", (e) => e.preventDefault());
  home.once("ready-to-show", () => { if (!TRY) home.show(); });
  home.webContents.on("did-finish-load", () => { shown = named = ""; tick(); });
  home.on("closed", () => { home = null; if (hud) hud.close(); app.quit(); });
  return home.loadURL(ORIGIN + "/ui/home.html");
}

if (!TRY && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (home) { if (home.isMinimized()) home.restore(); home.focus(); } });
  app.on("before-quit", () => { if (reader) reader.kill(); });
  app.whenReady().then(async () => {
    protocol.handle("rc", serve);
    hud = createHud({ dir: app.getPath("userData"), origin: ORIGIN, onDo: step, front: !TRY });
    ipcMain.on("build", (e, what, id, value) => { if (home && e.sender === home.webContents && ["read", "want", "remove", "back", "forget", "add"].includes(what)) onBuild(what, id, value); });
    await openHome();
    if (TRY) return tryIt();
    lookForGame(); setInterval(lookForGame, 5000); setInterval(tick, 1000);
  });
}
async function tryIt() {
  const bad = [], { panel, marks } = hud.get();
  for (const w of [home, panel, marks]) w.webContents.on("console-message", (e) => { if (e.level === "error") bad.push(e.message); });
  tick(); await Promise.all([panel, marks].map((w) => new Promise((ok) => (w.webContents.isLoading() ? w.webContents.once("did-stop-loading", ok) : ok()))));
  for (const [w, js] of [[home, "document.body.innerText.length > 40"], [panel, "typeof window.hud"], [marks, "typeof draw"]]) if (!(await w.webContents.executeJavaScript(js))) bad.push(js);
  // a build pasted in the window comes back to it and is saved
  await home.webContents.executeJavaScript('window.hud.build("read", "Hunter\\nVigor 5")'); await new Promise((ok) => setTimeout(ok, 500));
  if (!(await home.webContents.executeJavaScript("document.querySelectorAll('.group li').length === 2")) || !fs.existsSync(BUILD)) bad.push("the build tab");
  console.log(bad.length ? "FAIL " + bad.join("; ") : "OK: every window loads"); app.exit(bad.length ? 1 : 0);
}
