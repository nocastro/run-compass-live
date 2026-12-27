"use strict";
/* In the marks window (ui/marks.html), next to marks.js: the area's floors, who's around you, and what's drawn from them.
   - the way over the floors, for where nobody has walked yet (floorWay; the grid and the search are in nav-mesh.js);
   - the map of the whole area (its key, F7: around you, the whole area, off);
   - the enemies near you on the game's minimap, and a card on the one you face (bestiary.js).
   Needs data/ (reader/game-data.mjs). Without it only this is missing. */
const area = { index: null, bin: null, enemies: null, pieces: "", zone: 0, grid: null, trailN: 0, flows: new Map(), mon: null, monAt: 0, view: 0, img: null, imgZ: NaN, imgAt: 0, face: null, faceAt: 0, stops: new Map(), lifts: [] };
(async () => {
  try {
    const get = async (f) => { const r = await fetch("/data/" + f); if (!r.ok) throw new Error(f + ": " + r.status); return r; };
    const [i, b, e] = await Promise.all([get("map.json"), get("map.bin"), get("enemies.json")]);
    area.index = await i.json(); area.bin = await b.arrayBuffer(); area.enemies = await e.json(); areaBuild();
  } catch (err) { console.warn("No game data (run install.bat):", err.message); }
})();
const areaFloor = (n) => { const [o, v, t] = area.index[n]; return { verts: new Int32Array(area.bin, o, v * 3), tris: new Uint16Array(area.bin, o + v * 12, t * 3) }; };

/** A line from the reader that's for here. */
function areaLine(m) {
  if (m.t === "mon") { area.mon = m.list; area.monAt = performance.now(); }
  else if (m.t === "map") { const s = JSON.stringify(m.pieces); if (s === area.pieces && m.zone === area.zone) return; if (m.zone !== area.zone) { area.stops.clear(); area.lifts = []; } area.pieces = s; area.zone = m.zone; areaBuild(); }
}
/** The lifts' stops: marks that stay put (a lift on its way has one too, that moves). */
function areaLifts() {
  if (!poi || poi.zone !== area.zone) return;
  for (const i of poi.icons || []) if (/^Elevator/.test(i.k)) { const k = i.p.map((v) => Math.round(v / 50)).join(","), s = area.stops.get(k) || { p: i.p, n: 0 }; s.n++; area.stops.set(k, s); }
  const now = NavMesh.lifts([...area.stops.values()].filter((s) => s.n > 2).map((s) => s.p));
  if (now.length !== area.lifts.length) { area.lifts = now; areaBuild(); }
}
/** The grid of the area you're in; where people walked counts as connected. */
function areaBuild() {
  area.flows.clear(); area.img = null; area.grid = null;
  if (!area.bin || !area.pieces) return;
  const floors = JSON.parse(area.pieces).filter((p) => area.index[p[0]]).map((p) => NavMesh.place(p, areaFloor(p[0])));
  const tr = trail && trail.zone === area.zone ? trail.pts : [], ok = (p) => Math.abs(p[2]) < 1e6;
  area.trailN = tr.length;
  area.grid = floors.length ? NavMesh.build(floors, tr.filter((p) => p[3] >= 0 && tr[p[3]] && ok(p) && ok(tr[p[3]])).map((p) => [p, tr[p[3]]]).concat(area.lifts)) : null;
}
/** The way from you to p over the floors: points at the height of players' middles, like the trail's; .unsure when it crosses a gap. Or null. */
function floorWay(p) {
  if (!poi || poi.zone !== area.zone) return null;
  if (trail && trail.zone === area.zone && trail.pts.length > area.trailN + 25) areaBuild(); // new ground walked
  if (!area.grid) return null;
  const k = p.map((v) => Math.round(v / 50)).join(",");
  if (!area.flows.has(k)) { if (area.flows.size > 5) area.flows.delete(area.flows.keys().next().value); area.flows.set(k, NavMesh.flow(area.grid, p)); }
  const f = area.flows.get(k), r = f && NavMesh.way(area.grid, f, nav.me); if (!r) return null;
  const w = [nav.me]; // a point every 3 m at most: only the next stretch is drawn on the floor
  for (const q of [...r.pts.slice(1).map((q) => [q[0], q[1], q[2] + 95]), p]) {
    const from = w[w.length - 1], n = Math.ceil(Math.hypot(...sub(q, from)) / 300);
    for (let i = 1; i <= n; i++) w.push(from.map((v, j) => v + ((q[j] - v) * i) / n));
  }
  w.unsure = r.unsure; return w;
}

// ---------------------------------------------------------------- enemies
const RANK = { plain: ["#ff6b57", 3.2], elite: ["#ffa53d", 4.6], aberration: ["#ff5fd2", 5.6], boss: ["#ff3b3b", 6.4] };
const areaCards = new Map();
function areaCard(mon) {
  const lang = (model && model.lang) || "en", k = lang + mon.c[0];
  if (!areaCards.has(k)) areaCards.set(k, Bestiary.card(area.enemies, mon.c, lang));
  return areaCards.get(k);
}
/** The enemies near you now, with their card. */
function areaEnemies() {
  if (!area.mon || !area.enemies || performance.now() - area.monAt > 1500) return [];
  return area.mon.filter(Bestiary.hostile).map((m) => ({ ...m, card: areaCard(m), d: Math.hypot(...sub(m.p, nav.me)) })).filter((m) => m.card);
}
function dotAt(x, y, r, color, ring) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill(); g.lineWidth = 1.5; g.strokeStyle = INK; g.stroke();
  if (ring) { g.beginPath(); g.arc(x, y, r + 3, 0, Math.PI * 2); g.strokeStyle = color; g.stroke(); }
}
function drawRadar(list, s, mb) {
  for (const m of list) {
    const mp = toMinimap(m.p); if (!mp) continue;
    const x = mb.cx + (mp.u - 0.5) * mb.size, y = mb.cy + (mp.v - 0.5) * mb.size, [color, r] = RANK[m.card.rank];
    if (x > mb.left + 8 * s && x < mb.right - 8 * s && y > mb.top + 32 * s && y < mb.bottom - 8 * s) dotAt(x, y, r * s, color, m.on);
  }
}
/** The one you face: nearest to the middle of the screen (within 7°, 60 m), else the strongest that's after you within 35 m. Kept for 2 s. */
function areaFacing(list, W, H, now) {
  const order = ["plain", "elite", "aberration", "boss"]; let best = null, score = Infinity;
  for (const m of list) {
    if (m.d > 6000) continue;
    const sc = toScreen(m.p, W, H), off = sc.x > 0 ? Math.atan2(Math.hypot(sc.y, sc.z), sc.x) / D : 180;
    const v = off < 7 ? off : m.on && m.d < 3500 ? 100 - 10 * order.indexOf(m.card.rank) + m.d / 1000 : Infinity;
    if (v < score) { score = v; best = m; }
  }
  if (best) { area.face = best; area.faceAt = now; } else if (now - area.faceAt > 2000) area.face = null;
  return area.face;
}
function wrap(str, width) {
  const out = []; let line = "";
  for (const w of String(str).split(" ")) { const t = line ? line + " " + w : w; if (line && g.measureText(t).width > width) { out.push(line); line = w; } else line = t; }
  return line ? [...out, line] : out;
}
/** Who you face: its health, weak spot, what hurts it. The boss the panel already explains doesn't get its line of advice again. */
function drawCard(m, s, H) {
  const c = m.card, { say } = words(), w = 290 * s, pad = 14 * s, x = 28 * s, rows = [], told = model && model.boss && model.boss.row === c.key;
  g.save();
  const add = (label, value, color) => { if (!value) return; g.font = `500 ${13.5 * s}px ${FACE}`; wrap(label ? `${say(label)}: ${value}` : value, w - 2 * pad).forEach((line) => rows.push([line, color])); };
  add("Weak spot", c.spot, "#d9b3ff"); add("Weak to", c.weak.join(", "), "#a5e0a9"); add("Resists", c.resist.join(", "), "#c4bbaa"); add("Immune to", c.immune.join(", "), "#ff9d86"); if (!told) add("", c.tip, "#f4eee2");
  const h = pad * 2 + 34 * s + rows.length * 19 * s - (rows.length ? 0 : 8 * s), y = H * 0.36;
  g.fillStyle = `rgba(17,15,13,${mode.prefs.ground})`; g.beginPath(); g.roundRect(x, y, w, h, 8 * s); g.fill();
  g.textAlign = "left"; g.textBaseline = "top"; g.font = `650 ${16 * s}px ${FACE}`; g.fillStyle = "#fff6e4"; g.fillText(short(c.name, w - 2 * pad, 16 * s), x + pad, y + pad - 2 * s);
  g.fillStyle = "rgba(236,224,200,.16)"; g.fillRect(x + pad, y + pad + 22 * s, w - 2 * pad, 4 * s);
  g.fillStyle = RANK[c.rank][0]; g.fillRect(x + pad, y + pad + 22 * s, (w - 2 * pad) * Math.max(0, Math.min(1, m.hp)), 4 * s);
  g.font = `500 ${13.5 * s}px ${FACE}`; rows.forEach(([line, color], i) => { g.fillStyle = color; g.fillText(line, x + pad, y + pad + 36 * s + i * 19 * s); });
  g.restore();
}

// ---------------------------------------------------------------- the map (north, the game's +X, is up)
/** The floors as a picture, a pixel per 50 cm: your floor light, those above warmer, those below bluer, with an outline. */
function areaPicture(feet) {
  const G = area.grid, c = document.createElement("canvas"); c.width = G.H; c.height = G.W; // across: y; up: x
  const cx = c.getContext("2d"), im = cx.createImageData(G.H, G.W), px = im.data;
  for (let y = 0; y < G.H; y++) for (let x = 0; x < G.W; x++) {
    const k = y * G.W + x, a = G.start[k], b = G.start[k + 1]; if (a === b) continue;
    let dz = Infinity; for (let i = a; i < b; i++) if (Math.abs(G.z[i] - feet) < Math.abs(dz)) dz = G.z[i] - feet;
    const edge = [k - 1, k + 1, k - G.W, k + G.W].some((n) => G.start[n] === G.start[n + 1]), far = Math.min(1, Math.max(0, Math.abs(dz) - 200) / 1500);
    const base = [176, 166, 146], to = dz > 0 ? [150, 92, 60] : [62, 92, 140], o = 4 * ((G.W - 1 - x) * G.H + y);
    for (let i = 0; i < 3; i++) px[o + i] = edge ? 235 - 90 * far : (base[i] + (to[i] - base[i]) * far) * 0.62;
    px[o + 3] = edge ? 255 : 215;
  }
  cx.putImageData(im, 0, 0); return c;
}
function drawArea(main, others, w, enemies, W, H, s, mb) {
  const { say } = words(), box = mode.panel, side = box && box.x > W / 2 ? box.x - 14 : Infinity, bx = box && box.x + box.width < W / 2 ? box.x + box.width + 14 : 40 * s, by = 50 * s, bw = Math.min(mb.left - 30 * s, side) - bx, // beside the panel, wherever it is
    bh = H - 100 * s, top = 44 * s, foot = 40 * s, G = area.grid, ox = bx + bw / 2, oy = by + top + (bh - top - foot) / 2, ih = bh - top - foot;
  if (!G || !poi || poi.zone !== area.zone) { // nothing to draw: a line that says so, not a wall
    const why = say(area.bin ? "No map of this area yet" : "Map data missing: run install.bat"); g.font = `600 ${16 * s}px ${FACE}`; const w0 = g.measureText(why).width + 36 * s;
    g.save(); g.fillStyle = `rgba(13,12,11,${mode.prefs.ground})`; g.beginPath(); g.roundRect(W / 2 - w0 / 2, 40 * s, w0, 40 * s, 8 * s); g.fill(); g.restore(); text(why, W / 2, 60 * s, 16 * s, "#f4eee2"); return;
  }
  g.save(); g.fillStyle = `rgba(13,12,11,${Math.min(mode.prefs.ground, 0.86)})`; g.beginPath(); g.roundRect(bx, by, bw, bh, 8 * s); g.fill();
  const whole = area.view === 2, key = ((mode.prefs && mode.prefs.keys.map) || "").replace("Control", "Ctrl"), yT = by + top / 2, yF = by + bh - foot / 2;
  const plain = (str, x, y, size, color, align, weight = 500) => { g.font = `${weight} ${size}px ${FACE}`; g.textAlign = align; g.textBaseline = "middle"; g.fillStyle = color; g.fillText(str, x, y); return g.measureText(str).width; };
  const tw = plain((model && model.place) || "", bx + 18 * s, yT, 17 * s, "#fff6e4", "left", 650);
  plain(say(whole ? "The whole area" : "Around you"), bx + 32 * s + tw, yT, 14 * s, "#c4bbaa", "left"); plain(`${key}: ${say("next view")}`, bx + bw - 18 * s, yT, 14 * s, "#c4bbaa", "right");
  g.save(); g.beginPath(); g.rect(bx, by + top, bw, ih); g.clip();
  const feet = nav.me[2] - 95, C = NavMesh.CELL, now = performance.now();
  if (!area.img || (Math.abs(feet - area.imgZ) > 200 && now - area.imgAt > 1000)) { area.img = areaPicture(feet); area.imgZ = feet; area.imgAt = now; }
  // around you: 160 m from top to bottom; the whole area: as much as fits
  const k = whole ? Math.min((bw - 40 * s) / (G.H * C), (ih - 40 * s) / (G.W * C)) : ih / 16000, mx = whole ? (G.cx0 + G.W / 2) * C : nav.me[0], my = whole ? (G.cy0 + G.H / 2) * C : nav.me[1];
  const at = (p) => [ox + (p[1] - my) * k, oy - (p[0] - mx) * k], [ix, iy] = at([(G.cx0 + G.W) * C, G.cy0 * C]);
  g.imageSmoothingEnabled = true; g.drawImage(area.img, ix, iy, G.H * C * k, G.W * C * k);
  if (trail && trail.zone === area.zone) { // where you've all been
    g.beginPath(); for (const p of trail.pts) { const q = p[3] >= 0 && trail.pts[p[3]]; if (!q || Math.abs(p[2]) > 1e6 || Math.abs(q[2]) > 1e6) continue; g.moveTo(...at(q)); g.lineTo(...at(p)); }
    g.strokeStyle = "rgba(127,207,131,.55)"; g.lineWidth = 2 * s; g.stroke();
  }
  if (w) { g.beginPath(); w.forEach((p, i) => (i ? g.lineTo(...at(p)) : g.moveTo(...at(p)))); g.lineJoin = "round"; g.strokeStyle = INK; g.lineWidth = 6 * s; g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 3 * s; g.stroke(); }
  // names never on top of each other: the first one to take a place keeps it
  const taken = [], names = [], label = (str, x, y, size, color) => { if (!str) return; g.font = `600 ${size}px ${FACE}`; const a = g.measureText(str).width / 2 + 3 * s, r = [x - a, y - size * 0.7, x + a, y + size * 0.7]; if (taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1])) return; taken.push(r); names.push([str, x, y, size, color]); };
  if (main) { const [x, y] = at(main.p); diamond(x, y, 10 * s, GOLD); label(short(main.label, 260 * s, 14 * s), x, y + 21 * s, 14 * s, "#fff6e4"); }
  for (const l of poi.links || []) { const to = (model && model.exits && model.exits[l.name]) || l.label; if (!to) continue; const [x, y] = at(l.p), shut = locked(l.p), ours = model && model.exitsBuild && model.exitsBuild[l.name]; exitMark(x, y, s, shut); label(shut ? `${to} · ${say("Locked")}` : to, x, y - 15 * s, 13 * s, shut ? "#ff9d86" : "#cfe2ff"); if (ours) label(short(`! ${ours.join(", ")}`, 240 * s, 13 * s), x, y - 35 * s, 13 * s, "#8fe0c8"); } // "!": something of your build is there
  for (const a of poi.acts || []) if (a.main) { const [x, y] = at(a.p); bangMark(x, y, s); }
  for (const n of poi.people || []) { const who = PEOPLE[n.c]; if (!who) continue; const [x, y] = at(n.p); dotAt(x, y, 4.5 * s, "#9ec7ff"); label(who, x, y - 14 * s, 13 * s, "#fff6e4"); }
  for (const t of others) if (!t.chest) { const [x, y] = at(t.p); diamond(x, y, 7 * s, t.color); label(t.label, x, y + 16 * s, 12.5 * s, "#fff6e4"); }
  for (const a of poi.acts || []) if (a.open === false) diamond(...at(a.p), 6 * s, /Rare/.test(a.c) ? "#ffd76a" : "#cdbb93");
  for (const m of enemies) { const [x, y] = at(m.p), [color, r] = RANK[m.card.rank]; dotAt(x, y, r * s, color, m.on); if (m.card.rank !== "plain") label(m.card.name, x, y - 14 * s, 12.5 * s, color); }
  const [x, y] = at(nav.me), yaw = nav.cam[4] * D; pointer(x, y, Math.atan2(-Math.cos(yaw), Math.sin(yaw)), 13 * s, "#ffffff");
  for (const n of names) text(...n);
  g.restore();
  // what the marks are
  let lx = bx + 24 * s; const item = (mark, str) => { mark(lx, yF); lx += 14 * s + plain(say(str), lx + 14 * s, yF, 13 * s, "#c4bbaa", "left") + 26 * s; };
  item((a, b) => pointer(a, b, -Math.PI / 2, 8 * s, "#ffffff"), "You"); if (main) item((a, b) => diamond(a, b, 7 * s, GOLD), "Objective"); item((a, b) => exitMark(a, b, s), "Exit"); item((a, b) => bangMark(a, b, s * 0.8), "Main path"); item((a, b) => diamond(a, b, 6 * s, "#cdbb93"), "Chest");
  item((a, b) => { g.strokeStyle = "rgb(127,207,131)"; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(a - 8 * s, b); g.lineTo(a + 8 * s, b); g.stroke(); }, "Where you've been");
  g.restore();
}
/** The game's own mark of the main path. */
function bangMark(x, y, s) { dotAt(x, y, 9 * s, "#f0a13a"); g.font = `800 ${14 * s}px ${FACE}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#1b160c"; g.fillText("!", x, y + 0.5 * s); }
/** The people of Ward 13 who have something for you, by their class in the game. */
const PEOPLE = { Ava: "McCabe", Ava_AfterIntro: "McCabe", Rigs: "Rigs", Wallace: "Wallace", Whispers: "Whispers", Cass: "Cass", MudTooth: "Mudtooth", DoctorNorah: "Dr. Norah", Brabus: "Brabus", Reggie: "Reggie" };
const locked = (p) => ((poi && poi.acts) || []).some((a) => a.lock && Math.hypot(...sub(a.p, p)) < 200);
function exitMark(x, y, s, shut) { g.fillStyle = shut ? "#ff9d86" : "#9ec7ff"; g.strokeStyle = INK; g.lineWidth = 2; g.fillRect(x - 4.5 * s, y - 4.5 * s, 9 * s, 9 * s); g.strokeRect(x - 4.5 * s, y - 4.5 * s, 9 * s, 9 * s); }
window.hud.onMap(() => { area.view = (area.view + 1) % 3; });
