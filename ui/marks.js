"use strict";
/* Over the game, drawn as the game draws its own: where the step you're on is (its white disc, and a chevron when it's out of
   sight), marks in the world, on the game's minimap and on its map screen. The world is projected with the game's camera, the minimap with the camera that films it.
   - nav lines (reader/live-reader.ps1, ~30 a second): you (me), the camera (cam: x, y, z, pitch, yaw, roll, fov) and the
     minimap's camera (mm: rotation, position, fov, picture size). It films a model of the area: the world at 1:100, 10000 lower.
   - poi lines (once a second): the game's own marks (icons), things and chests (acts), ways out (links), the boss's weak spots (weak).
   - the guide's model (src/guide.js): nav.at is where the step you're on is. Only that one is ever marked from the edge of the screen. */
const cv = document.getElementById("c"), g = cv.getContext("2d");
let nav = null, navAt = 0, poi = null, model = null, trail = null, mode = { mouse: false, fight: false, prefs: null };
const words = () => { const L = Words.words((model && model.lang) || "en"); return { ...L, name: (n) => (model && model.people && model.people[n]) || n }; };

/* Drawn only when there's something new: the whole screen is redrawn each time, and the game needs that power. */
let news = 0, drawn = -1, newsAt = 0, navWas = "";
let asked = false;
const wake = () => { if (!asked) { asked = true; requestAnimationFrame(draw); } }; // no loop that runs by itself: asking for every frame costs the graphics side even when nothing is drawn
const changed = () => { news++; newsAt = performance.now(); wake(); };
setInterval(wake, 500); // the game may have stopped talking
window.hud.onNav((line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  // in one of the game's screens only its map follows the camera: the rest says itself when it changes
  if (m.t !== "nav") changed(); else if (line !== navWas) { navWas = line; if (!(m.menu && nav && nav.menu && !mode.mouse && !onMap())) changed(); }
  if (m.t === "nav") { nav = m; navAt = performance.now(); areaFlying(); } else if (m.t === "poi") { poi = m; areaLifts(); } else if (m.t === "trail") trail = trailGraph(m); else areaLine(m);
});
let clicks = { list: [], items: false }; window.hud.onScreen((x) => { clicks = x; changed(); });
window.hud.onModel((m) => { model = m; changed(); });
window.hud.onMode((x) => { mode = x; if (!x.mouse) document.getElementById("tip").hidden = true; changed(); });
window.hud.onMap(changed); addEventListener("resize", changed);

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
  return x > 0.01 ? { u: 0.5 + (0.5 * y) / x / tan, v: 0.5 - (0.5 * z * (mm[8] / mm[9] || 1)) / x / tan } : null; // fov: across
}
/* The way: along where you and the others in your game have walked (the reader's trail: a point every 2.5 m, each linked to
   the one before). Trails that cross (points 3 m apart on one floor) join, so a way can be put together from bits walked by
   different players at different times. Doors, stairs and lifts are on it because somebody went through them. */
function trailGraph(m) {
  const pts = m.pts, adj = pts.map(() => []), cell = 300, grid = new Map(), key = (x, y) => x + "," + y;
  const link = (a, b, back = true) => { const d = Math.hypot(...sub(pts[a], pts[b])); adj[a].push([b, d]); if (back) adj[b].push([a, d]); };
  pts.forEach((p, i) => { const q = pts[p[3]]; if (q) link(p[3], i, Math.hypot(p[0] - q[0], p[1] - q[1]) < 600); }); // further apart than anyone runs: flown, and nobody flies back up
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
  const b = floorWay(p); if (area.flying) return b; const a = trailWay(p);
  if (a && b && !b.partial && Math.hypot(...sub(a[a.length - 2], p)) > 400) return b; // nobody walked up to it: a wall may be between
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
  const out = [nav.me, ...w.slice(best)]; out.unsure = w.unsure; out.fly = w.fly; return out;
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

// ---------------------------------------------------------------- drawn as the game draws its own
/* The game's signs (Pics.file), its font, white on a thin dark edge, no boxes. Sizes measured at 1920×1080: a sign's picture is 39 pixels
   across, the words beside it 18, and everything grows with the height of the screen. */
const GOLD = "#f2c24e", VIOLET = "#c39bff", WHITE = "#f4f4f4", PLAIN = "#ebebeb", GREY = "#c2c2c2", INK = "rgba(0,0,0,.82)", FACE = "'Montserrat Game', Montserrat, 'Segoe UI', sans-serif";
for (const w of [400, 500, 700]) document.fonts.load(`${w} 18px 'Montserrat Game'`, "Aãçé").then(() => { written.clear(); changed(); }, () => {});
const signs = new Map();
/** A sign's picture once it's there; asked for the first time, it comes a moment later. false: this PC doesn't have it. */
function picture(n) {
  if (!signs.has(n)) { signs.set(n, null); const src = Pics.file(n), im = new Image(); im.onload = () => { signs.set(n, im); changed(); }; im.onerror = () => { signs.set(n, false); changed(); }; if (src) im.src = src; else signs.set(n, false); }
  return signs.get(n);
}
const tints = new Map();
/** The same sign in another colour: only what's white in it takes it. */
function tinted(n, color) {
  const im = picture(n), k = n + color; if (!im || !color) return im; if (tints.has(k)) return tints.get(k);
  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = im.width; c.height = im.height; x.drawImage(im, 0, 0); x.globalCompositeOperation = "multiply"; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = "destination-in"; x.drawImage(im, 0, 0);
  tints.set(k, c); return c;
}
/** A sign, `size` across. */
function sign(n, x, y, size, color = "") {
  if (n === "star") return void buildMark(x, y, size * 0.48);
  if (n === "attention") { // ours, not the game's: its own "!" are white, orange and gold
    g.beginPath(); g.arc(x, y, size * 0.45, 0, Math.PI * 2); g.fillStyle = "#8b4dff"; g.fill(); g.lineWidth = size * 0.06; g.strokeStyle = "#fff"; g.stroke(); g.beginPath(); g.arc(x, y, size * 0.5, 0, Math.PI * 2); g.lineWidth = size * 0.05; g.strokeStyle = "rgba(0,0,0,.75)"; g.stroke();
    g.font = `800 ${size * 0.62}px ${FACE}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; return void g.fillText("!", x, y + size * 0.03);
  }
  const im = tinted(n, color); if (im) return void g.drawImage(im, x - size / 2, y - size / 2, size, size); if (im === null) return;
  g.beginPath(); g.arc(x, y, size * 0.44, 0, Math.PI * 2); g.fillStyle = color || "#fff"; g.fill(); g.lineWidth = size * 0.07; g.strokeStyle = "#000"; g.stroke(); // no picture: a disc of ours
  g.font = `800 ${size * 0.62}px ${FACE}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#000"; g.fillText(n === "deny" ? "×" : n === "spot" ? "" : "!", x, y + size * 0.03);
}
/** The game's chevron, pointing at `ang`. */
function pointer(x, y, ang, r, color = "") {
  const im = tinted("arrow", color); g.save(); g.translate(x, y); g.rotate(ang);
  if (im) g.drawImage(im, -r, -r, 2 * r, 2 * r);
  else { g.beginPath(); g.moveTo(r * 0.5, 0); g.lineTo(-r * 0.45, -r * 0.72); g.lineTo(-r * 0.15, 0); g.lineTo(-r * 0.45, r * 0.72); g.closePath(); g.lineJoin = "round"; g.strokeStyle = "#000"; g.lineWidth = Math.max(2, r * 0.22); g.stroke(); g.fillStyle = color || "#fff"; g.fill(); }
  g.restore();
}
/* Words with an edge are drawn once and kept as a picture: stroking them again for every frame was most of the work of the graphics side. */
const written = new Map();
function text(s, x, y, size, color = WHITE, align = "center", weight = 500) {
  if (!s) return; const dpr = devicePixelRatio || 1, k = [s, size, color, weight, dpr].join("|"); let w = written.get(k);
  if (!w) {
    const c = document.createElement("canvas"), t = c.getContext("2d"), font = `${weight} ${size}px ${FACE}`, pad = Math.ceil(size * 0.4); t.font = font; const wide = t.measureText(s).width, W = wide + 2 * pad, H = size * 1.5 + 2 * pad;
    c.width = Math.ceil(W * dpr); c.height = Math.ceil(H * dpr); t.scale(dpr, dpr); t.font = font; t.textBaseline = "middle"; t.lineJoin = "round";
    t.lineWidth = size * 0.34; t.strokeStyle = "rgba(0,0,0,.25)"; t.strokeText(s, pad, H / 2); t.lineWidth = size * 0.17; t.strokeStyle = "rgba(0,0,0,.72)"; t.strokeText(s, pad, H / 2); t.fillStyle = color; t.fillText(s, pad, H / 2);
    if (written.size > 150) written.delete(written.keys().next().value); written.set(k, w = { c, pad, wide, H });
  }
  const px = (v) => Math.round(v * dpr) / dpr; g.drawImage(w.c, px(x - w.pad - (align === "left" ? 0 : align === "right" ? w.wide : w.wide / 2)), px(y - w.H / 2), w.c.width / dpr, w.c.height / dpr);
}
/** What belongs to your build: a golden star. */
function buildMark(x, y, r) {
  g.save(); g.translate(x, y); g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = (k % 2 ? 0.5 : 1.12) * r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  g.closePath(); g.lineJoin = "round"; g.strokeStyle = "#000"; g.lineWidth = r * 0.36; g.stroke(); g.fillStyle = "#ffc93c"; g.fill(); g.restore();
}
function short(str, width, size) { g.font = `500 ${size}px ${FACE}`; if (g.measureText(str).width <= width) return str; let t = str; while (t && g.measureText(t + "…").width > width) t = t.slice(0, -1); return t.trimEnd() + "…"; }
const meters = (d) => { const m = d / 100; return `${m < 100 ? Math.round(m) : Math.round(m / 5) * 5} m`; };
/** Words beside a mark, never on top of others: the first to take a place keeps it. busy([x, y]): no words there. */
function labels(busy) {
  const taken = [], out = [], take = (r) => { if (taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1])) return false; taken.push(r); return true; };
  return {
    take, put(str, x, y, size, color = WHITE, align = "left") {
      if (!str || (busy && busy([x, y]))) return false; g.font = `500 ${size}px ${FACE}`; const w = g.measureText(str).width, x0 = align === "left" ? x : align === "right" ? x - w : x - w / 2;
      if (!take([x0 - 3, y - size * 0.62, x0 + w + 3, y + size * 0.62])) return false; out.push([str, x, y, size, color, align]); return true;
    }, draw() { for (const n of out) text(...n); },
  };
}

// ---------------------------------------------------------------- the way on the minimap
const onMinimap = (p, s, mb) => { const mp = toMinimap(p); if (!mp) return null; const x = mb.cx + (mp.u - 0.5) * mb.size, y = mb.cy + (mp.v - 0.5) * mb.size; return { x, y, inside: x > mb.left + 12 * s && x < mb.right - 12 * s && y > mb.top + 34 * s && y < mb.bottom - 12 * s }; };
/** The way as a line, on the minimap and the game's map. at(p): [x, y] or null. */
function wayLine(w, at, thick) {
  g.lineJoin = g.lineCap = "round"; g.beginPath(); let on = false; for (const p of w) { const q = at(p); if (!q) { on = false; continue; } if (on) g.lineTo(...q); else g.moveTo(...q); on = true; }
  g.strokeStyle = "rgba(0,0,0,.7)"; g.lineWidth = thick * 2.1; g.stroke(); g.strokeStyle = GOLD; g.lineWidth = thick; g.stroke();
}
function drawMinimapWay(w, s, mb) { g.save(); g.beginPath(); g.rect(mb.left + 4 * s, mb.top + 30 * s, mb.right - mb.left - 8 * s, mb.bottom - mb.top - 34 * s); g.clip(); wayLine(w, (p) => { const m = onMinimap(p, s, mb); return m && [m.x, m.y]; }, 2.2 * s); g.restore(); }
/** The step's place on the minimap: the sign, or the chevron at the edge, toward it. */
function minimapGoal(p, s, mb) {
  const m = onMinimap(p, s, mb); if (!m) return; if (m.inside) return sign(goalSign(), m.x, m.y, 21 * s);
  const a = Math.atan2(m.y - mb.cy, m.x - mb.cx), k = Math.min((mb.right - mb.cx - 14 * s) / Math.abs(Math.cos(a) || 1e-6), (mb.bottom - mb.cy - 14 * s) / Math.abs(Math.sin(a) || 1e-6), (mb.cy - mb.top - 40 * s) / Math.max(1e-6, -Math.sin(a))); pointer(mb.cx + Math.cos(a) * k, mb.cy + Math.sin(a) * k, a, 12 * s);
}

// ---------------------------------------------------------------- where the step you're on is
/* As the game marks its people: its white disc at the place, what to do there beside it, and a chevron when it's not in sight. The
   disc is on the thing itself while it's in front of you. When it isn't, or the way to it leaves in another direction, the disc and
   the chevron show the next stretch of the way instead: straight at the place would be into a wall. */
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const lead = { id: "", p: null, at: 0, detour: false, dist: 0, from: 0, fromAt: 0, speed: 0, eta: "", etaAt: 0, how: "", x: 0, y: 0, ox: 0, oy: 0 };
/** Where the mark goes on the screen. On the place itself it sticks to it, with no delay; when it changes how it shows (on the place, on the way,
    at the edge) it slides there in a moment instead of jumping. */
function settle(how, x, y, dt, fresh) {
  const A = lead; if (fresh || reduced) A.ox = A.oy = 0; else if (how !== A.how) { A.ox = A.x - x; A.oy = A.y - y; }
  const k = Math.exp(-dt * 16); A.how = how; A.ox *= k; A.oy *= k; if (Math.hypot(A.ox, A.oy) < 0.5) A.ox = A.oy = 0; else changed(); A.x = x + A.ox; A.y = y + A.oy; return [A.x, A.y];
}
const step = () => (model && model.steps && model.nav && model.steps.find((x) => x.id === model.nav.id)) || null;
/** The game's sign for what this step is. */
function goalSign() { const x = step(), id = (model && model.nav && model.nav.id) || ""; return id === "town" || id === "t:stone" ? "stone" : x && x.main ? "main" : x && x.kind === "go" ? "exit" : x && x.build === true ? "star" : "attention"; } // the main path in the game's own orange
/** Somebody of Ward 13, and the thing to have done there; or the step's own words. */
function goalWords(L) { const x = step(), d = (x && x.do) || [], who = /^t:(?!stone)(.+)/.exec((model.nav && model.nav.id) || ""); return who && d.length ? [d.length > 1 ? L.say("{x} and {n} more", { x: d[0].text, n: d.length - 1 }) : d[0].text, L.name(who[1])] : [model.nav.text, ""]; }
/** How long to get there at the pace you're closing in: steady, in steps, and nothing while you aren't getting closer. */
function etaText(m, speed) { if (speed < 0.8) return ""; const t = m / speed; if (t > 900) return ""; return t < 60 ? `${Math.max(5, Math.ceil(t / 5) * 5)} s` : `${Math.round(t / 60)} min`; }
/* The game puts its own disc over the head of somebody it has news about, and the reader can't tell when: ours always goes a row above
   that, so the two are one under the other and never one on top of the other. */
const HEAD = 105, ROW = 48;
const person = (p) => [p[0], p[1], p[2] + HEAD];
function free(x, y, W, H, s, mb) { const b = mode.panel; return x > 70 * s && x < W - 70 * s && y > 70 * s && y < H - 150 * s && !(x > mb.left - 30 * s && y < mb.bottom + 70 * s) && !(b && x > b.x - 30 * s && x < b.x + b.width + 30 * s && y > b.y - 30 * s && y < b.y + b.height + 30 * s); }
const FLY = { take: "Take the glider", up: "Ride the current up", air: "Glide to the air current", land: "Land here" };
function drawGoal(main, w, W, H, s, mb, now) {
  const L = words(), A = lead, id = model.nav.id, dt = Math.min(0.1, (now - A.at) / 1000), fresh = A.id !== id || now - A.at > 1000, who = /^t:(?!stone)/.test(id), T = 39 * s, dist = w ? wayLength(w) : main.d, m = dist / 100;
  if (fresh) Object.assign(A, { id, p: null, detour: false, from: dist, fromAt: now, speed: 0, eta: "", etaAt: now });
  else if (now - A.fromAt > 500) { const v = (A.from - dist) / 100 / ((now - A.fromAt) / 1000); if (Math.abs(v) < 15) A.speed += (v - A.speed) * 0.3; A.from = dist; A.fromAt = now; } // faster than anyone runs: the way changed
  if (now - A.etaAt > 1500) { A.etaAt = now; A.eta = etaText(m, A.speed); }
  A.at = now;
  const fly = w && w.fly, next = fly ? fly.p : w ? wayAhead(w, 1200) : main.p, a1 = Math.atan2(next[1] - nav.me[1], next[0] - nav.me[0]), a2 = Math.atan2(main.p[1] - nav.me[1], main.p[0] - nav.me[0]), off = Math.abs(Math.atan2(Math.sin(a1 - a2), Math.cos(a1 - a2)));
  const rise = next[2] - nav.me[2], lift = fly ? fly.do === "up" : w && Math.abs(rise) > 200 && Math.hypot(next[0] - nav.me[0], next[1] - nav.me[1]) < 250; // the way goes straight up or down from here
  A.detour = !!fly || !!w && m > 12 && (lift || off > (A.detour ? 0.6 : 0.95)); // a little less to leave it than to take it: it doesn't flicker
  A.p = !A.p || reduced || Math.hypot(...sub(next, A.p)) > 1500 ? next : A.p.map((v, i) => v + (next[i] - v) * (1 - Math.exp(-dt * 14)));
  const [line, name] = goalWords(L), far = `${name ? name + "  " : ""}${!w || w.unsure ? "~" : ""}${meters(dist)}${A.eta && m > 20 ? `  ${A.eta}` : ""}`, place = who ? person(main.p) : main.p, up = who ? ROW * s : 0;
  const t = toScreen(place, W, H), seen = t.x > 60 && free(t.sx, t.sy - up, W, H, s, mb);
  if (seen && !A.detour) {
    const [x, y] = settle("here", t.sx, t.sy - up, dt, fresh), look = Math.hypot(x - W / 2, y - H / 2) < 150 * s, right = x + T * 0.7 + 220 * s < (mode.panel && mode.panel.x > W / 2 ? mode.panel.x : W), a = right ? "left" : "right", lx = x + (right ? 1 : -1) * T * 0.66;
    sign(goalSign(), x, y, T); text(short(line, 420 * s, 18 * s), lx, y, 18 * s, PLAIN, a, 400); if (look || m > 30) text(far, lx, y + 19 * s, 13.5 * s, GREY, a, 400); return; // one line, as the game's own; how far, only when it is or when you look at it
  }
  if (!mode.prefs.arrow) return;
  if (seen) { g.save(); g.globalAlpha *= 0.55; sign(goalSign(), t.sx, t.sy - up, T * 0.62); g.restore(); } // it's over there, but the way isn't
  const n = toScreen(A.p, W, H), say = fly ? L.say(FLY[fly.do]) + (fly.do === "up" ? "" : `  ${meters(Math.hypot(...sub(fly.p, nav.me)))}`) : lift ? L.say(rise > 0 ? "Take the lift up" : "Take the lift down") : "", say2 = say || far;
  if (n.x > 150 && !lift && free(n.sx, n.sy, W, H, s, mb)) { const [x, y] = settle("way", n.sx, n.sy, dt, fresh); sign(goalSign(), x, y, T); pointer(x, y + T * 0.86, Math.PI / 2, T / 2, VIOLET); text(say2, x + T * 0.66, y, 15 * s, PLAIN, "left", 400); return; } // the chevron points down at the way
  // out of sight: around the middle, toward it, clear of the panel
  const ang = lift ? (rise > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.atan2(-n.z, n.y), c = Math.cos(ang), v = Math.sin(ang), rx = W * 0.33, ry = H * 0.31, q = mode.panel, room = T * 1.9, ex = Math.min(Math.max(W / 2 + c * rx, carded ? 485 * s : 0, q && q.x < W / 2 ? q.x + (q.width || 0) + room : 0), q && q.x > W / 2 ? q.x - room : W), [x, y] = settle("edge", ex, H / 2 + v * ry, dt, fresh);
  sign(goalSign(), x, y, T); pointer(x + c * T * 1.03, y + v * T * 1.03, ang, T / 2, VIOLET); text(say2, x, y + (v > 0.7 ? -1 : 1) * T * 0.8, 14 * s, PLAIN, "center", 400);
}

// ---------------------------------------------------------------- in the world
/** What else is worth a mark near you: the terminals to use, the game's own marks, the 3 nearest closed chests, and who else in town has something for your build. */
function around() {
  if (!poi || !nav) return [];
  const L = words(), { say } = L, d = (p) => Math.hypot(...sub(p, nav.me)), at = model && model.nav && model.nav.at;
  const kinds = { QuestItem: ["Quest item", "take"], RareItem: ["Rare item", "take"], Objective: ["Objective", "attention"] }, elsewhere = (p) => !at || Math.hypot(...sub(p, at)) > 300; // not where the step leads already
  const icons = (poi.icons || []).filter((i) => kinds[i.k] && elsewhere(i.p)).map((i) => ({ p: i.p, d: d(i.p), label: say(kinds[i.k][0]), sign: kinds[i.k][1], size: 30 })).filter((x) => x.d < 9000);
  const chests = !mode.prefs || !mode.prefs.chests ? [] : (poi.acts || []).filter((a) => a.open === false && elsewhere(a.p)).map((a) => ({ p: a.p, d: d(a.p), label: say(/Rare/.test(a.c) ? "Rare chest" : "Chest"), sign: "spot", color: /Rare/.test(a.c) ? "#ffcf5c" : "", size: 23, chest: true })).filter((x) => x.d < 4500).sort((a, b) => a.d - b.d).slice(0, 3);
  const jobs = new Map(((model && model.town) || []).map((e) => [e.who, e.items.filter((i) => i.build)])), people = (poi.people || []).filter((n) => elsewhere(n.p) && (jobs.get(PEOPLE[n.c]) || []).length)
    .map((n) => { const xs = jobs.get(PEOPLE[n.c]); return { p: person(n.p), up: ROW, d: d(n.p), label: `${L.name(PEOPLE[n.c])}: ${xs.length > 1 ? say("{x} and {n} more", { x: xs[0].text, n: xs.length - 1 }) : xs[0].text}`, sign: "attention", size: 29, who: true }; });
  const uses = ((model && model.uses) || []).filter((u) => elsewhere(u.p)).map((u) => ({ p: u.p, up: ROW, d: d(u.p), label: u.text, sign: "attention", size: 32, told: true })).filter((x) => x.d < 9000);
  return [...uses, ...icons, ...chests, ...people];
}
/** A mark where it is; its words only when you look at it, or always for what you mustn't walk past (told). Nothing of these at the edges: that's for the step you're on. */
function drawMark(t, W, H, s, mb) {
  const sc = toScreen(t.p, W, H), y = sc.sy - (t.up || 0) * s;
  if (sc.x > 100 && free(sc.sx, y, W, H, s, mb)) {
    const looking = Math.hypot(sc.sx - W / 2, y - H / 2) < 150 * s; g.save(); g.globalAlpha *= looking ? 1 : 0.8; sign(t.sign, sc.sx, y, t.size * s, t.color); g.restore();
    if (looking || t.told) text(`${t.label}  ${meters(t.d)}`, sc.sx + (t.size / 2 + 6) * s, y, 15 * s, PLAIN, "left", 400);
  }
  const m = !t.who && onMinimap(t.p, s, mb); if (m && m.inside) sign(t.sign, m.x, m.y, (t.chest ? 12 : 16) * s, t.color);
}

/** The boss's weak spots still there (the reader's poi.weak: the Labyrinth Sentinel's cubes), when you're at the fight
    (within 80 m): a violet reticle on each, a chevron at the edge for the ones off the screen, a dot on the minimap, and how
    many are left. While they're there, they're all that's marked: the way and the step's mark would only be in the way. */
const WEAK = "#cf9bff";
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
      g.strokeStyle = WEAK; g.lineWidth = 2 * s; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = `rgba(207,155,255,${0.7 - 0.6 * pulse})`; g.beginPath(); g.arc(0, 0, r * (1.4 + 0.6 * pulse), 0, Math.PI * 2); g.stroke();
      g.strokeStyle = WEAK; g.lineWidth = 2 * s; g.beginPath();
      for (const [a, b] of [[r * 0.4, r * 1.6], [-r * 0.4, -r * 1.6]]) { g.moveTo(a, 0); g.lineTo(b, 0); g.moveTo(0, a); g.lineTo(0, b); }
      g.stroke(); g.restore();
    } else {
      const ang = Math.atan2(-sc.z, sc.y), rx = cx - m, ry = H / 2 - m;
      const k = Math.min(rx / Math.abs(Math.cos(ang) || 1e-6), ry / Math.abs(Math.sin(ang) || 1e-6));
      pointer(cx + Math.cos(ang) * k, cy + Math.sin(ang) * k, ang, 19 * s, WEAK);
    }
    const mp = onMinimap(p, s, mb); if (mp && mp.inside) dotAt(mp.x, mp.y, 4 * s, WEAK);
  }
  text(words().sayN(pts.length, "{n} weak spot left", "{n} weak spots left"), cx, 120 * s, 19 * s, WEAK);
  return true;
}

/** What you just picked up for the build: in the game's own strip, above where it says what you picked up. */
const gotAt = new Map(), shots = new Map();
function drawGot(s, now) {
  const xs = (model && model.got) || []; for (const k of gotAt.keys()) if (!xs.some((x) => x.id === k)) gotAt.delete(k);
  xs.forEach((x, i) => {
    if (!gotAt.has(x.id)) gotAt.set(x.id, now); const a = reduced ? 1 : Math.min(1, (now - gotAt.get(x.id)) / 250), h = 62 * s, w = 430 * s, y = 760 * s - (xs.length - 1 - i) * (h + 6 * s) - h, x0 = 14 * s - (1 - a) * 24 * s; if (a < 1) changed();
    g.save(); g.globalAlpha *= a; const fade = g.createLinearGradient(x0, 0, x0 + w, 0); fade.addColorStop(0, "rgba(10,8,14,.88)"); fade.addColorStop(0.6, "rgba(10,8,14,.7)"); fade.addColorStop(1, "rgba(10,8,14,0)"); g.fillStyle = fade; g.fillRect(x0, y, w, h); g.fillStyle = VIOLET; g.fillRect(x0, y, 3 * s, h);
    const src = Pics.src(x.cls); if (src && !shots.has(x.cls)) { const im = new Image(); shots.set(x.cls, null); im.onload = () => { shots.set(x.cls, im); changed(); }; im.src = src; }
    const im = shots.get(x.cls), T = 46 * s; if (im) { const k = Math.min(T / im.width, T / im.height); g.drawImage(im, x0 + 12 * s + (T - im.width * k) / 2, y + (h - im.height * k) / 2, im.width * k, im.height * k); } else buildMark(x0 + 34 * s, y + h / 2, 13 * s);
    text(short(x.name, w - 90 * s, 18 * s), x0 + 70 * s, y + h * 0.33, 18 * s, WHITE, "left"); text(short(x.line, w - 78 * s, 14 * s), x0 + 70 * s, y + h * 0.7, 14 * s, VIOLET, "left"); g.restore();
  });
}
let carded = false, drewAt = -1e9, calmed = 0, fightAt = -1e9, fighting = false;
function draw(now) {
  asked = false;
  // something new, at most 72 times a second; else only now and then
  if (drawn !== news ? now - drewAt < 13 : now - drewAt < 450) { if (drawn !== news) wake(); return; }
  const dt = Math.min(0.1, (now - drewAt) / 1000); drawn = news; drewAt = now;
  const W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1, P = mode.prefs;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  if (!P) return;
  const s = H / 1080, mb = minimapBox(W, H), playing = nav && now - navAt < 1500;
  if (mode.mouse) { g.fillStyle = "rgba(0,0,0,.4)"; g.fillRect(0, 0, W, H); } // the mouse is ours now
  if (!playing) return; // no game, loading, or the reader stopped
  const enemies = areaEnemies(); if (enemies.some((m) => m.on && m.d < 4000)) fightAt = now;
  if (fighting !== now - fightAt < 3000) { fighting = !fighting; window.hud.fight(fighting); }
  const pulse = reduced ? 0.4 : (now % 1400) / 1400, goal = model && model.nav, at = goal && goal.at, w = at ? wayTo(at) : null, others = around();
  calmed += ((fighting && P.calm ? 1 : 0) - calmed) * (1 - Math.exp(-dt * 5)); // in a fight the guide steps back; the enemies' marks don't
  const main = at && { p: at, label: goal.text, d: Math.hypot(...sub(at, nav.me)) };
  if (nav.menu && !mode.mouse) { if (onMap() && !clicks.items) drawFull(main, others, w, W, H, s); drawClicks(W, H, s, dpr); return; }
  if (area.view && !mode.mouse) return drawArea(main, others, w, enemies, W, H, s, mb);
  if (P.radar) drawRadar(enemies, s, mb);
  const facing = areaFacing(enemies), weak = drawWeak(W, H, s, mb, pulse);
  carded = !!facing && (P.card === "all" || (P.card === "strong" && facing.card.rank !== "plain")); if (carded) drawCard(facing, s, H); // the step's mark stays clear of it
  if (P.card !== "off" && !weak) drawSpots(enemies, W, H, s, mb);
  drawGot(s, now); if (weak) { changed(); return; } // the pulse on a weak spot moves by itself
  if (w) drawMinimapWay(w, s, mb);
  for (const t of others) drawMark(t, W, H, s, mb);
  if (main) { minimapGoal(at, s, mb); g.globalAlpha = 1 - 0.55 * calmed; drawGoal(main, w, W, H, s, mb, now); g.globalAlpha = 1; }
}
/** In the game's other screens: what to click (src/screen.js). Its places are the screen's own pixels. Our disc on the corner of
    what to pick and an edge around it, gold for a skill; thin for what's yours but has to wait; crossed out for what not to sell. */
function drawClicks(W, H, s, dpr) {
  const L = words(), names = new Map();
  for (const c of clicks.list) {
    const [x, y, w, h] = c.r.map((v) => v / dpr), list = c.in && c.in.map((v) => v / dpr), doIt = c.kind === "do", T = 34 * s;
    if (c.way) { const cx = list[0] + list[2] / 2, cy = c.way === "up" ? list[1] + 6 * s : list[1] + list[3] - 6 * s; pointer(cx, cy, c.way === "up" ? -Math.PI / 2 : Math.PI / 2, 15 * s, VIOLET); sign("attention", cx, cy + (c.way === "up" ? 27 : -27) * s, 30 * s); }
    else if (c.k === "option") sign("attention", x - 14 * s, y + h / 2, T);
    else if (c.k === "tab") sign("attention", x + w - 8 * s, y + Math.min(h, 60 * s) * 0.32, 24 * s);
    else {
      g.save(); if (list) { g.beginPath(); g.rect(list[0] - T, list[1] - 2, list[2] + 2 * T, list[3] + 4); g.clip(); }
      if (c.k !== "prism" && c.kind !== "note") { g.beginPath(); g.roundRect(x + 2 * s, y + 2 * s, w - 4 * s, h - 4 * s, 9 * s); if (c.k === "skill" && doIt) { g.shadowColor = "#ffc83d"; g.shadowBlur = 18 * s; } g.lineWidth = (doIt ? 3 : 2) * s; g.strokeStyle = c.k === "skill" && c.kind !== "yours" ? "#ffc83d" : doIt ? "#a874ff" : c.kind === "keep" ? "rgba(224,96,80,.8)" : "rgba(195,155,255,.75)"; g.stroke(); g.shadowBlur = 0; }
      if (c.kind === "on") { g.restore(); continue; }
      if (doIt) sign("star", x + 17 * s, y + 17 * s, T); else if (c.kind === "keep") sign("deny", x + 15 * s, y + 15 * s, 26 * s); else if (c.kind === "yours") buildMark(x + 15 * s, y + 15 * s, 11 * s);
      g.restore();
      if (c.list) c.list.forEach((l, i) => text(short(l, w - 30 * s, 16 * s), x + w / 2, y + h * 0.32 + i * 25 * s, (i ? 16 : 15) * s, i ? WHITE : VIOLET));
      if (c.why) text(c.why, x + w / 2, y + h + 20 * s, 16 * s, WHITE); if (c.full) text(c.full, x + w / 2, y + h + 44 * s, 14 * s, "#ff9d86");
      if (c.k === "skill") text(c.say, x + w / 2, y - 15 * s, 15 * s, doIt ? "#ffc83d" : VIOLET); else if (c.k === "choice" || c.k === "prism" || c.k === "world") text(c.say, x + w / 2, y - 16 * s, 18 * s, VIOLET); else if (c.k === "trait") text(c.say, x + w - 20 * s, y + 20 * s, 20 * s, WHITE, "center", 700);
    }
    if (list && c.name && doIt && !c.n) { const k = list.join(); if (!names.has(k)) names.set(k, { list, xs: [] }); names.get(k).xs.push(c.name); }
  }
  for (const { list, xs } of names.values()) text(short(`${L.say("For your build")}: ${xs.join(", ")}`, Math.max(300 * s, list[2]), 16 * s), list[0] + list[2], Math.min(H - 45 * s, list[1] + list[3] + 16 * s), 16 * s, WHITE, "right");
}
/* The game's own map screen: the same camera films it, over the whole screen (seen live: fov 90, a picture as wide as the screen).
   The way, where you're going, where each way out leads, your build's "!" and what the people of Ward 13 have for you, on top of it. The
   people themselves, the doors and the stones the game draws already: they only get their names. */
const onMap = () => !!(nav && nav.menu && nav.mm && nav.mm[8] > 1.2 * nav.mm[9]);
function drawFull(main, others, w, W, H, s) {
  const at = (p) => { const m = toMinimap(p); return m && [m.u * W, m.v * H]; }, inside = ([x, y]) => x > 24 * s && x < W - 24 * s && y > 145 * s && y < H - 80 * s;
  const busy = ([x, y]) => (x < 400 * s && (y < 490 * s || y > H - 270 * s)) || (x > W - 520 * s && y < 340 * s), T = labels(busy), L = words(); // the game's legend, keys and objectives
  g.save(); g.beginPath(); g.rect(0, 145 * s, W, H - 211 * s); g.clip();
  if (w) wayLine(w, at, 3 * s);
  const goal = main && at(main.p), far = main && meters(w ? wayLength(w) : main.d), sg = goalSign();
  if (goal && inside(goal)) { sign(sg, goal[0], goal[1], 36 * s); T.take([goal[0] - 18 * s, goal[1] - 18 * s, goal[0] + 18 * s, goal[1] + 18 * s]); T.put(`${short(goalWords(L)[0], 330 * s, 18 * s)}  ${far}`, goal[0] + 25 * s, goal[1], 18 * s); }
  else if (goal) { const a = Math.atan2(goal[1] - H / 2, goal[0] - W / 2), c = Math.cos(a), v = Math.sin(a), x = W / 2 + c * W * 0.27, y = H / 2 + v * H * 0.33; sign(sg, x, y, 36 * s); pointer(x + c * 38 * s, y + v * 38 * s, a, 18 * s, VIOLET); } // it's off the picture: that way
  const jobs = new Map(((model && model.town) || []).map((e) => [e.who, e.items.filter((i) => i.build)]));
  for (const l of (poi && poi.links) || []) {
    const to = model && model.exits && model.exits[l.name], q = to && at(l.p); if (!q || !inside(q) || (goal && Math.hypot(q[0] - goal[0], q[1] - goal[1]) < 30 * s)) continue; const shut = locked(l.p), ours = model.exitsBuild && model.exitsBuild[l.name];
    T.put(shut ? `${to} (${L.say("Locked")})` : to, q[0] + 20 * s, q[1], 15 * s, shut ? "#ff8a76" : GREY); if (ours && T.put(short(ours.join(", "), 280 * s, 14 * s), q[0] + 40 * s, q[1] + 20 * s, 14 * s, VIOLET)) buildMark(q[0] + 28 * s, q[1] + 20 * s, 8 * s);
  }
  for (const n of (poi && poi.people) || []) {
    const who = PEOPLE[n.c], q = who && at(n.p); if (!q || !inside(q) || (goal && Math.hypot(q[0] - goal[0], q[1] - goal[1]) < 12 * s)) continue; const xs = jobs.get(who) || [];
    if (xs.length) { buildMark(q[0], q[1] - 24 * s, 10 * s); T.put(`${L.name(who)}: ${xs[0].text}${xs.length > 1 ? `  +${xs.length - 1}` : ""}`, q[0] + 16 * s, q[1] - 24 * s, 15 * s, VIOLET); } else T.put(L.name(who), q[0] + 16 * s, q[1], 15 * s, GREY);
  }
  for (const t of others) { if (t.who) continue; const q = at(t.p); if (!q || !inside(q)) continue; sign(t.sign, q[0], q[1], (t.chest ? 16 : 24) * s, t.color); if (!t.chest) T.put(t.label, q[0] + 18 * s, q[1], 15 * s, GREY); }
  T.draw(); g.restore();
  const say = main ? `${main.label}   ${far}` : model && model.steps && model.steps[0] ? model.steps[0].text : ""; text(say, W / 2, 126 * s, 17 * s, WHITE); // under the area's name
}
// ---- an item's card, asked for by the panel (panel.js "point")
const $tip = document.getElementById("tip");
window.hud.onTip(({ card, y }) => {
  $tip.hidden = !card || !mode.mouse; if ($tip.hidden) return; const b = mode.panel || { x: innerWidth, width: 0 }; $tip.style.setProperty("--size", (mode.prefs ? mode.prefs.size : 1) * Math.max(0.85, innerHeight / 1080));
  $tip.innerHTML = Pics.card(card, words().say); const room = innerHeight - 16, lore = $tip.querySelector(".lore"); if (lore && $tip.offsetHeight > room) lore.remove(); if ($tip.offsetHeight > room) $tip.style.setProperty("--size", (+$tip.style.getPropertyValue("--size") * room) / $tip.offsetHeight * 0.98);
  const w = $tip.offsetWidth, h = $tip.offsetHeight;
  $tip.style.left = `${b.x > w + 24 ? b.x - w - 12 : b.x + b.width + 12}px`; $tip.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, (b.y || 0) + y - 20))}px`;
});
// with the mouse, a click beside the panel goes back to the game
cv.addEventListener("pointerdown", () => { if (mode.mouse) window.hud.mouse(false); });
wake();
