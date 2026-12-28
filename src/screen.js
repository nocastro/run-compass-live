"use strict";
/* The game's own screens (the reader's ui lines): which of what they show the guide means. In a talk, the answer to pick; at a trader,
   what to buy, upgrade or have made; the traits to put points in; the prism's choice; what to equip. Pure, like guide.js.
   ui: { s, at: [{ k: item | skill | world | recipe | trait | choice | prism | option | tab, c: class, do, r: [x, y, w, h], in: the list it scrolls in }] }, in the
   screen's pixels. */
const EQUIP = 0, BUY = 1, SELL = 2, UPGRADE = 3; // the game's EInventoryAction: what a click on an item does there
const ANSWER = { buy: "Merchant", upgrade: "Upgrade", make: "Craft" }, TAB = { buy: "BuyTab", upgrade: "UpgradeTab", make: "CraftTab" };

const { spare } = require("./town"), byId = new Map(require("./build").ALL.map((g) => [`${g.k}:${g.n}`, g]));

/** m: the guide's model (after Town.apply). st: the build's. who: the person of Ward 13 you're with, or "".
    → [{ r, in, say, way: "" | "up" | "down", kind: do | yours | can (not the build's: no star) | keep | on | note }], in the order they matter. */
function marks({ ui, m, st, who = "", L }) {
  const at = (ui && ui.at) || []; if (!at.length || !m) return [];
  const rows = (st && st.rows) || [], next = (st && st.next) || [], out = [], jobs = (m.town || []).filter((e) => !who || e.who === who).flatMap((e) => e.items), of = (k) => at.filter((x) => x.k === k);
  const mine = new Map(rows.filter((r) => r.cls).map((r) => [r.cls, r]));
  const put = (x, kind, say = "") => { const i = x.in, mid = x.r[1] + x.r[3] / 2, way = !i || (mid > i[1] && mid < i[1] + i[3]) ? "" : mid <= i[1] ? "up" : "down"; if (!out.some((o) => o.x === x)) out.push({ x, k: x.k, r: x.r, in: i, say, name: (mine.get(x.c) || jobs.find((j) => j.cls === x.c) || {}).name || "", way, kind }); };
  const job = (what, cls) => jobs.find((j) => j.do === what && j.cls === cls), learn = rows.filter((r) => r.kind === "skill" && r.wear);
  const cost = (j) => L.say("From your build") + (j && j.cost ? ": " + j.cost.map((c) => `${c.need.toLocaleString(L.lang === "pt" ? "pt-BR" : "en-US")} ${c.name}`).join(", ") : "");
  for (const x of of("item")) {
    const r = mine.get(x.c);
    if (x.do === BUY) { const j = job("buy", x.c); if (j && j.build) put(x, "do", cost(j)); else if (r && r.state === "missing") put(x, "yours", r.save ? r.line : L.say("From your build, but you can't pay for it yet")); }
    else if (x.do === UPGRADE) { const j = job("upgrade", x.c); if (j) put(x, j.build ? "do" : "can", j.text); }
    else if (x.do === SELL) { if (r) put(x, "keep", L.say("From your build: don't sell it")); }
    else if (x.do === EQUIP && r && r.wear) put(x, "do", L.say("Equip {x}", { x: r.name }));
  }
  for (const x of of("skill")) { const r = mine.get(x.c); if (r) put(x, r.wear ? "do" : r.on ? "on" : "yours", r.wear ? L.say("Use this one") : r.on ? "" : r.line || ""); } // yours, in use, or still locked
  for (const x of of("recipe")) { const j = job("make", x.c) || job("make", x.n); if (j) { put(x, j.build ? "do" : "can", j.text); continue; }
    const r = mine.get(x.c), col = (/^GemContainer_(\w+?)Gems/.exec(x.c) || [])[1], f = col && rows.find((r) => r.kind === "fragment" && r.state === "missing" && (byId.get(r.id) || {}).col === col); // Dwell's: too dear yet; and the kind of fragment one of the build's can come out of
    if (r && r.state === "missing") put(x, "yours", r.save ? r.line : L.say("From your build, but you can't pay for it yet")); else if (f) { put(x, "yours", L.say("By chance, from your build: {x}", { x: f.name })); }
  }
  for (const x of of("trait")) { const n = next.find((n) => n.put && (mine.get(x.c) || {}).id === n.id); if (n) put(x, "do", `+${n.put}`); }
  const choices = of("choice"), take = (m.prism && m.prism.take) || [];
  if (choices.length) { const best = take.map((t) => choices.find((x) => x.c === t.row)).filter(Boolean); best.forEach((x, i) => put(x, i ? "yours" : "do", L.say(i ? "Also good for your build" : "Choose this one")));
    if (!best.length) { const t = spare({ rows: choices.map((x) => x.c), pr: m.prism, st, L }), x = t && (t.row ? choices.find((x) => x.c === t.row) : choices[choices.length >> 1]); if (x) { put(x, t.row ? "do" : "note", t.row ? L.say("Not in your build, but the best of these") : t.why); Object.assign(out.at(-1), { why: t.row ? t.why : "", full: t.full ? L.say("It takes a place your build needs: from level 10 on, the prism can be cleansed") : "" }); } } } // take is in the order that matters
  else if (m.prism) for (const x of of("prism")) put(x, "do", L.say("Click to choose an upgrade"));
  // the adventure's worlds: what of the build each can have, the best first
  const worlds = ((st && st.roll) || []).filter((w) => w.items.length), same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const cards = of("world"), listed = (names) => [...names.slice(0, 6), ...(names.length > 6 ? [L.say("and {n} more", { n: names.length - 6 })] : [])];
  for (const x of cards) {
    const w = worlds.find((w) => same(w.name, x.c) || same(w.key, x.c)), names = w ? w.items.map((i) => i.name) : [];
    if (cards.length === 1) { // the adventure you already have, not a choice of worlds: what's still in it, and what only a new one can bring
      const left = st && st.adventure ? rows.filter((r) => r.get === "world").map((r) => r.name) : [], other = names.filter((n) => !left.includes(n)), best = worlds[0];
      const list = [...(left.length ? [L.say("Still in this world: {x}", { x: left.join(", ") })] : []), ...(other.length ? [L.say("Only if you restart, by chance:"), ...listed(other)] : []), ...(best && best.items.length > names.length ? [L.say("Best to restart in: {x} ({n})", { x: best.name, n: best.items.length })] : [])];
      if (list.length) { put(x, "note"); out.at(-1).list = list; }
    } else if (w) { put(x, w === worlds[0] ? "do" : "yours", w === worlds[0] ? L.say("Best for your build") : ""); out.at(-1).list = [L.say(names.length === 1 ? "1 item of your build can be here" : "{n} items of your build can be here", { n: names.length }), ...listed(names)]; }
  }
  // where to click to get there, when it isn't on the screen yet
  const options = of("option"), wants = [...new Set(jobs.filter((j) => j.build).map((j) => j.do))];
  if (who && options.length) { const x = wants.map((w) => options.find((o) => o.c === ANSWER[w])).find(Boolean) || (wants.length ? options.find((o) => Object.values(ANSWER).includes(o.c)) : null); if (x) { const j = jobs.find((j) => j.build && ANSWER[j.do] === x.c) || jobs.find((j) => j.build); put(x, "do", j ? j.text : ""); } }
  const tab = (n) => at.find((x) => x.k === "tab" && x.c === n), go = (n) => { const x = tab(n); if (x) put(x, "do"); };
  if (!out.some((o) => o.kind === "do" && o.x.k !== "tab")) for (const w of wants) if (tab(TAB[w])) { go(TAB[w]); break; }
  if (next.some((n) => n.put) && !of("trait").length) go("TraitTab");
  if (learn.length && !of("skill").length) go("ArchetypeTab");
  if (m.prism && !of("prism").length && !choices.length) go("FragmentsTab");
  // several out of sight the same way: one sign says it, with how many
  const seen = out.filter((o) => !o.way), far = ["up", "down"].flatMap((w) => { const xs = out.filter((o) => o.way === w && o.kind === "do"); return xs.length ? [{ ...xs[0], n: xs.length }] : []; });
  return [...seen, ...far].map(({ x, ...o }) => o);
}
module.exports = { marks };
