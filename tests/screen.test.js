"use strict";
// What to click in the game's own screens. Positions as read from Whispers' shop on 27/12/2026 (1920x1080).
const assert = require("node:assert/strict"), { marks } = require("../src/screen"), { words } = require("../ui/words"), Build = require("../src/build"), L = words("en");
const cost = [{ name: "Scrap", need: 425, have: 3410 }], list = [1013, 517, 812, 466], item = (c, x, y, act = 1) => ({ k: "item", c, do: act, r: [x, y, 111, 111], in: list });
const rows = [{ id: "head:Bruiser Helmet", cls: "Armor_Head_Challenger", state: "missing", name: "Bruiser Helmet" }, { id: "hands:B", cls: "Armor_Gloves_Challenger", state: "missing", name: "Bruiser Gloves" }, { id: "hand:Tech 22", cls: "Weapon_MachinePistol", state: "raise", name: "Tech 22" }, { id: "body:B", cls: "Armor_Body_Challenger", state: "missing", name: "Bruiser Bodyplate" }];
const m = { town: [{ who: "Whispers", items: [{ id: rows[0].id, cls: rows[0].cls, do: "buy", text: "Buy it", build: true, cost }, { id: rows[1].id, cls: rows[1].cls, do: "buy", text: "Buy it", build: true, cost }] }, { who: "Rigs", items: [{ id: rows[2].id, cls: rows[2].cls, do: "upgrade", text: "Upgrade Tech 22 to +5", build: true }] }] }, st = { rows, next: [] };
const go = (at, x = {}) => marks({ ui: { s: "", at }, m, st, L, ...x }).map((o) => [o.kind, o.k, o.r[0], o.way]);
// the shop: what to buy; what's yours but too dear in mint; the rest untouched; below the list, once
assert.deepEqual(go([item("Armor_Head_Hunter", 1013, 519), item("Armor_Head_Challenger", 1475, 519), item("Armor_Body_Challenger", 1591, 519), item("Armor_Gloves_Challenger", 1013, 1100)], { who: "Whispers" }), [["do", "item", 1475, ""], ["yours", "item", 1591, ""], ["do", "item", 1013, "down"]]);
assert.deepEqual(go([item("Weapon_MachinePistol", 1013, 519, 2)]), [["keep", "item", 1013, ""]]); assert.deepEqual(go([item("Weapon_MachinePistol", 1013, 519, 3)], { who: "Rigs" }), [["do", "item", 1013, ""]]);
assert.deepEqual(go([item("Weapon_MachinePistol", 1013, 519, 0)]), []); // in the bag, already in use: nothing to do
// Dwell's things are on the tab of what he makes: the one to have now; too dear yet; the fragments one of the build's can come out of
{ const recipe = (c, x) => ({ k: "recipe", c, n: "CraftingRecipe", r: [x, 517, 111, 111], in: list }), row = (kind, name, cls, state = "missing") => ({ id: `${kind}:${name}`, kind, name, cls, state });
  const rows = [row("mutator", "Fetid Wounds", "MetaGem_FetidWounds"), row("mutator", "Battery", "MetaGem_Battery"), row("fragment", "Mod Duration", "")], town = require("../src/town").errands({ live: { have: { Material_RelicDust: 105, Material_Scraps: 4130 } }, st: { rows: rows.slice(0, 1) }, L });
  const at = [{ k: "tab", c: "BuyTab", r: [881, 0, 158, 65] }, { k: "tab", c: "CraftTab", r: [1005, 439, 273, 67] }], dwell = (xs) => marks({ ui: { at: [...at, ...xs] }, m: { town }, st: { rows, next: [] }, who: "Dwell", L }).map((o) => [o.kind, o.k, o.r[0]]);
  assert.deepEqual(dwell([recipe("GemContainer_RedGems_NoShare", 1010), recipe("GemContainer_YellowGems_NoShare", 1242), recipe("MetaGem_FetidWounds", 1300), recipe("MetaGem_Battery", 1589), recipe("MetaGem_Slayer", 1700)]), [["yours", "recipe", 1242], ["do", "recipe", 1300], ["yours", "recipe", 1589]]); assert.deepEqual(dwell([]), [["do", "tab", 1005]]); }
// the talk: the answer that leads there; with somebody who has nothing for you, none
const talk = ["Question", "Merchant", "Leave"].map((c, i) => ({ k: "option", c, r: [1223, 528 + 67 * i, 631, 67] }));
assert.deepEqual(marks({ ui: { at: talk }, m, st, who: "Whispers", L }).map((o) => o.r[1]), [595]); assert.deepEqual(go(talk, { who: "Cass" }), []); assert.deepEqual(go(talk), []);
// another tab of the trader has it
assert.deepEqual(go([{ k: "tab", c: "BuyTab", r: [0, 0, 9, 9] }, { k: "tab", c: "UpgradeTab", r: [50, 0, 9, 9] }, item("Weapon_X", 1013, 519)], { who: "Rigs" }), [["do", "tab", 50, ""]]);
// traits: only with points to spend. The game keeps the total, so the reader sends what's left
const trait = [{ k: "trait", c: "Trait_Vigor", r: [300, 140, 125, 260] }], tabs = [{ k: "tab", c: "TraitTab", r: [470, 0, 200, 60] }];
const spend = { rows: [{ id: "trait:Vigor", cls: "Trait_Vigor", state: "raise" }], next: [{ id: "trait:Vigor", put: 2 }] };
assert.deepEqual(go(trait, { st: spend }), [["do", "trait", 300, ""]]); assert.deepEqual(go(tabs, { st: spend }), [["do", "tab", 470, ""]]); assert.deepEqual(go([...trait, ...tabs]), []);
{ // the archetype's own trait goes up with it: no points for it, even with points left
  const build = Build.clean({ items: [{ id: "trait:Ammo Reserves", want: 10 }, { id: "trait:Vigor", want: 10 }] }), live = { have: {}, gear: { lv: {}, traits: { Archetype_Gunslinger: [6, 0], Trait_AmmoReserves: [0, 7], Trait_Vigor: [4, 2] }, points: 2 } };
  assert.deepEqual(Build.status({ build, live, L, playing: true }).next.filter((n) => n.put).map((n) => [n.id, n.put]), [["trait:Vigor", 2]]); live.gear.points = 0; assert.equal(Build.status({ build, live, L, playing: true }).next.filter((n) => n.put).length, 0);
}
{ // skills: the build's once unlocked, in use, still locked; its tab from another one. Something owned and not worn, also when it can be upgraded
  const build = Build.clean({ items: ["skill:Sidewinder", "skill:Quick Draw", "skill:Bulletstorm"].map((id) => ({ id })) }), eng = Build.ALL.find((x) => x.k === "arch" && x.n === "Gunslinger").c, live = { have: { Skill_Sidewinder: 1, Skill_Aimable_QuickDraw: 1 }, gear: { lv: {}, on: [eng, "Skill_Aimable_QuickDraw"], traits: { Archetype_Gunslinger: [6, 0] }, points: 0 } }, st = Build.status({ build, live, L, playing: true });
  const skill = (c, x) => ({ k: "skill", c, r: [x, 320, 125, 125] }), all = [skill("Skill_BulletStorm", 1), skill("Skill_Sidewinder", 2), skill("Skill_Aimable_QuickDraw", 3)];
  assert.deepEqual(go(all, { st }).map((x) => x.slice(0, 3)), [["yours", "skill", 1], ["do", "skill", 2], ["on", "skill", 3]]); assert.equal(st.rows[2].line, "At level 10 of Gunslinger, you're at 6");
  assert.deepEqual(go([{ k: "tab", c: "ArchetypeTab", r: [5, 0, 9, 9] }], { st }).map((x) => x.slice(0, 3)), [["do", "tab", 5]]);
}
// the prism: of three, the first of what the build wants; the stone before that; its tab from another one
const pm = { town: [], prism: { ready: 1, take: [{ row: "A" }, { row: "B" }] } }, box = (c, x) => ({ k: "choice", c, r: [x, 300, 300, 400] });
assert.deepEqual(go([box("Z", 1), box("B", 2), box("A", 3)], { m: pm }), [["do", "choice", 3, ""], ["yours", "choice", 2, ""]]);
assert.deepEqual(go([{ k: "prism", c: "", r: [9, 9, 99, 99] }], { m: pm }), [["do", "prism", 9, ""]]); assert.deepEqual(go([{ k: "tab", c: "FragmentsTab", r: [5, 0, 9, 9] }], { m: pm }), [["do", "tab", 5, ""]]);
{ // none of the three is in the build: seen live on 27/12/2026
  const row = (n) => Build.ALL.find((x) => x.k === "fragment" && x.n === n).row, build = Build.clean({ items: ["prism:Prism of Voracity", "fusion:Tank", "fusion:Meta", "fusion:Sniper", "fusion:Longevity", "trait:Ammo Reserves"].map((id) => ({ id })) });
  const see = (names, seg) => { const live = { have: { PrismOfVoracity: 1 }, gear: { lv: {}, on: [], traits: {}, points: 0, prisms: { PrismOfVoracity: { roll: 1, xp: 0, seg } } } }, st = Build.status({ build, live, L, playing: true }), prism = require("../src/town").prism({ live, st, L }); return marks({ ui: { at: names.map((n, i) => box(row(n), i)) }, m: { town: [], prism }, st, L }).map((x) => [x.kind, x.r[0], x.why, !!x.full]); };
  assert.deepEqual(see(["Skill Cooldown", "Ammo Reserves", "Status Damage"], [["IdealRange", 1]]), [["do", 0, "Goes with Skill Duration, from your build", false]]);
  assert.deepEqual(see(["Skill Cooldown", "Status Damage", "Use Speed"], [["IdealRange", 1], [row("Status Damage"), 1]]), [["do", 1, "It's on your prism already: no new place taken", false]]); // it's there already
  assert.equal(see(["Skill Cooldown", "Status Damage", "Use Speed"], [["IdealRange", 1], [row("Melee Damage"), 1]])[0][3], true); assert.equal(see(["Status Damage", "Use Speed", "Melee Damage"], [])[0][0], "note");
}
{ // which adventure: the world with most of what's missing; a DLC's own story only with what's in it; nothing you own
  const build = Build.clean({ items: ["long:Nightfall", "relic:Tranquil Heart", "mod:Bore", "ring:Seal of the Empress", "ring:Leaking Gemstone"].map((id) => ({ id })) }), live = { have: { [Build.ALL.find((x) => x.n === "Leaking Gemstone").c]: 1 }, gear: { lv: {}, on: [], traits: {}, points: 0 } }, st = Build.status({ build, live, L, playing: true });
  assert.deepEqual(st.roll.map((w) => [w.name, w.items.map((i) => [i.name, i.only])]), [["Losomn", [["Nightfall", ["The Asylum"]], ["Tranquil Heart", []]]], ["Yaesha", [["Seal of the Empress", ["The Empress"]]]], ["N'Erud", [["Bore", []]]]]);
  const card = (c, x) => ({ k: "world", c, r: [x, 90, 390, 770] }), seen = marks({ ui: { at: [card("N'Erud", 1), card("Losomn", 2), card("The Awakened King", 3)] }, m: { town: [] }, st, L });
  assert.deepEqual(seen.map((x) => [x.kind, x.r[0], x.list]), [["yours", 1, ["1 item of your build can be here", "Bore"]], ["do", 2, ["2 items of your build can be here", "Nightfall", "Tranquil Heart"]]]);
  // a card alone is the adventure you already have: no star; what's still in it apart from what only a restart brings
  const alone = (st) => marks({ ui: { at: [card("N'Erud", 1)] }, m: { town: [] }, st, L }).map((x) => [x.kind, x.list]);
  assert.deepEqual(alone(st), [["note", ["Only if you restart, by chance:", "Bore", "Best to restart in: Losomn (2)"]]]);
  const here = { ...st, adventure: true, rows: st.rows.map((r) => (r.name === "Bore" ? { ...r, get: "world" } : r)) };
  assert.deepEqual(alone(here), [["note", ["Still in this world: Bore", "Best to restart in: Losomn (2)"]]]);
}
console.log("OK: what to click in the game's screens");
// what isn't the build's never counts as it: no star
assert.deepEqual(marks({ ui: { at: [{ k: "recipe", c: "Mod_CreepingMist", n: "", r: [90, 517, 111, 111], in: list }] }, m: { town: [{ who: "McCabe", items: [{ id: "mod:Creeping Mist", cls: "Mod_CreepingMist", do: "make", text: "Have it made", build: false }] }] }, st: { rows: [], next: [] }, who: "McCabe", L }).map((o) => o.kind), ["can"]);
