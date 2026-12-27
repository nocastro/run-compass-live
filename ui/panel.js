"use strict";
/* The panel: one thing at a time, written under the game's minimap and notices the way the game writes its objectives: to the right, on
   a shade that fades away. The step now, one line for what comes after, and what this area holds. With the mouse (F6)
   it's also where steps are skipped or picked, and the options. What it says comes from src/guide.js; the settings from src/hud.js. */
const $hud = document.getElementById("hud");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
let model = null, mode = { mouse: false, fight: false, prefs: null, taken: [] }, nowId = "", waiting = "", html = "", options = false;
const sign = Pics.sign, signOf = (s) => sign(s.main ? "main" : /^(town|t:stone)$/.test(s.id) ? "back" : s.build === true ? "build" : s.kind);

/** The mark on what belongs to your build, with what it is when that isn't on the line already. */
const ours = (x, say) => (x && x.build ? `<span class="ours" title="${esc(say("From your build"))}">${icon("build")}${Array.isArray(x.build) ? esc(x.build.join(", ")) : ""}</span>` : "");
const stepRow = (s, pick, title, say) => pick ? `<li><button data-do="pin" data-id="${esc(s.id)}" title="${esc(title)}">${signOf(s)}<span>${esc(s.text)}${s.sub ? `<small>${esc(s.sub)}</small>` : ""}${ours(s, say)}</span></button></li>`
  : `<li>${signOf(s)}<span>${esc(s.text)}${s.sub ? `<small>${esc(s.sub)}</small>` : ""}${ours(s, say)}</span></li>`;

function bossHtml(b, full, say) {
  const list = (h, xs) => (xs.length ? `<h2>${esc(say(h))}</h2><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
  if (!full) { const x = b.tips[0] || b.tip; return x ? `<section class="row boss"><p>${esc(x)}</p></section>` : ""; } // the weak spot is on the card and in the world
  const body = (b.spot ? `<p>${esc(say("Weak spot"))}: ${esc(b.spot)}</p>` : "") + (b.weak.length ? `<p>${esc(say("Weak to"))}: ${esc(b.weak.join(", "))}</p>` : "") + list("How to beat it", b.tips.length ? b.tips : b.tip ? [b.tip] : []) + (b.phases ? `<h2>${esc(say("Phases"))}</h2><p>${esc(b.phases)}</p>` : "") + list("Attacks", b.attacks);
  return body ? `<section class="row boss">${body}</section>` : "";
}
/** What the boss gives. When the way you win decides it, it's a choice, and it has to be seen before the fight. */
function prizeHtml(p, say) {
  if (!p.choice) return `<section class="row prize" data-keep="8"><p>${esc(say("Reward"))}: <b>${esc(p.get.map((g) => g.name).join(", "))}</b>${ours(p.get.find((g) => g.build), say)}</p></section>`;
  return `<section class="row prize"><h2>${esc(p.boss)}: ${esc(say("how you win decides what you get"))}</h2><ul>${p.get.map((g) => `<li>${esc(g.name)}${ours(g, say)}<small>${esc(g.how)}</small></li>`).join("")}</ul></section>`;
}
/** The locked door in front of you: what opens it and where that is. */
function doorHtml(d, say) {
  const keys = d.keys.map((k) => `<p>${esc(say(k.have ? "You have the key" : "It opens with"))}: <b>${esc(k.name)}</b>${k.how && !k.have ? `<small>${esc(k.how)}</small>` : ""}</p>`).join("");
  return `<section class="row door">${sign("lock")}<div><h2>${esc(say("Locked door"))}${d.to ? `: ${esc(d.to)}` : ""}</h2>${keys || `<p>${esc(d.why)}</p>`}</div></section>`;
}
/** What to do with someone in town: each thing with its picture and what it takes. bare: the line above already says what to do with them. */
const doHtml = (xs, bare) => `<ul class="do">${xs.map((x) => `<li>${Pics.html(x.cls, x.id)}<span>${esc(bare ? x.name : x.text)}${x.gist ? `<small>${esc(x.gist)}</small>` : ""}${x.who ? `<small>${esc(x.who)}</small>` : ""}${Pics.price(x.cost)}</span></li>`).join("")}</ul>`;
/** The step with someone in town, as one errand: "Buy from Whispers", and under it what. Different things to do: "Talk to", and each says its own. */
const ERRAND = { buy: "Buy from {x}", upgrade: "Upgrade with {x}", make: "Have it made by {x}" };
function errand(now, L) { const xs = now.do || [], who = /^t:(?!stone)(.+)/.exec(now.id), one = who && xs.length && xs.every((x) => x.do === xs[0].do); return one ? { title: L.say(ERRAND[xs[0].do], { x: (model.people && model.people[who[1]]) || L.name(who[1]) }), bare: true } : { title: now.text, bare: false }; }
/** The prism, right under the game's notice about it: whether your build uses it, and what to take from what it offers. */
function prismHtml(p, say, sayN, full) {
  const what = p.roll ? say("Three choices are waiting") : sayN(p.ready, "{n} level ready", "{n} levels ready"), by = new Map(); for (const t of p.take) by.set(t.why, [...(by.get(t.why) || []), t.name]);
  if (!full && p.uses === true) { // in play it's an errand: what to do, where, and what's worth taking. On the prism's own screen the choice itself is marked
    const best = p.take.slice(0, 2);
    return `<section class="now prism" data-keep="3">${Pics.html(p.cls, p.cls)}<div><h1>${esc(say("Upgrade your prism"))}</h1><p>${esc(say("In the menu, {x}", { x: say("Fragments tab") }))}</p></div>${best.length ? `<ul class="do">${best.length > 1 ? `<li class="lead">${esc(say("Pick one of these"))}</li>` : ""}${best.map((t) => `<li>${Pics.html(t.cls || p.cls, t.id)}<span>${esc(t.name)}</span></li>`).join("")}</ul>` : ""}</section>`;
  }
  const groups = [...by].slice(0, full ? 9 : 2).map(([why, xs]) => `<li><b>${esc(xs.join(", "))}</b>${why ? ` ${esc(why)}` : ""}</li>`).join("");
  return `<section class="row prism" data-keep="3">${full ? Pics.html(p.cls, p.cls) : ""}<div><h2>${esc(full || p.uses !== true ? `${p.name}: ${what}` : p.roll ? `${what}:` : say("For your build, take:"))}</h2>${p.uses === true ? `${full ? `<p>${esc(say("Your build uses it. When it offers one of these, take it:"))}</p>` : ""}<ul class="take">${groups}</ul>` : `<p>${esc(p.uses === false ? say("Your build uses another one: {x}", { x: p.wants }) : say("Menu, {x}: feed it and choose a bonus", { x: say("Fragments tab") }))}</p>`}
    ${full && p.uses !== false && p.feed.length ? `<small>${esc(say("Feeding it {x} first raises the chance (the fragment is used up)", { x: p.feed.join(say(" or ")) }))}</small>` : ""}${full && p.last && p.uses ? `<small>${esc(say("At level 51: {x}", { x: p.last }))}</small>` : ""}</div></section>`;
}
/** In play it ends above the game's own weapons and skills: what matters least goes first (data-keep: the lower, the longer it stays). */
function fit() {
  const p = mode.prefs, room = p.y === null ? screen.height * 0.49 : (screen.availTop || 0) + screen.height - screenY - 8, tall = () => [...$hud.children].reduce((h, c) => Math.max(h, c.offsetTop + c.offsetHeight), 0);
  while (tall() > room) { const out = [...$hud.querySelectorAll(":scope > [data-keep]")].sort((a, b) => b.dataset.keep - a.dataset.keep)[0]; if (!out) break; out.remove(); }
  return tall();
}

function draw() {
  const p = mode.prefs; if (!p || !model || (!mode.mouse && !model.steps[0] && model.status !== "closed")) { $hud.hidden = true; return; } // a loading screen is the game's
  const L = Words.words(model.lang), say = L.say, full = p.panel === "full", mouse = mode.mouse, now = model.steps[0];
  document.documentElement.lang = model.lang;
  document.documentElement.style.setProperty("--base", innerWidth / 25 + "px"); document.documentElement.style.setProperty("--ground", p.ground);
  // the place is written on the minimap right above; with the mouse it's what the panel is dragged by
  let s = mouse ? `<header><b>${esc(model.place || say("Guide"))}</b>${model.world && model.world !== model.place ? `<span>${esc(model.world)}</span>` : ""}</header>` : "";
  if (model.prism && !mouse && !full) s += prismHtml(model.prism, say, L.sayN, false);
  if (mouse && options) { /* only the options: the steps come back when they close */ } else if (now) {
    const job = errand(now, L);
    s += `<section class="now ${now.id !== nowId ? "fresh" : ""}">${signOf(now)}<div><h1>${esc(job.title)}</h1>${now.sub ? `<p>${esc(now.sub)}</p>` : ""}${ours(now, say)}</div>${mouse && now.kind !== "done" ? `<button class="icon" data-do="skip" data-id="${esc(now.id)}" title="${esc(say("Skip this step"))}" aria-label="${esc(say("Skip this step"))}">${icon("skip")}</button>` : ""}${now.do ? doHtml(now.do, job.bare) : ""}</section>`; // what it's about, in the same block
    if (model.steps[1] && !full && !mouse) { const next = model.steps[1], j = errand(next, L); s += `<section class="then" data-keep="5"><p>${esc(say("Then"))}: <b>${esc(j.title)}</b></p>${next.do ? doHtml(next.do.slice(0, 2), j.bare) : next.sub ? `<small>${esc(next.sub)}</small>` : ""}</section>`; }
    if (model.goal) s += `<section class="row goal" data-keep="6" aria-label="${esc(say("The game's objective"))}"><h2>${esc(model.goal.name)}</h2><p>${esc(model.goal.text)}</p></section>`;
    if (model.door) s += doorHtml(model.door, say);
    if (model.boss) s += bossHtml(model.boss, full, say);
    if (model.prize && (!model.build || model.prize.get.some((g) => g.build))) s += prizeHtml(model.prize, say);
    const away = model.status === "game" && now.id !== "town" && model.steps.find((x) => x.id === "town"); // worth a trip back
    if (away) s += `<section class="row back" data-keep="4"><h2>${esc(away.text)}</h2>${full || mouse ? doHtml(away.do) : `<p>${esc(away.sub)}</p>`}${mouse ? `<button data-do="pin" data-id="town">${esc(say("Show me the way"))}</button>` : ""}</section>`;
    if (full || mouse) { const rest = model.steps.slice(1, 8).filter((x) => x.id !== "town"); if (rest.length) s += `<section class="row"><ol>${rest.map((x) => stepRow(x, mouse, say("Do this one now"), say)).join("")}</ol></section>`; }
    if (mouse && model.skipped) s += `<div class="row"><button data-do="restore">${esc(say("Bring back {n} skipped", { n: model.skipped }))}</button></div>`;
    const finds = [...new Map(model.finds.filter((f) => !model.build || f.build || f.kind === "key").map((f) => [f.kind + f.name, f])).values()], // with a build, only what's in it: the rest is in the program's window
      fresh = finds.filter((f) => !f.have).sort((a, b) => !!b.build - !!a.build);
    if ((full || mouse ? finds : fresh).length || model.chests) s += `<section class="row finds" data-keep="${fresh.some((f) => f.build) ? 2 : 7}" aria-label="${esc(say("In this area"))}">${(full || mouse ? finds : fresh.slice(0, 4)).map((f) => `<span class="${f.kind}${f.have ? " have" : ""}${f.build ? " mine" : ""}">${(f.cls || [])[0] && Pics.src(f.cls[0]) ? Pics.html(f.cls[0], f.cls[0]) : f.build ? icon("build") : sign(f.kind)}<span>${esc(f.name)}${f.have ? `<small>${esc(say("You have it"))}</small>` : f.how && (full || mouse || f.build) ? `<small>${esc(f.how)}</small>` : ""}</span></span>`).join("")}${model.chests ? `<span class="chest">${sign("chest")}<span>${esc(L.sayN(model.chests, "{n} chest", "{n} chests"))}</span></span>` : ""}</section>`;
  } else {
    const text = model.status === "closed" ? "Waiting for Remnant 2" : "Loading";
    s += `<section class="now">${sign("explore")}<div><h1>${esc(say(text))}</h1></div></section>`;
  }
  if (model.prism && (full || mouse) && !(mouse && options)) s += prismHtml(model.prism, say, L.sayN, true);
  const make = model.status === "town" && !(mouse && options) ? (model.crafts || []).filter((c) => (!model.build || c.build) && !(now && now.do && now.do.some((x) => c.cls.includes(x.cls)))) : []; // what your materials can become
  if (make.length) s += `<section class="row prize" data-keep="9"><h2>${esc(say("What your materials can become"))}</h2><ul class="do">${(full || mouse ? make : make.slice(0, 3)).map((c) => `<li>${Pics.html(c.cls[0], c.cls[0])}<span>${esc(c.name)}${ours(c, say)}<small>${esc(`${L.name(c.who)} · ${c.from}`)}${c.lack ? ` · ${esc(L.sayN(c.lack, "{n} Lumenite Crystal short", "{n} Lumenite Crystals short"))}` : ""}</small></span></li>`).join("")}</ul>${!full && !mouse && make.length > 3 ? `<small>${esc(say("and {n} more", { n: make.length - 3 }))}</small>` : ""}</section>`;
  const wear = (model.build && model.build.wear) || [], few = full || mouse ? wear : wear.slice(0, 3); // yours, and not on you
  if (wear.length && !(mouse && options)) s += `<section class="row build" data-keep="2"><h2>${icon("build")}${esc(say("Equip, from your build"))}</h2><ul>${few.map((b) => `<li>${b.cls && Pics.src(b.cls) ? Pics.html(b.cls, b.id) : ""}<span>${esc(b.name)}<small>${esc(b.skill ? say("In the menu, {x}", { x: say("Archetype tab") }) : say("It's in your bag"))}</small></span></li>`).join("")}</ul>${wear.length > few.length ? `<small>${esc(say("and {n} more", { n: wear.length - few.length }))}</small>` : ""}</section>`;
  // what to do for your build right here: points to spend, what's in this area, what town can do
  const bn = (model.build && model.build.next) || [], some = full || mouse ? bn : bn.slice(0, model.status === "town" ? 2 : 1);
  if (some.length && !(mouse && options)) s += `<section class="row build" data-keep="5"><h2>${icon("build")}${esc(say("Your build"))}</h2><ul>${some.map((b) => `<li>${b.cls && Pics.src(b.cls) ? Pics.html(b.cls, b.id) : ""}<span>${esc(b.text)}${b.sub ? `<small>${esc(b.sub)}</small>` : ""}</span></li>`).join("")}</ul>${bn.length + model.build.more > some.length ? `<small>${esc(say("and {n} more", { n: bn.length + model.build.more - some.length }))}</small>` : ""}</section>`;
  if (mouse) s += `<div class="row foot"><button data-do="options" aria-expanded="${options}">${sign("options")}<span>${esc(say("Options"))}</span></button><button data-do="game">${sign("leave")}<span>${esc(say("Back to the game"))}</span></button></div>${options ? optionsHtml(p, say, mode.taken, waiting) : `<p class="row hint">${esc(say("Drag the panel to move it"))}</p>`}`;
  else if (!p.met) s += `<p class="row hint"><span><kbd>${esc(keyName(p.keys.panel))}</kbd> ${esc(say("options"))}</span><span><kbd>${esc(keyName(p.keys.map))}</kbd> ${esc(say("map"))}</span><span><kbd>${esc(keyName(p.keys.hide))}</kbd> ${esc(say("hide"))}</span></p>`;
  $hud.className = (mouse ? "mouse" : "") + (mode.fight && p.calm && !mouse ? " quiet" : "");
  $hud.hidden = false;
  if (s === html) return;
  // the button that had the focus keeps it
  const f = document.activeElement, id = f && f.dataset ? ["set", "value", "do", "id", "key"].filter((k) => f.dataset[k] !== undefined).map((k) => `[data-${k}="${CSS.escape(f.dataset[k])}"]`).join("") : "", y = $hud.scrollTop;
  html = s; $hud.innerHTML = s; $hud.scrollTop = y;
  if (id) { const b = $hud.querySelector("button" + id); if (b) b.focus({ preventScroll: true }); }
  if (now) nowId = now.id;
  // as tall as what's in it (the window's own height limits what shows, not this)
  window.hud.size((mouse ? [...$hud.children].reduce((h, c) => Math.max(h, c.offsetTop + c.offsetHeight), 0) : fit()) + 1);
}

$hud.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.do === "game") window.hud.mouse(false);
  else if (d.do === "options") { options = !options; draw(); }
  else if (d.do) window.hud.act(d.do, d.id);
  else if (d.set) window.hud.set(d.set, d.value === undefined ? null : JSON.parse(d.value));
  else if (d.key) { waiting = waiting === d.key ? "" : d.key; window.hud.capture(!!waiting); draw(); }
});
document.addEventListener("keydown", (e) => {
  if (!waiting) { if (e.key === "Escape" && mode.mouse) window.hud.mouse(false); return; }
  e.preventDefault();
  if (e.key === "Escape") { waiting = ""; window.hud.capture(false); return draw(); }
  const k = keyFrom(e); if (!k) return;
  window.hud.set("keys", { name: waiting, key: k }); waiting = "";
});
// pointing at something with a picture: its card, beside the panel (drawn by marks.html, which has the room)
let over = null; const point = (e) => { const x = e.target.closest ? e.target.closest("li, .finds > span, .prism") : null, id = x && (x.querySelector("[data-item]") || {}).dataset, now = id ? id.item : ""; if (now === over) return; over = now; window.hud.tip(now, x ? x.getBoundingClientRect().top : 0); };
$hud.addEventListener("pointerover", point); $hud.addEventListener("focusin", point); document.documentElement.addEventListener("pointerleave", () => { over = ""; window.hud.tip("", 0); });
window.hud.onModel((m) => { model = m; draw(); });
addEventListener("resize", draw); // the words grow with the window (src/hud.js)
window.hud.onMode((x) => { if (!x.mouse) { waiting = ""; options = false; } mode = x; draw(); });
Pics.ready.then(() => { html = ""; draw(); });
