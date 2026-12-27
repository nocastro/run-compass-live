"use strict";
/* In the marks window (ui/marks.html), next to marks.js: the area's floors, who's around you, and what's drawn from them.
   - the way over the floors, for where nobody has walked yet (floorWay; the grid and the search are in nav-mesh.js);
   - the map of the whole area (its key, F7: around you, the whole area, off);
   - the enemies near you on the game's minimap, and a card on the one you face (bestiary.js).
   Needs data/ (reader/game-data.mjs). Without it only this is missing. */
const area = { index: null, bin: null, enemies: null, pieces: "", zone: 0, grid: null, trailN: 0, flows: new Map(), mon: null, monAt: 0, view: 0, img: null, imgZ: NaN, imgAt: 0, hits: new Map(), stops: new Map(), lifts: [], flights: "", flying: false, foot: null, footAt: 0 };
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
  if (m.t === "mon") { const now = performance.now(); area.mon = Bestiary.follow(area.mon || [], m.list, (now - area.monAt) / 1000); area.monAt = now; areaHits(now); }
  else if (m.t === "map") { const s = JSON.stringify(m.pieces); if (s === area.pieces && m.zone === area.zone) return; if (m.zone !== area.zone) { area.stops.clear(); area.lifts = []; area.flights = ""; area.flying = false; area.foot = null; } area.pieces = s; area.zone = m.zone; areaBuild(); }
}
/** The lifts' stops: marks that stay put (a lift on its way has one too, that moves). */
function areaLifts() {
  if (!poi || poi.zone !== area.zone) return;
  for (const i of poi.icons || []) if (/^Elevator/.test(i.k)) { const k = i.p.map((v) => Math.round(v / 50)).join(","), s = area.stops.get(k) || { p: i.p, n: 0 }; s.n++; area.stops.set(k, s); }
  const now = NavMesh.lifts([...area.stops.values()].filter((s) => s.n > 2).map((s) => s.p));
  const air = JSON.stringify({ gliders: poi.gliders || [], air: poi.air || [], shut: (poi.acts || []).filter((a) => a.shut).map((a) => a.p), hops: (model && model.hops) || [] }); // the game brings them in as you go; doors open
  if (now.length !== area.lifts.length || air !== area.flights) { area.lifts = now; area.flights = air; areaBuild(); }
}
/** Are you on a glider? The game's lines don't say: you left the floor by one, and haven't been on a floor since. */
function areaFlying() {
  const now = performance.now(); if (!area.grid || !area.grid.fly.length || now - area.footAt < 150) return; area.footAt = now;
  if (NavMesh.near(area.grid, nav.me, 150, 200) >= 0) { area.flying = false; area.foot = nav.me; }
  else if (!area.flying && area.foot) { area.flying = area.grid.fly.some((f) => f.foot !== undefined && Math.hypot(f.x - area.foot[0], f.y - area.foot[1], f.foot - area.foot[2]) < 1000); if (!area.flying) area.foot = null; }
}
/** The grid of the area you're in; where people walked counts as connected. */
function areaBuild() {
  area.flows.clear(); area.img = null; area.grid = null;
  if (!area.bin || !area.pieces) return;
  const floors = JSON.parse(area.pieces).filter((p) => area.index[p[0]]).map((p) => NavMesh.place(p, areaFloor(p[0])));
  const tr = trail && trail.zone === area.zone ? trail.pts : [], ok = (p) => Math.abs(p[2]) < 1e6;
  area.trailN = tr.length;
  area.grid = floors.length ? NavMesh.build(floors, tr.filter((p) => p[3] >= 0 && tr[p[3]] && ok(p) && ok(tr[p[3]])).map((p) => [p, tr[p[3]]]).concat(area.lifts), area.flights ? JSON.parse(area.flights) : {}) : null;
}
/** The way from you to p over the floors: points at the height of players' middles, like the trail's; .unsure when it crosses a gap. Or null. */
function floorWay(p) {
  if (!poi || poi.zone !== area.zone) return null;
  if (trail && trail.zone === area.zone && trail.pts.length > area.trailN + 25) areaBuild(); // new ground walked
  if (!area.grid) return null;
  const k = p.map((v) => Math.round(v / 50)).join(",");
  if (!area.flows.has(k)) { if (area.flows.size > 5) area.flows.delete(area.flows.keys().next().value); area.flows.set(k, NavMesh.flow(area.grid, p)); }
  const f = area.flows.get(k); let r = f && NavMesh.way(area.grid, f, nav.me, area.flying);
  if (!r && !area.flying) { // no way there is known: as near as the floor goes, and from there straight at it
    const edge = area.edge && area.edge.k === k && area.edge.grid === area.grid ? area.edge : null; r = edge && NavMesh.way(area.grid, edge.flow, nav.me);
    if (!r) { const q = NavMesh.toward(area.grid, nav.me, p), flow = q && NavMesh.flow(area.grid, q); if (!flow) return null; area.edge = { k, grid: area.grid, flow }; r = NavMesh.way(area.grid, flow, nav.me); }
    if (r) r.unsure = r.partial = true;
  }
  if (!r) return null;
  const w = [nav.me]; // a point every 3 m at most: only the next stretch is drawn on the floor
  for (const q of [...r.pts.slice(1).map((q) => [q[0], q[1], q[2] + 95]), p]) {
    const from = w[w.length - 1], n = Math.ceil(Math.hypot(...sub(q, from)) / 300);
    for (let i = 1; i <= n; i++) w.push(from.map((v, j) => v + ((q[j] - v) * i) / n));
  }
  w.unsure = r.unsure; w.partial = r.partial; w.fly = r.fly && { do: r.fly.do, p: [r.fly.p[0], r.fly.p[1], r.fly.p[2] + 95] }; return w;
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
  const t = Math.min(0.25, (performance.now() - area.monAt) / 1000); // where it is by now: the reader says it 5 times a second
  return area.mon.filter(Bestiary.hostile).map((m) => { const p = m.p.map((v, i) => v + m.v[i] * t); return { ...m, p, card: areaCard(m), d: Math.hypot(...sub(p, nav.me)) }; }).filter((m) => m.card);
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
/** Who you shot: hurt while you aim at it (within 10°, or its own width up close), so not what a friend or a fire does to another.
    It keeps its words until it dies: area.hits, by id, { at, seen }. */
function areaHits(now) {
  let best = null, score = 1;
  for (const m of area.mon) {
    const h = area.hits.get(m.id); if (h) h.seen = now; if (!m.hurt || !nav || !Bestiary.hostile(m)) continue;
    const sc = toScreen(m.p, innerWidth, innerHeight), off = sc.x > 0 ? Math.atan2(Math.hypot(sc.y, sc.z), sc.x) / D / Math.max(10, Math.atan2(150, sc.x) / D) : 9;
    if (off < score) { score = off; best = m; }
  }
  if (best) area.hits.set(best.id, { at: now, seen: now });
  for (const [id, h] of area.hits) if (now - h.seen > 3000) area.hits.delete(id); // dead, or far behind
}
/** The one the card is about: the last one you shot that's still there. */
function areaFacing(list) { return list.filter((m) => m.d < 6000 && area.hits.has(m.id)).sort((a, b) => area.hits.get(b.id).at - area.hits.get(a.id).at)[0] || null; }
/** Over each enemy you shot, where to hit it. */
function drawSpots(list, W, H, s, mb) {
  const { say } = words(), T = labels();
  for (const m of [...list].sort((a, b) => a.d - b.d)) {
    if (m.d > 6000 || !area.hits.has(m.id) || !m.card.spot) continue;
    const t = toScreen([m.p[0], m.p[1], m.p[2] + 150], W, H); if (t.x < 60 || !free(t.sx, t.sy, W, H, s, mb)) continue;
    T.put(m.card.bare ? say("No weak spot") : `${say("Weak spot")}: ${m.card.spot}`, t.sx, t.sy, 14 * s, m.card.bare ? GREY : "#dcbcff", "center");
  }
  T.draw();
}
function wrap(str, width) {
  const out = []; let line = "";
  for (const w of String(str).split(" ")) { const t = line ? line + " " + w : w; if (line && g.measureText(t).width > width) { out.push(line); line = w; } else line = t; }
  return line ? [...out, line] : out;
}
/** Who you face: its health, weak spot, what hurts it. As the game writes its objectives: a bar at the side, the name, grey words
    with the ones that count in white, on a shade that fades away. The boss the panel already explains doesn't get its advice again. */
function drawCard(m, s, H) {
  const c = m.card, { say } = words(), w = 330 * s, x = 36 * s, rows = [], told = model && model.boss && model.boss.row === c.key, size = 15 * s, lh = 21 * s;
  const add = (label, value, color) => { if (!value) return; g.font = `600 ${size}px ${FACE}`; wrap(label ? `${say(label)}: ${value}` : value, w - 30 * s).forEach((line, i) => rows.push([i || !label ? "" : `${say(label)}: `, i || !label ? line : line.slice(say(label).length + 2), color])); };
  g.save(); add("Weak spot", c.spot, "#dcbcff"); add("Weak to", c.weak.join(", "), WHITE); add("Resists", c.resist.join(", "), GREY); add("Immune to", c.immune.join(", "), "#ff8a76"); if (!told) add("", c.tip, GREY);
  const h = 56 * s + rows.length * lh + (rows.length ? 10 * s : 0), y = H * 0.36, a = mode.prefs.ground, shade = g.createLinearGradient(x, 0, x + w + 60 * s, 0); shade.addColorStop(0, `rgba(0,0,0,${a * 0.85})`); shade.addColorStop(0.6, `rgba(0,0,0,${a * 0.5})`); shade.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = shade; g.fillRect(x, y, w + 60 * s, h); g.fillStyle = c.rank === "plain" ? "#5a5a5a" : RANK[c.rank][0]; g.fillRect(x - 5 * s, y, 4 * s, h);
  text(short(c.name, w - 20 * s, 20 * s), x + 14 * s, y + 20 * s, 20 * s, "#fff", "left");
  g.fillStyle = "rgba(0,0,0,.6)"; g.fillRect(x + 14 * s, y + 38 * s, w - 30 * s, 6 * s); g.fillStyle = "#b8242a"; g.fillRect(x + 15 * s, y + 39 * s, (w - 32 * s) * Math.max(0, Math.min(1, m.hp)), 4 * s); // the game's own red
  rows.forEach(([head, line, color], i) => { const ty = y + 62 * s + i * lh; let tx = x + 14 * s; if (head) { text(head, tx, ty, size, GREY, "left", 500); tx += g.measureText(head).width; } text(line, tx, ty, size, color, "left", head ? 600 : 500); });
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
    const base = [128, 128, 128], to = dz > 0 ? [150, 92, 60] : [62, 92, 140], o = 4 * ((G.W - 1 - x) * G.H + y);
    for (let i = 0; i < 3; i++) px[o + i] = edge ? 150 - 60 * far : (base[i] + (to[i] - base[i]) * far) * 0.42;
    px[o + 3] = edge ? 255 : 215;
  }
  cx.putImageData(im, 0, 0); return c;
}
function drawArea(main, others, w, enemies, W, H, s, mb) {
  const { say } = words(), box = mode.panel, side = box && box.x > W / 2 ? box.x - 14 : Infinity, bx = box && box.x + box.width < W / 2 ? box.x + box.width + 14 : 40 * s, by = 50 * s, bw = Math.min(mb.left - 30 * s, side) - bx, // beside the panel, wherever it is
    bh = H - 100 * s, top = 44 * s, foot = 40 * s, G = area.grid, ox = bx + bw / 2, oy = by + top + (bh - top - foot) / 2, ih = bh - top - foot;
  if (!G || !poi || poi.zone !== area.zone) { // nothing to draw: a line that says so, not a wall
    const why = say(area.bin ? "No map of this area yet" : "Map data missing: run install.bat"); g.font = `600 ${16 * s}px ${FACE}`; const w0 = g.measureText(why).width + 36 * s;
    g.save(); g.fillStyle = `rgba(0,0,0,${mode.prefs.ground})`; g.fillRect(W / 2 - w0 / 2, 40 * s, w0, 40 * s); g.restore(); text(why, W / 2, 60 * s, 16 * s); return;
  }
  g.save(); g.fillStyle = `rgba(8,8,8,${Math.min(mode.prefs.ground, 0.86)})`; g.fillRect(bx, by, bw, bh); g.strokeStyle = "rgba(255,255,255,.13)"; g.lineWidth = 1; g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  const whole = area.view === 2, key = ((mode.prefs && mode.prefs.keys.map) || "").replace("Control", "Ctrl"), yT = by + top / 2, yF = by + bh - foot / 2;
  const plain = (str, x, y, size, color, align, weight = 500) => { g.font = `${weight} ${size}px ${FACE}`; g.textAlign = align; g.textBaseline = "middle"; g.fillStyle = color; g.fillText(str, x, y); return g.measureText(str).width; };
  plain((model && model.place) || "", ox, yT, 19 * s, "#e6e6e6", "center", 600);
  plain(say(whole ? "The whole area" : "Around you"), bx + 18 * s, yT, 15 * s, "#a0a0a0", "left"); plain(`${key}: ${say("next view")}`, bx + bw - 18 * s, yT, 15 * s, "#a0a0a0", "right");
  g.save(); g.beginPath(); g.rect(bx, by + top, bw, ih); g.clip();
  const feet = nav.me[2] - 95, C = NavMesh.CELL, now = performance.now();
  if (!area.img || (Math.abs(feet - area.imgZ) > 200 && now - area.imgAt > 1000)) { area.img = areaPicture(feet); area.imgZ = feet; area.imgAt = now; }
  // around you: 160 m from top to bottom; the whole area: as much as fits
  const k = whole ? Math.min((bw - 40 * s) / (G.H * C), (ih - 40 * s) / (G.W * C)) : ih / 16000, mx = whole ? (G.cx0 + G.W / 2) * C : nav.me[0], my = whole ? (G.cy0 + G.H / 2) * C : nav.me[1];
  const at = (p) => [ox + (p[1] - my) * k, oy - (p[0] - mx) * k], [ix, iy] = at([(G.cx0 + G.W) * C, G.cy0 * C]);
  g.imageSmoothingEnabled = true; g.drawImage(area.img, ix, iy, G.H * C * k, G.W * C * k);
  if (trail && trail.zone === area.zone) { // where you've all been
    g.beginPath(); for (const p of trail.pts) { const q = p[3] >= 0 && trail.pts[p[3]]; if (!q || Math.abs(p[2]) > 1e6 || Math.abs(q[2]) > 1e6) continue; g.moveTo(...at(q)); g.lineTo(...at(p)); }
    g.strokeStyle = "rgba(127,207,131,.45)"; g.lineWidth = 2 * s; g.stroke();
  }
  if (w) wayLine(w, at, 3 * s);
  const T = labels(), L = words(), gp = main && at(main.p), jobs = new Map(((model && model.town) || []).map((e) => [e.who, e.items.filter((i) => i.build)]));
  if (gp) { sign(goalSign(), gp[0], gp[1], 32 * s); T.take([gp[0] - 16 * s, gp[1] - 16 * s, gp[0] + 16 * s, gp[1] + 16 * s]); T.put(short(goalWords(L)[0], 300 * s, 16 * s), gp[0] + 22 * s, gp[1], 16 * s); }
  if (gp && (Math.abs(gp[0] - ox) > bw / 2 || Math.abs(gp[1] - oy) > ih / 2)) { const a = Math.atan2(gp[1] - oy, gp[0] - ox), c = Math.cos(a), v = Math.sin(a), r = Math.min((bw / 2 - 62 * s) / Math.abs(c || 1e-6), (ih / 2 - 62 * s) / Math.abs(v || 1e-6)); sign(goalSign(), ox + c * r, oy + v * r, 32 * s); pointer(ox + c * (r + 34 * s), oy + v * (r + 34 * s), a, 16 * s); } // off the picture: that way
  for (const l of poi.links || []) { const to = (model && model.exits && model.exits[l.name]) || l.label; if (!to) continue; const [x, y] = at(l.p); if (gp && Math.hypot(x - gp[0], y - gp[1]) < 20 * s) continue; const shut = locked(l.p), ours = model && model.exitsBuild && model.exitsBuild[l.name]; sign(shut ? "deny" : "exit", x, y, 22 * s); T.put(shut ? `${to} (${say("Locked")})` : to, x + 16 * s, y, 14 * s, shut ? "#ff8a76" : GREY); if (ours && T.put(short(ours.join(", "), 260 * s, 13.5 * s), x + 34 * s, y + 19 * s, 13.5 * s, VIOLET)) buildMark(x + 23 * s, y + 19 * s, 7.5 * s); } // something of your build is there
  for (const a of poi.acts || []) if (a.main) { const [x, y] = at(a.p); sign("main", x, y, 24 * s); }
  for (const n of poi.people || []) { const who = PEOPLE[n.c]; if (!who) continue; const [x, y] = at(n.p), xs = jobs.get(who) || []; if (gp && Math.hypot(x - gp[0], y - gp[1]) < 12 * s) continue; if (xs.length) buildMark(x, y, 9 * s); else dotAt(x, y, 4.5 * s, "#6d74e0"); T.put(xs.length ? `${L.name(who)}: ${xs[0].text}` : L.name(who), x + 14 * s, y, 14 * s, xs.length ? VIOLET : GREY); }
  for (const t of others) if (!t.chest && !t.who) { const [x, y] = at(t.p); sign(t.sign, x, y, 22 * s, t.color); T.put(t.label, x + 16 * s, y, 14 * s, GREY); }
  for (const a of poi.acts || []) if (a.open === false) sign("spot", ...at(a.p), 15 * s, /Rare/.test(a.c) ? "#ffcf5c" : "");
  for (const m of enemies) { const [x, y] = at(m.p), [color, r] = RANK[m.card.rank]; dotAt(x, y, r * s, color, m.on); if (m.card.rank !== "plain") T.put(m.card.name, x, y - 15 * s, 13.5 * s, color, "center"); }
  const [x, y] = at(nav.me), yaw = nav.cam[4] * D; pointer(x, y, Math.atan2(-Math.cos(yaw), Math.sin(yaw)), 17 * s, GOLD);
  T.draw();
  g.restore();
  // what the marks are
  let lx = bx + 24 * s; const item = (mark, str) => { mark(lx, yF); lx += 14 * s + plain(say(str), lx + 14 * s, yF, 13 * s, "#a0a0a0", "left") + 26 * s; };
  item((a, b) => pointer(a, b, -Math.PI / 2, 11 * s, GOLD), "You"); if (main) item((a, b) => sign(goalSign(), a, b, 20 * s), "Objective"); item((a, b) => sign("exit", a, b, 20 * s), "Exit"); item((a, b) => sign("main", a, b, 20 * s), "Main path"); item((a, b) => sign("spot", a, b, 15 * s), "Chest"); if (model && model.build) item((a, b) => buildMark(a, b, 8 * s), "Your build");
  item((a, b) => { g.strokeStyle = "rgb(127,207,131)"; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(a - 8 * s, b); g.lineTo(a + 8 * s, b); g.stroke(); }, "Where you've been");
  g.restore();
}
/** The people of Ward 13 who have something for you, by their class in the game. */
const PEOPLE = { Ava: "McCabe", Ava_AfterIntro: "McCabe", Rigs: "Rigs", Wallace: "Wallace", Whispers: "Whispers", Cass: "Cass", MudTooth: "Mudtooth", DoctorNorah: "Dr. Norah", Brabus: "Brabus", Reggie: "Reggie", Bo_Ward: "Bo" };
const locked = (p) => ((poi && poi.acts) || []).some((a) => a.lock && Math.hypot(...sub(a.p, p)) < 200);
window.hud.onMap(() => { area.view = (area.view + 1) % 3; });
