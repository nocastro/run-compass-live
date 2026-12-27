"use strict";
/* What's on top of Remnant 2: two see-through windows that clicks go through, shown only while the game is the window in front.
   - the panel (ui/panel.html): the step you're on;
   - the markers (ui/marks.html), over the whole screen: the arrow, the map, enemies.
   src/guide.js works out what to show; reader/live-reader.ps1 says where you are.
   Keys, while the game is in front (they can be changed in the options): F5 the program's window over the game (main.js), F6 use the
   panel with the mouse, F7 the map, F8 show / hide. Ctrl+Shift+B / M / K / O do the same. In mouse mode a click beside the panel, Esc or F6 goes back to the game. */
const { BrowserWindow, app, globalShortcut, ipcMain, screen } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const WIDTH = 400, RIGHT = 36; // on a game 1080 high
const KEYS = { window: "F5", panel: "F6", map: "F7", hide: "F8" }, CHORDS = { window: "Control+Shift+B", panel: "Control+Shift+M", map: "Control+Shift+K", hide: "Control+Shift+O" };
// what can be set in the panel's options, and to what; the first is the default
const OPTIONS = {
  size: [1, 0.88, 1.15, 1.3], ground: [0.86, 0.6, 0.72, 0.96], panel: ["focus", "full"], arrow: [true, false],
  radar: [true, false], card: ["strong", "all", "off"], chests: [true, false], calm: [true, false],
};
const key = (k) => typeof k === "string" && /^(F([1-9]|1\d|2[0-4])|Insert|Delete|Home|End|PageUp|PageDown|((Control|Alt|Shift)\+)+[A-Z0-9])$/.test(k);
/** The saved settings, with anything missing or odd back to its default. */
function clean(p) {
  const o = { off: false, x: null, y: null, met: false, keys: { ...KEYS } };
  p = p && typeof p === "object" ? p : {};
  for (const k of ["off", "met"]) if (typeof p[k] === "boolean") o[k] = p[k];
  for (const k of ["x", "y"]) if (Number.isFinite(p[k])) o[k] = p[k];
  if (o.x === null || o.y === null) o.x = o.y = null; // half a place is none
  for (const k in OPTIONS) o[k] = OPTIONS[k].includes(p[k]) ? p[k] : OPTIONS[k][0];
  for (const k in KEYS) if (p.keys && key(p.keys[k])) o.keys[k] = p.keys[k];
  if (new Set(Object.values(o.keys)).size < Object.keys(KEYS).length) o.keys = { ...KEYS };
  return o;
}

/** Says which program is in front, and where the game's window is when it's that: "name" or "name|x|y|width|height", in pixels. */
const WATCH = `Add-Type -Namespace RC -Name F -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p); [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c); [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, int[] r); [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, int[] p);'
$last = ""; [void][RC.F]::SetThreadDpiAwarenessContext([IntPtr](-4)) # real pixels on every screen, whatever its scaling
while ($true) {
  $p = 0; $h = [RC.F]::GetForegroundWindow(); [void][RC.F]::GetWindowThreadProcessId($h, [ref]$p)
  if ($p -ne $was) { $was = $p; $n = (Get-Process -Id $p -ErrorAction SilentlyContinue).ProcessName }
  $r = New-Object int[] 4; $o = New-Object int[] 2; $s = "$n"
  if ($n -like "Remnant2*" -and [RC.F]::GetClientRect($h, $r) -and [RC.F]::ClientToScreen($h, $o)) { $s = "$n|$($o[0])|$($o[1])|$($r[2])|$($r[3])" }
  if ($s -ne $last) { $last = $s; [Console]::Out.WriteLine($s); [Console]::Out.Flush() }
  Start-Sleep -Milliseconds 300
}`;
/** A line of it. at: the window in Electron's own measure; null when it's too small to be the game (minimized, a splash screen). */
function seen(line) {
  const [name, x, y, width, height] = line.trim().split("|");
  return { name, at: +width >= 640 && +height >= 360 ? screen.screenToDipRect(null, { x: +x, y: +y, width: +width, height: +height }) : null };
}

/** opts: dir (where overlay.json is kept), origin, onDo(what, id), item(id) an item's card, onWindow() its key was pressed, front (false: don't watch which program is in front; tests say it) */
function createHud(opts) {
  const file = path.join(opts.dir, "overlay.json");
  let prefs; try { prefs = clean(JSON.parse(fs.readFileSync(file, "utf8"))); } catch { prefs = clean(); }
  const save = () => { try { fs.writeFileSync(file, JSON.stringify(prefs)); } catch { /* not important */ } };
  let panel = null, marks = null, marksReady = false, model = null, clicks = [], clicksWere = "", other = false, mouse = false, front = false, menu = false, big = false, game = null, fight = false, capture = false, taken = [];

  const web = { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false };
  function make(page, title, bounds) {
    const w = new BrowserWindow({ ...bounds, title, frame: false, transparent: true, backgroundColor: "#00000000", hasShadow: false, resizable: false, maximizable: false, minimizable: false,
      skipTaskbar: true, focusable: false, show: false, alwaysOnTop: true, webPreferences: web });
    w.setAlwaysOnTop(true, "screen-saver"); // above a borderless full-screen game
    w.setIgnoreMouseEvents(true);
    w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    w.webContents.on("will-navigate", (e) => e.preventDefault());
    w.loadURL(opts.origin + page);
    return w;
  }
  /** Where the game is on the screen: its window, or the main screen while that isn't known. */
  const area = () => game || screen.getPrimaryDisplay().bounds;
  const width = () => Math.round(WIDTH * prefs.size * Math.max(0.85, area().height / 1080));
  /** Top right, under the game's own minimap and the notices it shows there (measured: down to 362 of 1080). */
  function home() { const wa = area(); return { x: Math.round(wa.x + wa.width - width() - (RIGHT * wa.height) / 1080), y: wa.y + Math.round(wa.height * 0.345) }; }
  function spot() {
    const on = prefs.x !== null && screen.getAllDisplays().some(({ workArea: a }) => prefs.x >= a.x - 40 && prefs.x < a.x + a.width - 80 && prefs.y >= a.y - 10 && prefs.y < a.y + a.height - 40);
    return on ? { x: prefs.x, y: prefs.y } : home();
  }
  const send = (w, ch, x) => { if (w && !w.isDestroyed()) w.webContents.send(ch, x); };
  function state() {
    const a = area(), b = panel && !panel.isDestroyed() ? panel.getBounds() : null;
    const s = { mouse, fight, prefs, taken, panel: b && { x: b.x - a.x, y: b.y - a.y, width: b.width, height: b.height } }; // the map goes beside the panel
    send(panel, "overlay-mode", s); if (marksReady) send(marks, "overlay-mode", s);
  }
  function show() {
    for (const [w, want] of [[marks, !prefs.off && front && (mouse || !menu || big || clicks.length > 0)], [panel, !prefs.off && (mouse || (front && !menu && !(model && model.status === "loading")))]]) {
      if (!w) continue;
      if (want && !w.isVisible()) { w.showInactive(); w.setAlwaysOnTop(true, "screen-saver"); } else if (!want && w.isVisible()) w.hide();
    }
    keys();
  }

  // ---- keys: taken only while the game (or the panel, in mouse mode) is in front, so they stay free everywhere else
  const doKey = { window: () => { setMouse(false); if (opts.onWindow) opts.onWindow(); }, panel: () => setMouse(!mouse), map: () => { if (marks && marks.isVisible()) send(marks, "map"); }, hide: () => { prefs.off = !prefs.off; save(); if (prefs.off && mouse) setMouse(false); show(); } };
  let held = "";
  function keys() {
    const want = capture ? "" : front || mouse ? JSON.stringify(prefs.keys) : "-";
    if (want === held) return;
    held = want; globalShortcut.unregisterAll(); taken = [];
    if (!want || want === "-") return;
    for (const k in doKey) { if (!globalShortcut.register(prefs.keys[k], doKey[k])) taken.push(k); if (prefs.keys[k] !== CHORDS[k]) globalShortcut.register(CHORDS[k], doKey[k]); }
  }

  function setMouse(on) {
    if (!panel || on === mouse) return;
    mouse = on; capture = false;
    if (on) { prefs.off = false; prefs.met = true; save(); }
    for (const w of [marks, panel]) if (w) w.setIgnoreMouseEvents(!on);
    panel.setFocusable(on);
    show();
    if (on) { panel.moveTop(); panel.focus(); }
    state();
  }
  function set(k, v) {
    if (k === "keys") { if (!v || !(v.name in KEYS) || !key(v.key)) return; const other = Object.keys(KEYS).find((n) => n !== v.name && prefs.keys[n] === v.key); if (other) prefs.keys[other] = prefs.keys[v.name]; prefs.keys[v.name] = v.key; capture = false; } // the other one had it: they swap
    else if (k === "home") { prefs.x = prefs.y = null; place(); }
    else if (k === "defaults") { prefs = { ...clean(), met: true }; place(); }
    else if (OPTIONS[k] && OPTIONS[k].includes(v)) { prefs[k] = v; if (k === "size") resize(); }
    else return;
    save(); keys(); state();
  }
  let tall = 120, placing = 0;
  const place = () => { placing = Date.now(); if (panel) { panel.setBounds({ ...spot(), width: width(), height: panel.getBounds().height }); resize(); state(); } };
  function resize() {
    if (!panel) return;
    const b = panel.getBounds(), wa = screen.getDisplayMatching(b).workArea, height = Math.max(40, Math.min(tall, wa.y + wa.height - b.y - 8)), w = width();
    if (height === b.height && w === b.width) return;
    placing = Date.now(); panel.setBounds({ x: prefs.x === null ? home().x : b.x, y: b.y, width: w, height });
  }

  const mine = (e, w) => w && !w.isDestroyed() && e.sender === w.webContents;
  ipcMain.on("overlay-size", (e, h) => { if (mine(e, panel)) { tall = Math.ceil(Number(h) || 0); resize(); } });
  ipcMain.on("overlay-mouse", (e, on) => { if (mine(e, panel) || mine(e, marks)) setMouse(!!on); });
  ipcMain.on("overlay-set", (e, k, v) => { if (mine(e, panel) || mine(e, marks)) { set(k, v); if (mine(e, marks) && mouse) panel.moveTop(); } });
  ipcMain.on("overlay-tip", (e, id, y) => { if (mine(e, panel)) send(marks, "tip", { card: mouse && id && opts.item ? opts.item(String(id)) : null, y: Number(y) || 0 }); });
  ipcMain.on("overlay-capture", (e, on) => { if (mine(e, panel)) { capture = !!on; keys(); } });
  ipcMain.on("overlay-fight", (e, on) => { if (mine(e, marks) && fight !== !!on) { fight = !!on; state(); } });
  ipcMain.on("overlay-do", (e, what, id) => { if (mine(e, panel) && ["skip", "pin", "restore"].includes(what)) opts.onDo(what, String(id || "")); });

  /** Which program is in front? A small PowerShell loop says so whenever it changes (Windows has no event for it in Node). */
  function setFront(name, at) {
    if (at && JSON.stringify(at) !== JSON.stringify(game)) { game = at; if (marks) marks.setBounds(at); place(); } // the game's window moved, or is another size
    front = /^Remnant2/i.test(name) || (mouse && /^(electron)$/i.test(name)); // or this app itself: the panel in mouse mode
    if (!front && mouse) setMouse(false); // went to another program: the panel lets go of the mouse
    show();
  }
  function watchFront() {
    if (process.platform !== "win32") { front = true; return; }
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from(WATCH, "utf16le").toString("base64")], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    let rest = "";
    child.stdout.on("data", (d) => {
      const lines = (rest + d).split(/\r?\n/); rest = lines.pop();
      if (lines.length) { const { name, at } = seen(lines.pop()); setFront(name, at); }
    });
    child.on("exit", () => { if (!app.isQuitting) setTimeout(watchFront, 3000); });
    app.on("before-quit", () => { app.isQuitting = true; child.kill(); });
  }

  panel = make("/ui/panel.html", "Run Compass overlay", { width: width(), height: 120, ...spot() });
  panel.webContents.on("did-finish-load", () => { state(); if (model) send(panel, "overlay-model", model); });
  panel.on("moved", () => { if (!mouse || Date.now() - placing < 400) return; const b = panel.getBounds(); prefs.x = b.x; prefs.y = b.y; save(); state(); });
  panel.on("closed", () => { panel = null; });
  marks = make("/ui/marks.html", "Run Compass markers", screen.getPrimaryDisplay().bounds);
  marks.webContents.on("did-finish-load", () => { marksReady = true; state(); if (model) send(marks, "overlay-model", model); send(marks, "screen", { list: clicks, items: other }); });
  marks.on("closed", () => { marks = null; marksReady = false; });
  app.on("will-quit", () => globalShortcut.unregisterAll());
  if (opts.front !== false) watchFront();

  const tell = (m) => { const was = model && model.status; model = m; if (was !== m.status) show(); send(panel, "overlay-model", m); if (marksReady) send(marks, "overlay-model", m); };
  return { model: tell, /* on: one of the game's screens is open; map: it's its map, where the marks stay */ menu: (on, map = false) => { if (on !== menu || map !== big) { menu = on; big = map; show(); } }, line: (l) => { if (marksReady) send(marks, "nav", l); }, /* what to click in the game's open screen (screen.js); items: it shows items, so it isn't the map */ screen: (list, items = false) => { const j = JSON.stringify([list, items]); if (j === clicksWere) return; clicksWere = j; clicks = list; other = items; if (marksReady) send(marks, "screen", { list, items }); show(); }, close: () => { for (const w of [panel, marks]) if (w) w.close(); }, setFront, setMouse, set, area, get: () => ({ prefs, mouse, front, fight, taken, panel, marks }) };
}
module.exports = { createHud, clean, seen, WATCH, OPTIONS, KEYS };
