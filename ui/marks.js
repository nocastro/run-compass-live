"use strict";
/* Over the game: the arrow (which way, how far, how long), the way on the floor, marks in the world and on the game's own
   minimap. The world is projected with the game's camera, the minimap with the camera that films it.
   - nav lines (reader/live-reader.ps1, ~30 a second): you (me), the camera (cam: x, y, z, pitch, yaw, roll, fov) and the
     minimap's camera (mm: rotation, position, fov, picture size). It films a model of the area: the world at 1:100, 10000 lower.
   - poi lines (once a second): the game's own marks (icons), things and chests (acts), ways out (links), the boss's weak spots (weak).
   - the guide's model (src/guide.js): nav.at is where the step you're on is. One arrow, one trail: only ever for that step. */
const cv = document.getElementById("c"), g = cv.getContext("2d");
let nav = null, navAt = 0, poi = null, model = null, trail = null, mode = { mouse: false, fight: false, prefs: null };
const words = () => Words.words((model && model.lang) || "en");

window.hud.onNav((line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m.t === "nav") { nav = m; navAt = performance.now(); } else if (m.t === "poi") { poi = m; areaLifts(); } else if (m.t === "trail") trail = trailGraph(m); else areaLine(m);
});
window.hud.onModel((m) => { model = m; });
window.hud.onMode((x) => { mode = x; });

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
/** The walked way, or over the floors (map.js) when there's none or that's much shorter and crosses no gap. */
function bestWay(p) {
  const a = trailWay(p), b = floorWay(p);
  return !a || (b && !b.unsure && wayLength(b) * 1.4 < wayLength(a)) ? b : a;
}
let wayFor = "", wayAt = 0, way = null;
/** The way to p, worked out again twice a second at most. */
function wayTo(p) {
  const k = p.map(Math.round).join(","), now = performance.now();
  if (k !== wayFor || now - wayAt > 500) { wayFor = k; wayAt = now; way = bestWay(p); }
  return way && fromHere(way);
}
/** The way from where you are this very moment: it starts at the nearest point of its first stretch, so the distance runs down
    with every step instead of jumping each time the way is worked out again. */
function fromHere(w) {
  let best = 1, bd = Infinity, walked = 0;
  for (let i = 1; i < w.length && walked < 1500; i++) {
    const a = w[i - 1], ab = sub(w[i], a), len2 = dot(ab, ab) || 1, t = Math.max(0, Math.min(1, dot(sub(nav.me, a), ab) / len2)), d = Math.hypot(...sub(nav.me, a.map((v, j) => v + ab[j] * t)));
    if (d < bd - 1) { bd = d; best = i; } walked += Math.sqrt(len2);
  }
  const out = [nav.me, ...w.slice(best)]; out.unsure = w.unsure; return out;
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

const GOLD = "#e3c06a", INK = "rgba(10,8,6,.85)", FACE = "'Segoe UI Variable Text', 'Segoe UI', sans-serif";
function diamond(x, y, r, color) {
  g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = color; g.strokeStyle = INK; g.lineWidth = 2;
  g.fillRect(-r / 1.6, -r / 1.6, r * 1.25, r * 1.25); g.strokeRect(-r / 1.6, -r / 1.6, r * 1.25, r * 1.25); g.restore();
}
function pointer(x, y, ang, r, color = GOLD) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.7, r * 0.75); g.lineTo(-r * 0.35, 0); g.lineTo(-r * 0.7, -r * 0.75); g.closePath();
  g.lineJoin = "round"; g.strokeStyle = INK; g.lineWidth = Math.max(2, r * 0.16); g.stroke(); g.fillStyle = color; g.fill(); g.restore();
}
function text(s, x, y, size, color, align = "center", weight = 600) {
  if (!s) return;
  g.font = `${weight} ${size}px ${FACE}`; g.textAlign = align; g.textBaseline = "middle"; g.lineJoin = "round";
  g.lineWidth = Math.max(3, size * 0.24); g.strokeStyle = INK; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y);
}

// ---------------------------------------------------------------- the way on the floor and the minimap
const foot = (p) => [p[0], p[1], p[2] - 80]; // the ways go through players' middles: their feet are lower
/** Chevrons lying on the floor, from a few steps ahead, fading with distance; they drift the way you go. Or one plain line. */
function drawFloor(w, W, H, s, look, now) {
  const from = 350, to = look === "line" ? 4500 : 3000, gap = 260, alpha = (d) => Math.min(1, (d - from) / 250) * Math.min(1, (to - d) / 1200);
  g.save(); g.lineCap = "round"; g.lineJoin = "round";
  if (look === "line") {
    const bits = []; let d = 0, prev = null;
    for (let i = 1; i < w.length && d < to; i++) {
      const len = Math.hypot(...sub(w[i], w[i - 1])), n = Math.max(1, Math.ceil(len / 150));
      for (let k = 1; k <= n && d < to; k++) {
        d += len / n; const sc = toScreen(foot(w[i - 1].map((v, j) => v + ((w[i][j] - v) * k) / n)), W, H), q = sc.x > 40 && d > from ? sc : null;
        if (q && prev) bits.push([prev, q, 0.9 * Math.max(0, alpha(d))]); prev = q;
      }
    }
    g.lineCap = "butt"; // all of the dark edge first, or it would show as beads between the bits
    for (const [wd, c] of [[6, "10,8,6"], [3, "227,192,106"]]) for (const [a, b, o] of bits) { g.beginPath(); g.moveTo(a.sx, a.sy); g.lineTo(b.sx, b.sy); g.lineWidth = wd * s; g.strokeStyle = `rgba(${c},${o})`; g.stroke(); }
  } else {
    // counted from the end of the way, so they stay put on the floor as you walk over them
    const len = wayLength(w), first = (len % gap) + (reduced ? 0 : (now / 1600) % 1) * gap;
    for (let d = first; d < Math.min(to, len - 100); d += gap) {
      const a = alpha(d); if (a <= 0) continue;
      const p = wayAhead(w, d), q = wayAhead(w, d + 60), dir = Math.atan2(q[1] - p[1], q[0] - p[0]), f = foot(p);
      const pt = (fw, side) => toScreen([f[0] + Math.cos(dir) * fw - Math.sin(dir) * side, f[1] + Math.sin(dir) * fw + Math.cos(dir) * side, f[2]], W, H);
      const L = pt(-22, -34), T = pt(22, 0), R = pt(-22, 34); if (L.x < 40 || T.x < 40 || R.x < 40) continue;
      const k = Math.max(1.6 * s, Math.min(7 * s, (900 * s) / T.x * 4));
      for (const [wd, c] of [[k * 1.9, "10,8,6"], [k, "227,192,106"]]) { g.beginPath(); g.moveTo(L.sx, L.sy); g.lineTo(T.sx, T.sy); g.lineTo(R.sx, R.sy); g.lineWidth = wd; g.strokeStyle = `rgba(${c},${0.85 * a})`; g.stroke(); }
    }
  }
  g.restore();
}
const onMinimap = (p, s, mb) => { const mp = toMinimap(p); if (!mp) return null; const x = mb.cx + (mp.u - 0.5) * mb.size, y = mb.cy + (mp.v - 0.5) * mb.size; return { x, y, inside: x > mb.left + 12 * s && x < mb.right - 12 * s && y > mb.top + 34 * s && y < mb.bottom - 12 * s }; };
function drawMinimapWay(w, s, mb) {
  g.save(); g.beginPath(); g.rect(mb.left + 4 * s, mb.top + 30 * s, mb.right - mb.left - 8 * s, mb.bottom - mb.top - 34 * s); g.clip(); g.lineJoin = "round"; g.lineCap = "round"; g.beginPath();
  let on = false; for (const p of w) { const m = onMinimap(p, s, mb); if (!m) { on = false; continue; } if (on) g.lineTo(m.x, m.y); else g.moveTo(m.x, m.y); on = true; }
  g.lineWidth = 5 * s; g.strokeStyle = INK; g.stroke(); g.lineWidth = 2.5 * s; g.strokeStyle = GOLD; g.stroke(); g.restore();
}

// ---------------------------------------------------------------- the arrow
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const arrow = { id: "", yaw: 0, vel: 0, at: 0, dist: 0, speed: 0, eta: "", etaAt: 0, near: 0, there: false, x: 0, y: 0, from: 0, fromAt: 0 };
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Where the arrow is: where you put it, or near the top, in the middle. */
function arrowSpot(W, H) { const p = mode.prefs || {}; return drag || [(p.arrowX ?? 0.5) * W, (p.arrowY ?? 0.13) * H]; }
/** How long to get there at the pace you're closing in: steady, in steps, and nothing while you aren't getting closer. */
function etaText(meters, speed) { if (speed < 0.8) return ""; const t = meters / speed; if (t > 900) return ""; return t < 60 ? `${Math.max(5, Math.ceil(t / 5) * 5)} s` : `${Math.round(t / 60)} min`; }
function drawArrow(aim, dist, unsure, label, W, H, s, now) {
  const A = arrow, id = model.nav.id, dt = Math.min(0.1, (now - A.at) / 1000), [x, y] = arrowSpot(W, H); A.x = x; A.y = y;
  const world = Math.atan2(aim[1] - nav.me[1], aim[0] - nav.me[0]);
  if (A.id !== id || now - A.at > 1000) Object.assign(A, { id, yaw: world, vel: 0, from: dist, fromAt: now, speed: 0, eta: "", etaAt: now, near: 0, there: false });
  else {
    // turned by a spring that never overshoots; the camera's own turning isn't smoothed, so it doesn't lag behind the mouse
    const f = 9, off = turn(world - A.yaw); if (reduced) A.yaw = world; else { A.vel += (f * f * off - 2 * f * A.vel) * dt; A.yaw = turn(A.yaw + A.vel * dt); }
    if (now - A.fromAt > 500) { const v = (A.from - dist) / 100 / ((now - A.fromAt) / 1000); if (Math.abs(v) < 15) A.speed += (v - A.speed) * 0.3; A.from = dist; A.fromAt = now; } // faster than anyone runs: the way changed
  }
  A.at = now; A.dist = dist;
  const rise = aim[2] - nav.me[2], lift = Math.abs(rise) > 200 && Math.hypot(aim[0] - nav.me[0], aim[1] - nav.me[1]) < 250; // the way goes straight up or down from here
  const m = dist / 100; A.there = A.there ? m < 6 : m < 3.5; // a little farther to leave than to arrive: it doesn't flicker
  A.near += ((A.there ? 1 : 0) - A.near) * Math.min(1, dt * 10);
  if (now - A.etaAt > 1500) { A.etaAt = now; A.eta = etaText(m, A.speed); }
  const ang = lift ? (rise > 0 ? -1 : 1) * Math.PI / 2 : turn(A.yaw - nav.cam[4] * D) - Math.PI / 2, r = 30 * s, close = Math.max(0, Math.min(1, 1 - (m - 10) / 50));
  const mix = (a, b) => Math.round(a + (b - a) * close), color = `rgb(${mix(227, 143)},${mix(192, 214)},${mix(106, 148)})`; // gold far, green close
  if (A.near < 0.98) {
    g.save(); g.globalAlpha *= 1 - A.near; g.translate(x, y); g.scale(1, 0.82); g.rotate(ang); g.lineJoin = "round"; // tipped back a little: it points along the ground
    g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.62, r * 0.7); g.lineTo(-r * 0.3, 0); g.lineTo(-r * 0.62, -r * 0.7); g.closePath(); g.lineWidth = 5 * s; g.strokeStyle = INK; g.stroke(); g.fillStyle = color; g.fill();
    g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.62, r * 0.7); g.lineTo(-r * 0.3, 0); g.closePath(); g.fillStyle = "rgba(20,14,4,.24)"; g.fill(); g.restore(); // one side in shade
  }
  if (A.near > 0.02) {
    g.save(); g.globalAlpha *= A.near; g.translate(x, y); g.lineCap = g.lineJoin = "round";
    for (const [wd, c] of [[8 * s, INK], [3.5 * s, "#8fd694"]]) { g.lineWidth = wd; g.strokeStyle = c; g.beginPath(); g.arc(0, 0, 21 * s, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(-9 * s, 1 * s); g.lineTo(-2.5 * s, 7.500 * s); g.lineTo(9.500 * s, -6.500 * s); g.stroke(); }
    g.restore();
  }
  text(A.there ? "" : `${unsure ? "~" : ""}${m < 100 ? Math.round(m) : Math.round(m / 5) * 5} m${A.eta ? `  ${A.eta}` : ""}`, x, y + 42 * s, 17 * s, "#fff6e4", "center", 650);
  text(short(lift ? words().say(rise > 0 ? "Take the lift up" : "Take the lift down") : label, 340 * s, 14 * s), x, y + 64 * s, 14 * s, "#e9e1d2");
}
function short(str, width, size) { g.font = `600 ${size}px ${FACE}`; if (g.measureText(str).width <= width) return str; let t = str; while (t && g.measureText(t + "…").width > width) t = t.slice(0, -1); return t.trimEnd() + "…"; }

// ---------------------------------------------------------------- in the world
/** What else is worth a mark near you: the game's own marks, and the 3 nearest closed chests. */
function around() {
  if (!poi || !nav) return [];
  const { say } = words(), d = (p) => Math.hypot(...sub(p, nav.me)), at = model && model.nav && model.nav.at;
  const kinds = { QuestItem: "Quest item", RareItem: "Rare item", Objective: "Objective" }, elsewhere = (p) => !at || Math.hypot(...sub(p, at)) > 300; // not where the arrow leads already
  const icons = (poi.icons || []).filter((i) => kinds[i.k] && elsewhere(i.p)).map((i) => ({ p: i.p, d: d(i.p), label: say(kinds[i.k]), color: "#fff0c2" })).filter((x) => x.d < 9000);
  const chests = !mode.prefs || !mode.prefs.chests ? [] : (poi.acts || []).filter((a) => a.open === false && elsewhere(a.p)).map((a) => ({ p: a.p, d: d(a.p), label: say(/Rare/.test(a.c) ? "Rare chest" : "Chest"), color: /Rare/.test(a.c) ? "#ffd76a" : "#cdbb93", chest: true })).filter((x) => x.d < 4500).sort((a, b) => a.d - b.d).slice(0, 3);
  return [...icons, ...chests];
}
/** A mark where it is. Its name only when you look at it: the rest of the time it's just a small diamond. Nothing at the edges: the arrow leads. */
function drawMark(t, W, H, s, mb, main) {
  const sc = toScreen(t.p, W, H);
  if (sc.x > 100 && sc.sx > 0 && sc.sx < W && sc.sy > 0 && sc.sy < H && !(sc.sx > mb.left - 20 * s && sc.sy < mb.bottom)) {
    const looking = Math.hypot(sc.sx - W / 2, sc.sy - H / 2) < 130 * s;
    diamond(sc.sx, sc.sy, (main ? 11 : 7) * s, t.color);
    if (looking && !main) text(`${t.label}  ${Math.round(t.d / 100)} m`, sc.sx, sc.sy - 22 * s, 13 * s, "#fff6e4");
  }
  const m = onMinimap(t.p, s, mb);
  if (m && m.inside) diamond(m.x, m.y, (main ? 7 : 4.500) * s, t.color);
  else if (m && main) { const a = Math.atan2(m.y - mb.cy, m.x - mb.cx); pointer(mb.cx + Math.cos(a) * 34 * s, mb.cy + Math.sin(a) * 34 * s, a, 7 * s); }
}

/** The boss's weak spots still there (the reader's poi.weak: the Labyrinth Sentinel's cubes), when you're at the fight
    (within 80 m): a violet reticle on each, an arrow at the edge for the ones off the screen, a dot on the minimap, and how
    many are left. While they're there, they're all that's marked: the way and the step's mark would only be in the way. */
const VIOLET = "#c98bff";
function drawWeak(W, H, s, mb, pulse) {
  const pts = (poi && poi.weak || []).filter((p) => Math.hypot(...sub(p, nav.me)) < 8000);
  if (!pts.length) return false;
  const m = 60 * s, cx = W / 2, cy = H / 2;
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
  text(words().sayN(pts.length, "{n} weak spot left", "{n} weak spots left"), cx, 120 * s, 18 * s, VIOLET);
  return true;
}

let calmed = 0, fightAt = -1e9, fighting = false;
function draw(now) {
  requestAnimationFrame(draw);
  const W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1, P = mode.prefs;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  if (!P) return;
  const s = H / 1080, mb = minimapBox(W, H), playing = nav && now - navAt < 1500;
  if (mode.mouse) { g.fillStyle = "rgba(8,7,6,.35)"; g.fillRect(0, 0, W, H); } // the mouse is ours now
  if (!playing) { if (mode.mouse) sampleArrow(W, H, s); return; } // no game, loading, or the reader stopped
  const enemies = areaEnemies(); if (enemies.some((m) => m.on && m.d < 4000)) fightAt = now;
  if (fighting !== now - fightAt < 3000) { fighting = !fighting; window.hud.fight(fighting); }
  const pulse = reduced ? 0.4 : (now % 1400) / 1400, goal = model && model.nav, at = goal && goal.at, w = at ? wayTo(at) : null, others = around();
  calmed += ((fighting && P.calm ? 1 : 0) - calmed) * 0.08; // in a fight the guide steps back; the enemies' marks don't
  const main = at && { p: at, label: goal.text, color: GOLD, d: Math.hypot(...sub(at, nav.me)) };
  if (area.view && !mode.mouse) return drawArea(main, others, w, enemies, W, H, s, mb);
  if (P.radar) drawRadar(enemies, s, mb);
  const facing = areaFacing(enemies, W, H, now), weak = drawWeak(W, H, s, mb, pulse);
  if (facing && (P.card === "all" || (P.card === "strong" && facing.card.rank !== "plain"))) drawCard(facing, s, H);
  if (weak) { if (mode.mouse) sampleArrow(W, H, s); return; }
  if (w && P.trail !== "off" && calmed < 0.95) { g.globalAlpha = 1 - calmed; drawFloor(w, W, H, s, P.trail, now); g.globalAlpha = 1; }
  if (w) drawMinimapWay(w, s, mb);
  for (const t of others) drawMark(t, W, H, s, mb, false);
  if (main) drawMark(main, W, H, s, mb, true);
  if (main && P.arrow) { g.globalAlpha = 1 - 0.55 * calmed; drawArrow(w ? wayAhead(w, 900) : at, w ? wayLength(w) : main.d, !w || w.unsure, w ? goal.text : `${goal.text} (${words().say("straight line")})`, W, H, s, now); g.globalAlpha = 1; }
  else if (mode.mouse && P.arrow) sampleArrow(W, H, s);
  if (mode.mouse && P.arrow) grip(W, H, s);
}
/** With the mouse: the arrow shows where it goes even when there's nothing to point at. */
function sampleArrow(W, H, s) { if (!mode.prefs.arrow) return; const [x, y] = arrowSpot(W, H); arrow.x = x; arrow.y = y; pointer(x, y, -Math.PI / 2, 30 * s); grip(W, H, s); }
function grip(W, H, s) { g.save(); g.strokeStyle = GOLD; g.lineWidth = 1.5; g.setLineDash([5, 5]); g.beginPath(); g.roundRect(arrow.x - 70 * s, arrow.y - 45 * s, 140 * s, 125 * s, 10 * s); g.stroke(); g.restore(); }

// ---- the mouse, while the panel is in use: drag the arrow; a click anywhere else goes back to the game
let drag = null, held = null;
const overArrow = (e) => mode.prefs && mode.prefs.arrow && Math.abs(e.clientX - arrow.x) < (70 * innerHeight) / 1080 && e.clientY > arrow.y - (45 * innerHeight) / 1080 && e.clientY < arrow.y + (80 * innerHeight) / 1080;
cv.addEventListener("pointerdown", (e) => {
  if (!mode.mouse) return;
  if (!overArrow(e)) return window.hud.mouse(false);
  held = [e.clientX - arrow.x, e.clientY - arrow.y]; cv.setPointerCapture(e.pointerId); window.hud.touch();
});
cv.addEventListener("pointermove", (e) => {
  cv.style.cursor = mode.mouse && (held || overArrow(e)) ? "move" : "default";
  if (held) drag = [Math.max(80, Math.min(innerWidth - 80, e.clientX - held[0])), Math.max(50, Math.min(innerHeight - 90, e.clientY - held[1]))];
});
cv.addEventListener("pointerup", () => { if (drag) { const [x, y] = drag; mode.prefs = { ...mode.prefs, arrowX: x / innerWidth, arrowY: y / innerHeight }; window.hud.set("arrowAt", { x: x / innerWidth, y: y / innerHeight }); } drag = held = null; });
requestAnimationFrame(draw);
