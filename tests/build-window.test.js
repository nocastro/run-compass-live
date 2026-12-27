"use strict";
/* The Build tab, for real: node_modules\electron\dist\electron.exe tests\build-window.test.js
   Starts the program with --try's empty settings, unseen, and uses the tab as a person would: paste, change, remove, add. */
const assert = require("assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), { app, BrowserWindow, ipcMain } = require("electron");
const B = require("../src/build"), { words } = require("../ui/words"), L = words("en"), wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "rc-build-")));
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: 1240, height: 800, webPreferences: { preload: path.join(__dirname, "../src/preload.js"), contextIsolation: true, sandbox: true } }), errors = [], js = (s) => w.webContents.executeJavaScript(s, true);
  w.webContents.on("console-message", (e) => { if (e.level === "error") errors.push(e.message); });
  let build = null; const send = (read) => w.webContents.send("build", { lang: "en", live: false, read, status: B.status({ build, live: null, L }) });
  const I = require("../src/item"); ipcMain.handle("item", (e, id) => I.card(id, { L, live: null })); ipcMain.handle("items", () => I.list({ L, live: null }));
  ipcMain.on("build", (e, what, id, value) => { if (what === "read") { const b = B.clean({ ...B.parse(id, L), off: [] }); if (!b) return w.webContents.send("build", { failed: /^\s*https?:\/\/\S+\s*$/.test(id) ? "refused" : "empty" }); build = b; } else build = B.change(build, what, id, value, L); send(what === "read"); });
  await w.loadFile(path.join(__dirname, "../ui/home.html")); send(false); await wait(200);
  const paste = (plain, html) => js(`(() => { const d = new DataTransfer(); d.setData("text/plain", ${JSON.stringify(plain)}); ${html ? `d.setData("text/html", ${JSON.stringify(html)});` : ""} document.getElementById("text").dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); })()`).then(() => wait(250));
  const text = () => js("document.getElementById('build').textContent"), click = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).click()`).then(() => wait(250)), names = () => build.items.filter((x) => !build.off.includes(x.id)).map((x) => x.id);
  await click("#tab-build"); assert(await js("!document.getElementById('build').hidden && document.getElementById('guide').hidden"));
  await paste("https://example.com/builds/1"); assert.match(await text(), /didn't let the program read/); assert.equal(build, null);
  await paste("nothing here\nat all"); assert.match(await text(), /No item of the game/);
  await paste("Hunter\nVigor\n5\n<b>x</b>", '<p>Hunter</p><img alt="Pulse Rifle"><img alt="<img src=x onerror=console.error(1)>">'); // an item that's only a picture
  assert.deepEqual(names(), ["arch:Hunter", "trait:Vigor", "long:Pulse Rifle"]); assert.match(await text(), /Hunter.*Pulse Rifle.*Vigor/s);
  await click('#build .group [data-item="trait:Vigor"]'); assert.match(await js("document.getElementById('detail').textContent"), /Vigor.*Goal: 5/s); // its card, and its goal under it
  await click('[data-id="trait:Vigor"][data-v="6"]'); assert.equal(build.items[1].want, 6); assert.equal(await js("document.querySelector('[data-id=\"trait:Vigor\"][data-v=\"7\"]') !== null"), true);
  await click('#build .group [data-item="arch:Hunter"]'); await click('[data-do="remove"][data-id="arch:Hunter"]'); assert.deepEqual(names(), ["trait:Vigor", "long:Pulse Rifle"]); await click('[data-do="back"]'); assert.equal(names().length, 3);
  await js("document.getElementById('name').value = 'Nightfall'; document.getElementById('add').requestSubmit()"); await wait(250); assert(names().includes("long:Nightfall"));
  // another build, from the line that is always there: a paste is enough
  await js("(() => { const d = new DataTransfer(); d.setData('text/plain', 'https://example.com/builds/2'); document.getElementById('link').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); })()"); await wait(250); assert.match(await text(), /didn't let the program read/); await click('[data-do="cancel"]'); assert(names().includes("long:Nightfall"));
  // the game goes on while a new build is being written: it isn't taken away
  await click('[data-do="paste"]'); await js("document.getElementById('text').value = 'Gunsl'"); send(false); await wait(200); assert.equal(await js("document.getElementById('text').value"), "Gunsl"); await click('[data-do="cancel"]'); assert.match(await text(), /Pulse Rifle/);
  // everything there is: the search, the kinds, the card
  await click("#tab-items"); await js("(() => { const f = document.getElementById('find'); f.value = 'nightfall'; f.dispatchEvent(new Event('input', { bubbles: true })); })()"); await wait(200);
  assert.deepEqual(await js("[...document.querySelectorAll('#items .tile .nm')].map((x) => x.firstChild.textContent)"), ["Nightfall"]); await click('#items [data-item="long:Nightfall"]'); assert.match(await js("document.getElementById('detail').textContent"), /Nightfall.*Where to get it/s);
  await click('[data-kind="ring"]'); assert.match(await js("document.getElementById('items').textContent"), /Nothing found/);
  assert.deepEqual(errors, []); console.log("OK: the Build tab"); app.exit(0);
}).catch((e) => { console.error(e); app.exit(1); });
