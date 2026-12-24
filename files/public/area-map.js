"use strict";
/* In the markers window (public/markers.html), next to markers.js: the area's floors, who's around you, and what's drawn from them.
   - the way over the floors, for where nobody has walked yet (floorWay; the grid and the search are in nav-mesh.js);
   - the map of the whole area (Ctrl+Shift+K: around you, the whole area, off);
   - the enemies near you on the game's minimap, and a card on the one you face (bestiary.js).
   Needs public/gamedata (scripts/build-game-data.mjs). Without it only this is missing: markers.js works as before. */
const area = { index: null, bin: null, enemies: null, pieces: "", zone: 0, grid: null, trailN: 0, flows: new Map(), mon: null, monAt: 0, view: 0, img: null, imgZ: NaN, imgAt: 0, face: null, faceAt: 0 };
(async () => {
  try {
    const get = async (f) => { const r = await fetch("gamedata/" + f); if (!r.ok) throw new Error(f + ": " + r.status); return r; };
    const [i, b, e] = await Promise.all([get("map.json"), get("map.bin"), get("enemies.json")]);
    area.index = await i.json(); area.bin = await b.arrayBuffer(); area.enemies = await e.json(); areaBuild();
  } catch (err) { console.warn("No game data (run scripts/build-game-data.mjs):", err.message); }
})();
const areaFloor = (n) => { const [o, v, t] = area.index[n]; return { verts: new Int32Array(area.bin, o, v * 3), tris: new Uint16Array(area.bin, o + v * 12, t * 3) }; };

/** A line from the reader that's for here. */
function areaLine(m) {
  if (m.t === "mon") { area.mon = m.list; area.monAt = performance.now(); }
  else if (m.t === "map") { const s = JSON.stringify(m.pieces); if (s === area.pieces && m.zone === area.zone) return; area.pieces = s; area.zone = m.zone; areaBuild(); }
}
/** The grid of the area you're in; where people walked counts as connected. */
function areaBuild() {
  area.flows.clear(); area.img = null; area.grid = null;
  if (!area.bin || !area.pieces) return;
  const floors = JSON.parse(area.pieces).filter((p) => area.index[p[0]]).map((p) => NavMesh.place(p, areaFloor(p[0])));
  const tr = trail && trail.zone === area.zone ? trail.pts : [], ok = (p) => Math.abs(p[2]) < 1e6;
  area.trailN = tr.length;
  area.grid = floors.length ? NavMesh.build(floors, tr.filter((p) => p[3] >= 0 && tr[p[3]] && ok(p) && ok(tr[p[3]])).map((p) => [p, tr[p[3]]])) : null;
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
function drawCard(m, s, H) {
  const c = m.card, t = (model && model.t) || {}, w = 300 * s, pad = 12 * s, x = 24 * s, rows = [];
  g.save(); g.textAlign = "left"; g.textBaseline = "top";
  const add = (label, value, color) => { if (!value) return; g.font = `500 ${13 * s}px Inter, Segoe UI, sans-serif`; wrap(label ? `${label}: ${value}` : value, w - 2 * pad).forEach((line) => rows.push([line, color])); };
  add(t.spot, c.spot, "#c98bff"); add(t.weakTo, c.weak.join(", "), "#8fd694"); add(t.resists, c.resist.join(", "), "#b3ab9d"); add(t.immune, c.immune.join(", "), "#e0715f"); add("", c.tip, "#ece6da");
  const h = pad * 2 + 32 * s + rows.length * 18 * s, y = H * 0.36;
  g.fillStyle = "rgba(13,12,11,.82)"; g.fillRect(x, y, w, h); g.fillStyle = RANK[c.rank][0]; g.fillRect(x, y, 3 * s, h);
  g.font = `700 ${15 * s}px Inter, Segoe UI, sans-serif`; g.fillStyle = "#fff6e4"; g.fillText(c.name, x + pad, y + pad, w - 2 * pad);
  g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(x + pad, y + pad + 21 * s, w - 2 * pad, 4 * s);
  g.fillStyle = RANK[c.rank][0]; g.fillRect(x + pad, y + pad + 21 * s, (w - 2 * pad) * Math.max(0, Math.min(1, m.hp)), 4 * s);
  g.font = `500 ${13 * s}px Inter, Segoe UI, sans-serif`;
  rows.forEach(([line, color], i) => { g.fillStyle = color; g.fillText(line, x + pad, y + pad + 33 * s + i * 18 * s); });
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
function drawArea(all, w, enemies, W, H, s, mb, now) {
  const t = (model && model.t) || {}, bx = 40 * s, by = 60 * s, bw = mb.left - 80 * s, bh = H - 120 * s, G = area.grid;
  g.save(); g.fillStyle = "rgba(9,8,8,.86)"; g.fillRect(bx, by, bw, bh); g.strokeStyle = "rgba(217,169,78,.45)"; g.lineWidth = 1; g.strokeRect(bx, by, bw, bh);
  g.beginPath(); g.rect(bx, by, bw, bh); g.clip();
  if (!G || !poi || poi.zone !== area.zone) { text(area.bin ? t.mapNone : t.mapNoData, bx + bw / 2, by + bh / 2, 16 * s, "#ece6da"); g.restore(); return; }
  const feet = nav.me[2] - 95, C = NavMesh.CELL;
  if (!area.img || (Math.abs(feet - area.imgZ) > 200 && now - area.imgAt > 1000)) { area.img = areaPicture(feet); area.imgZ = feet; area.imgAt = now; }
  // around you: 160 m from top to bottom; the whole area: as much as fits
  const whole = area.view === 2, k = whole ? Math.min((bw - 40 * s) / (G.H * C), (bh - 40 * s) / (G.W * C)) : bh / 16000;
  const mx = whole ? (G.cx0 + G.W / 2) * C : nav.me[0], my = whole ? (G.cy0 + G.H / 2) * C : nav.me[1], ox = bx + bw / 2, oy = by + bh / 2;
  const at = (p) => [ox + (p[1] - my) * k, oy - (p[0] - mx) * k];
  const [ix, iy] = at([(G.cx0 + G.W) * C, G.cy0 * C]); g.imageSmoothingEnabled = true; g.drawImage(area.img, ix, iy, G.H * C * k, G.W * C * k);
  if (trail && trail.zone === area.zone) { // where you've all been
    g.beginPath(); for (const p of trail.pts) { const q = p[3] >= 0 && trail.pts[p[3]]; if (!q || Math.abs(p[2]) > 1e6 || Math.abs(q[2]) > 1e6) continue; g.moveTo(...at(q)); g.lineTo(...at(p)); }
    g.strokeStyle = "rgba(127,207,131,.55)"; g.lineWidth = 2 * s; g.stroke();
  }
  if (w) { g.beginPath(); w.forEach((p, i) => (i ? g.lineTo(...at(p)) : g.moveTo(...at(p)))); g.lineJoin = "round"; g.strokeStyle = INK; g.lineWidth = 6 * s; g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 3 * s; g.stroke(); }
  for (const l of poi.links || []) { if (!l.label) continue; const [x, y] = at(l.p); g.fillStyle = "#9ec7ff"; g.strokeStyle = INK; g.lineWidth = 2; g.fillRect(x - 4 * s, y - 4 * s, 8 * s, 8 * s); g.strokeRect(x - 4 * s, y - 4 * s, 8 * s, 8 * s); text(l.label, x, y - 13 * s, 12 * s, "#cfe2ff"); }
  for (const a of poi.acts || []) if (a.open === false) { const [x, y] = at(a.p); g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = /Rare/.test(a.c) ? "#ffd76a" : "#cdbb93"; g.strokeStyle = INK; g.lineWidth = 2; g.fillRect(-4 * s, -4 * s, 8 * s, 8 * s); g.strokeRect(-4 * s, -4 * s, 8 * s, 8 * s); g.restore(); }
  for (const m of enemies) { const [x, y] = at(m.p), [color, r] = RANK[m.card.rank]; dotAt(x, y, r * s, color, m.on); if (m.card.rank !== "plain") text(m.card.name, x, y - 13 * s, 11 * s, color); }
  for (const tg of all) if (!tg.chest) { const [x, y] = at(tg.p); diamond(x, y, 9 * s, tg.main, (now % 1400) / 1400); text(tg.label, x, y + 18 * s, 13 * s, "#fff"); }
  const [x, y] = at(nav.me), yaw = nav.cam[4] * D; arrow(x, y, Math.atan2(-Math.cos(yaw), Math.sin(yaw)), 12 * s);
  text(whole ? t.mapWhole : t.mapNear, bx + 16 * s, by + 20 * s, 14 * s, GOLD, "left"); text("Ctrl+Shift+K", bx + bw - 16 * s, by + 20 * s, 12 * s, "#b3ab9d", "right");
  g.restore();
}
if (window.hud.onMap) window.hud.onMap(() => { area.view = (area.view + 1) % 3; });
