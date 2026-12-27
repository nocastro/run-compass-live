"use strict";
/* What an item is and does, for the card shown when you point at it: the game's own text in your language (gear.json keeps only its
   number in the game's table) with the numbers from remnant2.wiki.gg, what you have of it, and where it comes from. Pure. */
const { ALL } = require("./build"), GEAR = require("./gear.json");
const byClass = new Map(GEAR.filter((g) => g.c).map((g) => [g.c, g])), byId = new Map(ALL.map((g) => [`${g.k}:${g.n}`, g]));
const KIND = { arch: "Archetype", engram: "Engram", long: "Long gun", melee: "Melee weapon", hand: "Hand gun", mod: "Mod", mutator: "Mutator", head: "Head", body: "Body", legs: "Legs", hands: "Hands", relic: "Relic", fragment: "Fragment", legendary: "Prism bonus", fusion: "Prism fusion", prism: "Prism", amulet: "Amulet", ring: "Ring", skill: "Skill", trait: "Trait", concoction: "Concoction", use: "Consumable" };
const STATS = [["damage", "Damage", ""], ["rps", "Rate of Fire", "/s"], ["magazine", "Magazine", ""], ["ammo", "Max Ammo", ""], ["ideal", "Ideal Range", " m"], ["falloff", "Falloff Range", " m"], ["crit", "Critical Chance", "%"], ["weakspot", "Weakspot Damage", "%"], ["stagger", "Stagger Modifier", "%"],
  ["armor", "Armor", ""], ["weight", "Weight", ""], ["bleed_res", "Bleed Resistance", ""], ["fire_res", "Fire Resistance", ""], ["shock_res", "Shock Resistance", ""], ["corrosive_res", "Corrosive Resistance", ""], ["blight_res", "Blight Resistance", ""], ["power", "Mod power", ""], ["charges", "Charges", ""]];

/** The game's text as [[words, strong]]. A sentence whose number isn't known is left out. */
function rich(raw, v, L) {
  if (!raw) return [];
  const num = (x) => { const [a, b] = String(x).replace(/^-/, "\u2212").split("-"), one = (n) => (L.lang === "pt" ? n.replace(".", ",") : n); return b ? `${one(a)} ${L.lang === "pt" ? "a" : "to"} ${one(b)}` : one(a); };
  const filled = raw.replace(/\r/g, "").replace(/\{MaxLevelText\}/g, "").replace(/\{(\w+)\}/g, (all, k) => (v && v[k] !== undefined && v[k] !== "" ? `\u0001${num(v[k])}\u0002` : all));
  const kept = filled.split(/\n+/).map((line) => line.split(/(?<=[.!?](?:<\/>)?)\s+/).filter((s) => !/\{\w+\}/.test(s)).join(" ").trim()).filter(Boolean).join("\n");
  const out = []; let strong = 0;
  for (const part of kept.split(/(<\/>|<[^<>]+>|\u0001|\u0002)/)) {
    if (part === "\u0001" || /^<[^/]/.test(part)) strong++; else if (part === "\u0002" || part === "</>") strong = Math.max(0, strong - 1);
    else if (part) { const last = out[out.length - 1]; if (last && last[1] === strong > 0) last[0] += part; else out.push([part, strong > 0]); }
  }
  return out;
}
const speak = (g, L) => String((L.lang === "pt" ? g.pt : g.en) || "").replace(/\{([^}]+)\}/g, (all, n) => L.name(n)).replace(/\bem Setor 13/g, "no Setor 13");

/** The card of an item, by its class or by "kind:Name"; null when it isn't in the catalogue. row: its line in your build (build.js), if any. */
function card(id, { L, live, row }) {
  const g = byId.get(id) || byClass.get(id); if (!g) return null;
  const have = live && live.have, lv = (live && live.gear && live.gear.lv) || {}, own = g.c && have ? g.c in have : null, base = byClass.get(g.c) || g;
  const c = { id, cls: g.c || "", name: L.name(g.n), kind: L.say(KIND[g.k] || ""), text: rich(L.text(base.e), base.v, L), lines: [], own, build: !!row, level: own && lv[g.c] && !/^(arch|skill|trait)$/.test(g.k) ? lv[g.c] : 0 };
  if (g.k === "fusion") c.text = [[L.say("Joins {a} and {b}. Both have to be at +5 or more on the prism.", { a: L.name(g.of[0]), b: L.name(g.of[1]) }), false], ["\n", false], ...g.of.map((n, i) => [`${L.name(n)} ${g.st[i]}${i ? "" : "\n"}`, true])];
  if (g.k === "arch") c.text = [];
  if (g.k === "trait") c.note = L.say("At level 10");
  if (g.k === "skill") c.note = L.say("{x}, level {n}", { x: L.name(g.arch), n: g.at });
  if (base.s) for (const [k, label, unit] of STATS) if (base.s[k] !== undefined && !(base.s[k] === 0 && /_res$/.test(k)) && !(k === "power" && c.text.some(([t]) => t.includes(String(base.s.power))))) c.lines.push([L.known(label) || L.say(label), Number(base.s[k]).toLocaleString(L.lang === "pt" ? "pt-BR" : "en-US") + unit]);
  if (/^(long|hand|melee|mod)$/.test(g.k)) c.note = L.say("Numbers at +0");
  if (g.k === "fragment") c.note = L.say("At its highest level");
  if (base.e2) c.more = { name: L.say("At level 10"), text: rich(L.text(base.e2), base.v, L) };
  if (base.m) c.more = { name: L.name(base.m.n), text: rich(L.text(base.m.e), base.m.v, L) };
  c.lore = rich(L.text(base.q), null, L).map(([t]) => t).join("").replace(/\n+/g, " ").trim();
  if (!own) c.how = speak(base, L) || speak(g, L);
  if (row && row.state === "missing") { if (row.where) c.where = row.here ? L.say("In this area") : L.say("In this world: {x}", { x: row.where }); if (row.how) c.how = row.how; }
  return c;
}
/** What it does in a few words, for who sees it for the first time: the first sentences of the game's text, or what an armor protects. */
function gist(g, L) {
  if (g.s && g.s.armor) return `${L.known("Armor") || L.say("Armor")} ${Number(g.s.armor).toLocaleString(L.lang === "pt" ? "pt-BR" : "en-US")}`;
  const all = rich(L.text(g.e), g.v, L).map(([t]) => t).join("").split("\n")[0].split(/(?<=[.!?])\s+/); let s = ""; for (const x of all) { if (s && s.length + x.length > 95) break; s += (s ? " " : "") + x; }
  return s.length > 130 ? `${s.slice(0, 126).replace(/\s+\S*$/, "")}...` : s;
}
/** Everything there is, for the Items page: [{ id, cls, k, name, own, where }]. where: the area of this world it's in, when the game rolled it. */
function list({ L, live, spots }) {
  const have = live && live.have, zones = (live && live.zones) || [], at = (c) => { const z = spots && spots.has(c) && zones.find((x) => x.ID === spots.get(c)); return z ? L.name(z.Label) : ""; };
  return ALL.filter((g) => !["fusion", "legendary"].includes(g.k)).map((g) => { const own = !have || !g.c ? null : g.k === "arch" ? null : g.c in have || !!((live.gear || {}).traits || {})[g.c]; return { id: `${g.k}:${g.n}`, cls: g.c || "", k: g.k, name: L.name(g.n), own, where: own ? "" : at(g.c) }; }).sort((a, b) => a.name.localeCompare(b.name, L.lang));
}
module.exports = { gist, card, list, rich, KIND };
