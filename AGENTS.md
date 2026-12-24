# For the AI working on this

Run Compass Live adds a live memory reader, map, routes and enemy cards to Run Compass 1.6.2 (Remnant 2, Windows, Steam). Answer the user in their language (probably Brazilian Portuguese).

## Install it

1. `node --version` must be 20.11 or newer. If Node is missing, ask the user to install the LTS version.
2. The game must be closed: `tasklist /FI "IMAGENAME eq Remnant2*"`. If it's running, ask the user to close it; don't kill it.
3. Run `node install.mjs` here. UE4SS isn't needed; if it's already in the game, the RunCompassLive mod is added to it. Only if the reader can't find the game's objects (see below), tell the user that UE4SS goes in the game's folder and run it with `--with-ue4ss`.
   - Game not found: add `--game "<library>\steamapps\common\Remnant2"`.
   - Access denied in the game's folder: the user must run the terminal as administrator.
4. `node install.mjs --check` must show no `[MISSING]`.
5. In `app/`: `node tests/nav-mesh.test.js` and `node scripts/validate.js` must pass.
6. Start with `start.bat`. The user then starts the game in borderless window mode.

It works when, in the game, `Saved Games\Remnant2\RunCompassLive.json` keeps being written and the overlay names the area. Don't report it as working in the game before that was seen.

## What's what

| Path | What |
|---|---|
| `install.mjs` | Downloads the app, applies our parts, builds the data, installs the mod |
| `files/` | Whole files that are ours, copied over `app/` |
| `changes.json` | Our lines in the author's files, with SHA-256 before and after |
| `tools/make-changes.mjs` | Makes `files/` and `changes.json` from a working copy |
| `app/` | The result. Not in git; read the code here |

## How data flows

```
Remnant 2
   │  ReadProcessMemory, read only
scripts/RemnantMemory.cs ← scripts/live-reader.ps1 (started by desktop/main.js while the game runs)
   │  JSON lines on stdout                    └→ Saved Games\Remnant2\RunCompassLive.json (steps, world)
desktop/main.js ── IPC "nav" ──→ public/markers.html
                                   ├ markers.js    marks, trail, minimap projection
                                   ├ area-map.js   map, radar, enemy card, way over the floors
                                   ├ nav-mesh.js   grid and search (pure, tested)
                                   └ bestiary.js   names, weak spots, tips
public/follow.js ── IPC "overlay-model" ──→ overlay.html and markers.html (steps, words, language)
```

`mod/RunCompassLive` (UE4SS, Lua) writes the same RunCompassLive.json from inside the game. While it does, the reader leaves that file to it.

Lines from the reader (`t`):

| `t` | How often | Content |
|---|---|---|
| `nav` | ~30/s | `me`, `cam` (x, y, z, pitch, yaw, roll, fov), `mm` (minimap camera) |
| `mon` | 5/s | `c` class chain, `f` faction, `p` position, `hp` 0–1, `on` targets you, `w` weak spots left |
| `poi` | 1/s | `icons`, `links` (exits), `acts` (things, chests), `weak` |
| `trail` | when it grows | `pts`: x, y, z, index of the previous point |
| `map` | when it changes | `pieces`: mesh, quaternion, position, scale |

Units are centimetres. The minimap's model is the world at 1:100, 10000 units lower. `me` is the middle of the body, 95 cm above the floor.

`public/gamedata/` is made by `scripts/build-game-data.mjs` from the user's own pak files. It's game content: never commit it.

## After a game patch

1. Run `node install.mjs` again: it rebuilds the map and enemy data.
2. If the live part fails, read these in `Saved Games\Remnant2`, instead of asking the user to describe it:
   - `RunCompassReader-check.txt`: objects found, offsets read by name and which moved, area, map pieces, and every enemy class met;
   - `RunCompassReader.log`: errors;
   - `RunCompassReader-sample.jsonl`: some of the lines sent, to play back into `markers.html`.
3. The reader finds the names and the list of objects by their shape in memory (`FindNames`, `FindObjects`; `Found GUObjectArray` in `UE4SS.log` is the fallback), and takes the offsets by property name from the game itself (`BY_NAME`). The numbers in `scripts/RemnantMemory.cs` are the fallback. A renamed property keeps the old number: find the new name in a UE4SS object dump (`UE4SS_ObjectDump.txt`).

## Changing it

Edit in `app/`, test there, then run `node tools/make-changes.mjs <official v1.6.2 folder> app` and commit. `scripts\check.bat` in `app/` opens every page of the app; run `node tests/nav-mesh.test.js` for the routes. After touching the reader, with the game and the app closed: `powershell -ExecutionPolicy Bypass -File tests\live-reader.test.ps1 -Dump <UE4SS_ObjectDump.txt>`. It runs the real reader against a stand-in process laid out from the dump (as today, started at the main menu, offsets moved, fallbacks). The dump is game data: never commit it.

- Reading only: never add writing to the game's memory.
- Never commit `app/`, saves, logs or `progress.json`.
- The app's licence forbids re-uploading it, changed or not. Keep the author's code and texts out of this repository.
- Run Compass 1.7.0 exists. These changes are for 1.6.2 and haven't been moved to it.

## Not verified in a live game yet

`map` and `mon`, and so the map, radar, enemy card and way over the floors; finding the objects without UE4SS; what a co-op guest can see (an enemy's target may not reach guests). All of it passed against the stand-in, whose classes, names and offsets are the real ones from an object dump, but whose scene is made up. `C_QUAT`, `C_POS` and `C_SCALE` have no name in the game: the first two were used live, the third follows from them (FTransform). The floors were checked against a recorded walk in the Labyrinth: 95.5% of its points were over them. UE4SS 3.0.1 from `--with-ue4ss` hasn't been tried in the game either; another 3.0.1 build was.
