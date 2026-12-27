"use strict";
/* The windows on top of the game: node_modules\electron\dist\electron.exe tests\hud.test.js
   Nothing is seen and nothing takes the focus: every window is see-through. Checks where they go on each screen, and Front, for
   real, against a window of its own that stands in for the game. */
const assert = require("assert/strict"), fs = require("fs"), os = require("os"), path = require("path");
const { spawn } = require("child_process"), { pathToFileURL } = require("url"), { app, BrowserWindow, screen } = require("electron");
const { createHud, clean, seen } = require("../src/hud");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rc-hud-")), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
app.setPath("userData", dir);
// Electron rounds up on a scaled screen: up to 4 pixels
const near = (a, b, what) => { for (const k of ["x", "y", "width", "height"]) if (k in b) assert(Math.abs(a[k] - b[k]) <= 4, `${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`); };

const wide = (b) => 400 * Math.max(0.85, b.height / 1080); // the panel, next to the game's own notices
async function run() {
  assert.equal(clean({ x: 100 }).x, null); assert.equal(clean({ x: -1500, y: 0 }).x, -1500);
  assert.deepEqual(seen("Remnant2-Win64-Shipping|-32000|-32000|0|0"), { name: "Remnant2-Win64-Shipping", at: null }); assert.deepEqual(seen("explorer"), { name: "explorer", at: null });

  const hud = createHud({ dir, origin: pathToFileURL(path.join(__dirname, "..")).href, onDo() {}, front: false }), { panel, marks } = hud.get();
  for (const w of [panel, marks]) w.setOpacity(0);
  const GAME = "Remnant2-Win64-Shipping", shown = () => [panel.isVisible(), marks.isVisible()];
  for (const d of [...screen.getAllDisplays(), screen.getPrimaryDisplay()]) {
    const px = screen.dipToScreenRect(null, d.bounds), { at } = seen([GAME, px.x, px.y, px.width, px.height].join("|"));
    near(at, d.bounds, "pixels to Electron's measure"); hud.setFront(GAME, at); await wait(600);
    near(marks.getBounds(), d.bounds, `marks at ${d.scaleFactor * 100}%`); near(panel.getBounds(), { x: d.bounds.x + d.bounds.width - wide(d.bounds) - (36 * d.bounds.height) / 1080, y: d.bounds.y + Math.round(d.bounds.height * 0.345), width: wide(d.bounds) }, `panel at ${d.scaleFactor * 100}%`);
    console.log(`  ok    screen ${JSON.stringify(d.bounds)} at ${d.scaleFactor * 100}%`);
  }
  // a menu hides both; mouse mode wins; the game minimized keeps the last place; another program in front hides both
  assert.deepEqual(shown(), [true, true]); hud.menu(true); assert.deepEqual(shown(), [false, false]); hud.menu(false); assert.deepEqual(shown(), [true, true]);
  hud.menu(true, true); assert.deepEqual(shown(), [false, true]); hud.menu(false); // on its map screen the marks stay
  hud.model({ status: "loading" }); assert.deepEqual(shown(), [false, true]); hud.model({ status: "game", steps: [] }); assert.deepEqual(shown(), [true, true]); // a loading screen
  const was = marks.getBounds(); hud.setFront(GAME, null); near(marks.getBounds(), was, "minimized");
  // a place that no screen has any more goes back beside the game; one on a screen stays
  const p = hud.get().prefs, b = screen.getPrimaryDisplay().bounds, small = { x: b.x + 100, y: b.y + 50, width: 1000, height: 700 };
  p.x = 90000; p.y = 90000; hud.setFront(GAME, small); await wait(300); near(panel.getBounds(), { x: small.x + 1000 - 340 - 23, y: small.y + 242 }, "a lost panel");
  p.x = b.x + 40; p.y = b.y + 60; hud.setFront(GAME, { ...small, x: small.x + 20 }); await wait(300); near(panel.getBounds(), { x: p.x, y: p.y }, "a panel that was dragged");
  hud.setFront("explorer", null); assert.deepEqual(shown(), [false, false]);
  console.log("  ok    menus, minimized, a lost panel");

  // the reader's Front for real: on a window of ours instead of the one in front
  const win = new BrowserWindow({ show: false, focusable: false, skipTaskbar: true, width: 900, height: 600 }); win.setMenu(null); win.setOpacity(0); win.showInactive();
  const h = win.getNativeWindowHandle().readBigInt64LE(), own = path.basename(process.execPath, ".exe");
  const script = `Add-Type -Path '${path.join(__dirname, "../reader/RemnantMemory.cs")}'; [Front]::Start("${own}", ${h}); Start-Sleep 90`;
  const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], { windowsHide: true }), said = () => { try { return JSON.parse(out.trim().split(/\r?\n/).pop()).s; } catch { return ""; } };
  let out = "", err = ""; child.stdout.on("data", (d) => { out += d; }); child.stderr.on("data", (d) => { err += d; });
  try {
    for (const d of screen.getAllDisplays()) {
      win.setBounds({ x: d.bounds.x + 60, y: d.bounds.y + 40, width: 900, height: 600 }); win.setBounds({ x: d.bounds.x + 60, y: d.bounds.y + 40, width: 900, height: 600 });
      for (let i = 0; i < 40; i++) { await wait(500); try { near(seen(said()).at, win.getContentBounds(), ""); break; } catch { /* not yet */ } }
      const line = said(), { name, at } = seen(line); assert.equal(name, own); assert(at, "no rectangle: " + line + err); near(at, win.getContentBounds(), "the game's window at " + d.scaleFactor * 100 + "%");
      console.log(`  ok    Front says ${line}`);
    }
  } finally { child.kill(); }
}
app.on("window-all-closed", () => {});
app.whenReady().then(run).then(() => { console.log("OK: the windows"); app.exit(0); }, (e) => { console.error("FAIL " + e.stack); app.exit(1); });
