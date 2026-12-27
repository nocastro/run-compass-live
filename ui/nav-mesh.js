"use strict";
/* The floors of the area you're in, and the way over them. Pure functions: no page, no storage (tests/nav-mesh.test.js).
   - pieces: which room pieces the game's minimap shows and where they stand (LiveReader.Map); their floors come from
     data (reader/game-data.mjs).
   - The floors become a grid of 50 cm cells, each with the heights you can stand at. A step goes to a neighbour cell up to
     60 cm higher or lower. Dropping off a ledge (up to 3.5 m) and crossing a gap (up to 1.5 m: a door sill, a seam between
     two rooms) cost extra, so they're only used when there's no plain way.
   - Gliders and currents of air (build's flights) join floors far apart. A glider goes down 3 m for every 10 m; a current takes
     it up to a bit over its top. Measured from a flight in the game. Walls aren't known, only floors: a flight is always unsure.
   - Closed doors aren't known: the way is where the floor goes, not a promise that it's open. */
(function (root) {
  const CELL = 50, STEP = 60, DROP = 350, DROP_COST = 1000, GAP_COST = 6000;
  const SINK = 0.31, TAKEOFF = 400, OVER = 900, FLY_COST = 2000, FAR = 20000; // a glider jumps up as it leaves; a current throws it over its top (9 m seen); no single flight is longer than FAR
  const flight = (d) => d + (d * d) / 6000; // what a flight costs: the rock between isn't known, so several short ones, from current to current, are surer than a long one
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  /** A piece's floor in the world: [mesh, qx,qy,qz,qw, x,y,z, sx,sy,sz], on the minimap's model (1:100, 10000 below). */
  function place(piece, floor) {
    const [, qx, qy, qz, qw, tx, ty, tz, sx, sy, sz] = piece, v = floor.verts, out = new Float32Array(v.length);
    for (let i = 0; i < v.length; i += 3) {
      const x = v[i] * sx, y = v[i + 1] * sy, z = v[i + 2] * sz;
      const a = 2 * (qy * z - qz * y), b = 2 * (qz * x - qx * z), c = 2 * (qx * y - qy * x);
      out[i] = (x + qw * a + qy * c - qz * b + tx) * 100;
      out[i + 1] = (y + qw * b + qz * a - qx * c + ty) * 100;
      out[i + 2] = (z + qw * c + qx * b - qy * a + tz + 10000) * 100;
    }
    return { verts: out, tris: floor.tris };
  }

  /** The grid. floors: [{ verts, tris }] in the world. links: [[a, b]] pairs of points known to connect (where somebody walked: from b to a, in the order it was walked, the same point being the same array), and how far from them the floor may be.
      flights: { gliders: [[x, y, z]], air: [[x, y, z of the middle, radius, half the height]], shut: [[x, y, z]] closed doors nobody gets through,
      hops: [[from, to]] jumps known to be the way, one way only, points like the player's }. */
  function build(floors, links = [], flights = {}) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const f of floors) for (let i = 0; i < f.verts.length; i += 3) { const x = f.verts[i], y = f.verts[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (!(x1 > x0)) return null;
    const cx0 = Math.floor(x0 / CELL) - 1, cy0 = Math.floor(y0 / CELL) - 1, W = Math.floor(x1 / CELL) - cx0 + 2, H = Math.floor(y1 / CELL) - cy0 + 2;
    if (W * H > 4e7) return null; // 10 km²: something's wrong with the pieces
    let cells = new Int32Array(1 << 16), hs = new Float32Array(1 << 16), n = 0;
    const add = (c, z) => { if (n === cells.length) { const a = new Int32Array(2 * n), b = new Float32Array(2 * n); a.set(cells); b.set(hs); cells = a; hs = b; } cells[n] = c; hs[n++] = z; };
    for (const { verts: v, tris: t } of floors) for (let i = 0; i < t.length; i += 3) {
      const a = 3 * t[i], b = 3 * t[i + 1], c = 3 * t[i + 2], ax = v[a], ay = v[a + 1], bx = v[b], by = v[b + 1], cx = v[c], cy = v[c + 1];
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1) continue;
      const gx1 = Math.floor(Math.max(ax, bx, cx) / CELL - 0.5), gy1 = Math.floor(Math.max(ay, by, cy) / CELL - 0.5);
      for (let gx = Math.ceil(Math.min(ax, bx, cx) / CELL - 0.5); gx <= gx1; gx++) for (let gy = Math.ceil(Math.min(ay, by, cy) / CELL - 0.5); gy <= gy1; gy++) {
        const px = (gx + 0.5) * CELL - cx, py = (gy + 0.5) * CELL - cy, u = ((by - cy) * px + (cx - bx) * py) / den, w = ((cy - ay) * px + (ax - cx) * py) / den;
        if (u >= -1e-4 && w >= -1e-4 && u + w <= 1.0001) add((gy - cy0) * W + gx - cx0, u * v[a + 2] + w * v[b + 2] + (1 - u - w) * v[c + 2]);
      }
    }
    // by cell, heights going up, near-equal ones (pieces on top of each other) as one
    const count = new Int32Array(W * H + 1);
    for (let i = 0; i < n; i++) count[cells[i] + 1]++;
    for (let i = 0; i < W * H; i++) count[i + 1] += count[i];
    const at = count.slice(), sorted = new Float32Array(n);
    for (let i = 0; i < n; i++) sorted[at[cells[i]]++] = hs[i];
    const start = new Int32Array(W * H + 1), zs = new Float32Array(n), cellOf = new Int32Array(n); let m = 0;
    for (let c = 0; c < W * H; c++) {
      start[c] = m;
      if (count[c + 1] > count[c]) for (const z of sorted.subarray(count[c], count[c + 1]).sort()) { if (m > start[c] && z - zs[m - 1] < 50) zs[m - 1] = z; else { zs[m] = z; cellOf[m++] = c; } }
    }
    start[W * H] = m;
    const G = { W, H, cx0, cy0, n: m, start, z: zs.slice(0, m), cell: cellOf.slice(0, m), extra: new Map() };
    // where a flight starts from, after the floor's nodes: z the height it starts at, low where a current begins
    G.fly = [...(flights.gliders || []).map((p) => ({ x: p[0], y: p[1], z: p[2] + TAKEOFF, foot: p[2] })), ...(flights.air || []).map((p) => ({ x: p[0], y: p[1], z: p[2] + p[4] + OVER, low: p[2] - p[4], r: p[3] }))];
    G.shut = new Uint8Array(m);
    for (const p of flights.shut || []) for (let y = Math.floor(p[1] / CELL) - cy0 - 4; y <= Math.floor(p[1] / CELL) - cy0 + 4; y++) for (let x = Math.floor(p[0] / CELL) - cx0 - 4; x <= Math.floor(p[0] / CELL) - cx0 + 4; x++)
      if (x >= 0 && y >= 0 && x < W && y < H) for (let i = start[y * W + x]; i < start[y * W + x + 1]; i++) if (Math.abs(G.z[i] - p[2]) < 150) G.shut[i] = 1;
    G.into = new Map(); G.from = new Map(); // one way only: a known jump, a fall
    const oneWay = (a, b, d, how) => { for (const [M, i, j] of [[G.into, b, a], [G.from, a, b]]) { if (!M.has(i)) M.set(i, []); M.get(i).push([j, d, how]); } };
    for (const [p, q] of flights.hops || []) { const a = near(G, p, 150, 200), b = near(G, q, 150, 200); if (a >= 0 && b >= 0) oneWay(a, b, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) + GAP_COST, 2); }
    const air = new Map(); // a point with no floor under it (a jump, the roof of a train), by itself: the floor it was left from, and how far back
    for (const [p, q, r = 150] of links) {
      const a = near(G, p, r, 200), on = near(G, q, r, 200), left = on < 0 ? air.get(q) : null, b = left ? left[0] : on, was = left ? left[2] : q, d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) + (left ? left[1] : 0);
      if (a < 0 && b >= 0) air.set(p, [b, d, was]);
      if (a < 0 || b < 0 || a === b) continue;
      if (was[2] - p[2] > DROP && Math.hypot(was[0] - p[0], was[1] - p[1]) > 150) { oneWay(b, a, d, 3); continue; } // fell: nobody gets back up that way (a lift or a ladder goes straight down)
      for (const [i, j] of [[a, b], [b, a]]) { if (!G.extra.has(i)) G.extra.set(i, []); G.extra.get(i).push(j, d); }
    }
    return G;
  }
  /** The lifts, from the minimap's marks: one where each lift stops. Pairs of points for build's links, floor by floor. */
  function lifts(stops) {
    const by = new Map(), out = [];
    for (const p of stops) { const k = [...by.keys()].find((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 100); if (k) by.get(k).push(p[2]); else by.set(p, [p[2]]); }
    for (const [p, zs] of by) zs.sort((a, b) => a - b).filter((z, i) => !i || z - zs[i - 1] > 100).forEach((z, i, all) => { if (i) out.push([[p[0], p[1], all[i - 1] + 95], [p[0], p[1], z + 95], 400]); }); // the shaft itself has no floor
    return out;
  }
  const point = (G, i) => i >= G.n ? [G.fly[i - G.n].x, G.fly[i - G.n].y, G.fly[i - G.n].z] : [((G.cell[i] % G.W) + G.cx0 + 0.5) * CELL, (Math.floor(G.cell[i] / G.W) + G.cy0 + 0.5) * CELL, G.z[i]];
  /** The place to stand nearest to p (its feet at p[2] - 95: actors' middles), within r across and dz up or down; or -1. */
  function near(G, p, r, dz) {
    const gx = Math.floor(p[0] / CELL) - G.cx0, gy = Math.floor(p[1] / CELL) - G.cy0, k = Math.ceil(r / CELL), feet = p[2] - 95;
    let best = -1, bd = Infinity;
    for (let y = Math.max(0, gy - k); y <= Math.min(G.H - 1, gy + k); y++) for (let x = Math.max(0, gx - k); x <= Math.min(G.W - 1, gx + k); x++) {
      const across = Math.hypot(x - gx, y - gy) * CELL; if (across > r) continue;
      for (let i = G.start[y * G.W + x]; i < G.start[y * G.W + x + 1]; i++) { const h = Math.abs(G.z[i] - feet), d = across + 2 * h; if (h <= dz && d < bd) { bd = d; best = i; } }
    }
    return best;
  }
  /** The node in a cell within STEP of z, or -1. */
  function level(G, c, z) { let b = -1, bd = STEP; for (let i = G.start[c]; i < G.start[c + 1]; i++) { const d = Math.abs(G.z[i] - z); if (d <= bd) { bd = d; b = i; } } return b; }

  /** What it costs a glider at [x, y, z] to be over (or in) t = [x, y], when it gets there above low with no floor in between; or -1.
      Under a floor there's likely rock: it counts five times. */
  function glide(G, from, tx, ty, low) {
    const d = Math.hypot(tx - from[0], ty - from[1]); if (d > FAR || from[2] - SINK * d < low) return -1; let under = 0;
    for (let s = 400; s < d - 200; s += 100) {
      const gx = Math.floor((from[0] + ((tx - from[0]) * s) / d) / CELL) - G.cx0, gy = Math.floor((from[1] + ((ty - from[1]) * s) / d) / CELL) - G.cy0, z = from[2] - SINK * s;
      if (gx < 0 || gy < 0 || gx >= G.W || gy >= G.H) continue;
      for (let i = G.start[gy * G.W + gx], e = G.start[gy * G.W + gx + 1]; i < e; i++) { if (Math.abs(G.z[i] - z) < 60) return -1; if (i === e - 1 && G.z[i] > z) under += 100; }
    }
    return flight(d) + 4 * under;
  }
  /** Can you land here? Nothing above it, and not on the very edge. One cell in four is looked at: enough, and it's four times the work otherwise. */
  function landing(G, v) {
    const c = G.cell[v], x = c % G.W, y = (c / G.W) | 0; if (x & 1 || y & 1 || v + 1 < G.start[c + 1] || x < 2 || y < 2 || x >= G.W - 2 || y >= G.H - 2) return false;
    for (const [dx, dy] of DIRS) if (level(G, c + 2 * (dy * G.W + dx), G.z[v]) < 0) return false;
    return true;
  }
  const ENTER = 100; // this much over where a current begins
  /** From everywhere to p: next[i] is the step after i, kind[i] how it's made (0 floor, 1 drop, 2 gap, 3 walked by somebody, 4 flown).
      Worked out from p back. Nodes from G.n on are G.fly's. out: the other way around, from p to everywhere on foot. */
  function flow(G, p, out) {
    const goal = near(G, p, 800, 400); if (goal < 0) return null;
    const { W, H, start, z, cell, n } = G, N = G.n + G.fly.length, dist = new Float32Array(N).fill(Infinity), next = new Int32Array(N).fill(-1), kind = new Uint8Array(N), done = new Uint8Array(N);
    let hd = new Float32Array(1 << 14), hi = new Int32Array(1 << 14), len = 0;
    const push = (d, v) => {
      if (len === hd.length) { const a = new Float32Array(2 * len), b = new Int32Array(2 * len); a.set(hd); b.set(hi); hd = a; hi = b; }
      let i = len++; while (i > 0) { const j = (i - 1) >> 1; if (hd[j] <= d) break; hd[i] = hd[j]; hi[i] = hi[j]; i = j; } hd[i] = d; hi[i] = v;
    };
    const pop = () => { const v = hi[0], d = hd[--len], x = hi[len]; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= len) break; if (k + 1 < len && hd[k + 1] < hd[k]) k++; if (hd[k] >= d) break; hd[i] = hd[k]; hi[i] = hi[k]; i = k; } hd[i] = d; hi[i] = x; return v; };
    const relax = (from, to, cost, how) => { const d = dist[to] + cost; if (d < dist[from]) { dist[from] = d; next[from] = to; kind[from] = how; push(d, from); } };
    const flown = (to, x, y, low) => G.fly.forEach((f, k) => { // every start that gets there
      const from = n + k; if (done[from] || from === to) return; const d = Math.hypot(x - f.x, y - f.y); if (d > FAR || f.z - SINK * d < low || dist[to] + flight(d) >= dist[from]) return;
      const cost = glide(G, [f.x, f.y, f.z], x, y, low); if (cost >= 0) relax(from, to, cost, 4);
    });
    dist[goal] = 0; push(0, goal);
    while (len) {
      const v = pop(); if (done[v]) continue; done[v] = 1;
      if (v >= n) {
        const f = G.fly[v - n]; if (f.low !== undefined) { flown(v, f.x, f.y, f.low + ENTER); continue; }
        const at = near(G, [f.x, f.y, f.foot + 95], 300, 150); if (at >= 0) relax(at, v, FLY_COST, 4); continue;
      }
      if (!out && G.fly.length && landing(G, v)) { const p = point(G, v); flown(v, p[0], p[1], p[2] + 50); }
      for (const [u, d, how] of (out ? G.from : G.into).get(v) || []) if (!done[u]) relax(u, v, d, how);
      const x = cell[v] % W, y = (cell[v] / W) | 0; let open = 0;
      for (const [dx, dy] of DIRS) if (level(G, cell[v] + dy * W + dx, z[v]) >= 0) open++;
      const edge = open < 8 ? 1.6 : 1; // a little off the walls
      if (!G.shut[v] || v === goal) { // into a closed doorway, not through it: only where somebody walked
      for (const [dx, dy] of DIRS) {
        const c = cell[v] + dy * W + dx, long = dx && dy ? 1.4142 : 1, u = level(G, c, z[v]);
        if (u >= 0) { if (!done[u] && (long === 1 || (level(G, cell[v] + dx, z[v]) >= 0 && level(G, cell[v] + dy * W, z[v]) >= 0))) relax(u, v, CELL * long * edge, 0); continue; }
        // from a ledge above down to here
        if (out) { for (let i = start[c]; i < start[c + 1]; i++) { const down = z[v] - z[i]; if (down > STEP && down <= DROP && !done[i]) relax(i, v, CELL * long + DROP_COST, 1); } }
        else for (let i = start[c]; i < start[c + 1]; i++) { const up = z[i] - z[v]; if (up > STEP && up <= DROP && !done[i] && level(G, cell[v], z[i]) < 0) relax(i, v, CELL * long + DROP_COST, 1); }
        // over a gap
        for (let k = 2; k <= 3; k++) {
          const gx = x + dx * k, gy = y + dy * k; if (gx < 0 || gy < 0 || gx >= W || gy >= H) break;
          const j = level(G, gy * W + gx, z[v]); if (j >= 0) { if (!done[j]) relax(j, v, CELL * long * k + GAP_COST, 2); break; }
        }
      }
      }
      const ex = G.extra.get(v); if (ex) for (let i = 0; i < ex.length; i += 2) if (!done[ex[i]]) relax(ex[i], v, ex[i + 1], 3);
    }
    return { goal, dist, next, kind };
  }
  /** No way to p is known: the place you can get to from me that's nearest to it, as a point like me. Or null. */
  function toward(G, me, p) {
    const F = flow(G, me, true); if (!F) return null; let best = -1, bd = Infinity;
    for (let v = 0; v < G.n; v++) if (F.dist[v] < Infinity) { const q = point(G, v), d = Math.hypot(q[0] - p[0], q[1] - p[1], 2 * (q[2] + 95 - p[2])) + F.dist[v] / 1000; if (d < bd) { bd = d; best = v; } }
    if (best < 0) return null; const q = point(G, best); return [q[0], q[1], q[2] + 95];
  }
  /** Can you walk straight from a to b over the floor? */
  function straight(G, a, b) {
    const A = point(G, a), B = point(G, b), k = Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 25); let zz = A[2];
    for (let i = 1; i <= k; i++) {
      const gx = Math.floor((A[0] + ((B[0] - A[0]) * i) / k) / CELL) - G.cx0, gy = Math.floor((A[1] + ((B[1] - A[1]) * i) / k) / CELL) - G.cy0, j = level(G, gy * G.W + gx, zz);
      if (j < 0) return false; zz = G.z[j];
    }
    return Math.abs(zz - B[2]) < STEP;
  }
  /** In the air at me: the best place to glide to, a current or a floor. { to: its node, up: the top of the current you're in }, or null. */
  function aim(G, F, me) {
    const feet = me[2] - 95, inside = G.fly.find((f) => f.low !== undefined && feet > f.low && feet < f.z - OVER && Math.hypot(me[0] - f.x, me[1] - f.y) < f.r), from = [me[0], me[1], inside ? inside.z : feet];
    let to = -1, best = Infinity;
    const could = (v, x, y, low) => { if (F.dist[v] + flight(Math.hypot(x - from[0], y - from[1])) >= best) return; const cost = glide(G, from, x, y, low); if (cost >= 0 && F.dist[v] + cost < best) { best = F.dist[v] + cost; to = v; } };
    G.fly.forEach((f, k) => { if (f.low !== undefined && f !== inside && F.dist[G.n + k] < Infinity) could(G.n + k, f.x, f.y, f.low + ENTER); });
    for (let v = 0; v < G.n; v++) {
      if (F.dist[v] < best && landing(G, v)) { const p = point(G, v); could(v, p[0], p[1], p[2]); }
    }
    return to < 0 ? null : { to, up: inside ? inside.z : 0 };
  }
  /** The way from me: { pts: [[x, y, z, how you get there]], length, unsure, fly } or null. unsure: over a gap, or flown.
      flying: you're on a glider. fly: what to do now, when that's flying: { do: "take" | "up" | "air" | "land", p }. */
  function way(G, F, me, flying) {
    const pts = [[...me.slice(0, 2), me[2] - 95, 0]]; let i, a = 0, unsure = false, fly = null, high = me[2] - 95;
    if (flying) {
      const t = aim(G, F, me); if (!t) return null; i = t.to; unsure = true;
      if (t.up) { high = t.up; pts.push([me[0], me[1], high, 4]); }
      arrive(i, 4); fly = t.up ? { do: "up", p: pts[1].slice(0, 3) } : { do: i >= G.n ? "air" : "land", p: (i >= G.n ? pts[1] : point(G, i)).slice(0, 3) };
    } else { i = near(G, me, 300, 250); if (i < 0 || F.dist[i] === Infinity) return null; }
    /** A step's place; into a current, first where you come in and then its top. */
    function arrive(v, how) {
      const f = v >= G.n && G.fly[v - G.n], q = point(G, v), p = pts[pts.length - 1];
      if (f && f.low === undefined) { pts.push([f.x, f.y, f.foot, how]); high = f.z; return; }
      if (f) { pts.push([f.x, f.y, Math.max(f.low + ENTER, high - SINK * Math.hypot(f.x - p[0], f.y - p[1])), how]); high = Math.max(f.z, pts[pts.length - 1][2]); }
      if (!f || pts[pts.length - 1][2] < f.z) pts.push([...q, how]);
    }
    const idx = [i]; while (F.next[i] >= 0 && idx.length < G.n) { i = F.next[i]; idx.push(i); }
    while (a < idx.length - 1) {
      let b = a + 1;
      if (!F.kind[idx[a]]) for (let c = b; c < idx.length && c - a < 60 && idx[c] < G.n; c++) { if (straight(G, idx[a], idx[c])) b = c; if (F.kind[idx[c]]) break; }
      const how = F.kind[idx[a]]; if (how === 2 || how === 4) unsure = true;
      arrive(idx[b], how); if (!fly && idx[b] >= G.n && Math.hypot(pts[pts.length - 1][0] - me[0], pts[pts.length - 1][1] - me[1]) < 600) fly = { do: "take", p: pts[pts.length - 1].slice(0, 3) }; else if (!fly) fly = false; a = b;
    }
    let length = 0; for (let k = 1; k < pts.length; k++) length += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]);
    return { pts, length, unsure, fly: fly || null };
  }
  const api = { place, build, lifts, near, point, flow, toward, way, CELL };
  if (typeof module !== "undefined") module.exports = api; else root.NavMesh = api;
})(typeof self !== "undefined" ? self : this);
