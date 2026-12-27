// The build: reading a pasted text, and what's missing, on made-up characters. node tests/build.test.js
const assert = require("assert"), B = require("../src/build"), G = require("../src/guide"), W = require("../ui/words"), GEAR = require("../src/gear.json"), ITEMS = require("../src/items.json");
const en = W.words("en"), pt = W.words("pt", { [W.hash("Vigor")]: "Vigor", [W.hash("Endurance")]: "Resistência", [W.hash("Hunter")]: "Caçador", [W.hash("Ring of Ordnance")]: "Anel da Artilharia", [W.hash("Ring Of Ordnance")]: "Anel da Artilharia" });
const read = (t, L = en) => B.parse(t, L).items.map((x) => x.id + (x.want ? " " + x.want : ""));

// a page copied whole: names and numbers each on their line, and the same name under two headings
assert.deepEqual(read("Login\nHunter / Gunslinger\nTraits\nVigor\n10\nAmmo Reserves\n5\nRelic Fragments\nAmmo Reserves\nPulse Rifle\nHot Shot"), ["arch:Hunter", "arch:Gunslinger", "trait:Vigor 10", "trait:Ammo Reserves 5", "long:Pulse Rifle", "mod:Hot Shot", "fragment:Ammo Reserves"]);
// a list typed by hand, in Portuguese, with and without accents
assert.deepEqual(read("caçador; resistencia 7, VIGOR (10)\nanel da artilharia", pt).slice(0, 3), ["arch:Hunter", "trait:Endurance 7", "trait:Vigor 10"]);
assert(read("anel da artilharia", pt).some((x) => /^ring:/.test(x)));
assert.deepEqual(read("Vigor x10"), ["trait:Vigor 10"]); assert.deepEqual(read("+5 Vigor"), ["trait:Vigor 5"]); assert.deepEqual(read("Pulse Rifle +12"), ["long:Pulse Rifle 12"]);
// inside a sentence only names of two words or more: "spirit", "medic" and "barrier" are also plain words
assert.deepEqual(read("I like the spirit of this game; as a medic use the Pulse Rifle with Burden of the Divine"), ["long:Pulse Rifle", "ring:Burden of the Divine"]);
assert.deepEqual(read("Vigor 99"), ["trait:Vigor"]); assert.deepEqual(read(""), []); assert.deepEqual(read("https://example.com/hunter/vigor"), []);
assert.deepEqual(B.parse("Ring: Ring of Nothing At All\nVigor", en).unknown, ["Ring of Nothing At All"]);
// every name is found alone on its line, in the list it came from
for (const g of B.ALL) assert(B.parse(g.n, en).items.length === 1, g.n);

// what a level takes
assert.deepEqual(B.cost({ k: "long" }, 0), [["Iron", 4], ["Scrap", 200]]); assert.deepEqual(B.cost({ k: "long" }, 14), [["Galvanized Iron", 12], ["Scrap", 480]]); assert.deepEqual(B.cost({ k: "long" }, 15)[0], ["Hardened Iron", 6]); assert.deepEqual(B.cost({ k: "long" }, 19), [["Simulacrum", 1], ["Scrap", 580]]);
assert.deepEqual(B.cost({ k: "long", sp: 1 }, 0), [["Iron", 5], ["Lumenite Crystal", 2], ["Scrap", 450]]); assert.deepEqual(B.cost({ k: "long", sp: 1 }, 9), [["Simulacrum", 1], ["Lumenite Crystal", 5], ["Scrap", 1125]]); assert.deepEqual(B.cost({ k: "mutator" }, 9), [["Corrupted Lumenite Crystal", 5], ["Scrap", 1000]]);

// next to a character
const c = (n) => (B.ALL.find((g) => g.n === n) || {}).c, items = B.parse("Hunter\nGunslinger\nVigor 10\nEndurance 10\nFootwork 3\nPulse Rifle\nNightfall\nBurden of the Divine\nRing Of Ordnance\nWitchfire", en).items, build = B.clean({ items });
const ev = (cls, ZoneID, o = {}) => ({ cls: cls + "_C", props: { ID: 900 + ZoneID, ZoneID, QuestState: "Active", ...o }, components: {} });
const live = { here: 1, zones: [{ ID: 1, NameID: "A", Label: "City", ZoneLinks: [{ Type: "Link", NameID: "out", DestinationZone: "B" }] }, { ID: 2, NameID: "B", Label: "Crypt", ZoneLinks: [] }], events: [ev("Quest_Event_" + c("Burden of the Divine"), 1), ev("Quest_Event_" + c("Ring Of Ordnance"), 2)],
  have: { [c("Pulse Rifle")]: 1, Material_AlkahestPowder: 1, Material_Iron: 7, Material_Scraps: 5000, [c("Gunslinger")]: 1 }, gear: { lv: { [c("Pulse Rifle")]: 2 }, on: [c("Pulse Rifle")], traits: { Trait_Vigor: [5, 3], Trait_Endurance: [1, 0], Archetype_Hunter: [4, 0] }, points: 5 } };
const st = B.status({ build, live, L: en }), row = (n) => st.rows.find((r) => r.name === n);
assert.equal(row("Vigor").level, 8); assert.equal(row("Hunter").state, "raise"); assert.equal(row("Gunslinger").state, "have"); assert.equal(row("Footwork").state, "missing"); assert.equal(row("Nightfall").state, "missing"); assert(row("Nightfall").how);
assert.deepEqual([row("Pulse Rifle").level, row("Pulse Rifle").want, row("Pulse Rifle").ready, row("Pulse Rifle").on], [2, 20, false, true]); assert.equal(row("Pulse Rifle").cost[0].need, 8);
assert.equal(row("Burden of the Divine").here, true); assert.equal(row("Ring Of Ordnance").where, "Crypt");
{ // each says whether it can be had now, and what is in the way
  const live = (scrap) => ({ have: { Material_Scraps: scrap }, gear: { lv: {}, on: [], traits: {}, points: 0 } }), get = (scrap) => B.status({ build: B.clean({ items: [{ id: "head:Bruiser Helmet" }] }), live: live(scrap), L: W.words("en"), playing: true }).rows[0];
  assert.deepEqual([get(425).get, get(425).line], ["now", "Buy it now: Whispers, 425 Scrap"]); assert.deepEqual([get(400).get, get(400).line], ["later", "Whispers sells it: you're short of 25 Scrap"]);
}
assert.deepEqual(st.next.slice(0, 5).map((n) => n.text), ["Get the Burden of the Divine", "Put 2 points in Vigor", "Put 3 points in Endurance", "Have it made: Witchfire", "Get the Ring Of Ordnance"]);
assert.equal(new Set(st.next.map((n) => n.id)).size, st.next.length);
assert.equal(B.status({ build, live: { ...live, have: { ...live.have, Material_Iron: 8 }, gear: { ...live.gear, lv: { [c("Pulse Rifle")]: 2 } } }, L: en }).rows.find((r) => r.name === "Pulse Rifle").ready, true);
assert(B.status({ build, live: { ...live, have: { ...live.have, Material_Iron: 99 } }, L: en }).next.some((n) => n.town && /Pulse Rifle/.test(n.text)));
const blind = B.status({ build, live: null, L: en }); assert(!blind.read && blind.next.length === 0 && blind.rows.every((r) => r.state === "unknown")); assert.equal(B.status({ build: null, live, L: en }), null);
assert.equal(B.status({ build, live, L: en, playing: false }).rows.some((r) => r.here), false);
assert.equal(B.status({ build, live: { ...live, gear: undefined }, L: en }).rows.find((r) => r.name === "Vigor").state, "unknown"); // a reader that couldn't read the traits says nothing about them

// the "!" on the guide
const m = B.mark(G.model({ live, poi: null, me: null, L: en }), st, live), find = (n) => m.finds.find((f) => new RegExp(n, "i").test(f.name));
assert(find("Burden").build); assert.deepEqual(m.exitsBuild, { out: ["Ring Of Ordnance"] }); assert.equal(m.build.next[0].text, "Put 2 points in Vigor"); /* the ring here is marked among the finds */ assert(!m.build.next.some((n) => /Witchfire/.test(n.text))); // made in town: said in town
assert(B.mark({ steps: [], finds: [], crafts: [], prize: null, status: "town" }, st, live).build.next.some((n) => /Witchfire/.test(n.text)));
const got = { ...live, have: { ...live.have, [c("Burden of the Divine")]: 1 } }; assert(!B.mark(G.model({ live: got, poi: null, me: null, L: en }), B.status({ build, live: got, L: en }), got).finds.some((f) => f.build));
const plain = G.model({ live, poi: null, me: null, L: en }); assert.equal(B.mark(plain, null, live), plain);

// changed by hand, and what's saved
let b = B.change(build, "want", "trait:Vigor", 12, en); assert.equal(b.items.find((x) => x.id === "trait:Vigor").want, 10); b = B.change(b, "want", "long:Nightfall", 15, en); assert.equal(b.items.find((x) => x.id === "long:Nightfall").want, 10);
b = B.change(b, "remove", "trait:Vigor", 0, en); assert(!B.status({ build: b, live, L: en }).rows.some((r) => r.name === "Vigor")); assert.equal(B.status({ build: b, live, L: en }).off, 1); assert.equal(B.change(b, "back", "", 0, en).off.length, 0); assert.equal(B.change(b, "add", "Vigor 4", 0, en).off.length, 0);
assert.equal(B.change(null, "add", "Vigor", 0, en).items.length, 1); assert.equal(B.change(null, "add", "nothing at all", 0, en), null);
for (const odd of [null, 3, {}, { items: "x" }, { items: [null, { id: "x" }, { id: 4 }] }]) assert.equal(B.clean(odd), null); assert.equal(B.clean({ items: [{ id: "trait:Vigor", want: "9" }] }).items[0].want, 0);

// the catalogue: each item with its own class and its text in both languages, with the same names to fill in
const seen = new Set(), toks = (s) => [...new Set(s.match(/\{[^}]+\}/g))].sort();
for (const g of GEAR) { if (g.c) { assert(!seen.has(g.c) || g.k === "skill", g.c); seen.add(g.c); } else assert(["skill", "legendary", "fusion"].includes(g.k), g.n); assert(!g.en === !g.pt, g.n); if (g.en) assert.deepEqual(toks(g.en), toks(g.pt), g.n); assert(B.ORDER.includes(g.k) || g.k === "engram", g.k); }
for (const g of GEAR) assert(!/^Material_/.test(g.c || ""), g.n); // some wiki pages give the material's class for what it makes
for (const [n, k] of Object.entries(ITEMS.classes)) { const g = GEAR.find((x) => x.n === n && x.c); if (g) assert.equal(g.c, k, n); }
console.log("OK: the build");
