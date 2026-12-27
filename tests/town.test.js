// Ward 13, the prism and the items' cards, on made-up characters. node tests/town.test.js
const assert = require("assert"), T = require("../src/town"), B = require("../src/build"), I = require("../src/item"), W = require("../ui/words"), GEAR = require("../src/gear.json");
const L = W.words("en"), c = (n, k) => B.ALL.find((g) => g.n === n && (!k || g.k === k)).c, make = (t) => B.clean({ items: B.parse(t, L).items });
const world = (have, gear = {}) => ({ here: "town", zones: [], events: [], have: { Material_Scraps: 1000, ...have }, gear }), at = (live, b) => { const st = B.status({ build: b, live, L }); return { st, live, L }; };

// one purse: 1000 scrap buys the helmet and the gloves, and what's left doesn't also pay for something else
const b = make("Bruiser Helmet\nBruiser Gloves\nMudtooth's Tonic"), e = T.errands(at(world({}), b));
assert.deepEqual(e.map((x) => [x.who, x.items.map((i) => i.text)]), [["Whispers", ["Buy Bruiser Helmet", "Buy Bruiser Gloves"]]]);
// a drink is spent: only when it's a quarter at most of what's left after what stays yours. Each thing says what it does
assert.deepEqual(T.errands(at(world({ Material_Scraps: 2774 }), b)).map((x) => x.who), ["Whispers"]); assert.deepEqual(T.errands(at(world({ Material_Scraps: 2775 }), b)).map((x) => x.who), ["Whispers", "Mudtooth"]); assert.match(e[0].items[0].gist, /^Armor \d/);
assert.deepEqual(T.errands(at(world({ Material_Scraps: 10 }), b)), []); assert.deepEqual(T.errands({ live: null, st: null, L }), []);
// what your materials can become: with a build only what's in it, without one all of it, never as the build's
{ const live = world({ Material_LumeniteCrystal: 33, Material_HexWreath: 1, Material_TormentorsPommel: 1 }), made = (t) => { const x = at(live, t && make(t)); return T.errands({ ...x, crafts: require("../src/guide").crafts(L, live.have) }).flatMap((e) => e.items.filter((i) => i.do === "make").map((i) => [i.name, i.build])); };
  assert.deepEqual(made("Nightfall\nTech 22"), []); assert.deepEqual(made("Nightfall\nWrathbringer"), [["Wrathbringer", true]]); assert.deepEqual(made("").sort(), [["Creeping Mist", false], ["Wrathbringer", false]]); }
// without a build: the weapon you carry
const gun = c("Tech 22"), carry = world({ [gun]: 1, Material_Iron: 48, Material_Scraps: 2000 }, { on: [gun], lv: { [gun]: 4 } });
assert.deepEqual(T.errands(at(carry, null))[0].items[0].text, "Upgrade Tech 22 to +5"); assert.deepEqual(T.errands(at(world({ [gun]: 1, Material_Iron: 47, Material_Scraps: 2000 }, carry.gear), null)), []); // it would take too much of it
{ const mine = make("Tech 22+10"), row = (iron) => at(world({ [gun]: 1, Material_Iron: iron, Material_Scraps: 2000 }, carry.gear), mine); assert.equal(T.errands(row(48)).length, 1); assert.deepEqual(T.errands(row(47)), []); }

// in town: a step per person, the nearest one of that name, then the World Stone; in a world, one step to go back
const poi = { icons: [{ k: "Waypoint", p: [9, 9, 0] }], links: [], people: [{ c: "Whispers", p: [100, 0, 0] }] }, model = (status) => ({ status, steps: [{ id: "x" }], crafts: [], skipped: 0, nav: null, build: null });
const go = (status, o = {}) => T.apply(model(status), { ...at(world({}), b), poi, me: [0, 0, 0], ...o });
assert.deepEqual(go("town").steps.map((s) => s.id), ["t:Whispers", "t:stone"]); assert.deepEqual(go("town").nav.at, [100, 0, 0]); assert.deepEqual(go("town", { skipped: ["t:Whispers"] }).nav, { id: "t:stone", at: [9, 9, 0], text: "Go through the World Stone" });
assert.deepEqual(go("game").steps.map((s) => s.id), ["x", "town"]); assert.deepEqual(go("game", { pinned: "town" }).steps.map((s) => s.id), ["town", "x"]); assert.equal(go("game", { skipped: ["town"] }).skipped, 1); assert.equal(go("closed").steps.length, 1);

// the prism: 5000, 5300, 5600... a level, and 50000 for the last
assert.deepEqual([1, 2, 50, 51].map(T.need), [5000, 5300, 19700, 50000]);
const row = (n) => B.ALL.find((g) => g.k === "fragment" && g.n === n).row, pr = (seg, xp = 32947, t = "Prism of Voracity\nLongevity\nSharpshooter") => T.prism(at(world({}, { prisms: { PrismOfVoracity: { roll: 0, xp, seg } } }), make(t)));
assert.deepEqual([pr([]).ready, pr([]).level, pr([]).uses], [5, 0, true]); assert.equal(pr([], 4999).ready, 0); assert.deepEqual(pr([]).take.map((x) => x.name), ["Mod Duration", "Skill Duration"]);
assert.deepEqual(pr([[row("Mod Duration"), 6]]).take.map((x) => x.name), ["Skill Duration"]); assert.deepEqual(pr([[row("Mod Duration"), 6], [row("Skill Duration"), 5]]).take.map((x) => x.name), ["Longevity"]);
assert.equal(T.prism(at(world({}), b)), null); assert.equal(pr([], 9000, "Vigor").uses, null);

// cards: numbers filled in and marked, a sentence with an unknown number left out, tags never shown
assert.deepEqual(I.rich("Up by <stat>{a}%</>. Lasts {b}s. Ends.", { a: "10-20" }, L), [["Up by ", false], ["10 to 20%", true], [". Ends.", false]]); assert.deepEqual(I.rich("", {}, L), []);
const texts = Object.fromEntries(GEAR.flatMap((g) => [g.e, g.e2, g.q, g.m && g.m.e]).filter(Boolean).map((h) => [h, "Does <stat>{x}</> things."]));
for (const g of B.ALL) { const id = `${g.k}:${g.n}`, card = I.card(id, { L: W.words("pt", texts), live: null }); assert(card && card.name && card.kind, id); assert(!/[{}<>]/.test(JSON.stringify([card.text, card.lines, card.how, card.lore])), id); }
assert.equal(I.card("nothing:at all", { L, live: null }), null); assert.equal(I.card(gun, { L, live: carry }).level, 4); assert.equal(I.card(gun, { L, live: carry }).own, true);
const list = I.list({ L, live: carry, spots: new Map() }); assert(list.length > 850); assert.equal(list.find((x) => x.cls === gun).own, true);
{ // just picked up: the build's item, or what one is made from; not at the start, not something else, not another character
  const b = make("Tech 22\nLeaking Gemstone\nNightfall"), ring = c("Leaking Gemstone"), craft = [{ mat: "Material_Silks", from: "Cursed Dream Silks", name: "Nightfall", who: "McCabe", build: true }], see = (was, now) => { const l = at(world(now, { on: [] }), b); return B.picked(was, l.live.have, l.st, craft, L).map((x) => [x.cls, x.line]); };
  assert.deepEqual(see(null, { [ring]: 1 }), []); assert.deepEqual(see({ [ring]: 1 }, { [ring]: 2 }), []); assert.deepEqual(see({}, { Material_Other: 1 }), []);
  assert.deepEqual(see({}, { [ring]: 1 }), [[ring, "From your build: equip it"]]); assert.deepEqual(see({}, { Material_Silks: 1 }), [["Material_Silks", "McCabe makes Nightfall with it, from your build"]]);
  const l = at(world({ [ring]: 1 }, { on: [] }), b), m = B.mark({ steps: [], finds: [], crafts: [], status: "game" }, l.st, l.live); assert.deepEqual(m.build.wear.map((x) => x.cls), [ring]); assert(!m.build.next.some((n) => /^Equip/.test(n.text)));
}
console.log("OK: Ward 13, the prism and the cards");
