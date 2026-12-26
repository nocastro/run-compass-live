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
const put = N.place(["m", 0, 0, Math.SQRT1_2, Math.SQRT1_2, 1, 2, -10000, 0.01, 0.01, 0.01], { verts: [100, 0, 50], tris: [] }).verts;
assert([100, 300, 50].every((v, i) => Math.abs(put[i] - v) < 0.1), "a piece turned a quarter, in its place: " + [...put]);

const data = { rows: { Lab_Brute: { hp: 1, xp: 50, res: { fire: 50, acid: -25, bleed: 100 } }, Lab_Brute_Aberration: { hp: 1, xp: 50, res: {} } }, classes: { X_C: "Lab_Brute", Y_C: "Lab_Brute_Aberration" } };
const c = B.card(data, ["Unknown_C", "X_C"], "en");
assert.deepStrictEqual([c.rank, c.weak, c.resist, c.immune], ["plain", ["Corrosive +25%"], ["Fire −50%"], ["Bleed"]]);
assert.strictEqual(B.card(data, ["Y_C"], "pt").rank, "aberration");
assert.strictEqual(B.card(data, ["Unknown_C"], "pt"), null);
for (const [k, e] of Object.entries(B.entries)) assert(e.length === 5 && (!e[2] || B.SPOT[e[2]]), "bestiary: " + k);
console.log("OK: floors, ways and enemy cards");
