"use strict";
/* The program's own window. Guide: where you are and what comes next. Build: what you pasted next to what your character has
   (src/build.js). Items: everything there is. Ward 13: who has something for you. Options: the same as in the panel.
   Whatever has a picture has a card (src/item.js): pointing shows it on the right, a click keeps it there. */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const $ = (id) => document.getElementById(id), $build = $("build"), $detail = $("detail");
let lang = navigator.language.startsWith("pt") ? "pt" : "en", home = null, data = null, pasting = false, opening = false, failed = "", all = false, show = "", waiting = "";
const say = (en, vars) => Words.words(lang).say(en, vars), sayN = (...a) => Words.words(lang).sayN(...a);
/** Written again only when it changed; what's being typed, the focus and the scroll stay. */
const was = new Map();
function put(el, s) {
  if (was.get(el) === s) return; was.set(el, s);
  const f = document.activeElement, keep = f && el.contains(f) ? (f.id ? "#" + f.id : ["do", "item", "set", "key", "kind"].filter((k) => f.dataset[k]).map((k) => `[data-${k}="${CSS.escape(f.dataset[k])}"]`).join("") + (f.dataset.id ? `[data-id="${CSS.escape(f.dataset.id)}"]` : "") + (f.dataset.value ? `[data-value="${CSS.escape(f.dataset.value)}"]` : "") + (f.dataset.by ? `[data-by="${CSS.escape(f.dataset.by)}"]` : "")) : "";
  const typed = [...el.querySelectorAll("textarea,input")].map((x) => [x.id, x.value, x.selectionStart, x.selectionEnd]), y = el.scrollTop; el.innerHTML = s; el.scrollTop = y;
  for (const [id, v, a, b] of typed) if ($(id)) { $(id).value = v; if (a !== null) $(id).setSelectionRange(a, b); }
  const to = keep && el.querySelector(keep); if (to) to.focus({ preventScroll: true });
}

// ---- the pages
const PAGES = [["guide", "Guide", "explore"], ["build", "Build", "build"], ["items", "Items", "items"], ["ward", "Ward 13", "ward"], ["options", "Options", "options"]];
let page = "guide";
function open(to) {
  page = to; for (const [t] of PAGES) { const on = t === to, b = $("tab-" + t); if (b) { b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; } $(t).hidden = !on; }
  document.body.classList.toggle("bare", to === "options"); kept = over = ""; try { localStorage.tab = to; } catch { /* not important */ }
  if (to === "items") loadItems(); showDetail();
}
const tabs = document.querySelector("nav");
tabs.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) open(b.id.slice(4)); });
tabs.addEventListener("keydown", (e) => { const d = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = (PAGES.findIndex(([t]) => t === page) + d + PAGES.length) % PAGES.length; open(PAGES[i][0]); $("tab-" + PAGES[i][0]).focus(); });
function drawTabs() {
  document.documentElement.lang = lang; const st = data && data.status, m = home && home.model, n = { build: st && st.read && st.of ? `${st.got}/${st.of}` : "", ward: m && m.town && m.town.length ? m.town.reduce((k, x) => k + x.items.length, 0) : "" };
  put(tabs, PAGES.map(([t, name, ico]) => `<button role="tab" id="tab-${t}" aria-controls="${t}" aria-selected="${t === page}" tabindex="${t === page ? 0 : -1}">${icon(ico)}<span>${esc(say(name))}</span>${n[t] ? `<small>${n[t]}</small>` : ""}</button>`).join(""));
}

// ---- pieces
const tile = (cls, id, name, { state = "", tag = "", sub = "", mine = false } = {}) => `<button class="tile ${state}${mine ? " mine" : ""}" data-item="${esc(id)}">${Pics.html(cls)}<span class="nm">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ""}</span>${tag ? `<em>${esc(tag)}</em>` : ""}</button>`;
const jobs = (xs, who) => `<ul class="jobs">${xs.map((x) => `<li><button class="job" data-item="${esc(x.id)}">${Pics.html(x.cls)}<span>${esc(x.text)}${x.build ? ` <i class="violet">${esc(say("From your build"))}</i>` : ""}${who && x.who ? `<small>${esc(x.who)}</small>` : ""}${x.gist ? `<small>${esc(x.gist)}</small>` : ""}${x.from ? `<small>${esc(x.from)}</small>` : ""}</span>${Pics.price(x.cost)}</button></li>`).join("")}</ul>`;
const bar = (n, of) => `<progress value="${n}" max="${of || 1}"></progress>`;

// ---- Guide
const ART = { Losomn: 1, Yaesha: 2, "N'Erud": 3 };
function drawGuide() {
  if (!home) return; const m = home.model || {}, k = home.prefs ? home.prefs.keys : {}, on = m.status === "game" || m.status === "town";
  const [title, text] = { waiting: [say("Waiting for Remnant 2"), say("Open the game and this follows you by itself.")], open: [say("The game is open, waiting for a world"), ""], following: [m.place || home.place || say("Ward 13"), home.world !== home.place ? home.world : ""], failed: [say("The reader couldn't find the game's data. See {x}", { x: "RunCompassReader.log" }), home.log] }[home.state];
  let s = `<header class="hero a${ART[home.world] || 4}"><p>${esc(text)}</p><h1>${esc(title)}</h1>`;
  const now = on && m.steps && m.steps[0];
  if (now) s += `<div class="cur">${icon(now.kind)}<div><h2>${esc(now.text)}</h2>${now.sub ? `<p>${esc(now.sub)}</p>` : ""}</div>${m.steps.length > 1 ? `<button data-do="skip" data-id="${esc(now.id)}">${esc(say("Skip this step"))}</button>` : ""}</div>`;
  s += `</header>`;
  if (!home.data) s += `<p class="bad">${esc(say("Map data missing: run install.bat"))}</p>`;
  if (now && now.do) s += `<section>${jobs(now.do, true)}</section>`;
  if (on && m.goal && m.goal.text) s += `<section><h2>${esc(say("The game's objective"))}</h2><p class="big">${esc(m.goal.text)}</p></section>`;
  if (on && m.boss && (m.boss.spot || m.boss.weak.length || m.boss.tips.length || m.boss.tip)) { const b = m.boss, tips = b.tips.length ? b.tips : b.tip ? [b.tip] : []; s += `<section class="boss"><h2>${esc(b.name || say("How to beat it"))}</h2>${b.spot ? `<p>${esc(say("Weak spot"))}: ${esc(b.spot)}</p>` : ""}${b.weak.length ? `<p>${esc(say("Weak to"))}: ${esc(b.weak.join(", "))}</p>` : ""}${tips.length ? `<ul>${tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}</section>`; }
  if (on && m.steps && (m.steps.length > 1 || m.skipped)) s += `<section><h2>${esc(say("Then"))}</h2><ol class="steps">${m.steps.slice(1, 9).map((x) => `<li><button data-do="pin" data-id="${esc(x.id)}" title="${esc(say("Do this one now"))}">${icon(x.build ? "build" : x.kind)}<span>${esc(x.text)}${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span></button></li>`).join("")}</ol>${m.skipped ? `<button data-do="restore">${esc(say("Bring back {n} skipped", { n: m.skipped }))}</button>` : ""}</section>`;
  if (on && m.finds && m.finds.length) s += `<section><h2>${esc(say("In this area"))}</h2><div class="tiles">${m.finds.map((f) => ((f.cls || [])[0] ? tile(f.cls[0], f.cls[0], f.name, { sub: f.have ? say("You have it") : f.how, mine: !!f.build, state: f.have ? "have" : "" }) : `<div class="tile flat"><span class="pic">${icon(f.kind)}</span><span class="nm">${esc(f.name)}${f.how ? `<small>${esc(f.how)}</small>` : ""}</span></div>`)).join("")}</div></section>`;
  if (on && m.prize) s += `<section><h2>${esc(m.prize.boss || "")}: ${esc(say(m.prize.choice ? "how you win decides what you get" : "Reward"))}</h2><div class="tiles">${m.prize.get.map((g) => ((g.cls || [])[0] ? tile(g.cls[0], g.cls[0], g.name, { sub: g.how, mine: !!g.build }) : `<div class="tile flat"><span class="nm">${esc(g.name)}<small>${esc(g.how || "")}</small></span></div>`)).join("")}</div></section>`;
  if (m.prism) s += prismHtml(m.prism);
  const key = (n, what) => `<li><kbd>${esc(keyName(k[n]))}</kbd> ${esc(say(what))}</li>`;
  s += `<section class="keys"><ul>${key("window", "this window, over the game")}${key("panel", "use the panel with the mouse, options")}${key("map", "the map: around you, whole area, off")}${key("hide", "show or hide everything")}</ul><p>${esc(say("The game has to be in borderless window mode."))} ${esc(say("Closing this window doesn't turn the guide off: it stays by the clock."))}</p></section>`;
  put($("guide"), s);
}
function prismHtml(p) {
  return `<section class="prismbox"><h2>${esc(p.name)}: ${esc(p.roll ? say("Three choices are waiting") : sayN(p.ready, "{n} level ready", "{n} levels ready"))}</h2>
    <p>${esc(p.uses === true ? say("Your build uses it. When it offers one of these, take it:") : p.uses === false ? say("Your build uses another one: {x}", { x: p.wants }) : say("Menu, {x}: feed it and choose a bonus", { x: say("Fragments tab") }))}</p>
    ${p.uses !== false && p.take.length ? `<div class="tiles">${p.take.map((t) => tile(t.cls || p.cls, t.id, t.name, { sub: t.why })).join("")}</div>` : ""}${p.uses !== false && p.feed.length ? `<p>${esc(say("Feeding it {x} first raises the chance (the fragment is used up)", { x: p.feed.join(say(" or ")) }))}</p>` : ""}${p.last && p.uses ? `<p>${esc(say("At level 51: {x}", { x: p.last }))}</p>` : ""}</section>`;
}

// ---- Build
const GROUPS = [["Archetypes", ["arch", "skill"]], ["Weapons", ["long", "melee", "hand", "mod", "mutator"]], ["Armor", ["head", "body", "legs", "hands"]], ["Amulet and rings", ["amulet", "ring"]], ["Relic", ["relic", "fragment"]], ["Prism", ["prism", "fusion", "legendary"]], ["Traits", ["trait"]], ["Consumables", ["concoction", "use"]]];
const KIND = { long: "Long gun", melee: "Melee weapon", hand: "Hand gun", mod: "Mod", mutator: "Mutator", head: "Head", body: "Body", legs: "Legs", hands: "Hands", relic: "Relic", fragment: "Fragment", legendary: "Prism bonus", fusion: "Prism fusion", prism: "Prism", amulet: "Amulet", ring: "Ring", skill: "Skill", concoction: "Concoction", use: "Consumable", trait: "Trait", arch: "Archetype", engram: "Engram" };
const STATE = { have: "You have it", raise: "To level up", missing: "Missing", unknown: "Not read yet" };
const goalOf = (r) => (r.kind === "trait" ? (r.level === null ? `${r.want || ""}` : r.want ? `${r.level}/${r.want}` : `${r.level}`) : r.kind === "arch" ? (r.level === null ? "" : `${r.level}`) : r.level !== null ? (r.level >= r.want ? `+${r.level}` : `+${r.level} → +${r.want}`) : "");
function pasteHtml(st) {
  const why = failed === "refused" ? say("The site didn't let the program read the page. Open it in your browser, press Ctrl+A and Ctrl+C, and paste it here.") : failed === "offline" ? say("The page didn't open. Check the link and your connection.") : failed === "page" ? say("No build was found on that page. Open it in your browser, press Ctrl+A and Ctrl+C, and paste it here.") : failed ? say("No item of the game was found in that text.") : "";
  return `<section class="paste"><h1>${esc(say("Paste your build"))}</h1>
    <p>${esc(say("The link is enough. A list from a chat or one you type works too, in English or Portuguese."))}</p>
    <textarea id="text" spellcheck="false" aria-label="${esc(say("Paste your build"))}" ${why ? 'aria-invalid="true" aria-describedby="why"' : ""} placeholder="https://www.remnant2toolkit.com/builder/..." ${opening ? "readonly" : ""}></textarea>
    ${why ? `<p class="bad" id="why" role="alert">${esc(why)}</p>` : ""}${opening ? `<p class="opening" role="status">${esc(say("Opening the page and reading the build..."))}</p>` : ""}
    <div class="acts"><button class="main" data-do="read" ${opening ? "disabled" : ""}>${esc(say("Read the build"))}</button>${st || opening ? `<button data-do="cancel">${esc(say("Cancel"))}</button>` : ""}</div></section>`;
}
function drawBuild() {
  const st = data && data.status; let s;
  if (!st || pasting) return put($build, pasteHtml(st));
  const part = (n, of, text) => `<div class="part" role="group" aria-label="${esc(text)}"><span><b>${n}</b>/${of} ${esc(text)}</span>${bar(n, of)}</div>`;
  s = `<header class="hero a5"><p>${esc(st.name && st.title ? st.title : say("Your build"))}</p><h1>${esc(st.name || st.title || say("Your build"))}</h1>
    ${st.read ? `<div class="parts">${part(st.got, st.of, say("items"))}${st.toSpend && st.spent !== null ? part(st.spent, st.toSpend, say("trait points")) : ""}</div>` : ""}
    <form class="swap" id="swap"><label for="link">${esc(say("Change build"))}</label><div><input id="link" type="text" autocomplete="off" spellcheck="false" placeholder="${esc(say("Paste another build's link here"))}" /><button class="main">${esc(say("Change"))}</button><button type="button" data-do="paste">${esc(say("Paste a list"))}</button></div></form></header>`;
  s += st.read ? `${st.points ? `<p class="points">${esc(sayN(st.points, "{n} trait point to spend", "{n} trait points to spend"))}</p>` : ""}${data.live ? "" : `<p class="note">${esc(say("As it was when you last played. It updates by itself with the game open."))}</p>`}` : `<p class="note">${esc(say("Open the game with your character to see what you have."))}</p>`;
  const LISTS = [["", "All"], ["now", "You can get it now"], ["world", "In this world"], ["later", "Still locked"], ["have", "You have it"]], count = (v) => st.rows.filter((r) => !v || r.get === v).length;
  if (st.read) s += `<div class="seg states" role="radiogroup" aria-label="${esc(say("Show"))}">${LISTS.map(([v, t]) => `<button role="radio" class="g-${v || "all"}" aria-checked="${show === v}" data-do="show" data-id="${v || "all"}">${esc(say(t))} <b>${count(v)}</b></button>`).join("")}</div>`;
  if (st.read && show && !count(show)) s += `<p class="note">${esc(say("Nothing here right now."))}</p>`;
  if (st.next.length && !show) { const rank = (n) => { const g = (st.rows.find((x) => x.id === n.id) || {}).get; return n.now ? 0 : g === "now" ? 1 : g === "world" ? 2 : 3; }, sorted = [...st.next].sort((a, b) => rank(a) - rank(b)), xs = all ? sorted : sorted.slice(0, 5); s += `<section class="next"><h2>${esc(say("What to do first"))}</h2><ol class="jobs">${xs.map((n) => { const r = st.rows.find((x) => x.id === n.id) || {}; return `<li><button class="job" data-item="${esc(n.id)}">${Pics.html(r.cls || "")}<span>${esc(n.text)}${r.get === "now" || n.sub ? `<small${r.get === "now" ? ' class="gold"' : ""}>${esc(r.get === "now" ? r.line : n.sub)}</small>` : ""}</span></button></li>`; }).join("")}</ol>${st.next.length > 5 ? `<button data-do="all" aria-expanded="${all}">${esc(all ? say("Show less") : say("Show all {n}", { n: st.next.length }))}</button>` : ""}</section>`; }
  else if (st.read && !st.next.length) s += `<p class="done">${icon("check")}${esc(say("Your build is complete"))}</p>`;
  const rolls = (st.roll || []).filter((w) => w.items.length);
  if (rolls.length && (!show || show === "later")) s += `<section class="rolls"><h2>${esc(say("Which adventure to start"))}</h2><p class="dim">${esc(say("What your build still lacks, by the world it can appear in. Each adventure rolls different places, so not everything comes at once."))}</p>${rolls.map((w, i) => `<div class="roll a${ART[{ "The Awakened King": "Losomn", "The Forgotten Kingdom": "Yaesha", "The Dark Horizon": "N'Erud" }[w.key] || w.key] || 4}${i ? "" : " best"}"><h3>${esc(w.name)} <small>${esc(i ? sayN(w.items.length, "{n} item", "{n} items") : `${say("Best for your build")} · ${sayN(w.items.length, "{n} item", "{n} items")}`)}</small></h3><div class="tiles">${w.items.map((x) => tile(x.cls, x.id, x.name, { sub: x.only.length ? say("Only in the story {x}", { x: x.only.join(say(" or ")) }) : "" })).join("")}</div></div>`).join("")}</section>`;
  for (const [name, kinds] of GROUPS) { const rows = st.rows.filter((r) => kinds.includes(r.kind) && (!st.read || !show || r.get === show)); if (rows.length) s += `<section class="group"><h2>${esc(say(name))}</h2><ul class="tiles${name === "Traits" ? " cards" : ""}">${rows.map((r) => `<li>${tile(r.cls || "", r.id, r.name, { state: `${r.state} g-${r.get || ""}`, tag: goalOf(r), sub: r.line || (KIND[r.kind] ? say(KIND[r.kind]) : "") })}</li>`).join("")}</ul></section>`; }
  const prism = home && home.model && home.model.prism; if (prism && !show) s += prismHtml(prism);
  if (st.unknown.length) s += `<section><h2>${esc(say("Not recognized"))}</h2><p>${esc(st.unknown.join(", "))}</p><button data-do="forget">${esc(say("Dismiss"))}</button></section>`;
  s += `<form class="add" id="add"><label for="name">${esc(say("Add an item, trait or archetype"))}</label><div><input id="name" list="names" autocomplete="off" /><button>${esc(say("Add"))}</button></div></form>`;
  if (st.off) s += `<button class="backb" data-do="back">${esc(say("Bring back {n} taken out", { n: st.off }))}</button>`;
  put($build, s);
}
/** Under the card of something in your build: its goal, and taking it out. */
function editHtml(r) {
  const step = r.kind === "trait" || (r.level !== null && r.kind !== "arch" && r.kind !== "fusion" && r.want), top = r.kind === "trait" ? 10 : r.top || 20;
  const b = (by, name, ico) => `<button class="icon" data-do="want" data-id="${esc(r.id)}" data-by="${by}" data-v="${(r.want || 0) + by}" ${by < 0 ? (r.want > 1 ? "" : "disabled") : (r.want || 0) < top ? "" : "disabled"} aria-label="${esc(say(name))}" title="${esc(say(name))}">${icon(ico)}</button>`;
  return `<div class="mineedit"><p>${esc(r.line || say(STATE[r.state]))}${goalOf(r) ? `: <b>${esc(goalOf(r))}</b>` : ""}</p>${r.cost ? `<p>${esc(say("{x}, Ward 13, for +{n}", { x: r.who, n: r.level + 1 }))}: ${r.cost.map((c) => `<span class="${c.have >= c.need ? "" : "short"}">${esc(c.name)} ${c.have < c.need ? `${c.have}/` : ""}${c.need}</span>`).join(", ")}</p>` : ""}
    <div>${step ? `${b(-1, "Lower goal", "minus")}<span>${esc(say("Goal: {n}", { n: r.want || 0 }))}</span>${b(1, "Raise goal", "plus")}` : ""}<button data-do="remove" data-id="${esc(r.id)}">${esc(say("Take out"))}</button></div></div>`;
}

// ---- Items: everything there is, with a search
const CATS = [["all", "Everything"], ["long", "Long gun"], ["hand", "Hand gun"], ["melee", "Melee weapon"], ["mod", "Mod"], ["mutator", "Mutator"], ["amulet", "Amulet"], ["ring", "Ring"], ["armor", "Armor"], ["relic", "Relic"], ["fragment", "Fragment"], ["prism", "Prism"], ["trait", "Trait"], ["arch", "Archetype"], ["skill", "Skill"], ["drink", "Consumables"]];
const catOf = (k) => (/^(head|body|legs|hands)$/.test(k) ? "armor" : /^(use|concoction)$/.test(k) ? "drink" : k);
let items = [], cat = "all", own = "", find = "", itemsAt = 0;
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
async function loadItems() { itemsAt = Date.now(); items = await window.hud.items(); drawItems(); }
function drawItems() {
  const q = plain(find.trim()), fits = items.filter((x) => (!q || plain(x.name).includes(q) || x.id.toLowerCase().includes(q)) && (!own || (own === "have" ? x.own === true : own === "missing" ? x.own === false : !!x.where))), shown = fits.filter((x) => cat === "all" || catOf(x.k) === cat);
  const some = shown.slice(0, 240);
  put($("items"), `<div class="look"><label class="search">${icon("search")}<input id="find" type="search" autocomplete="off" spellcheck="false" aria-label="${esc(say("Search the items"))}" placeholder="${esc(say("Search the items"))}" /></label>
    <div class="seg" role="radiogroup" aria-label="${esc(say("Show"))}">${[["", "All"], ["missing", "Missing"], ["have", "You have it"], ["here", "In this world"]].map(([v, t]) => `<button role="radio" aria-checked="${own === v}" data-do="own" data-id="${v || "all"}">${esc(say(t))}</button>`).join("")}</div></div>
    <div class="browse"><ul class="cats">${CATS.map(([k, t]) => { const n = k === "all" ? fits.length : fits.filter((x) => catOf(x.k) === k).length; return `<li><button data-kind="${k}" aria-pressed="${cat === k}"><span>${esc(say(t))}</span><small>${n}</small></button></li>`; }).join("")}</ul>
    <div>${some.length ? `<div class="tiles">${some.map((x) => tile(x.cls, x.id, x.name, { state: x.own === false ? "missing" : x.own ? "have" : "", sub: x.where ? say("In this world: {x}", { x: x.where }) : say(KIND[x.k] || "") })).join("")}</div>${shown.length > some.length ? `<p class="note">${esc(say("and {n} more", { n: shown.length - some.length }))}. ${esc(say("Search to narrow it down."))}</p>` : ""}` : `<p class="note">${esc(say(items.length ? "Nothing found with that." : "The list comes with the first reading."))}</p>`}</div></div>`);
}
$("items").addEventListener("input", (e) => { if (e.target.id === "find") { find = e.target.value; drawItems(); } });

// ---- Ward 13
function drawWard() {
  const m = (home && home.model) || {}, town = m.town || [];
  put($("ward"), `<header class="hero a6"><p>${esc(say(m.status === "town" ? "You're there" : "What to do when you go back"))}</p><h1>${esc(say("Ward 13"))}</h1></header>
    ${town.length ? town.map((e) => `<section><h2>${esc(e.name)}</h2>${jobs(e.items)}</section>`).join("") : `<p class="note">${esc(say(m.status === "game" || m.status === "town" ? "Nothing you can pay for there right now." : "Open the game with your character to see what you have."))}</p>`}${m.prism ? prismHtml(m.prism) : ""}`);
}

// ---- Options
function drawOptions() { if (home && home.prefs) put($("options"), `<h1>${esc(say("Options"))}</h1>${optionsHtml(home.prefs, say, home.taken || [], waiting)}`); }
$("options").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.set) window.hud.homeSet(d.set, d.value === undefined ? true : JSON.parse(d.value)); else if (d.key) { waiting = waiting === d.key ? "" : d.key; drawOptions(); }
});
document.addEventListener("keydown", (e) => {
  if (!waiting) { if (home && home.over && home.prefs && keyFrom(e) === home.prefs.keys.window) return window.hud.homeDo("close"); if (e.key === "Escape" && !kept && home && home.over && !e.target.value) return window.hud.homeDo("close"); if (e.key === "Escape" && kept) { kept = over = ""; showDetail(); } return; }
  e.preventDefault(); if (e.key === "Escape") { waiting = ""; return drawOptions(); } const k = keyFrom(e); if (k) { window.hud.homeSet("keys", { name: waiting, key: k }); waiting = ""; drawOptions(); }
});

// ---- on the right: the item pointed at, or the one clicked, or the page's first
let kept = "", over = "", asked = 0, timer = 0;
async function showDetail() {
  const first = $(page).querySelector("[data-item]"), id = over || kept || (first && first.dataset.item) || "", mine = ++asked;
  const c = id && page !== "options" ? await window.hud.item(id) : null; if (mine !== asked) return;
  for (const b of document.querySelectorAll("[data-item][aria-pressed]")) b.removeAttribute("aria-pressed"); if (kept) for (const b of $(page).querySelectorAll(`[data-item="${CSS.escape(kept)}"]`)) b.setAttribute("aria-pressed", true);
  const r = data && data.status && data.status.rows.find((x) => x.id === id || (x.cls && x.cls === id));
  document.body.classList.toggle("showing", !!(over || kept)); put($detail, c ? Pics.card(c, say) + (r ? editHtml(r) : "") : "");
}
const point = (e) => { const b = e.target.closest && e.target.closest("main [data-item]"), id = b ? b.dataset.item : ""; if (id === over || (!b && e.target.closest && e.target.closest("aside"))) return; clearTimeout(timer); timer = setTimeout(() => { over = id; showDetail(); }, 70); };
document.addEventListener("pointerover", point); document.addEventListener("focusin", point);

const read = (text) => { failed = ""; if (text.trim()) window.hud.build("read", text.slice(0, 400000)); else { failed = "empty"; drawBuild(); } };
document.addEventListener("click", (e) => {
  const it = e.target.closest("main [data-item]"); if (it) { kept = kept === it.dataset.item ? "" : it.dataset.item; showDetail(); return; }
  const k = e.target.closest("[data-kind]"); if (k) { cat = k.dataset.kind; drawItems(); $("items").scrollTop = 0; return showDetail(); }
  const b = e.target.closest("button[data-do]"); if (!b) return; const d = b.dataset;
  if (d.do === "read") read($("text").value);
  else if (d.do === "own") { own = d.id === "all" ? "" : d.id; drawItems(); }
  else if (d.do === "paste") { pasting = true; failed = ""; drawBuild(); $build.scrollTop = 0; $("text").focus(); }
  else if (d.do === "cancel") { if (opening) window.hud.build("stop"); pasting = opening = false; failed = ""; drawBuild(); }
  else if (d.do === "show") { show = d.id === "all" ? "" : d.id; drawBuild(); showDetail(); }
  else if (d.do === "all") { all = !all; drawBuild(); }
  else if (["skip", "pin", "restore"].includes(d.do)) window.hud.homeDo(d.do, d.id);
  else if (d.do === "want") window.hud.build("want", d.id, Number(d.v));
  else { if (d.do === "remove") kept = over = ""; window.hud.build(d.do, d.id); }
});
$build.addEventListener("submit", (e) => { e.preventDefault(); if (e.target.id === "swap") { const v = $("link").value; if (!v.trim()) return $("link").focus(); $("link").value = ""; return read(v); } const i = $("name"); if (i.value.trim()) window.hud.build("add", i.value); i.value = ""; });
/** Pasted: read at once. Sites often show an item as a picture: its name is in the picture's text. */
$build.addEventListener("paste", (e) => {
  if (e.target.id === "link") { const v = e.clipboardData.getData("text/plain"); if (/^\s*https?:\/\/\S+\s*$/.test(v) || /\n/.test(v)) { e.preventDefault(); $("link").value = ""; read(v); } return; }
  if (e.target.id !== "text") return; const plain = e.clipboardData.getData("text/plain"), html = e.clipboardData.getData("text/html"); if (!plain && !html) return;
  const alts = html ? [...new DOMParser().parseFromString(html, "text/html").querySelectorAll("img[alt], [aria-label], [title]")].map((x) => x.getAttribute("alt") || x.getAttribute("aria-label") || x.getAttribute("title")) : [];
  if (plain.length < 40 && !alts.length && !/[\n,;]/.test(plain) && !/^\s*https?:/.test(plain)) return; // a name or two: you're still typing
  e.preventDefault(); $("text").value = plain; read(/^\s*https?:\/\/\S+\s*$/.test(plain) ? plain : [plain, ...alts].join("\n"));
});

function draw() { drawTabs(); drawGuide(); drawBuild(); drawWard(); drawOptions(); drawItems(); }
let before = "";
window.hud.onHome((h) => {
  home = h; const same = JSON.stringify(h); if (same === before) { if (page === "items" && Date.now() - itemsAt > 20000) loadItems(); return; } before = same; lang = h.lang;
  $("going").textContent = h.over ? say("Esc: back to the game") : { waiting: say("Waiting for Remnant 2"), open: say("The game is open, waiting for a world"), following: say("Following your game"), failed: say("The reader couldn't find the game's data. See {x}", { x: "RunCompassReader.log" }) }[h.state]; $("going").className = h.state;
  draw(); if (!items.length || page === "items") loadItems(); if (!over) showDetail();
});
window.hud.onBuild((x) => { if (x.opening) { opening = pasting = true; failed = ""; } else if (x.failed) { opening = false; pasting = true; failed = x.failed; } else { if (x.read) { pasting = opening = false; failed = ""; } lang = x.lang; data = x; } drawTabs(); drawBuild(); showDetail(); });
window.hud.onNames((xs) => { $("names").replaceChildren(...xs.map((n) => { const o = document.createElement("option"); o.value = n; return o; })); });
let start = ""; try { start = localStorage.tab; } catch { /* first time */ } draw(); open(PAGES.some(([t]) => t === start) ? start : "guide");
Pics.ready.then(() => { was.clear(); draw(); showDetail(); });
