"use strict";
/* The floors of the area you're in, and the way over them. Pure functions: no page, no storage (tests/nav-mesh.test.js).
   - pieces: which room pieces the game's minimap shows and where they stand (LiveReader.Map); their floors come from
     data (reader/game-data.mjs).
   - The floors become a grid of 50 cm cells, each with the heights you can stand at. A step goes to a neighbour cell up to
     60 cm higher or lower. Dropping off a ledge (up to 3.5 m) and crossing a gap (up to 1.5 m: a door sill, a seam between
     two rooms) cost extra, so they're only used when there's no plain way.
   - Closed doors aren't known: the way is where the floor goes, not a promise that it's open. */
(function (root) {
  const CELL = 50, STEP = 60, DROP = 350, DROP_COST = 1000, GAP_COST = 6000;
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

  /** The grid. floors: [{ verts, tris }] in the world. links: [[a, b]] pairs of points known to connect (where somebody walked). */
  function build(floors, links = []) {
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
    for (const [p, q] of links) {
      const a = near(G, p, 150, 200), b = near(G, q, 150, 200); if (a < 0 || b < 0 || a === b) continue;
      const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      for (const [i, j] of [[a, b], [b, a]]) { if (!G.extra.has(i)) G.extra.set(i, []); G.extra.get(i).push(j, d); }
    }
    return G;
  }
  /** The lifts, from the minimap's marks: one where each lift stops. Pairs of points for build's links, floor by floor. */
  function lifts(stops) {
    const by = new Map(), out = [];
    for (const p of stops) { const k = [...by.keys()].find((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 100); if (k) by.get(k).push(p[2]); else by.set(p, [p[2]]); }
    for (const [p, zs] of by) zs.sort((a, b) => a - b).filter((z, i) => !i || z - zs[i - 1] > 100).forEach((z, i, all) => { if (i) out.push([[p[0], p[1], all[i - 1] + 95], [p[0], p[1], z + 95]]); });
    return out;
  }
  const point = (G, i) => [((G.cell[i] % G.W) + G.cx0 + 0.5) * CELL, (Math.floor(G.cell[i] / G.W) + G.cy0 + 0.5) * CELL, G.z[i]];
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

  /** From everywhere to p: next[i] is the step after i, kind[i] how it's made (0 floor, 1 drop, 2 gap, 3 walked by somebody). Worked out from p back. */
  function flow(G, p) {
    const goal = near(G, p, 800, 400); if (goal < 0) return null;
    const { W, H, start, z, cell } = G, dist = new Float32Array(G.n).fill(Infinity), next = new Int32Array(G.n).fill(-1), kind = new Uint8Array(G.n), done = new Uint8Array(G.n);
    let hd = new Float32Array(1 << 14), hi = new Int32Array(1 << 14), len = 0;
    const push = (d, v) => {
      if (len === hd.length) { const a = new Float32Array(2 * len), b = new Int32Array(2 * len); a.set(hd); b.set(hi); hd = a; hi = b; }
      let i = len++; while (i > 0) { const j = (i - 1) >> 1; if (hd[j] <= d) break; hd[i] = hd[j]; hi[i] = hi[j]; i = j; } hd[i] = d; hi[i] = v;
    };
    const pop = () => { const v = hi[0], d = hd[--len], x = hi[len]; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= len) break; if (k + 1 < len && hd[k + 1] < hd[k]) k++; if (hd[k] >= d) break; hd[i] = hd[k]; hi[i] = hi[k]; i = k; } hd[i] = d; hi[i] = x; return v; };
    const relax = (from, to, cost, how) => { const d = dist[to] + cost; if (d < dist[from]) { dist[from] = d; next[from] = to; kind[from] = how; push(d, from); } };
    dist[goal] = 0; push(0, goal);
    while (len) {
      const v = pop(); if (done[v]) continue; done[v] = 1;
      const x = cell[v] % W, y = (cell[v] / W) | 0; let open = 0;
      for (const [dx, dy] of DIRS) if (level(G, cell[v] + dy * W + dx, z[v]) >= 0) open++;
      const edge = open < 8 ? 1.6 : 1; // a little off the walls
      for (const [dx, dy] of DIRS) {
        const c = cell[v] + dy * W + dx, long = dx && dy ? 1.4142 : 1, u = level(G, c, z[v]);
        if (u >= 0) { if (!done[u] && (long === 1 || (level(G, cell[v] + dx, z[v]) >= 0 && level(G, cell[v] + dy * W, z[v]) >= 0))) relax(u, v, CELL * long * edge, 0); continue; }
        // from a ledge above down to here
        for (let i = start[c]; i < start[c + 1]; i++) { const up = z[i] - z[v]; if (up > STEP && up <= DROP && !done[i] && level(G, cell[v], z[i]) < 0) relax(i, v, CELL * long + DROP_COST, 1); }
        // over a gap
        for (let k = 2; k <= 3; k++) {
          const gx = x + dx * k, gy = y + dy * k; if (gx < 0 || gy < 0 || gx >= W || gy >= H) break;
          const j = level(G, gy * W + gx, z[v]); if (j >= 0) { if (!done[j]) relax(j, v, CELL * long * k + GAP_COST, 2); break; }
        }
      }
      const ex = G.extra.get(v); if (ex) for (let i = 0; i < ex.length; i += 2) if (!done[ex[i]]) relax(ex[i], v, ex[i + 1], 3);
    }
    return { goal, dist, next, kind };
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
  /** The way from me: { pts: [[x, y, z, how you get there]], length, unsure } (unsure: over a gap), or null. */
  function way(G, F, me) {
    let i = near(G, me, 300, 250); if (i < 0 || F.dist[i] === Infinity) return null;
    const idx = [i]; while (F.next[i] >= 0 && idx.length < G.n) { i = F.next[i]; idx.push(i); }
    const pts = [[...me.slice(0, 2), me[2] - 95, 0]]; let a = 0, unsure = false;
    while (a < idx.length - 1) {
      let b = a + 1;
      if (!F.kind[idx[a]]) for (let c = b; c < idx.length && c - a < 60; c++) { if (straight(G, idx[a], idx[c])) b = c; if (F.kind[idx[c]]) break; }
      const how = F.kind[idx[a]]; if (how === 2) unsure = true;
      pts.push([...point(G, idx[b]), how]); a = b;
    }
    let length = 0; for (let k = 1; k < pts.length; k++) length += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]);
    return { pts, length, unsure };
  }
  const api = { place, build, lifts, near, point, flow, way, CELL };
  if (typeof module !== "undefined") module.exports = api; else root.NavMesh = api;
})(typeof self !== "undefined" ? self : this);
