// Gets everything ready on this computer: what the app runs on, and the map and enemy data made from your own game files.
//   node install.mjs [--game "<...>\steamapps\common\Remnant2"] [--check]
// Safe to run again, and worth it after a game patch. Nothing is put in the game's folder.
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const root = import.meta.dirname, args = process.argv.slice(2);
const stop = (s) => { console.error("\nERROR: " + s); process.exit(1); };
const run = (cmd) => { const r = spawnSync(cmd, { cwd: root, stdio: "inherit", shell: true }); if (r.status !== 0) stop("failed: " + cmd); };
function findGame() {
  const i = args.indexOf("--game"); if (i >= 0) return args[i + 1];
  const q = spawnSync("reg", ["query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"], { encoding: "utf8" }), m = /REG_SZ\s+(.+)/.exec(q.stdout || "");
  for (const s of [m && m[1].trim(), "C:/Program Files (x86)/Steam"].filter(Boolean)) {
    const f = path.join(s, "steamapps/libraryfolders.vdf"); if (!fs.existsSync(f)) continue;
    for (const x of fs.readFileSync(f, "utf8").matchAll(/"path"\s+"([^"]+)"/g)) { const g = path.join(x[1].replace(/\\\\/g, "\\"), "steamapps/common/Remnant2"); if (fs.existsSync(g)) return g; }
  }
  return null;
}
if (process.platform !== "win32") stop("this is for Windows.");
if (!root || +process.versions.node.split(".")[0] < 20) stop("Node.js 20.11 or newer is needed: https://nodejs.org (LTS)");
const game = findGame(), paks = game && path.join(game, "Remnant2/Content/Paks");
const electron = path.join(root, "node_modules/electron/dist/electron.exe"), data = ["map.json", "map.bin", "enemies.json"].map((f) => path.join(root, "data", f));
function state() { let all = true; for (const [ok, s] of [[fs.existsSync(electron), "what the app runs on"], [data.every((f) => fs.existsSync(f)), "map and enemy data, made from your game"]]) { console.log(`  [${ok ? "ok" : "MISSING"}] ${s}`); all = all && ok; } return all; }
if (args.includes("--check")) process.exit(state() ? 0 : 1);
if (!paks || !fs.existsSync(paks)) stop('Remnant 2 (Steam) not found. Say where: node install.mjs --game "D:\\...\\steamapps\\common\\Remnant2"');
console.log("1/2 What the app runs on"); run("npm ci --no-audit --no-fund"); if (!fs.existsSync(electron)) run("node node_modules/electron/install.js");
console.log("2/2 Map and enemy data, from your own game files"); run(`node reader/game-data.mjs "${paks}"`);
console.log("\nIn place now:"); if (!state()) process.exit(1); console.log("\nStart it with start.bat.");
