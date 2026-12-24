# For the AI working on this

Run Compass Live adds a live memory reader, map, routes and enemy cards to Run Compass 1.6.2 (Remnant 2, Windows, Steam). Answer the user in their language (probably Brazilian Portuguese).

## Install it

1. `node --version` must be 20.11 or newer. If Node is missing, ask the user to install the LTS version.
2. The game must be closed: `tasklist /FI "IMAGENAME eq Remnant2*"`. If it's running, ask the user to close it; don't kill it.
3. Tell the user that UE4SS will be placed in the game's folder, then run `node install.mjs --with-ue4ss` here. An existing UE4SS is left as it is.
   - Game not found: add `--game "<library>\steamapps\common\Remnant2"`.
   - Access denied in the game's folder: the user must run the terminal as administrator.
4. `node install.mjs --check` must show only `[ok]`.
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
Remnant 2 ─ UE4SS.log (address of GUObjectArray)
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
2. If the live part fails, read `Saved Games\Remnant2\RunCompassReader.log`, then `UE4SS.log` (it must have `Found GUObjectArray: 0x…`).
3. Memory offsets are the constants in `scripts/RemnantMemory.cs`. Get new ones from a UE4SS object dump (`UE4SS_ObjectDump.txt`) by property name.

## Changing it

Edit in `app/`, test there, then run `node tools/make-changes.mjs <official v1.6.2 folder> app` and commit. `scripts\check.bat` in `app/` opens every page of the app; run `node tests/nav-mesh.test.js` for the routes.

- Reading only: never add writing to the game's memory.
- Never commit `app/`, saves, logs or `progress.json`.
- The app's licence forbids re-uploading it, changed or not. Keep the author's code and texts out of this repository.
- Run Compass 1.7.0 exists. These changes are for 1.6.2 and haven't been moved to it.

## Not verified in a live game yet

`map` and `mon`, and so the map, radar, enemy card and way over the floors. The offsets come from an object dump; `HL_SIZE` (0x80), `C_SCALE` (0x280) and what a co-op guest can see are inferred. Offline, the floors were checked against a recorded walk in the Labyrinth: 95.5% of its points were over them. UE4SS 3.0.1 from `--with-ue4ss` hasn't been tried with this either; the live parts were used with another 3.0.1 build.
