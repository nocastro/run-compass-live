"use strict";
/* The program's own window. Guide: how it's going (src/main.js "home") and the keys. Build: what you pasted next to what your
   character has (src/build.js), what to do first, and the list, which can be changed by hand. */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const $ = (id) => document.getElementById(id), $build = $("build");
let lang = navigator.language.startsWith("pt") ? "pt" : "en", data = null, pasting = false, failed = "", all = false, htmlWas = "";
const say = (en, vars) => Words.words(lang).say(en, vars);

// ---- tabs
function open(tab) { for (const t of ["guide", "build"]) { const on = t === tab, b = $("tab-" + t); b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; $(t).hidden = !on; } try { localStorage.tab = tab; } catch { /* not important */ } }
const tabs = document.querySelector("nav");
tabs.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) open(b.id.slice(4)); });
tabs.addEventListener("keydown", (e) => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; const to = $("guide").hidden ? "guide" : "build"; open(to); $("tab-" + to).focus(); });
function label() { document.documentElement.lang = lang; $("tab-guide").textContent = say("Guide"); const st = data && data.status; $("tab-build").innerHTML = esc(say("Build")) + (st && st.read && st.of ? `<small>${st.got}/${st.of}</small>` : ""); }

window.hud.onHome((h) => {
  if (h.lang !== lang) { lang = h.lang; draw(); } label();
  const k = h.keys, key = (n) => `<dt><kbd>${esc((k[n] || "").replace("Control", "Ctrl"))}</kbd></dt>`;
  const [title, text] = { waiting: [say("Waiting for Remnant 2"), say("Open the game and this follows you by itself.")], open: [say("The game is open, waiting for a world"), ""], following: [say("Following your game"), [h.place, h.world !== h.place && h.world].filter(Boolean).join(", ")], failed: [say("The reader couldn't find the game's data. See {x}", { x: "RunCompassReader.log" }), h.log] }[h.state];
  const s = `<h1>${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ""}
    <dl>${key("panel")}<dd>${esc(say("use the panel with the mouse, options"))}</dd>${key("map")}<dd>${esc(say("the map: around you, whole area, off"))}</dd>${key("hide")}<dd>${esc(say("show or hide everything"))}</dd></dl>
    <div class="notes">${h.data ? "" : `<p class="bad">${esc(say("Map data missing: run install.bat"))}</p>`}<p>${esc(say("The game has to be in borderless window mode."))}</p><p>${esc(say("Closing this window turns the guide off. You can minimize it."))}</p></div>`;
  const el = $("guide"); if (el.dataset.s !== s) { el.dataset.s = s; el.innerHTML = s; }
});

// ---- the build
const GROUPS = [["Archetypes", ["arch", "skill"]], ["Traits", ["trait"]], ["Weapons", ["long", "melee", "hand", "mod", "mutator"]], ["Armor", ["head", "body", "legs", "hands"]], ["Relic", ["relic", "fragment", "legendary"]], ["Amulet and rings", ["amulet", "ring"]], ["Consumables", ["concoction", "use"]]];
const KIND = { long: "Long gun", melee: "Melee weapon", hand: "Hand gun", mod: "Mod", mutator: "Mutator", head: "Head", body: "Body", legs: "Legs", hands: "Hands", relic: "Relic", fragment: "Fragment", legendary: "Prism bonus", amulet: "Amulet", ring: "Ring", skill: "Skill", concoction: "Concoction", use: "Consumable" };
const STATE = { have: ["check", "You have it"], raise: ["up", "To level up"], missing: ["build", "Missing"], unknown: ["go", "Not read yet"] };

function pasteHtml(st) {
  const why = failed === "link" ? say("That's only the link. Open the page, select everything (Ctrl+A), copy (Ctrl+C) and paste it here.") : failed ? say("No item of the game was found in that text.") : "";
  return `<section class="paste"><h1>${esc(say("Paste your build"))}</h1>
    <p>${esc(say("Open the build's page, press Ctrl+A and Ctrl+C there, and Ctrl+V here. A list from a chat or one you type works too, in English or Portuguese."))}</p>
    <textarea id="text" spellcheck="false" aria-label="${esc(say("Paste your build"))}" ${why ? 'aria-invalid="true" aria-describedby="why"' : ""} placeholder="${esc(say("Example: Hunter, Gunslinger. Vigor 10, Endurance 5. Ring of Ordnance..."))}"></textarea>
    ${why ? `<p class="bad" id="why" role="alert">${esc(why)}</p>` : ""}
    <div class="acts"><button class="main" data-do="read">${esc(say("Read the build"))}</button>${st ? `<button data-do="cancel">${esc(say("Cancel"))}</button>` : ""}</div></section>`;
}
function rowHtml(r) {
  const [ico, state] = STATE[r.state], step = r.kind === "trait" || (r.level !== null && r.kind !== "arch" && r.want);
  const goal = r.kind === "trait" ? (r.level === null ? (r.want ? `${r.want}` : "") : r.want ? `${r.level}/${r.want}` : `${r.level}`) : r.kind === "arch" ? (r.level === null ? "" : say("level {n}", { n: r.level })) : r.level !== null ? (r.level >= r.want ? `+${r.level}` : `+${r.level} → +${r.want}`) : "";
  const cost = r.cost ? `<small>${esc(say("{x}, Ward 13, for +{n}", { x: r.who, n: r.level + 1 }))}: ${r.cost.map((c) => `<span class="${c.have >= c.need ? "" : "short"}">${esc(c.name)} ${c.have < c.need ? `${c.have}/` : ""}${c.need}</span>`).join(", ")}</small>` : "";
  const where = r.state === "missing" && (r.where || r.how) ? `<small>${r.where ? `<b class="here">${esc(r.here ? say("In this area") : say("In this world: {x}", { x: r.where }))}</b>${r.how ? " · " : ""}` : ""}${esc(r.how)}</small>` : r.how ? `<small>${esc(r.how)}</small>` : "";
  return `<li class="${r.state}"><span class="st" title="${esc(say(state))}">${icon(ico)}</span><div><b>${esc(r.name)}</b>${KIND[r.kind] ? `<i>${esc(say(KIND[r.kind]))}${r.on ? ` · ${esc(say("equipped"))}` : ""}</i>` : ""}${where}${cost}</div>
    <span class="goal">${esc(goal)}</span><span class="edit">${step ? `<button class="icon" data-do="want" data-id="${esc(r.id)}" data-v="${(r.want || 0) - 1}" ${r.want > 1 ? "" : "disabled"} aria-label="${esc(`${r.name}: ${say("Lower goal")}`)}" title="${esc(say("Lower goal"))}">${icon("minus")}</button><button class="icon" data-do="want" data-id="${esc(r.id)}" data-v="${(r.want || 0) + 1}" ${r.want < (r.kind === "trait" ? 10 : r.top || 20) ? "" : "disabled"} aria-label="${esc(`${r.name}: ${say("Raise goal")}`)}" title="${esc(say("Raise goal"))}">${icon("plus")}</button>` : ""}<button class="icon" data-do="remove" data-id="${esc(r.id)}" aria-label="${esc(`${r.name}: ${say("Take out")}`)}" title="${esc(say("Take out"))}">${icon("close")}</button></span></li>`;
}
function draw() {
  label();
  const st = data && data.status; let s;
  if (!st || pasting) s = pasteHtml(st);
  else {
    const part = (n, of, text) => `<div class="part"><span><b>${n}</b>/${of} ${esc(text)}</span><progress value="${n}" max="${of || 1}" aria-label="${esc(text)}"></progress></div>`;
    s = `<header class="top"><h1>${esc(st.title || say("Your build"))}</h1><button data-do="paste">${esc(say("Change build"))}</button></header>`;
    s += st.read ? `<div class="parts">${part(st.got, st.of, say("items"))}${st.toSpend && st.spent !== null ? part(st.spent, st.toSpend, say("trait points")) : ""}</div>${st.points ? `<p class="points">${esc(Words.words(lang).sayN(st.points, "{n} trait point to spend", "{n} trait points to spend"))}</p>` : ""}${data.live ? "" : `<p class="note">${esc(say("As it was when you last played. It updates by itself with the game open."))}</p>`}`
      : `<p class="note">${esc(say("Open the game with your character to see what you have."))}</p>`;
    if (st.next.length) { const xs = all ? st.next : st.next.slice(0, 5); s += `<section class="next"><h2>${esc(say("What to do first"))}</h2><ol>${xs.map((n) => `<li class="${n.kind}">${icon(n.kind === "main" ? "build" : n.kind === "plus" ? "up" : "go")}<span>${esc(n.text)}${n.sub ? `<small>${esc(n.sub)}</small>` : ""}</span></li>`).join("")}</ol>${st.next.length > 5 ? `<button data-do="all" aria-expanded="${all}">${esc(all ? say("Show less") : say("Show all {n}", { n: st.next.length }))}</button>` : ""}</section>`; }
    else if (st.read) s += `<p class="done">${icon("check")}${esc(say("Your build is complete"))}</p>`;
    for (const [name, kinds] of GROUPS) { const rows = st.rows.filter((r) => kinds.includes(r.kind)); if (rows.length) s += `<section class="group"><h2>${esc(say(name))}</h2><ul>${rows.map(rowHtml).join("")}</ul></section>`; }
    if (st.unknown.length) s += `<section class="group"><h2>${esc(say("Not recognized"))}</h2><p>${esc(st.unknown.join(", "))}</p><button data-do="forget">${esc(say("Dismiss"))}</button></section>`;
    s += `<form class="add" id="add"><label for="name">${esc(say("Add an item, trait or archetype"))}</label><div><input id="name" list="names" autocomplete="off" /><button>${esc(say("Add"))}</button></div></form>`;
    if (st.off) s += `<button class="back" data-do="back">${esc(say("Bring back {n} taken out", { n: st.off }))}</button>`;
  }
  if (s === htmlWas) return;
  // what's being typed, the focus and the scroll stay
  const f = document.activeElement, keep = f && $build.contains(f) ? (f.id ? "#" + f.id : f.dataset.do ? `[data-do="${f.dataset.do}"]${f.dataset.id ? `[data-id="${CSS.escape(f.dataset.id)}"][aria-label="${CSS.escape(f.getAttribute("aria-label"))}"]` : ""}` : "") : "", typed = {}; for (const el of $build.querySelectorAll("textarea,input")) typed[el.id] = el.value;
  const y = $build.scrollTop; htmlWas = s; $build.innerHTML = s; $build.scrollTop = y;
  for (const id in typed) if ($(id)) $(id).value = typed[id];
  const to = keep && $build.querySelector(keep); if (to) to.focus({ preventScroll: true });
}
const read = (text) => { failed = ""; if (text.trim()) window.hud.build("read", text.slice(0, 400000)); else { failed = "empty"; draw(); } };
$build.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-do]"); if (!b) return; const d = b.dataset;
  if (d.do === "read") read($("text").value);
  else if (d.do === "paste") { pasting = true; failed = ""; draw(); $build.scrollTop = 0; $("text").focus(); }
  else if (d.do === "cancel") { pasting = false; failed = ""; draw(); }
  else if (d.do === "all") { all = !all; draw(); }
  else if (d.do === "want") window.hud.build("want", d.id, Number(d.v));
  else window.hud.build(d.do, d.id);
});
$build.addEventListener("submit", (e) => { e.preventDefault(); const i = $("name"); if (i.value.trim()) window.hud.build("add", i.value); i.value = ""; });
/** Pasted: read at once. Sites often show an item as a picture: its name is in the picture's text. */
$build.addEventListener("paste", (e) => {
  if (e.target.id !== "text") return; const plain = e.clipboardData.getData("text/plain"), html = e.clipboardData.getData("text/html"); if (!plain && !html) return;
  const alts = html ? [...new DOMParser().parseFromString(html, "text/html").querySelectorAll("img[alt], [aria-label], [title]")].map((x) => x.getAttribute("alt") || x.getAttribute("aria-label") || x.getAttribute("title")) : [];
  if (plain.length < 40 && !alts.length && !/[\n,;]/.test(plain) && !/^\s*https?:/.test(plain)) return; // a name or two: you're still typing
  e.preventDefault(); $("text").value = plain; read([plain, ...alts].join("\n"));
});
window.hud.onBuild((x) => { if (x.failed) { failed = x.failed; pasting = pasting || !(data && data.status); } else { if (x.read) { pasting = false; failed = ""; } lang = x.lang; data = x; } draw(); });
window.hud.onNames((xs) => { $("names").replaceChildren(...xs.map((n) => { const o = document.createElement("option"); o.value = n; return o; })); });
let was = ""; try { was = localStorage.tab; } catch { /* first time */ } open(was === "build" ? "build" : "guide"); draw();
