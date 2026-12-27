"use strict";
/* Starts everything: a small window that says how it's going, the overlay (hud.js), and, while the game runs, the memory
   reader (reader/live-reader.ps1). Once a second the guide (guide.js) works out what to do from what the reader said. */
const { app, BrowserWindow, ipcMain, Menu, nativeImage, net, protocol, Tray } = require("electron");
const { execFile, spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");
const Guide = require("./guide");
const Build = require("./build");
const Town = require("./town"), Screens = require("./screen");
const Item = require("./item");
const { readPage, isLink } = require("./page");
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
const last = { nav: "", poi: null, ui: null, navAt: 0 };

// ---- the game's own screens (menu, map, trader, talk, cutscene): nothing is drawn over them. It only counts once you were seen
// playing, so a screen the game would always keep open can't keep the guide away
let played = false;
const MAP = /"mm":\[(?:[^,\]]+,){8}(\d+),(\d+)\]/; // its map screen is filmed as wide as the screen; the minimap, square
function inMenu(line) { const open = line.includes('"menu":1'); if (!open) played = true; const m = open && MAP.exec(line); if (hud) hud.menu(open && (played || /^Dialog_/.test((last.ui && last.ui.s) || "")), !!m && +m[1] > 1.2 * +m[2]); }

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
      if (l.startsWith('{"t":"front"')) { try { hud.front(JSON.parse(l).s); } catch { /* half a line */ } continue; }
      if (hud) hud.line(l);
      if (l.startsWith('{"t":"nav"')) { last.nav = l; last.navAt = Date.now(); inMenu(l); } else if (l.startsWith('{"t":"ui"')) { try { last.ui = JSON.parse(l); } catch { /* half a line */ } screenMarks(); } else if (l.startsWith('{"t":"poi"')) try { last.poi = JSON.parse(l); } catch { /* half a line */ }
    }
  });
  reader.on("close", () => { last.ui = null; if (hud) { hud.menu(false); hud.screen([]); hud.front(""); } }); // after its last line: closed from a menu, the guide would stay away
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
const passed = new Map(); // the checkpoints you've been at, by area: the game may not say which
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
let asked = 0;
async function onBuild(what, id, value) {
  const t = texts(), L = words(language(), t && t.texts); let b;
  if (what === "read") {
    const link = isLink(id), mine = ++asked, no = (failed) => { if (home && !home.isDestroyed()) home.webContents.send("build", { failed }); }; let text = String(id || ""), name = "";
    if (link) {
      home.webContents.send("build", { opening: true });
      const page = await readPage(link, (x) => Build.parse(x, L).items.length > 4).catch((err) => { fs.appendFileSync(LOG, `${new Date().toISOString()} page: ${err.message}\n`); return { error: "offline" }; });
      if (mine !== asked || !home || home.isDestroyed()) return; // another one was pasted, or it was closed
      if (page.error) return no(page.error); text = page.text; name = page.title;
    }
    b = Build.clean({ ...Build.parse(text, L), off: [], name }); if (!b) return no(link ? "page" : "empty");
  }
  else if (what === "stop") { asked++; return; }
  else b = Build.change(build, what, String(id || ""), value, L);
  build = b; try { fs.writeFileSync(BUILD, JSON.stringify(build)); } catch (err) { fs.appendFileSync(LOG, `${new Date().toISOString()} build: ${err.message}\n`); }
  shown = ""; answer = what === "read"; tick(); answer = false;
}
let shown = "", named = "", answer = false;
let state = null; // what the cards are written from
const itemCard = (id) => (state ? Item.card(id, { ...state, row: state.st && state.st.rows.find((r) => r.id === id || (r.cls && r.cls === id)) }) : null);
/** What to click in the game's open screen: worked out again when it changes, and when the guide does. */
function screenMarks() {
  let list = [], me = null; if (!hud) return;
  try { me = JSON.parse(last.nav).me; } catch { /* none yet */ }
  try { if (state && state.m) list = Screens.marks({ ui: last.ui, m: state.m, st: state.st, who: state.m.status === "town" ? Town.beside(last.poi, me) : "", L: state.L }); }
  catch (err) { fs.appendFileSync(LOG, `${new Date().toISOString()} screen: ${err.stack}\n`); }
  const tip = last.ui && last.ui.tip; if (tip) list = list.filter((x) => x.r[0] + 24 < tip[0] || x.r[0] > tip[0] + tip[2] || x.r[1] + 24 < tip[1] || x.r[1] > tip[1] + tip[3]); // under the game's own card
  hud.screen(list, !!(last.ui && last.ui.at.some((x) => x.k !== "tab")));
}
let rested = "", sent = "", skipped = [], pinned = "", current = "", world = "";
const language = () => { const t = texts(); return /^pt/i.test((t && t.culture) || app.getLocale()) ? "pt" : "en"; };
let hadBefore = null, got = [];
function tick() {
  const t = texts(), L = words(language(), t && t.texts), on = running && Date.now() - last.navAt < 5000;
  // the world as the reader last wrote it, once it wrote it for this start of the game
  let fresh = false; try { fresh = fs.statSync(LIVE).mtimeMs >= startedAt; } catch { /* none yet */ }
  const w = on && fresh ? live() : null, key = w ? String(((w.meta || {}).props || {}).Seed) : "";
  if (w && key !== world) { world = key; skipped = []; pinned = ""; ways.clear(); last.poi = null; } // another world: what you skipped was about the last one, and so may its marks still be
  let me = null; try { me = JSON.parse(last.nav).me; } catch { /* none yet */ }
  const poi = last.poi && { ...last.poi, links: [...(last.poi.links || [])] };
  if (poi) { for (const l of poi.links) ways.set(`${poi.zone} ${l.name}`, { zone: poi.zone, l }); for (const { zone, l } of ways.values()) if (zone === poi.zone && !poi.links.some((x) => x.name === l.name)) poi.links.push(l); }
  if (poi && me) for (const l of poi.links) if (l.type === 1 && Math.hypot(l.p[0] - me[0], l.p[1] - me[1]) < 1000 && Math.abs(l.p[2] - me[2]) < 400) { passed.set(`${key} ${l.name}`, l.name); rested = l.name; }
  let m;
  try { m = Guide.model({ live: w, poi, me, L, rested, passed: [...passed].filter(([k]) => k.startsWith(key + " ")).map(([, n]) => n), enemies: enemies(), skipped, pinned, current, had: w ? carriedIn(w, key) : [], status: !running ? "closed" : w ? "game" : "loading" }); }
  catch (err) { fs.appendFileSync(LOG, `${new Date().toISOString()} guide: ${err.stack}\n`); return; }
  let st = null;
  try { st = Build.status({ build, live: w || (running ? null : live()), L, playing: !!w }); m = Build.mark(m, st, w); } // with the game closed: how it was when you last played
  catch (err) { fs.appendFileSync(LOG, `${new Date().toISOString()} build: ${err.stack}\n`); }
  try { m = Town.apply(m, { live: w, st, poi, me, L, skipped, pinned }); m.people = Object.fromEntries(Object.keys(Town.PEOPLE).map((n) => [n, L.name(n)])); }
  catch (err) { fs.appendFileSync(LOG, `${new Date().toISOString()} town: ${err.stack}\n`); }
  if (w && w.have) { // a find for the build is said for a while, where the game says what you picked up
    for (const x of Build.picked(hadBefore, w.have, st, m.crafts, L)) got.push({ ...x, until: Date.now() + 12000 });
    hadBefore = w.have;
  } else if (!running) hadBefore = null;
  got = got.filter((x) => x.until > Date.now()); m.got = got.slice(-3).map(({ until, ...x }) => x);
  state = { st, live: w || (running ? null : live()), L, m };
  current = m.nav ? m.nav.id : "";
  const json = JSON.stringify(m);
  if (json !== sent) { sent = json; if (hud) hud.model(m); }
  screenMarks();
  if (!home || home.isDestroyed() || !(TRY || home.isVisible())) return; // nobody is looking: it gets it all when it opens
  if (!home.webContents.isLoading()) {
    const b = JSON.stringify([L.lang, st]); if (b !== shown) { shown = b; home.webContents.send("build", { lang: L.lang, status: st, live: !!w, read: answer }); }
    const n = L.lang + !!L.known("Vigor"); if (n !== named) { named = n; home.webContents.send("names", Build.names(L)); }
  }
  home.webContents.send("home", { lang: L.lang, state: readerFailed ? "failed" : running ? (w ? "following" : "open") : "waiting", place: m.place, world: m.world, log: LOG, over, data: fs.existsSync(path.join(ROOT, "data", "map.bin")), prefs: hud ? hud.get().prefs : null, taken: hud ? hud.get().taken : [], model: m });
}
function step(what, id) {
  if (what === "skip" && !skipped.includes(id)) { skipped.push(id); if (pinned === id) pinned = ""; }
  else if (what === "pin") pinned = id;
  else if (what === "restore") { skipped = []; pinned = ""; }
  tick();
}

// ---- the program's window: over the game with its key, like one of the game's own screens, or on the desktop; closed, it waits by the clock
let over = false, tray = null;
const ICON = path.join(ROOT, "ui", "icon.png");
function showHome(onGame) {
  if (!home || home.isDestroyed()) return;
  over = !!onGame; if (home.isMinimized()) home.restore();
  if (over) { const a = hud.area(), width = Math.min(1240, a.width - 60), height = Math.min(820, a.height - 60); home.setBounds({ x: Math.round(a.x + (a.width - width) / 2), y: Math.round(a.y + (a.height - height) / 2), width, height }); }
  home.setAlwaysOnTop(over, "screen-saver"); home.setSkipTaskbar(over); home.show(); home.focus(); tick();
}
function hideHome() { if (home && !home.isDestroyed()) { home.hide(); home.setAlwaysOnTop(false); } over = false; } // Windows puts the game back in front
function makeTray() {
  const L = words(language()), auto = { path: process.execPath, args: [ROOT, "--hidden"] };
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16, quality: "best" })); tray.setToolTip("Run Compass Live"); tray.on("click", () => showHome(false));
  tray.setContextMenu(Menu.buildFromTemplate([{ label: L.say("Open"), click: () => showHome(false) }, { label: L.say("Start with Windows"), type: "checkbox", checked: app.getLoginItemSettings(auto).openAtLogin, click: (i) => app.setLoginItemSettings({ ...auto, openAtLogin: i.checked }) }, { type: "separator" }, { label: L.say("Quit"), click: () => app.quit() }]));
}

function openHome() {
  home = new BrowserWindow({ width: 1240, height: 800, minWidth: 760, minHeight: 540, titleBarStyle: "hidden", titleBarOverlay: { color: "#0e0d0b", symbolColor: "#c4bbaa", height: 38 }, icon: ICON, title: "Run Compass Live", backgroundColor: "#12110f", autoHideMenuBar: true, show: false, webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true } });
  home.setMenu(null);
  home.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  home.webContents.on("will-navigate", (e) => e.preventDefault());
  home.once("ready-to-show", () => { if (!TRY && !process.argv.includes("--hidden")) home.show(); });
  home.on("close", (e) => { if (!TRY && !app.isQuitting) { e.preventDefault(); hideHome(); } }); // the guide goes on
  home.on("blur", () => { if (over) hideHome(); }); // back to the game, or to another program
  home.webContents.on("did-finish-load", () => { shown = named = ""; tick(); });
  home.on("closed", () => { home = null; if (hud) hud.close(); app.quit(); });
  return home.loadURL(ORIGIN + "/ui/home.html");
}

if (!TRY && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { showHome(false); });
  app.on("before-quit", () => { app.isQuitting = true; if (reader) reader.kill(); });
  app.whenReady().then(async () => {
    protocol.handle("rc", serve);
    hud = createHud({ dir: app.getPath("userData"), origin: ORIGIN, onDo: step, item: itemCard, onWindow: () => showHome(true) });
    const ours = (e) => home && !home.isDestroyed() && e.sender === home.webContents;
    ipcMain.handle("item", (e, id) => (ours(e) ? itemCard(String(id)) : null));
    ipcMain.handle("items", (e) => (ours(e) && state ? Item.list({ ...state, spots: state.live && state.live.events ? Build.rolled(state.live) : null }) : []));
    ipcMain.on("home-do", (e, what, id) => { if (!ours(e)) return; if (what === "close") { if (over) hideHome(); } else if (["skip", "pin", "restore"].includes(what)) step(what, String(id || "")); });
    ipcMain.on("home-set", (e, k, v) => { if (ours(e)) { hud.set(k, v); tick(); } });
    ipcMain.on("build", (e, what, id, value) => { if (home && e.sender === home.webContents && ["read", "want", "remove", "back", "forget", "add", "stop"].includes(what)) onBuild(what, id, value); });
    await openHome();
    if (TRY) return tryIt();
    makeTray();
    lookForGame(); setInterval(lookForGame, 5000); setInterval(tick, 1000);
  });
}
async function tryIt() {
  const bad = [], { panel, marks } = hud.get();
  for (const w of [home, panel, marks]) w.webContents.on("console-message", (e) => { if (e.level === "error") bad.push(e.message); });
  tick(); await Promise.all([panel, marks].map((w) => new Promise((ok) => (w.webContents.isLoading() ? w.webContents.once("did-stop-loading", ok) : ok()))));
  for (const [w, js] of [[home, "document.body.innerText.length > 40"], [panel, "typeof window.hud"], [marks, "typeof drawClicks === 'function' && typeof VIOLET === 'string' && typeof drawFull === 'function' && typeof drawArea === 'function'"]]) if (!(await w.webContents.executeJavaScript(js))) bad.push(js);
  // a build pasted in the window comes back to it and is saved
  await home.webContents.executeJavaScript('window.hud.build("read", "Hunter\\nVigor 5")'); await new Promise((ok) => setTimeout(ok, 500));
  if (!(await home.webContents.executeJavaScript("document.querySelectorAll('.group li').length === 2")) || !fs.existsSync(BUILD)) bad.push("the build tab");
  console.log(bad.length ? "FAIL " + bad.join("; ") : "OK: every window loads"); app.exit(bad.length ? 1 : 0);
}
