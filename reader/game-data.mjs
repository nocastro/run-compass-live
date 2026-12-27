/* Makes data/ from the game installed on this PC (only reads it): what the overlay needs to draw a whole area and
   to know the enemies. Run it again after a game patch:

     npm i --no-save ooz-wasm        (the game's files are packed with Oodle; ooz-wasm unpacks them, GPL-3, not shipped)
     node reader/game-data.mjs ["C:\...\Remnant2\Remnant2\Content\Paks"]

   - map.bin / map.json: the floors of every room. The game builds its minimap from one mesh per piece of a room (SM_MM_*), in
     the world's own units; the memory reader says which pieces are in your area and where they stand (LiveReader.Map).
   - enemies.json: every enemy's stats row (Stats_Character_*), and which blueprint uses which row.
   The files are made from the game's own data: they stay on this PC, don't put them in the repository. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as ooz from "ooz-wasm";

const here = path.dirname(fileURLToPath(import.meta.url));
const PAKS = process.argv[2] || "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Remnant2\\Remnant2\\Content\\Paks";
const OUT = path.join(here, "..", "data");

// ---------------------------------------------------------------- the packages (IoStore .utoc / .ucas)
class Pak {
  constructor(name) {
    const d = (this.d = fs.readFileSync(path.join(PAKS, name + ".utoc")));
    if (d.toString("latin1", 0, 16) !== "-==--==--==--==-") throw new Error(name + ".utoc: not a package index");
    if (d[80] & 2) throw new Error(name + " is encrypted");
    const u = (o) => d.readUInt32LE(o);
    const entries = u(24), blocks = u(28), methods = u(36), methodLen = u(40), dirSize = u(48);
    this.blockSize = u(44);
    let o = u(20) + 12 * entries;
    this.offsets = o; o += 10 * entries + 4 * u(84) + 4 * u(96);
    this.blocks = o; o += 12 * blocks + methods * methodLen;
    if (d[80] & 4) o += 4 + 2 * u(o) + 20 * blocks; // signatures
    this.files = this.directory(d.subarray(o, o + dirSize));
    this.fd = fs.openSync(path.join(PAKS, name + ".ucas"), "r");
  }
  directory(b) {
    const NONE = 0xffffffff, files = new Map(), strings = [];
    let p = 0;
    const int = () => { const v = b.readInt32LE(p); p += 4; return v; };
    const str = () => { const n = int(); if (n < 0) { const s = b.toString("utf16le", p, p - 2 * n - 2); p -= 2 * n; return s; } const s = b.toString("latin1", p, p + Math.max(0, n - 1)); p += n; return s; };
    const root = str(), nd = int(), D = p; p += 16 * nd;
    const nf = int(), F = p; p += 12 * nf;
    for (let n = int(); n > 0; n--) strings.push(str());
    const u = (o) => b.readUInt32LE(o), stack = [[0, root]];
    while (stack.length) {
      let [i, dir] = stack.pop();
      const at = D + 16 * i, name = u(at);
      if (name !== NONE) dir += strings[name] + "/";
      for (let f = u(at + 12); f !== NONE; f = u(F + 12 * f + 4)) files.set(dir + strings[u(F + 12 * f)], u(F + 12 * f + 8));
      for (let c = u(at + 4); c !== NONE; c = u(D + 16 * c + 8)) stack.push([c, dir]);
    }
    return files;
  }
  read(entry) {
    const d = this.d, e = this.offsets + 10 * entry, off = d.readUIntBE(e, 5), len = d.readUIntBE(e + 5, 5), bs = this.blockSize, parts = [];
    if (!len) return Buffer.alloc(0);
    for (let i = Math.floor(off / bs); i <= Math.floor((off + len - 1) / bs); i++) {
      const b = this.blocks + 12 * i, packed = d.readUIntLE(b + 5, 3), size = d.readUIntLE(b + 8, 3), raw = Buffer.alloc(packed);
      fs.readSync(this.fd, raw, 0, packed, d.readUIntLE(b, 5));
      parts.push(d[b + 11] ? Buffer.from(ooz.decompressUnsafe(raw, size)) : raw.subarray(0, size));
    }
    return Buffer.concat(parts).subarray(off % bs, (off % bs) + len);
  }
}
/** An asset's header size and names. The name batch: count, bytes, hash version 0xC1640000, hashes, lengths, texts. */
function asset(b) {
  const at = b.indexOf(Buffer.from([0, 0, 0x64, 0xc1, 0, 0, 0, 0])), n = b.readUInt32LE(at - 8), names = [];
  let h = at + 8 + 8 * n, o = h + 2 * n;
  for (let i = 0; i < n; i++, h += 2) {
    const v = b.readUInt16BE(h), len = v & 0x7fff;
    if (v & 0x8000) { o += o & 1; names.push(b.toString("utf16le", o, o + 2 * len)); o += 2 * len; } else { names.push(b.toString("latin1", o, o + len)); o += len; }
  }
  return { header: b.readUInt32LE(4), names };
}

// ---------------------------------------------------------------- floors
/** A static mesh's positions and triangles: the vertex buffer starts with stride 12, count, element size 12, count; the index
    buffer with "32 bit?", element size 1, bytes. null when it isn't there. */
function mesh(b) {
  for (let i = 0; i + 16 <= b.length; i++) {
    if (b[i] !== 12 || b.readUInt32LE(i) !== 12 || b.readUInt32LE(i + 8) !== 12) continue;
    const n = b.readUInt32LE(i + 4), end = i + 16 + 12 * n;
    if (n < 3 || n !== b.readUInt32LE(i + 12) || end > b.length) continue;
    const pos = new Float32Array(n * 3);
    for (let k = 0; k < n * 3; k++) pos[k] = b.readFloatLE(i + 16 + 4 * k);
    for (let k = end; k + 12 <= b.length; k++) {
      const wide = b.readUInt32LE(k), bytes = b.readUInt32LE(k + 8), size = wide ? 4 : 2;
      if (wide > 1 || b.readUInt32LE(k + 4) !== 1 || bytes < 6 || bytes % (3 * size) || k + 12 + bytes > b.length) continue;
      const idx = new Uint32Array(bytes / size); let max = 0;
      for (let j = 0; j < idx.length; j++) { idx[j] = wide ? b.readUInt32LE(k + 12 + 4 * j) : b.readUInt16LE(k + 12 + 2 * j); if (idx[j] > max) max = idx[j]; }
      if (max === n - 1) return { pos, idx };
    }
    return null;
  }
  return null;
}
/** Only what can be stood on: triangles facing up (the game winds them clockwise), up to ~50° steep. Same-place points merged. */
function floor({ pos, idx }) {
  const verts = [], tris = [], seen = new Map();
  const vert = (i) => { const p = [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]].map(Math.round), k = p.join(); let v = seen.get(k); if (v === undefined) { v = verts.length / 3; seen.set(k, v); verts.push(...p); } return v; };
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map((i) => 3 * i);
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, len = Math.hypot(nx, ny, nz);
    if (!len || -nz / len < 0.64) continue;
    const T = [vert(idx[t]), vert(idx[t + 1]), vert(idx[t + 2])];
    if (T[0] !== T[1] && T[1] !== T[2] && T[0] !== T[2]) tris.push(...T);
  }
  return { verts, tris };
}

// ---------------------------------------------------------------- stats tables
const GUID = /_\d+_[0-9A-F]{32}$/;
/** A user struct's fields in order: in its export each is type name, 0, field name, 0. */
function fields(b) {
  const { header, names } = asset(b), out = [];
  for (let p = header; p + 16 <= b.length; ) {
    const t = names[b.readInt32LE(p)], n = names[b.readInt32LE(p + 8)];
    if (/^(Double|Int|Float)Property$/.test(t || "") && !b.readInt32LE(p + 4) && !b.readInt32LE(p + 12) && GUID.test(n || "")) { out.push({ name: n.replace(GUID, ""), type: t }); p += 16; } else p++;
  }
  return out;
}
/** One row, unversioned: fragments (skip 7 bits, has zeros, last, count 7 bits), a bit for each zero value, then the values. */
function row(b, p, F) {
  const frags = [], o = {}; let h, zeros = 0;
  do { h = b.readUInt16LE(p); p += 2; const f = { skip: h & 0x7f, z: !!(h & 0x80), n: h >> 9 }; frags.push(f); if (f.z) zeros += f.n; } while (!(h & 0x100));
  const mask = p; if (zeros) p += zeros <= 8 ? 1 : zeros <= 16 ? 2 : 4 * Math.ceil(zeros / 32);
  let i = 0, k = 0;
  for (const f of frags) {
    i += f.skip;
    for (let j = 0; j < f.n; j++, i++) {
      const zero = f.z && (b[mask + (k >> 3)] >> (k & 7)) & 1; if (f.z) k++;
      if (!F[i]) throw new RangeError("unknown field");
      if (zero) o[F[i].name] = 0;
      else if (F[i].type === "DoubleProperty") { o[F[i].name] = b.readDoubleLE(p); p += 8; } else { o[F[i].name] = F[i].type === "IntProperty" ? b.readInt32LE(p) : b.readFloatLE(p); p += 4; }
    }
  }
  return [o, p];
}
/** A data table's rows. Only a read that ends exactly at the end of the asset counts. */
function table(b, F) {
  const { header, names } = asset(b);
  for (let q = header; q < header + 200; q++) {
    try {
      const n = b.readInt32LE(q), rows = {}; let p = q + 4;
      if (n <= 0 || n > names.length) continue;
      for (let i = 0; i < n; i++) { const nm = names[b.readInt32LE(p)]; if (!nm) throw new RangeError("name"); [rows[nm], p] = row(b, p + 8, F); }
      if (p === b.length) return rows;
    } catch (e) { if (!(e instanceof RangeError)) throw e; }
  }
  return null;
}

// ---------------------------------------------------------------- go
const paks = fs.readdirSync(PAKS).filter((f) => /^pakchunk\d+-Windows\.utoc$/.test(f)).map((f) => new Pak(f.slice(0, -5)));
const find = function* (re) { for (const p of paks) for (const [f, i] of p.files) if (re.test(f)) yield { name: path.posix.basename(f, ".uasset"), file: f, read: () => p.read(i) }; };
fs.mkdirSync(OUT, { recursive: true });
const write = (f, data) => { fs.writeFileSync(path.join(OUT, f + ".tmp"), data); fs.renameSync(path.join(OUT, f + ".tmp"), path.join(OUT, f)); };

{
  // map.json: name -> [byte offset in map.bin, points, triangles]; map.bin: points as int32 x, y, z, then triangles as uint16 × 3 (padded to 4)
  const index = {}, bin = []; let at = 0, bad = 0, all = 0;
  for (const f of find(/\/SM_MM_[^/]+\.uasset$/)) {
    all++;
    const m = mesh(f.read()); if (!m) { bad++; continue; }
    const { verts, tris } = floor(m); if (!tris.length) continue;
    if (verts.length / 3 > 65535) { bad++; continue; }
    const b = Buffer.alloc(verts.length * 4 + ((tris.length * 2 + 3) & ~3));
    verts.forEach((v, i) => b.writeInt32LE(v, 4 * i)); tris.forEach((t, i) => b.writeUInt16LE(t, verts.length * 4 + 2 * i));
    index[f.name] = [at, verts.length / 3, tris.length / 3]; bin.push(b); at += b.length;
  }
  if (bad > all / 100) throw new Error(`${bad} of ${all} room pieces couldn't be read: the game's format changed`);
  write("map.bin", Buffer.concat(bin)); write("map.json", JSON.stringify(index));
  console.log(`map: ${Object.keys(index).length} pieces with floor of ${all} (${bad} unreadable), ${(at / 1048576).toFixed(1)} MB`);
}
{
  const def = [...find(/\/StatDef_EnemyCharacter\.uasset$/)][0]; if (!def) throw new Error("StatDef_EnemyCharacter isn't there");
  const F = fields(def.read()), rows = {};
  for (const t of find(/\/Stats_Character_[^/]+\.uasset$/)) {
    if (/StatCaps/.test(t.name)) continue;
    const r = table(t.read(), F); if (!r) throw new Error(t.name + " couldn't be read: the game's format changed");
    for (const [k, v] of Object.entries(r)) rows[k] = { t: t.name.slice(16), hp: v.HealthMax || 0, dmg: v.Damage || 0, xp: v.ExperienceValue || 0, res: Object.fromEntries(Object.entries(v).filter(([n, x]) => /Resistance$/.test(n) && x).map(([n, x]) => [n.slice(0, -10).toLowerCase(), x])) };
  }
  // a blueprint keeps the name of its stats row among its names; two rows: the one closest to its own
  const classes = {}, skip = /\/(SM|SK|SKM|M|MI|MF|T|A|NS|NE|AM|FX|PA|PHYS|S|Cue|ABP|BS|MM|AS|AO)_[^/]*$|\/(Textures|Materials|Animations|Anims?|Meshes|Mesh|FX|VFX|Audio|Sounds?|Projectiles)\//;
  for (const f of find(/\/Characters\/.*\.uasset$/)) {
    if (skip.test(f.file) || !/^(Char|Character|Fae|Critter)_/.test(f.name)) continue;
    const { names } = asset(f.read()); if (!names.includes(f.name + "_C")) continue;
    const mine = names.filter((n) => rows[n]); if (!mine.length) continue;
    const words = f.name.toLowerCase().split("_"), fit = (r) => r.toLowerCase().split("_").filter((w) => words.includes(w)).length - r.split("_").length / 10;
    classes[f.name + "_C"] = mine.sort((a, b) => fit(b) - fit(a))[0];
  }
  write("enemies.json", JSON.stringify({ rows, classes }));
  console.log(`enemies: ${Object.keys(rows).length} stats rows, ${Object.keys(classes).length} blueprints`);
}
{
  // the pictures the game shows for its items, and the ones behind its travel screen. A cooked texture: "PF_<format>", the first
  // mip's number, how many; each mip: its data's number, the data itself when it isn't in the .ubulk, width, height, depth.
  // They stay packed as the graphics card reads them (BC7, BC1, BC3): reader/pictures.js, run after this, turns them into .webp
  const GEAR = JSON.parse(fs.readFileSync(path.join(here, "../src/gear.json"), "utf8")), OF = JSON.parse(fs.readFileSync(path.join(here, "../src/items.json"), "utf8")).classes;
  const classes = new Map([...GEAR.map((g) => g.c), ...GEAR.map((g) => g.m && g.m.c), ...Object.values(OF), ...["Scraps", "Iron", "ForgedIron", "GalvanizedIron", "HardenedIron", "LumeniteCrystal", "LumeniteCorrupted", "Simulacrum", "RelicDust", "TomeOfKnowledge"].map((n) => "Material_" + n)].filter(Boolean).map((c) => [c.toLowerCase(), c]));
  const BLOCK = { PF_BC7: 16, PF_DXT5: 16, PF_DXT1: 8 }, tex = new Map(), items = new Map();
  for (const f of find(/\.(uasset|ubulk)$/)) {
    const bulk = /\.ubulk$/.test(f.file), k = path.posix.basename(f.name, ".ubulk").toLowerCase();
    if (/^(t|ui)_/.test(k)) { const t = tex.get(k) || {}; t[bulk ? "bulk" : "head"] = f; tex.set(k, t); } else if (!bulk && classes.has(k) && !items.has(k)) items.set(k, f);
  }
  /** The mip whose longer side is at most `side`: { format, w, h, data }, or null. */
  const mip = (t, side) => {
    if (!t || !t.head) return null;
    const b = t.head.read(), at = b.indexOf("PF_", asset(b).header, "latin1"); if (at < 0) return null;
    const end = b.indexOf(0, at), format = b.toString("latin1", at, end), W = b.readInt32LE(at - 16), H = b.readInt32LE(at - 12), size = BLOCK[format]; if (!size) return null;
    let p = end + 9, out = 0; // after its name: the first mip, how many
    for (let i = 0, n = b.readInt32LE(end + 5); i < n; i++) {
      const w = Math.max(1, W >> i), h = Math.max(1, H >> i), len = Math.ceil(w / 4) * Math.ceil(h / 4) * size; p += 4; // its data's number
      const inside = !(b.readInt32LE(p) === w && b.readInt32LE(p + 4) === h), data = inside ? b.subarray(p, p + len) : null; if (inside) p += len;
      if (b.readInt32LE(p) !== w || b.readInt32LE(p + 4) !== h) return null; p += 12;
      if (Math.max(w, h) <= side || i === n - 1) { const d = data || (t.bulk && t.bulk.read().subarray(out, out + len)); return d && d.length === len ? { format, w, h, data: d } : null; }
      if (!inside) out += len;
    }
    return null;
  };
  const list = [], bin = [], of = {}, done = new Map(); let at = 0;
  const put = (name, side) => { if (done.has(name)) return done.get(name); const m = mip(tex.get(name.toLowerCase()), side); done.set(name, !!m); if (m) { list.push([name, m.format, m.w, m.h, at, m.data.length]); bin.push(m.data); at += m.data.length; } return !!m; };
  const trait = [...tex.keys()].filter((k) => /^t_ui_icon_trait_(archetype_)?card_/.test(k));
  for (const [k, c] of classes) {
    if (!items.has(k)) continue;
    const named = asset(items.get(k).read()).names.filter((n) => n.startsWith("/Game/") && /\/T_[^/]+$/.test(n)).map((n) => n.split("/").pop());
    const pick = named.filter((n) => /^T_(UI|Icon)/i.test(n)).sort((a, b) => /_Icon$/i.test(b) - /_Icon$/i.test(a))[0] || (/^Trait_/.test(c) && trait.find((t) => t.replace(/^.*card_/, "") === ({ trait_wayfarer: "worldwalker", trait_scholar: "elderknowledge", trait_untouchable: "evader", trait_fortify: "ironskin" }[k] || k.slice(6)))) || (/^PrismOf/.test(c) && "T_UI_Icon_Prism_01");
    // a few were renamed with a number after the item was made, or the item doesn't name its own
    const other = () => { const n = (pick || "").toLowerCase(), tail = k.replace(/^(weapon_|armor_|consumable_|relic_consumable_|material_)/, ""); return [...tex.keys()].find((t) => n && t.startsWith(n) && /^_?\d+$/.test(t.slice(n.length))) || [...tex.keys()].filter((t) => /^t_ui_/.test(t) && t.includes(tail)).sort((x, y) => x.length - y.length)[0] || (/^metagem_/.test(k) && [...tex.keys()].find((t) => /^t_ui_icon_gear_meta/.test(t) && !/dlc/.test(t))); };
    if (pick && put(pick, /^t_ui_icon_trait/i.test(pick) ? 256 : 160)) of[c] = pick; else { const o = other(); if (o && put(o, 160)) of[c] = o; }
  }
  const back = [...tex.keys()].filter((k) => /^t_ui_travel_lockedbackground_/.test(k)); for (const k of back) put(k, 1024);
  // the signs of the game's own HUD, map and menus (ui/pics.js SIGNS says what each is used for)
  const signs = ["T_UI_Core_HUD_Icon_Attention", "T_UI_Core_HUD_Icon_Arrow", "T_UI_Core_HUD_Icon_WorldStone", "T_UI_Core_HUD_Icon_Exit", "T_UI_Core_HUD_Icon_Deny", "T_UI_Core_HUD_Icon_Interact", "T_UI_Icon_PickUpItem", "UI_ICON_Minimap_Zone_Objective", "UI_ICON_MiniMap_Zone_Completed",
    "T_UI_Travel_Icon_Mode_01", "T_UI_Travel_Icon_Mode_02", "T_UI_Travel_Icon_Difficulty_01", "T_UI_Icon_Travel_Lock_Basic", "T_UI_Core_Icon_Category_Quest", "T_UI_Core_Icon_Category_Trinket", "T_UI_Core_Icon_Category_Misc", "T_Icon_Ping_GoThisWay", "T_UI_Core_Icon_Settings", "T_UI_Core_Icon_Leave"].filter((n) => !put(n, 256));
  if (signs.length) console.log("  the game's signs not found (drawn by hand instead): " + signs.join(", "));
  write("pictures.bin", Buffer.concat(bin)); write("pictures.json", JSON.stringify({ of, list }));
  console.log(`pictures: ${list.length} for ${Object.keys(of).length} of ${classes.size} items, ${(at / 1048576).toFixed(1)} MB packed`);
  console.log("  without one: " + [...classes.values()].filter((c) => !of[c]).join(", "));
}
