"use strict";
/* What's waiting for you in Ward 13 and on your prism. In a world: that it's worth going back, for what and with whom. In town: a
   step per person, with where they are. Only what you can pay for right now becomes a step. Pure, like guide.js. */
const { cost, sale, free, easy, ALL, MAT } = require("./build"), { gist } = require("./item");
const byClass = new Map(ALL.filter((g) => g.k !== "arch" && g.c).map((g) => [g.c, g])), byId = new Map(ALL.map((g) => [`${g.k}:${g.n}`, g]));
/** Who's who, by the class the game gives them. */
const PEOPLE = { McCabe: ["Ava", "Ava_AfterIntro"], Rigs: ["Rigs"], Wallace: ["Wallace"], Whispers: ["Whispers"], Cass: ["Cass"], Mudtooth: ["MudTooth"], "Dr. Norah": ["DoctorNorah"], Brabus: ["Brabus"], Reggie: ["Reggie"], Dwell: ["Dwell", "Dwell_Ward", "Dwell_Ward13"] };
/** What each is for, under their name: who starts out doesn't know them. */
const ROLE = { McCabe: "Makes weapons and mods", Rigs: "Upgrades weapons", Wallace: "Makes archetypes", Whispers: "Sells armor", Cass: "Sells rings, amulets and materials", Mudtooth: "Sells drinks", Brabus: "Sells weapons", Dwell: "Mutators and fragments" };
const WEAPONS = { long: 1, hand: 1, melee: 1 }, n0 = (s) => Number(String(s).replace(/\D/g, ""));

/** [{ who, items: [{ id, cls, do: upgrade | make | buy, text, cost: [{ name, cls, need, have }], build }] }], yours first. */
function errands({ live, st, L, crafts = [] }) {
  const have = (live && live.have) || null; if (!have) return [];
  const gear = live.gear || {}, purse = { ...have }, own = (c) => purse[c] || 0, by = new Map(), done = new Set();
  const price = (xs) => xs.map(([n, need]) => ({ name: L.name(n), cls: MAT[n], need, have: own(MAT[n]) })), pays = (xs) => xs.every((x) => x.have >= x.need);
  const put = (who, x) => { if (done.has(x.cls) || !pays(x.cost)) return; done.add(x.cls); x.gist = x.do === "upgrade" ? L.say("More damage") : gist(byId.get(x.id), L); if (x.build) for (const c of x.cost) purse[c.cls] -= c.need; /* what's promised to one isn't there for the next */ if (!by.has(who)) by.set(who, []); by.get(who).push(x); };
  const rows = (st && st.rows) || [];
  for (const r of rows) if (r.state === "raise" && r.cost && !r.save) { const g = byId.get(r.id); put(r.who, { id: r.id, cls: g.c, do: "upgrade", name: `${r.name} +${r.level + 1}`, text: L.say("Upgrade {x} to +{n}", { x: r.name, n: r.level + 1 }), cost: price(cost(g, r.level)), build: true }); }
  for (const r of rows) if (r.state === "missing" && !r.save) {
    const g = byId.get(r.id), m = sale(g);
    if (m && PEOPLE[m.who]) put(m.who, { id: r.id, cls: g.c, do: m.who === "Dwell" ? "make" : "buy" /* what Dwell sells is on the tab of what he makes */, name: r.name, text: L.say("Buy {x}", { x: r.name }), cost: price(m.cost), build: true });
  }
  for (const c of crafts) {
    const g = byClass.get(c.cls[0]), m = g && /Costs? ([\d,]+) \{Lumenite Crystal\}(?: and |, )([\d,]+) \{Scrap\}/.exec(g.en || ""), build = !!g && rows.some((r) => r.id === `${g.k}:${g.n}`); if (!g || c.lack || (rows.length && !build)) continue; // with a build, what isn't in it doesn't matter
    put(c.who, { id: `${g.k}:${g.n}`, cls: g.c, do: "make", name: c.name, text: L.say("Have {x} made", { x: c.name }), from: c.from, cost: price(m ? [["Lumenite Crystal", n0(m[1])], ["Scrap", n0(m[2])]] : [["Lumenite Crystal", WEAPONS[g.k] ? 7 : 5]]), build });
  }
  // what you carry, when no build says what to raise
  if (!rows.some((r) => WEAPONS[r.kind] && r.on)) for (const c of gear.on || []) { const g = byClass.get(c), lv = (gear.lv || {})[c] || 0; if (g && WEAPONS[g.k] && lv < (g.sp ? 10 : 20) && easy(cost(g, lv), free(have, rows))) put("Rigs", { id: `${g.k}:${g.n}`, cls: c, do: "upgrade", name: `${L.name(g.n)} +${lv + 1}`, text: L.say("Upgrade {x} to +{n}", { x: L.name(g.n), n: lv + 1 }), cost: price(cost(g, lv)), build: !rows.length }); }
  const out = [...by].map(([who, items]) => ({ who, name: L.name(who), items: items.sort((a, b) => !!b.build - !!a.build) }));
  return out.sort((a, b) => b.items.filter((x) => x.build).length - a.items.filter((x) => x.build).length);
}

const need = (n) => (n > 50 ? 50000 : 5000 + 300 * (n - 1)); // what level n of a prism takes (remnant2.wiki.gg: Prism)
/** Your prism: { name, level, ready: levels it can go up now, roll: three choices are waiting, uses, take: [{ name, cls, why }], last, feed }; null without one. */
function prism({ live, st, L }) {
  const gear = (live && live.gear) || {}, all = gear.prisms || {}, rows = (st && st.rows) || [], mine = rows.find((r) => r.kind === "prism");
  const cls = Object.keys(all).find((c) => mine && mine.cls === c) || Object.keys(all).find((c) => (gear.on || []).includes(c)) || Object.keys(all)[0]; if (!cls) return null;
  const p = all[cls], level = p.seg.reduce((n, s) => n + s[1], 0), at = new Map(p.seg), g = byClass.get(cls); let ready = 0, xp = p.xp; while (level + ready < 51 && xp >= need(level + ready + 1)) { xp -= need(level + ready + 1); ready++; }
  const frag = (n) => ALL.find((x) => x.k === "fragment" && x.n === n), take = [], say = (x, why) => { if (!take.some((t) => t.id === `${x.k}:${x.n}`)) take.push({ id: `${x.k}:${x.n}`, row: x.row, cls: x.c || "", name: L.name(x.n), why }); };
  // one fusion at a time: the pair already begun first. A prism has 5 places, and a fusion gives one back
  const fusions = rows.filter((r) => r.kind === "fusion").map((r) => byId.get(r.id)).filter((f) => (at.get(f.row) || 0) < 10), begun = (f) => f.of.reduce((n, x) => n + (at.get((frag(x) || {}).row) || 0), 0) + (at.has(f.row) ? 20 : 0);
  for (const f of fusions.sort((a, b) => begun(b) - begun(a))) {
    if (at.has(f.row)) { say(f, ""); continue; }
    const parts = f.of.map(frag).filter(Boolean), lv = parts.map((x) => at.get(x.row) || 0);
    if (lv.every((n) => n >= 5)) say(f, L.say("the fusion is ready to appear")); else parts.forEach((x, i) => { if (lv[i] < 5) say(x, L.say("for {x}", { x: L.name(f.n) })); });
  }
  const last = rows.find((r) => r.kind === "legendary"), loose = rows.filter((r) => r.kind === "fragment").map((r) => byId.get(r.id)).filter((x) => (at.get(x.row) || 0) < 10); for (const x of loose) say(x, L.say("also in your build"));
  const feed = take.filter((t) => t.cls && (live.have || {})[t.cls]).slice(0, 2).map((t) => t.name);
  return { cls, name: L.name(g ? g.n : "Prism"), level, ready, roll: !!p.roll, uses: mine ? mine.cls === cls : null, wants: mine && mine.cls !== cls ? mine.name : "", take: take.slice(0, 8), last: last ? last.name : "", feed, on: p.seg.map(([row, n]) => ({ row, name: L.name((ALL.find((x) => x.row === row) || { n: row }).n), n })) };
}

/* When none of the three is in the build one has to be taken all the same, and it stays until the prism is cleansed (from level 10 on). What's
   on the prism already takes no new place of its 5; then what does the same kind of thing as the build's own bonuses, unless a trait of the
   build gives it already. That order is our judgement, from the build; the rules of the prism are the wiki's. */
const SORTS = [["melee", /Melee/], ["skill", /^Skill/], ["mod", /^Mod /], ["body", /Health|Armor|Damage Reduction|Shield|Healing/], ["move", /Stamina|Evade|Movement/], ["status", /Status/], ["gun", /^Ranged|Weakspot|^Weapon|Firearm|Reload|Projectile|Critical Damage|Ammo|Heat/]], sortOf = (n) => (SORTS.find(([, re]) => re.test(n)) || [""])[0];
/** rows: the three on the screen. → { row, why, full } the one to take; row "" when none does anything for the build; full: it takes a place the build needs. null with one of the build's among them. */
function spare({ rows, pr, st, L }) {
  if (!pr || !pr.uses || pr.take.some((t) => rows.includes(t.row))) return null;
  const mine = (st && st.rows) || [], fusions = mine.filter((r) => r.kind === "fusion").map((r) => byId.get(r.id)), parts = [...new Set([...fusions.flatMap((f) => f.of), ...mine.filter((r) => r.kind === "fragment").map((r) => byId.get(r.id).n)])], traits = mine.filter((r) => r.kind === "trait").map((r) => byId.get(r.id).n), on = new Set(pr.on.map((x) => x.row));
  const wanted = new Set([...fusions.map((f) => f.row), ...parts.map((n) => (ALL.find((x) => x.k === "fragment" && x.n === n) || {}).row)]), others = [...on].filter((r) => !wanted.has(r)).length;
  const best = rows.map((row) => { const g = ALL.find((x) => x.row === row), kin = g ? parts.filter((n) => sortOf(n) && sortOf(n) === sortOf(g.n)) : []; return { row, had: on.has(row), kin, n: on.has(row) ? 100 : kin.length && g && traits.includes(g.n) ? 0.5 : kin.length }; }).sort((a, b) => b.n - a.n)[0];
  if (!best || !best.n) return { row: "", why: L.say("None of these helps your build: take any"), full: false };
  return { row: best.row, why: best.had ? L.say("It's on your prism already: no new place taken") : L.say("Goes with {x}, from your build", { x: L.name(best.kin[0]) }), full: !best.had && fusions.length + others >= 5 };
}

/** Puts both in the model (after Build.mark): town: the errands; prism; and the steps they make. */
function apply(m, { live, st, poi, me, L, skipped = [], pinned = "" }) {
  const inTown = m.status === "town"; if (m.status !== "game" && !inTown) return m;
  const list = errands({ live, st, L, crafts: m.crafts }), pr = prism({ live, st, L }), away = (p) => (me ? Math.hypot(p[0] - me[0], p[1] - me[1], p[2] - me[2]) : 0), near = (ps) => ps.sort((a, b) => away(a) - away(b))[0] || null;
  const stones = [...((poi && poi.icons) || []).filter((i) => i.k === "Waypoint"), ...((poi && poi.links) || []).filter((l) => /Waypoint|Checkpoint/.test(l.name))].map((x) => x.p), stone = near(stones);
  const goes = list.filter((e) => e.items.some((x) => x.build)).map((e) => ({ ...e, items: e.items.filter((x) => x.build) })), ids = new Set(list.flatMap((e) => e.items.map((x) => x.id)));
  const out = { ...m, town: list, prism: pr && (pr.ready || pr.roll) ? pr : null, build: m.build && { ...m.build, next: m.build.next.filter((n) => !ids.has(n.id)) } };
  if (inTown) {
    const steps = goes.map((e) => { const p = ((poi && poi.people) || []).filter((x) => PEOPLE[e.who].includes(x.c)).map((x) => x.p); return { id: "t:" + e.who, kind: "talk", text: L.say("Talk to {x}", { x: L.name(e.who) }), sub: p.length || !poi ? (ROLE[e.who] ? L.say(ROLE[e.who]) : "") : L.say("no arrow: the way there isn't known yet"), do: e.items, who: e.who, at: near(p) }; });
    steps.push({ id: "t:stone", kind: "story", text: L.say("Go through the World Stone"), sub: st && st.roll && st.roll[0].items.length ? L.say("In adventure mode, {x} can have {n} of what your build lacks", { x: st.roll[0].name, n: st.roll[0].items.length }) : L.say(goes.length ? "When you're done here" : "Nothing left to do here for now"), at: stone });
    const left = steps.filter((s) => s.id === "t:stone" || !skipped.includes(s.id)), i = left.findIndex((s) => s.id === pinned); if (i > 0) left.unshift(...left.splice(i, 1));
    return { ...out, steps: left.map(({ at, who, ...s }) => s), skipped: steps.length - left.length, nav: { id: left[0].id, at: left[0].at, text: left[0].text } };
  }
  if (goes.length && !skipped.includes("town")) {
    const step = { id: "town", kind: "back", text: L.say("Go back to Ward 13"), sub: goes.map((e) => `${L.name(e.who)}: ${e.items.length > 1 ? L.say("{n} things", { n: e.items.length }) : e.items[0].text}`).join(" · "), do: goes.flatMap((e) => e.items.map((x) => ({ ...x, who: L.name(e.who) }))) };
    if (pinned === "town") { out.steps = [step, ...out.steps]; out.nav = { id: "town", at: stone, text: step.text }; if (!stone) step.sub = [step.sub, L.say("no arrow: the way there isn't known yet")].join(" · "); } else out.steps = [...out.steps, step];
  } else if (goes.length) out.skipped = (out.skipped || 0) + 1;
  return out;
}
/** Who you're talking to: the nearest of the people of Ward 13, within 5 m. */
function beside(poi, me) {
  const near = me ? ((poi && poi.people) || []).map((x) => [Math.hypot(...x.p.map((v, i) => v - me[i])), x.c]).filter((x) => x[0] < 500).sort((a, b) => a[0] - b[0])[0] : null;
  return (near && Object.keys(PEOPLE).find((n) => PEOPLE[n].includes(near[1]))) || "";
}
module.exports = { spare, errands, prism, apply, beside, need, PEOPLE };
