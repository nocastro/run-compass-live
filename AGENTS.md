# For the AI working on this

A live guide on top of Remnant 2 (Windows, Steam). Answer the user in their language (probably Brazilian Portuguese).

## Install it

1. `node --version` must be 20.11 or newer. If Node is missing, ask the user to install the LTS version.
2. Run `node install.mjs`. Game not found: add `--game "<library>\steamapps\common\Remnant2"`.
3. `node install.mjs --check` must show no `[MISSING]`, `npm test` must pass, and `node_modules\electron\dist\electron.exe . --try` must say OK.
4. Start with `start.bat`. The user then starts the game in borderless window mode.

It works when the small window says it's following the game and the panel names the area. Don't report it as working in the game before that was seen.

## How it fits together

```
Remnant 2
   │  ReadProcessMemory, read only
reader/RemnantMemory.cs ← reader/live-reader.ps1 (started by src/main.js while the game runs)
   │  JSON lines on stdout              └→ %APPDATA%\Run Compass Live\live\RunCompassLive.json (the world), RunCompassText.json (the game's texts)
src/main.js ── once a second ──→ src/guide.js: the steps, from the world itself
   │
src/hud.js: the two windows on top of the game, keys, settings (overlay.json)
   ├→ ui/panel.*   the step now, options
   └→ ui/marks.*   arrow, marks; ui/map.js: map, radar, enemy card
ui/home.*       the program's own window: Guide, Build (src/build.js, src/gear.json; saved in build.json), Items, Ward 13, Options. Opens over the game with F5 (showHome in src/main.js); closed, it waits by the clock
src/item.js     what an item is, for the card (pure)       src/town.js   Ward 13's errands and the prism (pure)
src/screen.js   what to click in the game's own screens (pure)
src/page.js     reads a build's link in a hidden window    ui/pics.js    the pictures and the card, for every page
ui/nav-mesh.js  ways over the floors (pure)     ui/bestiary.js  enemies (pure)     ui/words.js  English and Portuguese
```

Lines from the reader (`t`):

| `t` | How often | Content |
|---|---|---|
| `nav` | up to ~90/s while something moves, 4/s at rest; from its own thread (`Stream`), so reading the world never holds the marks | `me`, `cam` (x, y, z, pitch, yaw, roll, fov), `mm` (minimap camera), `menu` (1 while one of the game's own screens is open, from its HUD's list: the overlay hides, except on the map screen, where `mm` is as wide as the screen, 2560x1440, and `ui/marks.js` draws the way with that same camera) |
| `mon` | 5/s | `c` class chain, `f` faction, `p` position, `hp` 0–1, `on` targets you, `w` weak spots left |
| `poi` | 1/s | `icons`, `links` (ways out, checkpoints), `acts` (things, chests; `lock` and `keys`, the items' classes, on what's locked; `main` where the game's own "!" is), `loot` (the items lying there), `weak`, `people` (Ward 13), `gliders` (where N'Erud's gliders wait), `air` (the currents that lift them: middle, radius, half the height) |
| `ui` | when it changes, with one of the game's screens open | `s` the screen, `at`: what it shows, each with its kind `k` (item, skill, world: an adventure's card, recipe, trait, choice, prism, option, tab), class `c`, `r` (x, y, width, height, in the screen's pixels), `in` (the list it scrolls in), `do` (what a click does there: the game's `EInventoryAction`, 0 equip, 1 buy, 2 sell, 3 upgrade); `tip`: the card the game has open over an item |
| `front` | when it changes | `s`: the program in front, and the game's window when it's that: `name\|x\|y\|width\|height` |
| `trail` | when it grows | `pts`: x, y, z, index of the previous point |
| `map` | when it changes | `pieces`: mesh, quaternion, position, scale |

Centimetres. The minimap's model is the world at 1:100, 10000 units lower. `me` is the middle of the body, 95 cm above the floor.

`data/` is made by `reader/game-data.mjs` from the user's own game, and `reader/pictures.js` (Electron, WebGL) unpacks the items' pictures from it into `data/pictures/`. It's game content: never commit it.

`src/gear.json` has, for each item, the number of its texts in the game's table (`e` what it does, `e2` at level 10, `q` its lore), never the text; `v` fills in the text's `{placeholders}` and `s` its numbers, both from the wiki. A sentence with a number nobody knows is left out.

Facts about the game come from its own files and from remnant2.wiki.gg, never from memory: `src/places.json` (side rooms and encounters, by quest class), `src/items.json` (each boss's rewards and the way to win that gives each, what every material makes and who makes it, and the game class of every item named), `src/bosses.json` (tactics, by enemy row), `BOSS` in `src/guide.js` and `ui/bestiary.js`. The wiki gives the class in an item's `filepath` and the row in a creature's `key`: join by those, not by a name that looks alike.

The game marks its main path with "!" (`IsObjective` on the doors) and keeps each quest's active objective with its text (`goals` in the world file's events): when the guide and the "!" disagree, the "!" wins.

`src/keys.json`: where each key and quest item is, by its class. The guide puts the item before what asks for it (a world boss, a locked door on the way) and says what a locked door you stand at needs. What you carried in a world is kept in `live\carried.json`, because some items are given away before the boss.

The way over the floors joins the stops of each lift (`Elevator*` marks). With no way found the arrow says `~` and "straight line". Ladders (`Ladder*` marks) aren't joined yet.

Gliders: `ui/nav-mesh.js` also flies, from a glider or a current to the next current or a floor (`G.fly`). The numbers come from one flight in the trail of a real game: 3 m down for every 10 m, 9 m over a current's top. Only floors are known, not walls, so short flights are preferred, passing under a floor costs more and the distance always has a `~`. On a glider (`areaFlying` in `ui/map.js`: you left the floor beside one) the mark says what to do now: glide to the current, ride it up, land. In the Agronomy Sector its way is the one two written guides give.

`have` in the world file is what the character owns (`{class: quantity}`); it hides rewards and finds you already have and lists in Ward 13 what your materials can become. Some wiki pages give the material's class for the mod it makes: the test refuses that. Portuguese texts use the game's own names (`RunCompassText.json`), also inside sentences.

`gear` in the world file is how far the character is: `lv` (level by class), `on` (equipped), `traits` (`[points, extra from the archetype]`, and `Archetype_X` with its level, the number the game shows; the skills unlocked are in `have`), `points` (left to spend: the game keeps the total ever earned, and each trait's `Level` is what it took of it; what the archetype gives is apart, and its own trait goes up by itself), `prisms` (`{class: {roll, xp, seg: [[row, level]]}}`: whether three choices are waiting, the experience not used yet, what's on it).

`src/town.js`: an errand is only said when it can be paid for now, from one purse, the build's first. The prism's levels cost 5000 + 300 for each one before (the wiki); a fusion wants both its bonuses at +5. With none of the build's among the three choices, `spare` says which to take and why: our judgement, not a fact.

`src/build.js` (pure) is the Build tab: `parse` finds every item name of `src/gear.json` in a pasted text (English or the game's language; one word only counts alone on its line or after a label), `status` compares it with `have` and `gear` and orders the next steps, `mark` puts the build's star on finds, rewards, crafts, steps and ways out. Where an item is in this world comes from the events the game rolled (`rolled`). `src/gear.json` has each item's class, kind and where it comes from in both languages, with the game's names between braces; some wiki pages give the material's class for what it makes: the test refuses that. Upgrade costs are from the wiki (Rigs, Dwell). `world` and `story` in `src/gear.json` are where an item can appear (worked out from the wiki's place of it and that place's page; no `story`: any of that world's); `roll` says with them which adventure to start. It's never a promise: each roll picks its places. In the World Stone's menu a world's card alone is the adventure you already have (`src/screen.js`): no star, what's still in it apart from what only a restart can bring. Being able to pay isn't a reason to spend: an upgrade or a drink is suggested only when it takes a quarter at most of what's left after the build's things for sale (`free`, `easy` in `src/build.js`; our judgement), and everything suggested says what it does (`gist`).

What you pick up for the build (`picked` in `src/build.js`: the item, or the material one is made from) is said for 12 seconds in violet at the bottom left, above the game's own list of what you picked up; what you own of it and don't wear stays on the panel (`build.wear`).

Everything of ours is violet (the user asked: the game's own white isn't noticed): the "!" in a disc is what to do. What's in the build has a golden star instead, everywhere (the user asked), and nothing else has one: with a build, what could be made but isn't in it isn't even mentioned. The game's own "!" is a white disc (someone to see), orange (main path) or gold (a new item). A skill to use gets a gold edge. The reader can't tell when the game shows its own disc on someone, so ours goes a row above. Don't mix them.

What the guide takes from the world: a dungeon is the area whose quest has its ID, and the quest's `ZoneID` is where its entrance is. One with a door on to somewhere else is part of the story. The exceptions, from the wiki, are the constants at the top of `src/guide.js`.

The game's screens: the reader starts at the open `UIActor`'s widget and goes down (`WidgetTree`, panel slots, the switcher's active page), and takes each one's place from its Slate widget (`W_SLATE`, `S_GEOMETRY`: not among the named properties, measured). What's scrolled out isn't drawn and keeps its old place, so `Place` works it out from its number in the list.

## Design rules

- It has to look like the game's own HUD, not like a program on top of it: its signs (`Pics.sign`, from the user's own game, except our violet "!" and the build's star), its typeface (Montserrat, in `ui/fonts/`), white text with a soft shadow, no boxes, borders or rounded cards.
- One thing at a time: one step, one mark: the violet disc with "!" and the errand beside it; off screen, the same disc at the edge with the game's chevron. Only the current target does that. Nothing is drawn on the floor (the user found it needless).
- The middle of the screen is the game. Other names in the world show only when you look at the mark.
- It shares the computer with the game: `ui/marks.js` draws only when something changed. No loop asks for every frame, and words with an edge are kept as pictures (`written`): both were measured, and cost the graphics side more than the drawing itself. Measure before adding anything that moves by itself.
- Everything that can be moved is moved by a plain drag in mouse mode, and one button puts it back.
- Every word needs its Portuguese in `ui/words.js`; the test checks it.
- Only reading: never add writing to the game's memory.

## When something fails

Read these in `%APPDATA%\Run Compass Live\live` instead of asking the user to describe it:

- `RunCompassReader-check.txt`: objects found, offsets read by name and which moved, area, map pieces, every enemy class met;
- `RunCompassReader.log`: errors of the reader and the guide;
- `RunCompassReader-sample.jsonl`: some of the lines sent, to play back into `ui/marks.html`.

When the game crashes: `node install.mjs --check` lists what's loaded inside it (UE4SS and its mods, left by version 1), Windows' and the game's own crash records, and graphics driver errors. `--no-ue4ss` switches UE4SS off.

After a game patch run `node install.mjs` again. The reader finds names and objects by their shape in memory and takes offsets by property name (`BY_NAME`); the numbers in `RemnantMemory.cs` are the fallback. A renamed property keeps the old number: find the new name in a UE4SS object dump.

## Tests

- `npm test`: floors, ways, enemy cards, guide, words, settings, builds, Ward 13, the prism, the cards, the game's screens.
- `electron.exe . --try`: every window loads.
- `electron.exe tests\build-window.test.js`: the program's window used as a person would: paste a build, change it, look up an item.
- `electron.exe tests\hud.test.js`: the windows follow the game's on every screen, and hide in its menus.
- With the game and the app closed: `powershell -ExecutionPolicy Bypass -File tests\live-reader.test.ps1 -Dump <UE4SS_ObjectDump.txt>` (about 4 minutes) runs the real reader against a stand-in process laid out from the dump. The dump is game data: never commit it.

## Not verified in a live game yet

- Everything the overlay draws, over the real game: map, radar, card; and whether F5, F6, F7 and F8 clash with a key the user bound; and whether F5's window gives the game its focus back when it closes.
- Flying by the arrow: seen only with the real area's floors, gliders and currents and made-up positions. Whether every glider listed is really there, and whether a wall is in the way, isn't known.
- Exploring a dungeon leads from checkpoint to checkpoint (`checkpoint` in `src/guide.js`). The game sets `active` on those you rested at (seen); the one you respawn at and those you came near count too. Past the last one, the steps are what the dungeon's own quest still has, by name and with how to get it from `src/gear.json` (`rewards`), and then the way out: never "look around". What lies in a dungeon (`loot`: every item actor in the area, with its place) is a step from the moment you come in, nearest first, before a checkpoint that's farther: its own quest's rewards, the other events' in that area, the Tome of Knowledge and an armor on its rack. `via` in `src/gear.json` is the checkpoint an item's only way in starts from: the step leads there first. Where no way is known (tracks to jump, a wall to break), the line goes to the reachable place nearest to it (`toward` in `ui/nav-mesh.js`) and from there straight; a jump somebody made joins both sides from then on. A one-way door still closed (`shut` in `acts`, from its own `Open`) stops the way; `HOPS` in `src/guide.js` has the jumps to an item that floors can't tell.
- A side dungeon you've been in and emptied leaves the list though its quest is still active (`spent` in `src/guide.js`): the game keeps it active while a reward you already own lies there (seen at the Logistics Bridge). Everything its quests placed must be taken or yours; dungeons with a boss, and those the story goes through, wait for the game. From outside an armor rack isn't seen, so it's named in `RACKS`; closed chests don't count.
- Terminals to use (`terminals` in `src/guide.js`): N'Erud's consoles have `CanBeUsed` (`use` in the reader's acts; seen both true and false in a real game). The mark over a light pillar's or a big door's is taken to go away once it's used, because `use` turns false: not seen yet. How many of the 3 pillars are lit isn't read.
- An enemy's health (`HealthNormalized`) goes from 1000 to 0, for everybody (seen live: 40 kinds at 1000, and the N'Erudian Reaper's going down as it was shot). Until 27/12/2026 the reader took it for 1 to 0 and dropped what was over 10: only those nearly dead were seen. `follow` in `ui/bestiary.js` makes it 1 to 0 for the rest of the program.
- Where to hit an enemy is said over the ones you shot, and the card on the left is about the last of them (`areaHits` in `ui/map.js`): shot means its health went down while you aimed at it. It stays until it dies. The user asked for the shot to be what turns it on: aiming alone made it jump about. Seen only with made-up enemies: whether the words sit well over tall ones isn't known, nor how a shield that takes the shot counts (no health lost, so no card).
- Doors: `Locked` was seen true on the Labyrinth's door in N'Erud and false on open ones; a door that asks for an item (`Key`) was seen locked at the Dormant N'Erudian Facility. An item further in than its door is known to be behind it when its text in `src/gear.json` names the key (`behind` in `src/guide.js`): the key comes first, where it lies. The jump to that glyph (`HOPS`) was worked out from the wiki's words and the real floors; where exactly the railing's gap is wasn't seen.
- `gear`: levels, equipped items, traits and points were read only from the stand-in process. To see in a real game: whether a weapon's `Level` is the +N on the screen, and whether a trait's `Level` already includes the archetype's points (`LevelMods`).
- What's in an area (`finds`): the names come from the quests; "picked up" relies on the loot's `Destroyed` flag and the quest's state.
- `ui`: seen live at Whispers' (the answer in the talk, what to buy, scrolling, the game's own card). Also the prism's choices and the adventures' cards. Not yet: selling, upgrading with Rigs, having things made, traits with points to spend, the prism's stone, equipping, the skills in the archetype screen.
- `menu`: `screens opened` in `RunCompassReader-check.txt` names every screen met; one you play on with belongs in `PLAYING` (`RemnantMemory.cs`).
- The five storylines and the adventures that weren't in the save used for testing: played only in worlds built from the game's files and the wiki.
- Some boss tactics that remnant2.wiki.gg doesn't cover come from the Fextralife wiki alone.
- Adventure mode, and what a co-op guest can see.
