// The guide, the words and the settings, on a small made-up world laid out like the game's. node tests/guide.test.js
const assert = require("assert"), G = require("../src/guide"), W = require("../ui/words"), Module = require("module");
const load = Module._load; Module._load = (n, ...a) => (n === "electron" ? {} : load(n, ...a)); const { clean, OPTIONS, KEYS } = require("../src/hud"); Module._load = load;

const link = (id, to, cat = "Fae") => ({ Type: "EZoneLinkType::Link", NameID: id, DestinationZone: to, Category: cat, Label: "" });
const zone = (ID, QuestID, NameID, Label, ZoneLinks) => ({ ID, QuestID, NameID, Label, LocalLabel: Label, ZoneLinks });
const ev = (cls, ID, ZoneID, done, components = {}) => ({ cls: cls + "_C", props: { ID, ...(ZoneID ? { ZoneID } : {}), QuestState: "EQuestState::" + (done ? "Complete" : "Active") }, components });
const world = (here, o = {}) => ({
  here, been: o.been || [1], meta: { props: { Seed: 1 }, components: { RemnantPlayerInventory: { Items: (o.carry || []).map((ItemBP) => ({ ItemBP })) } } },
  zones: [zone(1, 100, "City", "City", [link("toCrypt", "Crypt"), link("toArena", "Arena"), link("toLab", "103_Zone_Labyrinth"), link("toFar", "Suburb")]), zone(2, 119, "Crypt", "Crypt", [link("cryptOut", "City")]), zone(3, 122, "Arena", "Arena", [link("arenaOut", "City")]),
    zone(4, 100, "Suburb", "Suburb", [link("back", "City"), link("toCave", "Cave")]), zone(5, 130, "Cave", "Cave", [link("caveOut", "Suburb")]), zone(9, 103, "103_Zone_Labyrinth", "The Labyrinth", [link("labOut", "City", "Labyrinth"), link("toSand", "Sand", "Labyrinth")]), zone(10, 101, "Sand", "Sand", [link("sandOut", "103_Zone_Labyrinth", "Nerud")])],
  events: [ev("Quest_Story_OneTrueKing", 100, 0, o.story), ev("Quest_Story_Labyrinth", 103), ev("Quest_Story_TheCore", 101), ev("Quest_Miniboss_Witch", 119, 1, o.witch), ev("Quest_Boss_OneTrueKing", 122, 1, o.king), ev("Quest_SideD_Ravenous", 130, 4),
    ev("Quest_Event_Ring_StoneOfBalance", 140, 1, false, { Loot: { Spawns: [{ Destroyed: !!o.taken }] } }), ev("Quest_Event_TraitBook_Fae", 141, 1), ev("Quest_Global_X", 99)],
});
const pt = { [W.hash("Stone of Balance")]: "Pedra do Equilíbrio" }, en = W.words("en", null);
const run = (here, o = {}, x = {}) => G.model({ live: world(here, o), poi: x.poi || null, me: [0, 0, 0], L: x.L || en, enemies: null, skipped: x.skipped, pinned: x.pinned });
const ids = (m) => m.steps.map((s) => s.id);

// what's here, the next part, the world's boss, what's elsewhere, then the next world
let m = run(1);
assert.deepEqual(ids(m), ["d:119", "z:4", "d:122", "d:130", "s:103"]);
assert.equal(m.steps[0].text, "Go to Crypt"); assert.equal(m.world, "Losomn"); assert.equal(m.place, "City");
assert(m.steps[3].sub.includes("Through Suburb"));
// finished things go away; so do skipped ones, and they're counted; a picked one comes first
assert.deepEqual(ids(run(1, { witch: 1, been: [1, 4] })), ["d:122", "d:130", "s:103"]);
m = run(1, {}, { skipped: ["d:119"], pinned: "d:122" }); assert.equal(m.steps[0].id, "d:122"); assert.equal(m.skipped, 1); assert(!ids(m).includes("d:119"));
// inside a dungeon: its boss; once it's beaten, the way out
m = run(2); assert.equal(m.steps[0].text, "Defeat The Sunken Witch"); assert.equal(m.boss.row, "Sunken_Witch_MiniBoss"); assert.equal(m.world, "Losomn");
m = run(2, { witch: 1 }); assert.equal(m.steps[0].kind, "back"); assert.equal(m.steps[0].text, "Back to City");
// the arrow: at the nearest way that leads there
const poi = { zone: 1, acts: [{ c: "Chest", open: false, p: [1, 1, 1] }, { c: "Chest", open: true, p: [2, 2, 2] }], icons: [], weak: [], links: [{ name: "toArena", p: [9, 0, 0] }, { name: "toCrypt", p: [500, 0, 0] }] };
m = run(1, {}, { poi }); assert.deepEqual(m.nav.at, [500, 0, 0]); assert.equal(m.chests, 1);
assert.equal(run(1, {}, { poi: { ...poi, zone: 7 } }).nav.at, null); // marks of the area you just left
// the Labyrinth: what's behind you is known by a checkpoint or by what you carry
assert.equal(run(9).steps[0].id, "r:103:0"); assert.equal(run(9, { carry: ["Quest_Item_MasterPortalKey_C"] }).steps[0].id, "r:103:3"); assert.equal(run(9, { carry: ["Quest_Item_LabyrinthZoneDoorKey_C"] }).steps[0].id, "s:101");
assert.equal(run(9, { carry: ["Quest_Item_LabyrinthZoneDoorKey_C"], story: 1 }).steps[0].text, "Go to N'Erud");
// a finished story sends you on, with what's left after it
assert.deepEqual(ids(run(1, { story: 1, king: 1 })), ["s:103", "d:119", "d:130"]);
// what's in the area, by the game's own names, until it's picked up
assert.deepEqual(run(1).finds.map((f) => f.name), ["Stone Of Balance".replace("Of", "of"), "Tome of Knowledge"]);
assert.equal(run(1, {}, { L: W.words("pt", pt) }).finds[0].name, "Pedra do Equilíbrio"); assert.deepEqual(run(1, { taken: 1 }).finds.map((f) => f.kind), ["book"]);
assert.equal(run("town").status, "town"); assert.equal(run(77).status, "loading"); assert.equal(G.model({ live: null, L: en, status: "closed" }).status, "closed");
for (const h of [1, 2, 3, 4, 5, 9, 10]) { const s = ids(run(h)); assert(s.length); assert.equal(new Set(s).size, s.length); }

// a dungeon with a door on the far side: once done you go on through it, never back and forth; its far door is locked until then
const twoDoors = (here, done, been) => ({ here, been, meta: {}, zones: [zone(1, 101, "One", "One", [link("inA", "Dun"), link("toBoss", "Keep"), link("farB", "Dun2")]), zone(2, 101, "Two", "Two", [link("backA", "Dun"), link("inB", "Dun2")]),
  zone(3, 167, "Dun", "Dun", [link("167_Zone_Child", "One"), link("Two_Parent", "Two")]), zone(4, 181, "Dun2", "Dun2", [link("181_Zone_Child", "Two"), link("Miniboss2", "One")]), zone(5, 168, "Keep", "Keep", [link("168_Zone_Child", "One")])],
  events: [ev("Quest_Story_TheCore", 101), ev("Quest_Miniboss_Hatchery_V2", 167, 1, done.includes(167)), ev("Quest_Miniboss_Harvester", 181, 2, done.includes(181)), ev("Quest_Boss_NerudGuardian", 168, 1)] });
const at = (here, done, been) => { const live = twoDoors(here, done, been), z = live.zones.find((x) => x.ID === here); const m = G.model({ live, poi: { zone: here, links: z.ZoneLinks.map((l, i) => ({ name: l.NameID, p: [i, 0, 0] })) }, me: [0, 0, 0], L: en }); return [m.steps[0].text, m.nav.at && z.ZoneLinks[m.nav.at[0]].NameID]; };
assert.deepEqual(at(1, [], [1]), ["Go to Dun", "inA"]); assert.deepEqual(at(3, [167], [1, 3]), ["Go to Two", "Two_Parent"]); assert.deepEqual(at(4, [], [1, 2, 4]), ["Defeat N'Erudian Reaper", null]);
assert.deepEqual(at(1, [167], [1, 2, 3]), ["Go to Dun2", "inA"]); assert.deepEqual(at(4, [167, 181], [1, 2, 3, 4]), ["Go to Keep", "Miniboss2"]);
// a world's boss whose quest hangs from no area (Tal'Ratha): its area is the story's first and last; you go out, then back to it
const tal = (here, done, been, had = [], all) => { const r = G.model({ live: { here, been, meta: {}, zones: [zone(1, 101, "Vault", "Vault", [link("ToWorldBoss", "Prison"), link("toRift", "Rift")]), zone(2, 101, "Rift", "Rift", [link("toStart", "Prison"), link("Dun_Parent", "Dun"), link("toVault", "Vault")]),
  zone(3, 167, "Dun", "Dun", [link("167_Zone_Child", "Rift")]), zone(5, 168, "Prison", "Prison", [link("toOverworld", "Rift"), link("Boss_ToOverworld", "Vault")])],
  events: [ev("Quest_Story_TalRatha", 101), ev("Quest_Miniboss_Hatchery_V2_OneShot", 167, 2, done), ev("Quest_Boss_TalRatha", 168)] }, L: en, had }); return all ? r : r.steps[0]; };
assert.equal(tal(5, false, [5]).text, "Go to Rift"); assert.equal(tal(2, false, [2, 5]).text, "Go to Dun"); assert.equal(tal(3, false, [2, 3, 5]).text, "Defeat Primogenitor"); assert.equal(tal(2, true, [2, 3, 5]).text, "Go to Vault");
// the boss asks for an item: that comes first, with where it is; once carried (or given away since) it's the boss
const last = tal(1, true, [1, 2, 3, 5]); assert.equal(last.text, "Get the Soul Spark Cylinder"); assert(last.sub.startsWith("The Eon Vault: in the intact vault")); assert.equal(tal(5, true, [1, 2, 3, 5]).text, "Get the Soul Spark Cylinder");
assert.equal(tal(1, true, [1, 2, 3, 5], ["Quest_Item_DryzrEmbro_C"]).text, "Go to Prison"); assert.equal(tal(5, true, [1, 2, 3, 5], ["Quest_Item_DryzrEmbro_C"]).text, "Defeat Tal Ratha");
// the prison's far side opens from the vault: until you've been there, the way isn't through it
const far = tal(2, false, [2, 5], [], true).steps.find((s) => s.id === "z:1"); assert(!far.sub.includes("Through Prison"), far.sub);
// a locked door: said when you stand at it, and its key comes before the way through it
const lock = (o, carry = [], me = [500, 0, 0]) => G.model({ live: world(1, { carry }), me, L: en, poi: { zone: 1, icons: [], links: [{ name: "toCrypt", label: "Crypt", dest: "Crypt", p: [500, 0, 0] }, { name: "toLab", label: "The Labyrinth", dest: "103_Zone_Labyrinth", p: [9000, 0, 0] }], acts: [{ c: "Interactive_ZoneDoor_Generic", p: [500, 0, 0], ...o }, { c: "Interactive_ZoneDoor_Labyrinth", p: [9000, 0, 0], lock: true, keys: [] }] } });
m = lock({ lock: true, keys: ["Quest_Item_TarnishedKey_C"] }); assert.deepEqual(ids(m).slice(0, 2), ["i:Quest_Item_TarnishedKey", "d:119"]); assert.equal(m.door.keys[0].name, "Tarnished Key"); assert(!m.door.keys[0].have && m.door.keys[0].how && m.door.to === "Crypt");
m = lock({ lock: true, keys: ["Quest_Item_TarnishedKey_C"] }, ["Quest_Item_TarnishedKey_C"]); assert.equal(m.steps[0].id, "d:119"); assert(m.door.keys[0].have);
// what lies further in, behind a locked door: its key first, where it lies, with the jumps on the way; the key in hand, the item
{ const poi = { zone: 49, icons: [], links: [], loot: [{ c: "Amulet_ToxicReleaseValve", p: [-5160, -1369, 295] }, { c: "Quest_Item_Extermination_Keycard", p: [8260, -4590, 1540] }], acts: [{ c: "Interactive_Nerud_Small_KeyDoor", lock: true, keys: ["Quest_Item_Extermination_Keycard_C"], p: [-5400, -400, 200] }] };
  const live = (carry) => ({ here: 49, been: [45, 49], have: {}, zones: [{ ID: 45, NameID: "98_Zone2_Inner", QuestID: 98, Label: "Withered Necropolis", ZoneLinks: [] }, { ID: 49, NameID: "109_Zone", QuestID: 109, Label: "Dormant N'Erudian Facility", ZoneLinks: [{ NameID: "out", Type: "EZoneLinkType::Link", DestinationZone: "98_Zone2_Inner" }] }], meta: { props: {}, components: { RemnantPlayerInventory: { Items: carry.map((c) => ({ ItemBP: c })) } } },
    events: [{ cls: "Quest_SideD_Extermination_C", props: { ID: 109, ZoneID: 45, QuestState: "EQuestState::Complete" }, components: { Reward: { Spawns: [{ Destroyed: false, SpawnEntry: { Type: "ESpawnType::Item", ActorBP: "/x/Amulet_ToxicReleaseValve_C" } }] } } }] });
  const see = (carry) => G.model({ live: live(carry), me: [-4695, 0, 200], L: en, poi }), a = see([]), b = see(["Quest_Item_Extermination_Keycard_C"]);
  assert.deepEqual(ids(a).slice(0, 2), ["i:Quest_Item_Extermination_Keycard", "e:Amulet_ToxicReleaseValve"]); assert.deepEqual(a.nav.at || a.nav.p, [8260, -4590, 1540]); assert.equal(a.hops.length, 2); assert.equal(ids(b)[0], "e:Amulet_ToxicReleaseValve"); }
m = lock({ lock: true, keys: [] }); assert(m.steps[0].sub.includes("locked for now")); m = lock({}); assert.equal(m.door, null); assert(!m.steps[0].sub.includes("locked"));
m = lock({}, [], [9000, 0, 0]); assert(m.door.why.includes("World Stone")); assert.equal(m.door.to, "The Labyrinth"); assert.equal(m.exits.toCrypt, "Crypt"); assert.equal(lock({}, [], [9000, 0, 900]).door, null);
// the game's "!": its step is the main one; where the guide has none, the game's wins. And the story's own words
const bang = (name, dest) => { const live = world(1); live.events[0].goals = [["Docks", "Look around."]]; return G.model({ live, me: [0, 0, 0], L: en, poi: { zone: 1, icons: [], links: [{ name, dest, p: [700, 0, 0] }], acts: [{ c: "Interactive_ZoneDoor_Generic", p: [700, 0, 0], main: true }] } }); };
m = bang("toCrypt", "Crypt"); assert(m.steps[0].id === "d:119" && m.steps[0].main && m.steps.filter((s) => s.main).length === 1); assert.deepEqual(m.goal, { name: "Docks", text: "Look around." }); assert.equal(run(1).goal, null);
m = bang("other", "Suburb"); assert.equal(m.steps[0].text, "Go to Suburb"); assert(m.steps[0].main); assert.deepEqual(m.nav.at, [700, 0, 0]); assert.equal(new Set(ids(m)).size, m.steps.length);
const KEYS_ = require("../src/keys.json"); for (const [k, x] of Object.entries(KEYS_)) assert(/^Quest_Item_/.test(k) && x.name && x.how.length === 2 && !x.how[0] === !x.how[1], k);
// what you own: rewards you don't have yet, what town can make, and what's left in the area
const I = require("../src/items.json"), wolf = (have) => G.prize("Pan_Root_Wolf", en, have, "Ravager");
assert.equal(wolf(null).get.length, 4); assert(wolf(null).choice); assert(!wolf({ Weapon_Merciless: 1 }).get.some((g) => g.name.includes("Merciless")));
assert.equal(wolf({ [I.classes["Red Doe Staff"]]: 1 }).get.find((g) => /Rebellion/.test(g.name)).name, "Rebellion Spear"); // half of it
assert.equal(G.prize("Pan_Root_Wraith_Champion", en, { Mod_RottedArrow: 1 }, ""), null); assert.equal(G.prize("Nothing", en, null, ""), null);
const town = (have) => G.crafts(en, have).map((c) => [c.name, c.who, c.lack]);
assert.deepEqual(town({ Material_TormentorsPommel: 1, Material_HexWreath: 1, Material_LumeniteCrystal: 6 }), [["Creeping Mist", "McCabe", 0], ["Wrathbringer", "McCabe", 1]]);
assert.deepEqual(town({ Material_TormentorsPommel: 1, Weapon_Wrathbringer: 1 }), []); assert.deepEqual(town(null), []); assert.deepEqual(town({}), []);
for (const [, b] of Object.entries(I.bosses)) for (const [names, h, pt] of b.get) { for (const n of names) assert(I.classes[n], n); assert(!b.or || (h && pt), names[0]); }
for (const [mat, , r, who] of I.crafts) assert(/^Material_/.test(mat) && I.classes[r] && !/^Material_/.test(I.classes[r]) && who, r); // some wiki pages give the material's class for what it makes
// side rooms say what they give
const P = require("../src/places.json"); for (const [k, x] of Object.entries(P)) assert(/^(Quest_Injectable|(Quest_)?OverworldPOI)_/.test(k) && x.items.length && x.how.length === 2 && x.how.every(Boolean), k);

// through a dungeon: checkpoint by checkpoint, by their names, never back to one before
{ const c = (n, x, active = false, type = 1) => ({ name: n, type, active, p: [x, 0, 0] }), all = [c("1_Start_Waypoint", 0, true, 2), c("1_Checkpoint_Final", 100), c("1_Checkpoint_Start", 900), c("1_Checkpoint_Mid", 500)], next = (l, passed = []) => (G.checkpoint(l, passed, [0, 0, 0]) || {}).name;
  assert.equal(next(all), "1_Checkpoint_Start"); assert.equal(next(all, ["1_Checkpoint_Start"]), "1_Checkpoint_Mid"); assert.equal(next(all, ["1_Checkpoint_Mid"]), "1_Checkpoint_Final"); assert.equal(next(all, ["1_Checkpoint_Final"]), undefined);
  assert.equal(next([c("2_Checkpoint", 800), c("2_Checkpoint1", 300)]), "2_Checkpoint1"); assert.equal(next([c("2_Checkpoint", 800), c("2_Checkpoint1", 300, true)]), "2_Checkpoint"); }

// what a dungeon still has: by name, the end reward first, not what was taken or is owned
{ const it = (c, gone = false) => ({ Spawns: [{ Destroyed: gone, SpawnEntry: { Type: "ESpawnType::Item", ActorBP: "/Game/x/" + c } }] }), q = { components: { ExpReward1: it("Ring_SiphonFilter"), ExpReward2: it("Amulet_BrazenAlloy", true), Door: { Spawns: [{ SpawnEntry: { Type: "ESpawnType::Actor" } }] }, EndReward: it("Ring_BurdenOfTheExcavator") } }, rack = [{ c: "Interactive_DLC3_ArmorRack_NerudWarriorArmor", p: [1, 2, 3] }];
  const here = { acts: rack, loot: [{ c: "Ring_SiphonFilter", p: [4, 5, 6] }] }, r = G.rewards([q], here, en, {}); assert.deepEqual(r.map((x) => x.cls), ["Ring_BurdenOfTheExcavator", "Ring_SiphonFilter", "Armor_Body_NerudWarrior"]); assert.deepEqual(r.map((x) => x.at), [null, [4, 5, 6], [1, 2, 3]]); assert(r.every((x) => x.how && !/[{}]/.test(x.how)));
  const cp = { ...here, links: [{ name: "113_Quest_Checkpoint_Final", p: [7, 8, 9] }] }, siphon = (rested) => G.rewards([q], cp, en, {}, rested)[1].at; assert.deepEqual([siphon(""), siphon("113_Quest_Checkpoint_Final")], [[7, 8, 9], [4, 5, 6]]);
  assert.deepEqual(G.rewards([q], here, en, { Ring_SiphonFilter: 1, Armor_Body_NerudWarrior: 1 }).map((x) => x.cls), ["Ring_BurdenOfTheExcavator"]); }

// a side dungeon you emptied goes away though its quest stays active (the last reward is one you already own); not before, nor unseen, nor one with a boss
{ const it = (c, gone) => ({ Spawns: [{ Destroyed: gone, SpawnEntry: { Type: "ESpawnType::Item", ...(c ? { ActorBP: "/Game/x/" + c } : {}) } }] }), all = { Ring_A: 1, Armor_Body_NerudWarrior: 1 };
  const at = ({ end = "Ring_A", tome = true, have = all, been = [1, 4, 5], cls = "Quest_SideD_CargoBelt" } = {}) => { const w = world(4, { been }); w.have = have; w.events = w.events.filter((e) => e.props.ID !== 130).concat(ev(cls, 130, 4, false, { ExpReward1: it("Ring_B", true), EndReward: it(end, false) }), ev("Quest_Event_TraitBook_Fae", 150, 5, false, { Loot: it("Material_TomeOfKnowledge", tome) })); return ids(G.model({ live: w, poi: null, me: [0, 0, 0], L: en, enemies: null })).includes("d:130"); };
  assert.equal(at(), false); assert.equal(at({ have: { Armor_Body_NerudWarrior: 1 } }), true); assert.equal(at({ have: { Ring_A: 1 } }), true); assert.equal(at({ have: null }), true); assert.equal(at({ tome: false }), true); assert.equal(at({ tome: false, have: { ...all, Material_TomeOfKnowledge: 2 } }), true);
  assert.equal(at({ end: "" }), true); assert.equal(at({ been: [1, 4] }), true); assert.equal(at({ cls: "Quest_Miniboss_Witch" }), true); }

// the terminals worth stopping at: a dark pillar's until its trait is yours, a big door's; not a used one, nor a lift's
{ const c = (x, use) => ({ c: "Interactive_Nerud_Console", p: [x, 0, 0], ...(use === undefined ? {} : { use }) }), near = (kind, x) => ({ c: "Interactive_" + kind, p: [x + 420, 0, 0] }), xs = (acts, have = {}) => { const w = world(1); w.have = have; return G.model({ live: w, me: [0, 0, 0], L: en, poi: { zone: 1, icons: [], weak: [], links: [], acts } }).uses.map((u) => u.p[0]); };
  const acts = [c(0, true), near("DLC3_Nerud_LightSpire", 0), c(5000, false), near("DLC3_Nerud_LightSpire", 5000), c(9000, true), near("Nerud_Elevator", 9000), c(20000, true), near("Nerud_Large_ConsoleDoor", 20000), c(30000), near("DLC3_Nerud_LightSpire", 30000)];
  assert.deepEqual(xs(acts), [0, 20000, 30000]); assert.deepEqual(xs(acts, { Trait_Preservation: 1 }), [20000]); assert.deepEqual(xs(acts, null), [0, 20000, 30000]); }

// every word the pages and the guide say has its Portuguese, with the same places to fill in
const fs = require("fs"), path = require("path"), all = ["src/guide.js", "src/build.js", "ui/panel.js", "ui/marks.js", "ui/map.js", "ui/home.js"].map((f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8")).join("\n");
for (const [, s] of all.matchAll(/\bsay\("([^"]+)"/g)) assert(W.PT[s], "no Portuguese for: " + s);
for (const [a, b] of Object.entries(W.PT)) assert.deepEqual((a.match(/\{\w\}/g) || []).sort(), (b.match(/\{\w\}/g) || []).sort(), a);

// the settings: anything odd in the file goes back to its default
assert.deepEqual(clean(null).keys, KEYS); assert.deepEqual(clean({ keys: { panel: "F6", map: "F9", hide: "F8" } }).keys, { window: "F5", panel: "F6", map: "F9", hide: "F8" }); // saved before there was a key for the window assert.equal(clean({ size: 9, card: "all", ground: "x" }).size, OPTIONS.size[0]); assert.equal(clean({ card: "all", trail: "line" }).card, "all");
assert.deepEqual(clean({ keys: { panel: "F7" } }).keys, KEYS); assert.equal(clean({ keys: { panel: "Control+Shift+P" } }).keys.panel, "Control+Shift+P"); assert.equal(clean({ keys: { map: "A" } }).keys.map, "F7"); assert.equal(clean({ x: "1" }).x, null);
console.log("OK: guide, words and settings");
