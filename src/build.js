"use strict";
/* Your build: what you paste, read into items and trait points, and next to what your character has, what to do for it.
   Pure, like guide.js. Items come from gear.json, by the game's own classes; their names in your language, from the game's texts. */
const GEAR = require("./gear.json");
const ITEMS = require("./items.json"), PLACES = require("./places.json");
const base = (s) => String(s || "").split("/").pop().split(".").pop().replace(/_C$/, "");
const fold = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’‘`´]/g, "'").replace(/[^a-z0-9'+]+/g, " ").replace(/(^|\s)'+|'+(?=\s|$)/g, "$1").trim();
const ORDER = ["arch", "skill", "trait", "long", "melee", "hand", "mod", "mutator", "head", "body", "legs", "hands", "relic", "prism", "fusion", "fragment", "legendary", "amulet", "ring", "concoction", "use"];
const WEAPON = { long: 1, melee: 1, hand: 1 };
const ARCHES = [...new Set(GEAR.filter((g) => g.k === "engram").map((g) => g.arch))];
/** Everything a build can name: the items, and the archetypes, told by the engram that gives them. */
const ALL = [...GEAR.filter((g) => g.k !== "engram"), ...ARCHES.map((n) => { const e = GEAR.find((g) => g.k === "engram" && g.arch === n); return { ...e, n, k: "arch", engram: e.n }; })];
const idOf = (g) => `${g.k}:${g.n}`, byId = new Map(ALL.map((g) => [idOf(g), g]));
/** Headings of a pasted page, to tell apart what has the same name (Ammo Reserves is a trait and a fragment). */
const HEADS = { trait: /^(traits?|caracteristicas?|tracos?)\b/, fragment: /^(relic )?(fragments?|fragmentos?)\b/, mutator: /^(mutators?|mutadore?s?)\b/, ring: /^(rings?|aneis|anel)\b/, mod: /^(weapon )?mods?\b/, amulet: /^(amulets?|amuletos?)\b/ };

const ALONE = /^\s*(?:lv\.?|level|n[ií]vel)?\s*[x+]?\s*(\d{1,2})\s*(?:pts?|points?|pontos?)?\s*$/i; // a line that is only a level
const books = new Map(); // names by language: folded name -> what it can be
function book(L) {
  const key = L.known("Vigor") + L.lang; if (books.has(key)) return books.get(key);
  const names = new Map(); let longest = 1;
  for (const g of ALL) for (const n of new Set([g.n, g.n.replace(/^(Vial|Way of|Drone|Minion|Heavy Weapon): /, ""), L.known(g.n), g.engram, g.engram && L.known(g.engram)])) {
    const f = n && fold(n); if (!f) continue;
    if (!names.has(f)) names.set(f, []); if (!names.get(f).includes(g)) names.get(f).push(g); longest = Math.max(longest, f.split(" ").length);
  }
  const b = { names, longest }; books.set(key, b); return b;
}
/** What a pasted text names: { items: [{ id, want }], unknown: [text] }. Works on a page copied whole, a list from a chat, or one typed by hand,
    in English or in the game's language. A name alone on its line (or after "Ring:") counts; inside a sentence, only names of two words or more. */
function parse(text, L) {
  const { names, longest } = book(L), found = new Map(), unknown = []; let head = "", last = null, before = 0;
  const over = new Set(); let at = 0;
  const solid = new Set(), add = (gs, want) => { const g = gs.find((x) => x.k === (over.has(at) ? "trait" : head)) || gs[0], id = idOf(g), was = found.get(id); if (!was) found.set(id, { id, want: 0 }); if (want) found.get(id).want = Math.max(found.get(id).want, want); return g; };
  const top = (g, n) => (g.k === "trait" || g.k === "arch" || g.k === "mutator" ? n >= 1 && n <= 10 : WEAPON[g.k] ? n >= 1 && n <= 20 : false);
  const lines = String(text).slice(0, 400000).split(/[\r\n\t]+/).flatMap((l) => (names.has(fold(l)) ? [l] : l.split(/[;|•·]+|,(?!\d)|\s[\/–—]\s|\s-\s/))); // some names have a slash or a comma in them
  // a trait's points on a line of their own go under its name or over it: over it when the list starts with a number
  const isTrait = (l) => (names.get(fold(l)) || []).some((g) => g.k === "trait"), rows = lines.map((l) => l.replace(/https?:\/\/\S+/g, " ").trim()).filter(Boolean);
  for (let i = 0; i < rows.length; i++) if (isTrait(rows[i]) && ALONE.test(rows[i - 1] || "") && (over.has(i - 2) || !isTrait(rows[i - 2] || ""))) over.add(i);
  for (; at < rows.length; at++) {
    let raw = rows[at];
    const alone = ALONE.exec(raw);
    if (alone) { const n = +alone[1]; if (!over.has(at + 1) && last && !last.want && top(last.g, n)) { add([last.g], n); last.want = n; before = 0; } else before = n; continue; } // the number under a trait's name, or over it
    const whole = fold(raw), kind = Object.keys(HEADS).find((k) => HEADS[k].test(whole)); if (kind && !names.has(whole)) head = kind;
    let label = ""; const m = /^([^:]{2,24}):\s*(.+)$/.exec(raw); if (m && !names.has(whole)) { label = m[1]; raw = m[2]; }
    // the numbers around the name
    const num = /(?:^|[\s(\[+x])(\d{1,2})(?=\s*(?:[)\]]|pts?\b|points?\b|pontos?\b|$))/i.exec(raw) || /^[+x]?(\d{1,2})\s+/i.exec(raw);
    const words = fold(raw.replace(/[()\[\]]/g, " ")).replace(/\+/g, " ").split(" ").filter(Boolean), plain = words.filter((w) => !/^(\d+|x\d*|lv|lvl|level|nivel|pts?|points?|pontos?|the|o|a|e|and|de)$/.test(w)).length;
    let hit = 0;
    for (let i = 0; i < words.length; ) {
      let took = 0;
      for (let n = Math.min(longest, words.length - i); n > 0 && !took; n--) {
        const gs = names.get(words.slice(i, i + n).join(" ")); if (!gs) continue;
        if (n < 2 && plain > n && !label) continue; // one word inside a sentence: "spirit", "barrier"...
        const g = add(gs, 0); let want = num && top(g, +num[1]) ? +num[1] : 0; if (!want && before && top(g, before) && g.k === "trait") want = before;
        if (want) add([g], want); last = { g, want }; before = 0; took = n; hit++; if (plain <= n || label) solid.add(idOf(g));
      }
      i += took || 1;
    }
    if (!hit && label && HEADS[Object.keys(HEADS).find((k) => HEADS[k].test(fold(label)))] && raw.length < 60) unknown.push(raw);
  }
  if (solid.size > 4) for (const id of found.keys()) if (!solid.has(id)) found.delete(id); // a real list: what its description only talks about isn't in it
  const rank = (x) => ORDER.indexOf(byId.get(x.id).k); // a list keeps the order it was pasted in: that's the order the points go in
  return { items: [...found.values()].map((x, i) => [x, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]), unknown: [...new Set(unknown)].slice(0, 12) };
}

// ---- upgrades: what each level costs (remnant2.wiki.gg: Rigs, Dwell)
const IRON = ["Iron", "Forged Iron", "Galvanized Iron", "Hardened Iron"], MAT = { Iron: "Material_Iron", "Forged Iron": "Material_ForgedIron", "Galvanized Iron": "Material_GalvanizedIron", "Hardened Iron": "Material_HardenedIron", "Lumenite Crystal": "Material_LumeniteCrystal", "Corrupted Lumenite Crystal": "Material_LumeniteCorrupted", Simulacrum: "Material_Simulacrum", Scrap: "Material_Scraps", "Relic Dust": "Material_RelicDust" };
/* What's worth spending, for someone who has little: first what's bought once and stays yours. What's spent again and again (the next +1 of a
   weapon, a drink for an hour) only when it takes a quarter at most of what's left over after that. Our judgement, not a rule of the game. */
const DRINK = /^(concoction|use)$/;
/** What's free of each material, by its English name: what you have less what the build's own things for sale cost. */
function free(have, rows) { const left = Object.fromEntries(Object.entries(MAT).map(([n, c]) => [n, (have && have[c]) || 0])); for (const r of rows) { const g = byId.get(r.id), m = r.state === "missing" && !DRINK.test(g.k) && sale(g); if (m) for (const [n, k] of m.cost) left[n] -= k; } return left; }
const easy = (xs, left) => xs.every(([n, k]) => k * 4 <= left[n]);
/** Who sells it in Ward 13, and for how much; null when nobody does, or only after something else: with a condition after the price it may not be on sale yet. */
const sale = (g) => { const m = /^Purchased from \{?([\w. ]+?)\}? in \{Ward 13\} for ([\d,.]+) \{(Scrap|Relic Dust)\}(?: and ([\d,.]+) \{(Scrap|Relic Dust)\})?\.?$/.exec(g.en || ""), n = (x) => Number(x.replace(/\D/g, "")); return m && { who: m[1], cost: [[m[3], n(m[2])], ...(m[5] ? [[m[5], n(m[4])]] : [])] }; };
const SPECIAL = [[0, 5, 2], [0, 10, 2], [0, 15, 2], [1, 15, 2], [1, 20, 3], [2, 15, 3], [2, 20, 3], [3, 15, 4], [3, 20, 4]], MUTATOR = [[1, 250], [1, 300], [2, 300], [2, 400], [2, 400], [3, 500], [3, 500], [3, 600], [3, 750], [5, 1000]];
/** What the next level takes: [[material, how many]]. */
function cost(g, level) {
  if (g.k === "mutator") { const c = MUTATOR[level]; return [["Corrupted Lumenite Crystal", c[0]], ["Scrap", c[1]]]; }
  if (g.sp) return level === 9 ? [["Simulacrum", 1], ["Lumenite Crystal", 5], ["Scrap", 1125]] : [[IRON[SPECIAL[level][0]], SPECIAL[level][1]], ["Lumenite Crystal", SPECIAL[level][2]], ["Scrap", 450 + 75 * level]];
  return [level === 19 ? ["Simulacrum", 1] : [IRON[Math.floor(level / 5)], (level >= 15 ? 6 : 4) + 2 * (level % 5)], ["Scrap", 200 + 20 * level]];
}
const maxOf = (g) => (g.k === "mutator" ? 10 : WEAPON[g.k] ? (g.sp ? 10 : 20) : 0);

/** Where the world you're in has an item: class -> the area's ID. From what the game rolled: its events, and what they put there. */
function rolled(live) {
  const at = new Map(), put = (c, zone) => { if (c && !at.has(c)) at.set(c, zone); };
  for (const e of live.events || []) {
    const p = e.props || {}, cls = base(e.cls), m = /^Quest_Event_((?:Ring|Amulet)_.+)$/.exec(cls); if (/Complete/.test(p.QuestState || p.State || "")) continue;
    if (!p.ZoneID || p.ZoneID < 0) continue;
    if (m) put(m[1], p.ZoneID);
    if (PLACES[cls]) for (const n of PLACES[cls].items) put(ITEMS.classes[n] || (ALL.find((g) => g.n === n) || {}).c, p.ZoneID);
    for (const c of Object.values(e.components || {})) for (const s of c.Spawns || []) if (!s.Destroyed && s.SpawnEntry && s.SpawnEntry.ActorBP) put(base(s.SpawnEntry.ActorBP), p.ZoneID);
  }
  return at;
}

/** Everything the Build tab and the panel show, or null without a build.
    build: { items: [{ id, want }], off: [ids taken out] }. live: the reader's world file, or null. playing: false when it's from the last time, so "this area" means nothing. */
function status({ build, live, L, playing = true }) {
  if (!build || !build.items || !build.items.length) return null;
  const have = (live && live.have) || null, gear = (live && live.gear) || {}, lv = gear.lv || {}, on = gear.on ? new Set(gear.on) : null, traits = gear.traits || null, pt = L.lang === "pt";
  const zones = (live && live.zones) || [], here = playing && live ? live.here : null, spots = live ? rolled(live) : new Map(), label = (id) => { const z = zones.find((x) => x.ID === id); return z ? L.name(z.Label) : ""; };
  const speak = (s) => String(s || "").replace(/\{([^}]+)\}/g, (all, n) => L.name(n)).replace(/\bem Setor 13/g, "no Setor 13"), many = (n) => Number(n).toLocaleString(pt ? "pt-BR" : "en-US"), own = (c) => (have && have[c]) || 0;
  const off = new Set(build.off || []), rows = [], next = []; let points = gear.points || 0;
  for (const x of build.items) {
    const g = byId.get(x.id); if (!g || off.has(x.id)) continue;
    const r = { id: x.id, kind: g.k, name: L.name(g.n), state: "unknown", level: null, want: 0, how: "", where: "" };
    if (r.cls = g.c || "", g.k === "fusion") {
      r.how = L.say("On the prism: {a} and {b}, both at +5 or more", { a: L.name(g.of[0]), b: L.name(g.of[1]) });
      if (gear.prisms) { const s = Object.values(gear.prisms).flatMap((p) => p.seg).find((s) => s[0] === g.row); r.state = s ? "have" : "missing"; if (s) r.level = r.want = s[1]; }
    } else if (g.k === "skill" || g.k === "legendary") {
      r.how = g.k === "skill" ? L.say("{x}, level {n}", { x: L.name(g.arch), n: g.at }) : speak(pt ? g.pt : g.en);
      const a = traits && traits["Archetype_" + g.arch]; if (g.k === "skill" && traits) { r.state = own(g.c) || (a && a[0] >= g.at) ? "have" : "missing"; r.on = !!on && on.has(g.c); r.wear = r.state === "have" && !!on && !r.on && on.has((ALL.find((x) => x.k === "arch" && x.n === g.arch) || {}).c); } // what the game says is unlocked
      if (g.k === "legendary") { r.how = L.say("The prism's bonus at level 51"); if (gear.prisms) r.state = Object.values(gear.prisms).some((p) => p.seg.some((s) => s[0] === g.row)) ? "have" : "missing"; }
    } else if (g.k === "trait") {
      const t = traits && traits[g.c]; r.want = x.want || 0;
      if (traits) { r.level = t ? t[0] + t[1] : 0; r.state = !t ? "missing" : !r.want ? "have" : r.level >= r.want ? "have" : "raise"; }
      const a = traits && g.arch && traits["Archetype_" + g.arch]; // the archetype in use gives its own trait, a level with each of its: no points for it
      if (r.state === "raise" && a && t[1] === Math.min(10, a[0] + 1)) { r.free = true; r.how = L.say("Goes up by itself with {x}", { x: L.name(g.arch) }); }
      if (traits && !t) r.how = speak(pt ? g.pt : g.en);
    } else if (g.k === "arch") {
      const a = traits && traits["Archetype_" + g.n]; r.want = 10;
      if (a) { r.level = a[0]; /* the number the game shows */ r.state = r.level >= 10 ? "have" : "raise"; if (r.state === "raise") r.how = L.say("Goes up as you kill, while it's equipped"); }
      else if (have) { r.state = own(g.c) ? "have" : "missing"; r.how = own(g.c) ? L.say("You have the engram: {x}", { x: L.name(g.engram) }) : speak(pt ? g.pt : g.en); }
    } else if (have) {
      r.state = own(g.c) ? "have" : "missing"; if (own(g.c) && on && on.has(g.c)) r.on = true;
      if (r.state === "missing") {
        r.how = speak(pt ? g.pt : g.en);
        if (spots.has(g.c)) { r.zone = spots.get(g.c); r.where = label(r.zone); r.here = r.zone === here; }
        const c = ITEMS.crafts.find(([mat, , result]) => result === g.n && own(mat)); if (c) { r.make = true; r.how = L.say("You have the {x}: {y} makes it in Ward 13", { x: L.name(c[1]), y: L.name(c[3]) }); }
      } else if (maxOf(g)) {
        r.level = lv[g.c] || 0; r.top = maxOf(g); r.want = Math.min(x.want || r.top, r.top);
        if (r.level < r.want) { r.state = "raise"; r.who = g.k === "mutator" ? "Dwell" : "Rigs"; r.cost = cost(g, r.level).map(([n, k]) => ({ name: L.name(n), need: k, have: own(MAT[n]) })); r.ready = r.cost.every((k) => k.have >= k.need); }
      }
    }
    rows.push(r);
  }
  // each in one line: can it be had now, from whom and for how much, or what's in the way. get: have | now | world (it's in this one) | later
  const deeper = (g) => (gear.prisms ? g.of.map((n) => { const row = (ALL.find((x) => x.k === "fragment" && x.n === n) || {}).row, s = Object.values(gear.prisms).flatMap((p) => p.seg).find((s) => s[0] === row); return `${L.name(n)} ${Math.min(5, s ? s[1] : 0)}/5`; }).join(" · ") : L.say("Missing"));
  const left = free(have, rows); for (const r of rows) { const g = byId.get(r.id), m = r.state === "missing" && DRINK.test(g.k) && sale(g); if (r.ready) r.save = !easy(cost(g, r.level), left); else if (m) r.save = !easy(m.cost, left); }
  for (const r of rows) {
    const g = byId.get(r.id), sell = sale(g), craft = ITEMS.crafts.find((c) => c[2] === g.n); if (r.state === "unknown") continue;
    const set = (get, line) => { r.get = get; r.line = line; };
    if (r.kind === "skill" && r.wear) set("now", L.say("Unlocked: choose it in the {x}", { x: L.say("Archetype tab") }));
    else if (r.kind === "trait" && r.state === "raise") set(!r.free && gear.points > 0 ? "now" : "have", r.free ? r.how : gear.points > 0 ? L.say("Put points in it now") : L.say("Needs trait points"));
    else if (r.cost) { const short = r.cost.filter((c) => c.have < c.need); set(r.ready && !r.save ? "now" : "have", r.ready && r.save ? L.say("Good for now: save up before +{n}", { n: r.level + 1 }) : r.ready ? L.say("{x} upgrades it now", { x: L.name(r.who) }) : L.say("For +{n} you need {x}", { n: r.level + 1, x: short.map((c) => `${many(c.need - c.have)} ${c.name}`).join(", ") })); }
    else if (r.state !== "missing") set("have", r.on ? L.say("equipped") : r.kind === "arch" ? L.say("Level {n} of 10", { n: r.level }) : r.kind === "trait" ? L.say("Done") : on && ["long", "melee", "hand", "head", "body", "legs", "hands", "relic", "amulet", "ring"].includes(r.kind) ? L.say("In your bag, not equipped") : L.say("You have it"));
    else if (sell) { const short = sell.cost.filter(([n, k]) => own(MAT[n]) < k), list = (xs, left) => xs.map(([n, k]) => `${many(left ? k - own(MAT[n]) : k)} ${L.name(n)}`).join(" + "); set(short.length ? "later" : "now", short.length ? L.say("{x} sells it: you're short of {y}", { x: L.name(sell.who), y: list(short, true) }) : L.say(r.save ? "It can wait: {x}, {y}" : "Buy it now: {x}, {y}", { x: L.name(sell.who), y: list(sell.cost) })); }
    else if (r.make) set("now", L.say("{x} can make it: you have the material", { x: L.name(craft ? craft[3] : "McCabe") }));
    else if (r.here || r.where) set("world", r.here ? L.say("In this area") : L.say("In this world: {x}", { x: r.where }));
    else if (r.kind === "skill") { const a = traits && traits["Archetype_" + g.arch]; set("later", a ? L.say("At level {n} of {x}, you're at {m}", { n: g.at, x: L.name(g.arch), m: a[0] }) : r.how); }
    else if (r.kind === "fusion") set("later", deeper(g));
    else if (r.kind === "fragment" && g.col) set("later", L.say("Random: {x} makes a {y} for {n} {z}", { x: L.name("Dwell"), y: L.name(`${g.col} Relic Fragment`), n: 15, z: L.name("Relic Dust") }));
    else if (craft) set("later", L.say("Missing the material: {x}", { x: L.name(craft[1]) }));
    else set("later", r.how || L.say("Missing"));
  }
  const step = (r, kind, text, sub, when, more) => next.push({ id: r.id, kind, text, sub: sub || "", ...(when ? { [when]: true } : {}), ...more }), said = new Set();
  const each = (f, go) => { for (const r of rows) if (!said.has(r.id) && f(r)) { said.add(r.id); go(r); } };
  each((r) => r.here, (r) => step(r, "main", L.say("Get the {x}", { x: r.name }), L.say("It's in this area") + (r.how ? " · " + r.how : ""), "now"));
  for (const r of rows) if (r.kind === "trait" && r.state === "raise" && !r.free && points > 0) { const n = Math.min(points, r.want - r.level); points -= n; said.add(r.id); step(r, "plus", n === 1 ? L.say("Put 1 point in {x}", { x: r.name }) : L.say("Put {n} points in {x}", { n, x: r.name }), L.say("From {a} to {b}, in the traits screen", { a: r.level, b: r.level + n }), "now", { put: n }); }
  each((r) => r.make, (r) => step(r, "main", L.say("Have it made: {x}", { x: r.name }), r.how, "town"));
  each((r) => r.where, (r) => step(r, "main", L.say("Get the {x}", { x: r.name }), L.say("In this world: {x}", { x: r.where }) + (r.how ? " · " + r.how : "")));
  each((r) => r.ready && !r.save, (r) => step(r, "plus", L.say("Upgrade {x} to +{n}", { x: r.name, n: r.level + 1 }), L.say("With {x}, in Ward 13. You have what it takes", { x: L.name(r.who) }), "town"));
  if (on) for (const r of rows) if (r.state !== "missing" && ["long", "melee", "hand", "head", "body", "legs", "hands", "relic", "amulet", "ring"].includes(r.kind) && !r.on) r.wear = true; // also what gets an upgrade first
  each((r) => r.kind === "skill" && r.wear, (r) => step(r, "main", L.say("Use the skill {x}", { x: r.name }), L.say("In the menu, {x}", { x: L.say("Archetype tab") }), "now", { equip: true }));
  each((r) => r.wear, (r) => step(r, "go", L.say("Equip {x}", { x: r.name }), L.say("It's in your bag"), "now", { equip: true }));
  each((r) => r.state === "missing" && r.how && !["skill", "fusion", "legendary"].includes(r.kind), (r) => step(r, "go", L.say("Get the {x}", { x: r.name }), r.how));
  const things = rows.filter((r) => r.kind !== "trait" && !["skill", "legendary", "fusion"].includes(r.kind)), tr = rows.filter((r) => r.kind === "trait" && r.want);
  return {
    read: !!have, adventure: !!live && live.mode === "adventure", rows, next, roll: have ? roll(rows, L) : null, off: build.items.filter((x) => off.has(x.id)).length, unknown: build.unknown || [], points: gear.points ?? null,
    name: build.name || "", title: rows.filter((r) => r.kind === "arch").map((r) => r.name).join(" + "), got: things.filter((r) => r.state === "have" || r.state === "raise").length, of: things.length,
    spent: traits ? tr.reduce((n, r) => n + Math.min(r.level, r.want), 0) : null, toSpend: tr.reduce((n, r) => n + r.want, 0),
    classes: rows.filter((r) => r.state === "missing").map((r) => byId.get(r.id).c).filter(Boolean),
  };
}
/** Which adventure to start for what's still missing. The three worlds, the best first, then the DLCs' own stories (the only ones the game lets
    you pick): { name, key, items: [{ id, cls, name, sure }] }. sure: any story of that world can have it; else only the ones in `only`. From the
    wiki's place for each item (`world`, `story` in gear.json); a roll never promises everything. */
const DLC = { "The Awakened King": "Losomn", "The Forgotten Kingdom": "Yaesha", "The Dark Horizon": "N'Erud" };
function roll(rows, L) {
  const left = rows.filter((r) => r.state === "missing" && r.get !== "now").map((r) => ({ r, g: byId.get(r.id) })).filter((x) => x.g.world);
  const card = (key, items, story) => ({ key, name: L.name(key), story, items: items.map(({ r, g }) => ({ id: r.id, cls: r.cls, name: r.name, sure: story || !g.story, only: g.story && !story ? g.story.map(L.name) : [] })) }), most = (a, b) => b.items.length - a.items.length;
  return [...["Losomn", "Yaesha", "N'Erud"].map((w) => card(w, left.filter((x) => x.g.world.includes(w)), false)).sort(most), ...Object.keys(DLC).map((s) => card(s, left.filter((x) => (x.g.story || []).includes(s)), true)).filter((c) => c.items.length).sort(most)];
}
/** The build's "!" on what the guide shows: finds, rewards, what town makes, and the steps and ways out that lead to an area with something of it.
    Adds to the model: build (true, or the names there) on each, exitsBuild { way out: names }, and build: the few next steps for the panel. */
function mark(model, st, live) {
  if (!st) return model;
  const need = new Map(st.rows.filter((r) => r.state === "missing" && byId.get(r.id).c).map((r) => [byId.get(r.id).c, r])), zones = (live && live.zones) || [];
  const flag = (xs) => (xs || []).map((x) => ((x.cls || []).some((c) => need.has(c)) ? { ...x, build: true } : x));
  const there = (ids) => st.rows.filter((r) => r.zone !== undefined && r.state === "missing" && ids.includes(r.zone)).map((r) => r.name), at = (names) => zones.filter((z) => names.includes(z.NameID)).map((z) => z.ID);
  const here = zones.find((z) => z.ID === (live && live.here)), exitsBuild = {};
  for (const l of (here && here.ZoneLinks) || []) if (/Link$/.test(l.Type) && l.DestinationZone !== here.NameID) { const names = there(at([l.DestinationZone])); if (names.length) exitsBuild[l.NameID] = names; }
  const town = model.status === "town", marked = new Set(model.finds.flatMap((f) => f.cls || [])); // what's in this area shows among the finds, with its mark
  const now = st.next.filter((n) => !n.equip && (n.now && !marked.has(byId.get(n.id).c)) || (town && n.town));
  return {
    ...model, steps: flag(model.steps).map((s) => { const names = s.ends ? there(at(s.ends)) : []; return names.length ? { ...s, build: names } : s; }),
    finds: flag(model.finds), crafts: flag(model.crafts), prize: model.prize && { ...model.prize, get: flag(model.prize.get) }, exitsBuild,
    build: { wear: st.rows.filter((r) => r.wear).map((r) => ({ id: r.id, cls: byId.get(r.id).c || "", name: r.name, skill: r.kind === "skill" })), next: now.slice(0, 6).map(({ id, kind, text, sub }) => ({ id, cls: byId.get(id).c || "", kind, text, sub })), more: Math.max(0, now.length - 6) },
  };
}
/** What you just picked up that the build wants: the item itself, or what one of its items is made from. was, have: what you owned a moment ago
    and own now. Many at once is another character, not a find. */
function picked(was, have, st, crafts, L) {
  if (!was || !have || !st) return []; const fresh = (c) => !!c && !(c in was) && c in have, out = [];
  for (const r of st.rows) { const c = byId.get(r.id).c; if (r.kind !== "arch" && r.kind !== "trait" && fresh(c)) out.push({ id: r.id, cls: c, name: r.name, line: L.say(r.kind === "skill" ? "From your build: choose it in the menu" : r.wear ? "From your build: equip it" : "It's from your build") }); }
  for (const c of crafts || []) if (c.build && fresh(c.mat)) out.push({ id: c.mat, cls: c.mat, name: c.from, line: L.say("{who} makes {x} with it, from your build", { who: L.name(c.who), x: c.name }) });
  return out.length > 4 ? [] : out;
}
/** A saved build, or what the window sends: only what's known, in shape. */
function clean(b) {
  if (!b || !Array.isArray(b.items)) return null;
  const seen = new Set(), items = b.items.filter((x) => x && byId.has(x.id) && !seen.has(x.id) && seen.add(x.id)).slice(0, 200).map((x) => ({ id: x.id, want: Number.isInteger(x.want) && x.want >= 0 && x.want <= 20 ? x.want : 0 }));
  const strings = (xs) => (Array.isArray(xs) ? xs.filter((x) => typeof x === "string").map((x) => x.slice(0, 80)).slice(0, 200) : []);
  return items.length ? { items, off: strings(b.off).filter((x) => seen.has(x)), unknown: strings(b.unknown), ...(typeof b.name === "string" && b.name.trim() ? { name: b.name.trim().slice(0, 120) } : {}) } : null;
}
/** The build changed by hand: "want" sets a goal, "remove" and "back" take an item out and bring the removed ones back, "add" takes a name. */
function change(b, what, id, value, L) {
  b = clean(b) || { items: [], off: [], unknown: [] };
  if (what === "want" && Number.isInteger(value)) for (const x of b.items) if (x.id === id) x.want = Math.max(1, Math.min(byId.get(id).k === "trait" ? 10 : maxOf(byId.get(id)) || 1, value));
  if (what === "remove" && !b.off.includes(id)) b.off.push(id);
  if (what === "back") b.off = [];
  if (what === "forget") b.unknown = [];
  if (what === "add") for (const x of parse(String(id).slice(0, 200), L).items) { b.off = b.off.filter((o) => o !== x.id); const was = b.items.find((y) => y.id === x.id); if (!was) b.items.push(x); else if (x.want) was.want = x.want; }
  b.items.sort((p, q) => ORDER.indexOf(byId.get(p.id).k) - ORDER.indexOf(byId.get(q.id).k));
  return clean(b);
}
/** Every name that can be added, in your language. */
const names = (L) => [...new Set(ALL.map((g) => L.name(g.n)))].sort((a, b) => a.localeCompare(b, L.lang));
module.exports = { parse, status, mark, picked, clean, change, names, cost, rolled, sale, free, easy, ORDER, ALL, MAT };
