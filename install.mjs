// Gets everything ready on this computer: what the app runs on, and the map and enemy data made from your own game files.
//   node install.mjs [--game "<...>\steamapps\common\Remnant2"] [--check] [--no-ue4ss]
//   --check      what's in place, and what could be behind the game crashing here; changes nothing
//   --no-ue4ss   switches UE4SS off in the game (dwmapi.dll becomes dwmapi.dll.off; rename it back to have it again)
// Safe to run again, and worth it after a game patch. Nothing is put in the game's folder. Version 1 did put a mod there, for
// UE4SS, which runs inside the game: it isn't used any more, so it's switched off here.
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
const bin = game && path.join(game, "Remnant2/Binaries/Win64"), modsTxt = bin && path.join(bin, "Mods/mods.txt"), OURS = /^([ \t\uFEFF]*RunCompassLive[ \t]*:[ \t]*)1/m;
const mods = () => (modsTxt && fs.existsSync(modsTxt) ? fs.readFileSync(modsTxt, "utf8") : ""), ue4ss = () => !!bin && ["UE4SS.dll", "dwmapi.dll"].every((f) => fs.existsSync(path.join(bin, f)));
function oldModOff() { const s = mods(); if (!OURS.test(s)) return; try { fs.writeFileSync(modsTxt, s.replace(OURS, "$10")); console.log("The mod of version 1 is now switched off in the game."); } catch (e) { stop("close the game and run this again (" + e.code + ")"); } }
/** What could be behind the game crashing: what's loaded inside it, and what Windows and the game wrote down about it. Only shown here, sent nowhere. */
function crashes() {
  console.log("\nInside the game:"); const on = [...mods().matchAll(/^[ \t\uFEFF]*(\w+)[ \t]*:[ \t]*1/gm)].map((m) => m[1]);
  console.log(ue4ss() ? `  UE4SS is on, with: ${on.join(", ") || "no mods"}\n  Run Compass Live doesn't need it. Off: node install.mjs --no-ue4ss` : "  no UE4SS");
  const ps = String.raw`$ErrorActionPreference = "SilentlyContinue"; [Console]::OutputEncoding = [Text.Encoding]::UTF8; $from = (Get-Date).AddDays(-30)
"Computer:"; $o = Get-CimInstance Win32_OperatingSystem; "  memory $([int]($o.TotalVisibleMemorySize / 1MB)) GB, with the page file $([int]($o.TotalVirtualMemorySize / 1MB)) GB"
Get-CimInstance Win32_VideoController | % { "  $($_.Name), driver $($_.DriverVersion)" }
"The game's crashes in 30 days, by Windows:"
$e = @(Get-WinEvent -FilterHashtable @{LogName = "Application"; ProviderName = "Application Error"; Id = 1000; StartTime = $from} | ? { $_.Properties[0].Value -like "Remnant2*" -and $_.Properties[10].Value -like "*\Remnant2\Binaries\*" })
if ($e) { $e | select -First 15 | % { "  $($_.TimeCreated.ToString("s"))  in $($_.Properties[3].Value)  code $($_.Properties[6].Value)  at $($_.Properties[7].Value)" } } else { "  none" }
"By the game:"; $c = @(Get-ChildItem "$env:LOCALAPPDATA\Remnant2\Saved\Crashes" -Directory | ? LastWriteTime -ge $from | sort LastWriteTime -Descending | select -First 8)
if ($c) { $c | % { $x = [xml](Get-Content (Join-Path $_.FullName "CrashContext.runtime-xml") -Raw -Encoding UTF8); $r = $x.FGenericCrashContext.RuntimeProperties; $m = ("" + $r.ErrorMessage).Replace($env:USERNAME, "..."); "  $($_.LastWriteTime.ToString("s"))  $($r.CrashType)  $($m.Substring(0, [Math]::Min(200, $m.Length)))"; ("" + $r.CallStack).Replace($env:USERNAME, "...") -split "
" | ? { $_.Trim() } | select -First 4 | % { "      " + $_.Trim() } } } else { "  none" }
"Graphics driver or memory trouble, by Windows:"; $g = @(Get-WinEvent -FilterHashtable @{LogName = "System"; StartTime = $from; ProviderName = "nvlddmkm", "Display", "Microsoft-Windows-Resource-Exhaustion-Detector"} | ? Level -le 3)
if ($g) { $g | group ProviderName, Id | % { "  $($_.Name): $($_.Count) times, last $(($_.Group | select -First 1).TimeCreated.ToString("s"))" } } else { "  none" }`;
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(ps, "utf16le").toString("base64")], { encoding: "utf8", timeout: 60000 }); console.log((r.stdout || "").trimEnd() || "  Windows didn't answer");
}
const electron = path.join(root, "node_modules/electron/dist/electron.exe"), data = ["map.json", "map.bin", "enemies.json"].map((f) => path.join(root, "data", f));
const pictures = path.join(root, "data/pictures"), drawn = () => fs.existsSync(pictures) && fs.readdirSync(pictures).length > 500 && fs.existsSync(path.join(pictures, "t_ui_core_hud_icon_attention.webp"));
function state() { let all = true; for (const [ok, s] of [[fs.existsSync(electron), "what the app runs on"], [data.every((f) => fs.existsSync(f)), "map and enemy data, made from your game"], [drawn(), "the items' pictures, made from your game"]]) { console.log(`  [${ok ? "ok" : "MISSING"}] ${s}`); all = all && ok; } return all; }
if (args.includes("--check")) { const ok = state(); crashes(); process.exit(ok ? 0 : 1); }
if (args.includes("--no-ue4ss")) {
  if (!bin || !fs.existsSync(bin)) stop('Remnant 2 (Steam) not found. Say where with --game "..."');
  oldModOff(); if (!ue4ss()) { console.log("UE4SS isn't on in the game."); process.exit(0); }
  try { fs.renameSync(path.join(bin, "dwmapi.dll"), path.join(bin, "dwmapi.dll.off")); } catch (e) { stop("close the game and run this again (" + e.code + ")"); }
  console.log("UE4SS is off in the game."); process.exit(0);
}
if (!paks || !fs.existsSync(paks)) stop('Remnant 2 (Steam) not found. Say where: node install.mjs --game "D:\\...\\steamapps\\common\\Remnant2"');
oldModOff(); if (ue4ss()) console.log("UE4SS is still on in the game, and isn't needed: node install.mjs --no-ue4ss switches it off.");
console.log("1/3 What the app runs on"); run("npm ci --no-audit --no-fund"); if (!fs.existsSync(electron)) run("node node_modules/electron/install.js");
console.log("2/3 Map, enemies and pictures, from your own game files"); run(`node reader/game-data.mjs "${paks}"`);
console.log("3/3 Unpacking the pictures"); if (spawnSync(electron, [path.join(root, "reader/pictures.js")], { cwd: root, stdio: "inherit" }).status !== 0) console.log("The pictures couldn't be unpacked: the guide works without them, with plain signs in their place."); // e.g. a graphics driver without BC7
console.log("\nIn place now:"); state(); if (!fs.existsSync(electron) || !data.every((f) => fs.existsSync(f))) process.exit(1); console.log("\nStart it with start.bat.");
