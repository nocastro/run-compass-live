"use strict";
/* Marks where to go, over the game: in the world (projected with the game's own camera) and on the game's minimap (projected
   with the camera that films it). Never stores or changes anything.
   - nav lines (scripts/live-reader.ps1, ~30 a second): you (me), the game's camera (cam: x, y, z, pitch, yaw, roll, fov) and the
     minimap's camera (mm: rotation quaternion, position, fov, render target size). The minimap films a model of the area: the
     world at 1:100, 10000 units below it (ExplorableMinimapModel).
   - poi lines (once a second): the game's own marks in the area you're in (icons), and its ways out with where they lead (links).
   - the overlay's model (follow.js flModel): what to mark for the step you're on (nav) and the words for it (t). */
const cv = document.getElementById("c"), g = cv.getContext("2d");
let nav = null, navAt = 0, poi = null, model = null, trail = null;

window.hud.onNav((line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m.t === "nav") { nav = m; navAt = performance.now(); } else if (m.t === "poi") poi = m; else if (m.t === "trail") trail = trailGraph(m); else areaLine(m);
});
window.hud.onModel((m) => { model = m; });

const D = Math.PI / 180;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The game's camera: where a point of the world is on the screen. x: how far in front (<= 0: behind you). */
function toScreen(p, W, H) {
  const [cx, cy, cz, pitch, yaw, , fov] = nav.cam;
  const cp = Math.cos(pitch * D), sp = Math.sin(pitch * D), cyw = Math.cos(yaw * D), syw = Math.sin(yaw * D);
  const F = [cp * cyw, cp * syw, sp], R = [-syw, cyw, 0], U = [-sp * cyw, -sp * syw, cp];
  const d = sub(p, [cx, cy, cz]), x = dot(d, F), y = dot(d, R), z = dot(d, U), f = W / 2 / Math.tan((fov / 2) * D); // fov: across
  return { x, y, z, sx: W / 2 + (y / x) * f, sy: H / 2 - (z / x) * f };
}
/** The minimap's camera: where a point of the world is on the game's minimap (u, v from 0 to 1 across its picture). */
function rotate(q, v) {
  const [qx, qy, qz, qw] = q, [x, y, z] = v;
  const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
  return [ix * qw - iw * qx - iy * qz + iz * qy, iy * qw - iw * qy - iz * qx + ix * qz, iz * qw - iw * qz - ix * qy + iy * qx];
}
function toMinimap(p) {
  const mm = nav.mm; if (!mm) return null;
  const q = mm.slice(0, 4), t = mm.slice(4, 7), tan = Math.tan((mm[7] / 2) * D);
  const d = sub([p[0] / 100, p[1] / 100, p[2] / 100 - 10000], t);
  const x = dot(d, rotate(q, [1, 0, 0])), y = dot(d, rotate(q, [0, 1, 0])), z = dot(d, rotate(q, [0, 0, 1]));
  return x > 0.01 ? { u: 0.5 + (0.5 * y) / x / tan, v: 0.5 - (0.5 * z) / x / tan } : null;
}
/* The way: along where you and the others in your game have walked (the reader's trail: a point every 2.5 m, each linked to
   the one before). Trails that cross (points 3 m apart on one floor) join, so a way can be put together from bits walked by
   different players at different times. Doors, stairs and lifts are on it because somebody went through them. */
function trailGraph(m) {
  const pts = m.pts, adj = pts.map(() => []), cell = 300, grid = new Map(), key = (x, y) => x + "," + y;
  const link = (a, b) => { const d = Math.hypot(...sub(pts[a], pts[b])); adj[a].push([b, d]); adj[b].push([a, d]); };
  pts.forEach((p, i) => { if (p[3] >= 0) link(i, p[3]); });
  pts.forEach((p, i) => { const k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  pts.forEach((p, i) => {
    const cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of grid.get(key(cx + dx, cy + dy)) || []) {
      if (j <= i || j === p[3] || pts[j][3] === i) continue;
      if (Math.hypot(p[0] - pts[j][0], p[1] - pts[j][1]) < 300 && Math.abs(p[2] - pts[j][2]) < 150) link(i, j);
    }
  });
  return { zone: m.zone, pts, adj };
}
/** The trail point nearest to p: within r across and dz up or down, or -1. */
function trailNear(tr, p, r, dz) {
  let best = -1, bd = r;
  tr.pts.forEach((q, i) => { if (Math.abs(q[2] - p[2]) > dz) return; const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = i; } });
  return best;
}
/** The way from you to p along the trail: [points..., p], or null when the trail doesn't reach near both. */
function trailWay(p) {
  const tr = trail;
  if (!tr || !poi || tr.zone !== poi.zone || !tr.pts.length) return null;
  const from = trailNear(tr, nav.me, 800, 300), to = trailNear(tr, p, 1500, 600);
  if (from < 0 || to < 0) return null;
  const n = tr.pts.length, dist = new Float64Array(n).fill(Infinity), back = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  const heap = [[0, from]]; dist[from] = 0;
  const push = (x) => { heap.push(x); let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let k = i; if (l < heap.length && heap[l][0] < heap[k][0]) k = l; if (r < heap.length && heap[r][0] < heap[k][0]) k = r; if (k === i) break; [heap[i], heap[k]] = [heap[k], heap[i]]; i = k; } } return top; };
  while (heap.length) {
    const [d, i] = pop(); if (done[i]) continue; done[i] = 1; if (i === to) break;
    for (const [j, w] of tr.adj[i]) if (d + w < dist[j]) { dist[j] = d + w; back[j] = i; push([dist[j], j]); }
  }
  if (!done[to]) return null;
  const way = [p]; for (let i = to; i >= 0; i = back[i]) way.push(tr.pts[i]);
  way.push(nav.me); return way.reverse();
}
/** The walked way, or over the floors (area-map.js) when there's none or that's much shorter and crosses no gap. */
function bestWay(p) {
  const a = trailWay(p), b = floorWay(p);
  return !a || (b && !b.unsure && wayLength(b) * 1.4 < wayLength(a)) ? b : a;
}
let wayFor = "", wayAt = 0, way = null;
/** The way to p, worked out again twice a second at most. */
function wayTo(p) {
  const k = p.map(Math.round).join(","), now = performance.now();
  if (k !== wayFor || now - wayAt > 500) { wayFor = k; wayAt = now; way = bestWay(p); }
  return way;
}
const wayLength = (w) => w.slice(1).reduce((a, q, i) => a + Math.hypot(...sub(q, w[i])), 0);
/** The point on the way `ahead` units from you: where to head for now. */
function wayAhead(w, ahead) {
  let left = ahead;
  for (let i = 1; i < w.length; i++) { const d = Math.hypot(...sub(w[i], w[i - 1])); if (d >= left) { const k = left / d; return w[i - 1].map((v, j) => v + (w[i][j] - v) * k); } left -= d; }
  return w[w.length - 1];
}
/** Where the game draws its minimap: measured at 1920×1080, the game scales its HUD with the screen's height. */
function minimapBox(W, H) {
  const k = H / 1080;
  return { cx: W - 173.5 * k, cy: 169 * k, size: 246 * k, left: W - 300 * k, right: W - 32 * k, top: 40 * k, bottom: 300 * k };
}

/** What to mark now: [{ p, label, sub, main }] */
function targets() {
  const n = model && model.nav, t = (model && model.t) || {};
  if (!poi || !nav) return [];
  // chests near you not opened yet, whatever the step: the 3 nearest within 45 m
  const chests = (poi.acts || []).filter((a) => a.open === false)
    .map((a) => ({ a, d: Math.hypot(...sub(a.p, nav.me)) })).filter((x) => x.d < 4500).sort((x, y) => x.d - y.d).slice(0, 3)
    .map(({ a }) => ({ p: a.p, label: /Rare/.test(a.c) ? t.mkRareChest : t.mkChest, sub: "", main: false, chest: true }));
  if (!n) return chests;
  if (n.mode === "exit") {
    const l = (poi.links || []).find((x) => x.name === n.link);
    return l ? [{ p: l.p, label: n.exitText || n.next, sub: n.next !== n.label ? n.label : "", main: true }, ...chests] : chests;
  }
  const kinds = { Objective: t.mkObjective, QuestItem: t.mkQuest, RareItem: t.mkRare };
  const things = (poi.acts || []).filter((a) => (n.things || []).includes(a.c)).map((a) => ({ p: a.p, label: n.text, sub: "", main: true }));
  return [...things, ...(poi.icons || []).filter((i) => kinds[i.k]).map((i) => ({ p: i.p, label: kinds[i.k], sub: "", main: !things.length && i.k === "Objective" })), ...chests];
}

const GOLD = "#e3c06a", INK = "rgba(10,8,6,.85)";
function diamond(x, y, r, main, pulse) {
  g.save(); g.translate(x, y);
  if (main) { g.beginPath(); g.arc(0, 0, r * (1.6 + 0.5 * pulse), 0, Math.PI * 2); g.strokeStyle = `rgba(227,192,106,${0.55 - 0.45 * pulse})`; g.lineWidth = 2; g.stroke(); }
  g.rotate(Math.PI / 4); g.fillStyle = main ? GOLD : "rgba(227,192,106,.75)"; g.strokeStyle = INK; g.lineWidth = 2.5;
  g.fillRect(-r / 1.6, -r / 1.6, r * 1.25, r * 1.25); g.strokeRect(-r / 1.6, -r / 1.6, r * 1.25, r * 1.25);
  g.restore();
}
function arrow(x, y, ang, r) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.7, r * 0.75); g.lineTo(-r * 0.35, 0); g.lineTo(-r * 0.7, -r * 0.75); g.closePath();
  g.fillStyle = GOLD; g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke(); g.fill(); g.restore();
}
function text(s, x, y, size, color, align = "center") {
  if (!s) return;
  g.font = `600 ${size}px Inter, Segoe UI, sans-serif`; g.textAlign = align; g.textBaseline = "middle";
  g.lineWidth = 4; g.strokeStyle = INK; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y);
}

/** The way on the floor ahead of you (the next 60 m) and on the game's minimap. */
function drawWay(w, W, H, s, mb) {
  const foot = (p) => [p[0], p[1], p[2] - 80]; // the trail is where players' middles were: their feet are lower
  g.save(); g.lineJoin = "round"; g.lineCap = "round";
  // the floor
  let walked = 0; const pts = [];
  for (let i = 0; i < w.length; i++) {
    if (i) walked += Math.hypot(...sub(w[i], w[i - 1]));
    if (walked > 6000) break;
    const sc = toScreen(foot(w[i]), W, H);
    pts.push(sc.x > 30 ? sc : null);
  }
  const line = (width, style, dash) => {
    g.setLineDash(dash); g.lineWidth = width; g.strokeStyle = style; g.beginPath();
    let on = false;
    for (const p of pts) { if (!p) { on = false; continue; } if (on) g.lineTo(p.sx, p.sy); else g.moveTo(p.sx, p.sy); on = true; }
    g.stroke();
  };
  g.beginPath(); g.rect(0, 0, mb.left - 12 * s, H); g.clip();
  line(7 * s, INK, []); line(3.5 * s, "rgba(227,192,106,.9)", [10 * s, 9 * s]);
  g.restore();
  // the minimap
  g.save(); g.beginPath(); g.rect(mb.left + 4 * s, mb.top + 30 * s, mb.right - mb.left - 8 * s, mb.bottom - mb.top - 34 * s); g.clip();
  g.lineJoin = "round"; g.lineCap = "round"; g.beginPath();
  let first = true;
  for (const p of w) { const mp = toMinimap(p); if (!mp) { first = true; continue; } const x = mb.cx + (mp.u - 0.5) * mb.size, y = mb.cy + (mp.v - 0.5) * mb.size; if (first) g.moveTo(x, y); else g.lineTo(x, y); first = false; }
  g.lineWidth = 5 * s; g.strokeStyle = INK; g.stroke(); g.lineWidth = 2.5 * s; g.strokeStyle = GOLD; g.stroke();
  g.restore();
}

/** The boss's weak spots still there (the reader's poi.weak: the Labyrinth Sentinel's cubes), when you're at the fight
    (within 80 m): a violet reticle on each, an arrow at the edge for the ones off the screen, a dot on the minimap, and how
    many are left. While they're there, they're all that's marked: the way and the step's mark would only be in the way. */
const VIOLET = "#c98bff";
function drawWeak(W, H, s, mb, pulse) {
  const pts = (poi && poi.weak || []).filter((p) => Math.hypot(...sub(p, nav.me)) < 8000);
  if (!pts.length) return false;
  const m = 60 * s, cx = (mb.left - 24 * s) / 2, cy = H / 2;
  for (const p of pts) {
    const sc = toScreen(p, W, H);
    if (sc.x > 1 && sc.sx > m && sc.sx < mb.left - m && sc.sy > m && sc.sy < H - m) {
      const r = 13 * s;
      g.save(); g.translate(sc.sx, sc.sy); g.lineWidth = 3 * s;
      g.strokeStyle = INK; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = VIOLET; g.lineWidth = 2 * s; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = `rgba(201,139,255,${0.7 - 0.6 * pulse})`; g.beginPath(); g.arc(0, 0, r * (1.4 + 0.6 * pulse), 0, Math.PI * 2); g.stroke();
      g.strokeStyle = VIOLET; g.lineWidth = 2 * s; g.beginPath();
      for (const [a, b] of [[r * 0.4, r * 1.6], [-r * 0.4, -r * 1.6]]) { g.moveTo(a, 0); g.lineTo(b, 0); g.moveTo(0, a); g.lineTo(0, b); }
      g.stroke(); g.restore();
    } else {
      const ang = Math.atan2(-sc.z, sc.y), rx = cx - m, ry = H / 2 - m;
      const k = Math.min(rx / Math.abs(Math.cos(ang) || 1e-6), ry / Math.abs(Math.sin(ang) || 1e-6));
      g.save(); g.translate(cx + Math.cos(ang) * k, cy + Math.sin(ang) * k); g.rotate(ang);
      g.beginPath(); g.moveTo(11 * s, 0); g.lineTo(-8 * s, 8 * s); g.lineTo(-4 * s, 0); g.lineTo(-8 * s, -8 * s); g.closePath();
      g.fillStyle = VIOLET; g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke(); g.fill(); g.restore();
    }
    const mp = toMinimap(p);
    if (mp) {
      const x = mb.cx + (mp.u - 0.5) * mb.size, y = mb.cy + (mp.v - 0.5) * mb.size;
      if (x > mb.left + 12 * s && x < mb.right - 12 * s && y > mb.top + 34 * s && y < mb.bottom - 12 * s) { g.beginPath(); g.arc(x, y, 4 * s, 0, Math.PI * 2); g.fillStyle = VIOLET; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); }
    }
  }
  const t = (model && model.t) || {}, say = (pts.length === 1 ? t.weakOne : t.weakMany) || "{n}";
  text(say.replace("{n}", pts.length), cx, 120 * s, 18 * s, VIOLET);
  return true;
}

function draw(now) {  const W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  if (!nav || now - navAt > 1500) return requestAnimationFrame(draw); // no game, loading, or the reader stopped
  const pulse = (now % 1400) / 1400, s = H / 1080, mb = minimapBox(W, H);
  const enemies = areaEnemies(), facing = areaFacing(enemies, W, H, now);
  drawRadar(enemies, s, mb);
  if (drawWeak(W, H, s, mb, pulse)) return requestAnimationFrame(draw);
  // nearest first; a name said once (three bells don't need it three times)
  const named = new Set(), all = targets().map((tg) => ({ ...tg, d: Math.hypot(...sub(tg.p, nav.me)) })).sort((a, b) => a.d - b.d);
  // labels stay on the screen and off the game's minimap and Run Compass's panel at the right
  const place = (s0, x, size) => {
    g.font = `600 ${size}px Inter, Segoe UI, sans-serif`;
    const w = g.measureText(s0).width / 2 + 8 * s;
    return Math.max(w, Math.min(x, mb.left - 24 * s - w));
  };
  // the way to the main mark, along the trail: drawn on the floor and on the minimap; its arrow points the way to walk
  const main = all.find((x) => x.main), w = main ? wayTo(main.p) : null;
  if (area.view) { drawArea(all, w, enemies, W, H, s, mb, now); return requestAnimationFrame(draw); }
  if (facing) drawCard(facing, s, H);
  if (w) drawWay(w, W, H, s, mb);
  for (const tg of all) {
    const tw = tg === main ? w : null;
    const meters = Math.round((tw ? wayLength(tw) : tg.d) / 100), dist = `${tw && tw.unsure ? "~" : ""}${meters} m`;
    const label = named.has(tg.label) ? "" : tg.label;
    named.add(tg.label);
    // in the world
    const sc = toScreen(tg.p, W, H), m = 70 * s, aim = tw ? toScreen(wayAhead(tw, 1200), W, H) : sc;
    const inside = sc.x > 1 && sc.sx > m && sc.sx < mb.left - m && sc.sy > m && sc.sy < H - m;
    if (inside) {
      diamond(sc.sx, sc.sy, 11 * s, tg.main, pulse);
      text(label, place(label, sc.sx, 15 * s), sc.sy - 24 * s, 15 * s, "#fff");
      text(tg.sub ? `${tg.sub} · ${dist}` : dist, sc.sx, sc.sy + 22 * s, 13 * s, GOLD);
    } else { // off the screen or behind you: an arrow at the edge, pointing the way to turn
      const cx = (mb.left - 24 * s) / 2, cy = H / 2, rx = cx - m, ry = H / 2 - m;
      const ang = Math.atan2(-aim.z, aim.y);
      const k = Math.min(rx / Math.abs(Math.cos(ang) || 1e-6), ry / Math.abs(Math.sin(ang) || 1e-6));
      const ex = cx + Math.cos(ang) * k, ey = cy + Math.sin(ang) * k;
      arrow(ex, ey, ang, 16 * s);
      const lx = ex - Math.cos(ang) * 44 * s, ly = ey - Math.sin(ang) * 30 * s;
      text(label, place(label, lx, 14 * s), ly - 9 * s, 14 * s, "#fff"); text(dist, place(dist, lx, 12 * s), ly + 9 * s, 12 * s, GOLD);
    }
    // on the game's minimap
    const mp = toMinimap(tg.p);
    if (mp) {
      // the minimap shows ~25 m around you: a thing on it gets a diamond; one past it, only the nearest of its kind, a small
      // pointer on a ring around you (no line across the map: it would cut through the walls the minimap shows)
      const x = mb.cx + (mp.u - 0.5) * mb.size, y = mb.cy + (mp.v - 0.5) * mb.size;
      const inBox = x > mb.left + 12 * s && x < mb.right - 12 * s && y > mb.top + 34 * s && y < mb.bottom - 12 * s;
      if (inBox) diamond(x, y, 7 * s, tg.main, pulse);
      else if (label) {
        const ang = Math.atan2(y - mb.cy, x - mb.cx), rr = 34 * s;
        arrow(mb.cx + Math.cos(ang) * rr, mb.cy + Math.sin(ang) * rr, ang, 7 * s);
      }
    }
  }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
