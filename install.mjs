// Puts the whole thing together on this computer. Run install.bat, or: node install.mjs [options]
//   --game "<...>\steamapps\common\Remnant2"   where the game is (found through Steam otherwise)
//   --with-ue4ss   also put UE4SS 3.0.1, from its official releases, in the game if it isn't there. Not needed: the reader works without it
//   --no-game      only the app: leave the game's folder alone, no map data
//   --check        say what's in place and what isn't; change nothing
// Safe to run again: progress.json and the map data stay.
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import crypto from "node:crypto"; import { spawnSync } from "node:child_process";
const root = import.meta.dirname, app = path.join(root, "app"), args = process.argv.slice(2), has = (a) => args.includes(a);
const VERSION = "1.6.2", APP_ZIP = `https://github.com/1upRed/remnant2-tracker/archive/refs/tags/v${VERSION}.zip`;
const UE4SS_ZIP = "https://github.com/UE4SS-RE/RE-UE4SS/releases/download/v3.0.1/UE4SS_v3.0.1.zip";
const say = (s) => console.log(s), stop = (s) => { console.error("\nERROR: " + s); process.exit(1); };
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex"), text = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");

function findGame() {
  const i = args.indexOf("--game"); if (i >= 0) return args[i + 1];
  const q = spawnSync("reg", ["query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"], { encoding: "utf8" }), m = /REG_SZ\s+(.+)/.exec(q.stdout || "");
  const steam = [m && m[1].trim(), "C:/Program Files (x86)/Steam"].filter(Boolean);
  for (const s of steam) {
    const f = path.join(s, "steamapps/libraryfolders.vdf"); if (!fs.existsSync(f)) continue;
    for (const x of fs.readFileSync(f, "utf8").matchAll(/"path"\s+"([^"]+)"/g)) { const g = path.join(x[1].replace(/\\\\/g, "\\"), "steamapps/common/Remnant2"); if (fs.existsSync(g)) return g; }
  }
  return null;
}
async function unzip(url, to) {
  say("  downloading " + url);
  const r = await fetch(url); if (!r.ok) stop(`${url} answered ${r.status}`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "runcompass-")), zip = path.join(tmp, "a.zip"); fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
  fs.mkdirSync(to, { recursive: true });
  const t = spawnSync(path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe"), ["-xf", zip, "-C", to], { encoding: "utf8" });
  fs.rmSync(tmp, { recursive: true }); if (t.status !== 0) stop("couldn't unpack " + url + ": " + (t.stderr || t.error));
}
/** Our lines into the author's file; refuses when the file isn't exactly the one they were made for. */
function patch(file, c) {
  const s = text(file); if (sha(s) === c.after) return;
  if (sha(s) !== c.before) stop(`${file} isn't the one from version ${VERSION}. Delete the app folder (keep app/progress.json) and run this again.`);
  const lines = s.split("\n"); for (const h of [...c.hunks].reverse()) lines.splice(h.line - 1, h.remove, ...h.add);
  const out = lines.join("\n"); if (sha(out) !== c.after) stop(`changing ${file} went wrong; nothing was written to it`);
  fs.writeFileSync(file, out);
}
const run = (cmd, cwd) => { const r = spawnSync(cmd, { cwd, stdio: "inherit", shell: true }); if (r.status !== 0) stop("failed: " + cmd); };

if (process.platform !== "win32") stop("this is for Windows: the memory reader and the overlay need it.");
if (+process.versions.node.split(".")[0] < 20 || !root) stop("Node.js 20.11 or newer is needed: https://nodejs.org (LTS)");
const game = has("--no-game") ? null : findGame(), bin = game && path.join(game, "Remnant2/Binaries/Win64"), paks = game && path.join(game, "Remnant2/Content/Paks");
if (!has("--no-game") && !(game && fs.existsSync(path.join(bin, "Remnant2-Win64-Shipping.exe")))) stop('Remnant 2 (Steam) not found. Say where: node install.mjs --game "D:\\...\\steamapps\\common\\Remnant2"');
const changes = JSON.parse(fs.readFileSync(path.join(root, "changes.json"), "utf8")), modsTxt = bin && path.join(bin, "Mods/mods.txt");
function state() {
  const ok = (b, s) => say(`  [${b ? "ok" : "MISSING"}] ${s}`);
  ok(Object.entries(changes).every(([f, c]) => fs.existsSync(path.join(app, f)) && sha(text(path.join(app, f))) === c.after), "the app, with our changes");
  ok(fs.existsSync(path.join(app, "node_modules/electron/dist/electron.exe")) && fs.existsSync(path.join(app, "node_modules/express")), "what the app runs on (Electron, Express)");
  if (!game) return;
  say("  game: " + game);
  ok(fs.existsSync(path.join(app, "public/gamedata/map.bin")), "map and enemy data, made from your game");
  if (!fs.existsSync(path.join(bin, "UE4SS.dll"))) { say("  [--] UE4SS isn't in the game: fine, it's optional"); return; }
  ok(fs.existsSync(path.join(bin, "Mods/RunCompassLive/Scripts/main.lua")) && fs.existsSync(modsTxt) && /^\s*RunCompassLive\s*:\s*1/m.test(fs.readFileSync(modsTxt, "utf8")), "the RunCompassLive mod in the game, switched on");
}
if (has("--check")) { state(); process.exit(0); }

say(`1/5 Run Compass ${VERSION}, from its author's repository`);
if (!fs.existsSync(path.join(app, "package.json"))) {
  const tmp = path.join(root, ".unpack"); fs.rmSync(tmp, { recursive: true, force: true }); await unzip(APP_ZIP, tmp);
  fs.cpSync(path.join(tmp, `remnant2-tracker-${VERSION}`), app, { recursive: true }); fs.rmSync(tmp, { recursive: true });
} else say("  already here");
say("2/5 Our files and changes");
for (const [f, c] of Object.entries(changes)) patch(path.join(app, f), c);
fs.cpSync(path.join(root, "files"), app, { recursive: true });
say("3/5 What it runs on (npm)");
run("npm install --no-save --no-audit --no-fund electron@45.6.1 ooz-wasm", app); run("node node_modules/electron/install.js", app);
if (game) {
  say("4/5 Map and enemy data, from your own game files");
  run(`node scripts/build-game-data.mjs "${paks}"`, app);
  say("5/5 The mod in the game (only with UE4SS)");
  if (!fs.existsSync(path.join(bin, "UE4SS.dll")) && has("--with-ue4ss")) {
    await unzip(UE4SS_ZIP, bin);
    const ini = path.join(bin, "UE4SS-settings.ini"), set = (s, k, v) => s.replace(new RegExp(`^${k}[ \\t]*=.*$`, "m"), `${k} = ${v}`);
    let s = fs.readFileSync(ini, "utf8"); for (const [k, v] of [["MajorVersion", 5], ["MinorVersion", 2], ["ConsoleEnabled", 0], ["GuiConsoleEnabled", 0], ["GuiConsoleVisible", 0]]) s = set(s, k, v);
    fs.writeFileSync(ini, s);
  }
  if (fs.existsSync(path.join(bin, "UE4SS.dll"))) {
    fs.cpSync(path.join(root, "files/mod/RunCompassLive"), path.join(bin, "Mods/RunCompassLive"), { recursive: true });
    const s = fs.existsSync(modsTxt) ? fs.readFileSync(modsTxt, "utf8") : "";
    if (!/^\s*RunCompassLive\s*:/m.test(s)) fs.writeFileSync(modsTxt, s.replace(/^\uFEFF?/, "$&RunCompassLive : 1\r\n")) /* after its byte order mark */;
  } else say("  no UE4SS in the game: skipped, it's optional. The game's folder stays as it is.");
}
say("\nIn place now:"); state(); say("\nStart it with start.bat.");
