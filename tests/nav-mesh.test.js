/* The way over the floors and the enemy cards, on made-up floors: node tests/nav-mesh.test.js (no game or game data needed). */
const assert = require("assert"), N = require("../ui/nav-mesh.js"), B = require("../ui/bestiary.js");
const slab = (x0, y0, x1, y1, z0, z1 = z0) => ({ verts: [x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0], tris: [0, 1, 2, 0, 2, 3] });
const go = (floors, a, b, links) => { const G = N.build(floors, links), f = N.flow(G, b); return f && N.way(G, f, a); };
const P = (x, y, z = 0) => [x, y, z + 95]; // players' middles are 95 above the floor

let w = go([slab(0, 0, 2000, 2000, 0)], P(100, 100), P(1900, 1900));
assert(w && !w.unsure && w.length < 2800, "straight over one floor");
w = go([slab(0, 0, 3000, 500, 0), slab(2500, 500, 3000, 3000, 0), slab(0, 2500, 2500, 3000, 0)], P(100, 250), P(100, 2750));
assert(w && w.length > 6500 && !w.unsure, "around the wall, not through it");
w = go([slab(0, 0, 1000, 500, 0), slab(1000, 0, 2000, 500, 0, 600), slab(2000, 0, 3000, 500, 600)], P(100, 250), P(2900, 250, 600));
assert(w && !w.unsure, "up a slope");
const ledge = [slab(0, 0, 1000, 500, 300), slab(1000, 0, 2000, 500, 0)];
assert(go(ledge, P(100, 250, 300), P(1900, 250)).pts.some((p) => p[3] === 1), "down a ledge");
assert.strictEqual(go(ledge, P(1900, 250), P(100, 250, 300)), null, "never up a ledge");
const apart = [slab(0, 0, 1000, 500, 0), slab(3000, 0, 4000, 500, 0)];
assert.strictEqual(go(apart, P(100, 250), P(3900, 250)), null, "no way between islands");
assert(go(apart, P(100, 250), P(3900, 250), [[P(900, 250), P(3100, 250)]]), "a way somebody walked joins them");
assert(go([slab(0, 0, 1000, 500, 0), slab(1100, 0, 2000, 500, 0)], P(100, 250), P(1900, 250)).unsure, "a gap is said to be unsure");
const floors2 = [slab(0, 0, 1000, 500, 0), slab(800, 0, 1000, 500, 2000), slab(1000, 0, 2000, 500, 2000)], stops = [[900, 250, 0], [900, 250, 2000], [900, 250, 2010]];
assert.strictEqual(go(floors2, P(100, 250), P(1900, 250, 2000)), null, "no way up without the lift");
assert.strictEqual(N.lifts(stops).length, 1, "two stops, one ride"); assert.deepStrictEqual(N.lifts([[0, 0, 0], [500, 0, 900]]), [], "two lifts aren't one");
w = go(floors2, P(100, 250), P(1900, 250, 2000), N.lifts(stops)); assert(w && !w.unsure && w.pts.some((p, i) => i && p[2] - w.pts[i - 1][2] > 1900), "up the lift");
// gliders: from one island over a current to a higher one, and what to do on the way
const isles = [slab(0, 0, 2000, 2000, 3000), slab(12000, 0, 15000, 2000, 4500)], glider = [1000, 1000, 3000], air = [7000, 1000, 2500, 450, 3500];
const fly = (from, to, flights, flying) => { const G = N.build(isles, [], flights), f = N.flow(G, to); return N.way(G, f, from, flying); }, high = P(14000, 1000, 4500);
assert.strictEqual(fly(P(200, 1000, 3000), high, { gliders: [glider] }), null, "too high for the glider alone");
assert.strictEqual(fly(P(200, 1000, 3000), high, { air: [air] }), null, "a current is no use without a glider");
w = fly(P(200, 1000, 3000), high, { gliders: [glider], air: [air] });
assert(w && w.unsure && !w.fly && w.pts.some((p) => p[0] === 7000 && p[2] < 3000) && w.pts.some((p) => p[0] === 7000 && p[2] > 5000), "by glider, into the current low and out at its top");
assert.strictEqual(fly(P(800, 1000, 3000), high, { gliders: [glider], air: [air] }).fly.do, "take");
assert.strictEqual(fly(P(4000, 1000, 2600), high, { gliders: [glider], air: [air] }, true).fly.do, "air");
assert.strictEqual(fly(P(7100, 1000, 2600), high, { gliders: [glider], air: [air] }, true).fly.do, "up");
assert.strictEqual(fly(P(9000, 1000, 5600), high, { gliders: [glider], air: [air] }, true).fly.do, "land");
w = go([slab(0, 0, 2000, 2000, 3000), slab(5000, 0, 8000, 2000, 5000)], P(7000, 1000, 5000), P(1000, 1000, 3000)); assert.strictEqual(w, null);
{ const G = N.build([slab(0, 0, 2000, 2000, 3000), slab(5000, 0, 8000, 2000, 5000)], [], { gliders: [[5500, 1000, 5000]] }); assert(N.way(G, N.flow(G, P(1000, 1000, 3000)), P(7000, 1000, 5000)).unsure, "down from a high island needs no current"); }
assert.strictEqual(fly(high, P(1000, 1000, 3000), { gliders: [glider], air: [air] }), null, "nobody flies back without a glider");
const put = N.place(["m", 0, 0, Math.SQRT1_2, Math.SQRT1_2, 1, 2, -10000, 0.01, 0.01, 0.01], { verts: [100, 0, 50], tris: [] }).verts;
assert([100, 300, 50].every((v, i) => Math.abs(put[i] - v) < 0.1), "a piece turned a quarter, in its place: " + [...put]);

const data = { rows: { Lab_Brute: { hp: 1, xp: 50, res: { fire: 50, acid: -25, bleed: 100 } }, Lab_Brute_Aberration: { hp: 1, xp: 50, res: {} } }, classes: { X_C: "Lab_Brute", Y_C: "Lab_Brute_Aberration" } };
const c = B.card(data, ["Unknown_C", "X_C"], "en");
assert.deepStrictEqual([c.rank, c.weak, c.resist, c.immune], ["plain", ["Corrosive +25%"], ["Fire −50%"], ["Bleed"]]);
assert.strictEqual(B.card(data, ["Y_C"], "pt").rank, "aberration");
assert.strictEqual(B.card(data, ["Unknown_C"], "pt"), null);
for (const [k, e] of Object.entries(B.entries)) assert(e.length === 5 && (!e[2] || B.SPOT[e[2]]), "bestiary: " + k);
// a jump over a gap too wide: its points in the air still join both sides; without it, the way goes to the edge
{ const sq = (x) => ({ verts: new Float32Array([x, 0, 0, x + 1000, 0, 0, x + 1000, 1000, 0, x, 1000, 0]), tris: new Uint16Array([0, 1, 2, 0, 2, 3]) }), two = [sq(0), sq(3000)], a = [900, 500, 95], air1 = [1600, 500, 400], air2 = [2400, 500, 400], b = [3100, 500, 95], me = [100, 500, 95], p = [3900, 500, 95];
  const N0 = N.build(two); assert.strictEqual(N.way(N0, N.flow(N0, p), me), null); const e = N.toward(N0, me, p); assert(e[0] > 900 && e[0] < 1000 && Math.abs(e[1] - 500) < 60);
  const N1 = N.build(two, [[air1, a], [air2, air1], [b, air2]]); assert(N.way(N1, N.flow(N1, p), me));
  const N2 = N.build(two, [[air1, a], [b, air2]]); assert.strictEqual(N.way(N2, N.flow(N2, p), me), null); }
// a closed door stops the way, unless somebody walked through; a known jump is taken, and only forward
{ const sq = (x, w) => ({ verts: new Float32Array([x, 0, 0, x + w, 0, 0, x + w, 300, 0, x, 300, 0]), tris: new Uint16Array([0, 1, 2, 0, 2, 3]) }), me = [100, 150, 95], p = [1900, 150, 95], way = (g, a, b) => N.way(g, N.flow(g, b), a);
  assert(way(N.build([sq(0, 2000)]), me, p)); const D = N.build([sq(0, 2000)], [], { shut: [[1000, 150, 0]] }); assert.strictEqual(way(D, me, p), null); assert(N.toward(D, me, p)[0] < 1000);
  assert(way(N.build([sq(0, 2000)], [[[1300, 150, 95], [700, 150, 95]]], { shut: [[1000, 150, 0]] }), me, p));
  const J = N.build([sq(0, 800), sq(1300, 700)], [], { hops: [[[750, 150, 95], [1350, 150, 95]]] }); assert(way(J, me, p).unsure); assert.strictEqual(way(J, p, me), null);
  const up = sq(0, 800); for (let i = 2; i < 12; i += 3) up.verts[i] = 600; const a = [700, 150, 695], b = [1000, 150, 500], c = [1400, 150, 95], F = N.build([up, sq(1300, 700)], [[b, a], [c, b]]); assert(way(F, [100, 150, 695], p), "a fall"); assert.strictEqual(way(F, p, [100, 150, 695]), null, "not back up"); }
// from one reading to the next: how fast each goes, and who was hurt; not one that comes in with its health still settling
{ const X = (id, x, hp) => ({ id, c: ["X_C"], p: [x, 0, 0], hp }); let f = B.follow([], [X(1, 0, 1), X(2, 1000, 1), X(3, 0, 8.9)], 0.2); assert(f.every((m) => !m.hurt));
  f = B.follow(f, [X(2, 1100, 0.999), X(1, 20, 1), X(3, 0, 1)], 0.2); assert.deepStrictEqual(f.map((m) => m.hurt), [true, false, false]); assert.deepStrictEqual(f[0].v, [500, 0, 0]); }
// a boss whose health counts from 1000, first seen in the middle of the fight: part of the whole, hurt by a shot, down to its last point
{ const X = (hp) => [{ id: 9, c: ["Char_Nerud_Harvester_Miniboss_C"], p: [0, 0, 0], hp }], go = (list) => { let f = []; return list.map((hp) => { f = B.follow(f, X(hp), 0.2); return [Math.round(f[0].hp * 1000), f[0].hurt]; }); };
  assert.deepStrictEqual(go([948, 938.6, 938.6, 5, 0.5]), [[948, false], [939, true], [939, false], [5, true], [1, true]]); assert.deepStrictEqual(go([1000, 990.6]), [[1000, false], [991, true]]); }
console.log("OK: floors, ways and enemy cards");
