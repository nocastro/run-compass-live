"use strict";
/* The panel: one thing at a time. The step now, one line for what comes after, and what this area holds. With the mouse (F6)
   it's also where steps are skipped or picked, and the options. What it says comes from src/guide.js; the settings from src/hud.js. */
const $hud = document.getElementById("hud");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
let model = null, mode = { mouse: false, fight: false, prefs: null, taken: [] }, nowId = "", waiting = "", html = "", options = false;
const FONT = 14;

/** The mark on what belongs to your build, with what it is when that isn't on the line already. */
const ours = (x, say) => (x && x.build ? `<span class="ours" title="${esc(say("From your build"))}">${icon("build")}${Array.isArray(x.build) ? esc(x.build.join(", ")) : ""}</span>` : "");
const stepRow = (s, pick, title, say) => pick ? `<li><button data-do="pin" data-id="${esc(s.id)}" title="${esc(title)}">${icon(s.main ? "main" : s.kind)}<span>${esc(s.text)}${s.sub ? `<small>${esc(s.sub)}</small>` : ""}${ours(s, say)}</span></button></li>`
  : `<li>${icon(s.main ? "main" : s.kind)}<span>${esc(s.text)}${s.sub ? `<small>${esc(s.sub)}</small>` : ""}${ours(s, say)}</span></li>`;

function bossHtml(b, full, say) {
  const list = (h, xs) => (xs.length ? `<h2>${esc(say(h))}</h2><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
  if (!full) { const x = b.tips[0] || b.tip; return x ? `<section class="row boss"><p>${esc(x)}</p></section>` : ""; } // the weak spot is on the card and in the world
  const body = (b.spot ? `<p>${esc(say("Weak spot"))}: ${esc(b.spot)}</p>` : "") + (b.weak.length ? `<p>${esc(say("Weak to"))}: ${esc(b.weak.join(", "))}</p>` : "") + list("How to beat it", b.tips.length ? b.tips : b.tip ? [b.tip] : []) + (b.phases ? `<h2>${esc(say("Phases"))}</h2><p>${esc(b.phases)}</p>` : "") + list("Attacks", b.attacks);
  return body ? `<section class="row boss">${body}</section>` : "";
}
/** What the boss gives. When the way you win decides it, it's a choice, and it has to be seen before the fight. */
function prizeHtml(p, say) {
  if (!p.choice) return `<section class="row prize"><p>${esc(say("Reward"))}: <b>${esc(p.get.map((g) => g.name).join(", "))}</b>${ours(p.get.find((g) => g.build), say)}</p></section>`;
  return `<section class="row prize"><h2>${esc(p.boss)}: ${esc(say("how you win decides what you get"))}</h2><ul>${p.get.map((g) => `<li>${esc(g.name)}${ours(g, say)}<small>${esc(g.how)}</small></li>`).join("")}</ul></section>`;
}
/** The locked door in front of you: what opens it and where that is. */
function doorHtml(d, say) {
  const keys = d.keys.map((k) => `<p>${esc(say(k.have ? "You have the key" : "It opens with"))}: <b>${esc(k.name)}</b>${k.how && !k.have ? `<small>${esc(k.how)}</small>` : ""}</p>`).join("");
  return `<section class="row door">${icon("lock")}<div><h2>${esc(say("Locked door"))}${d.to ? `: ${esc(d.to)}` : ""}</h2>${keys || `<p>${esc(d.why)}</p>`}</div></section>`;
}
function optionsHtml(p, say) {
  const seg = (k, label, xs) => `<div class="opt" role="radiogroup" aria-label="${esc(say(label))}"><span>${esc(say(label))}</span><span class="seg">${xs.map(([v, t]) => `<button role="radio" aria-checked="${p[k] === v}" data-set="${k}" data-value='${JSON.stringify(v)}'>${esc(typeof t === "string" ? say(t) : t)}</button>`).join("")}</span></div>`;
  const onOff = [[true, "On"], [false, "Off"]], sizes = [0.88, 1, 1.15, 1.3], grounds = [0.6, 0.72, 0.86, 0.96];
  const range = (k, label, xs) => { const i = xs.indexOf(p[k]); return `<div class="opt"><span>${esc(say(label))}</span><span class="seg"><button class="icon" aria-label="${esc(`${say(label)}: ${say("Smaller")}`)}" ${i ? "" : "disabled"} data-set="${k}" data-value="${xs[i - 1]}">${icon("minus")}</button><button class="icon" aria-label="${esc(`${say(label)}: ${say("Bigger")}`)}" ${i < xs.length - 1 ? "" : "disabled"} data-set="${k}" data-value="${xs[i + 1]}">${icon("plus")}</button></span></div>`; };
  const key = (k, label) => `<div class="opt"><span>${esc(say(label))}${mode.taken.includes(k) ? ` <span class="bad">${esc(say("Taken by another program"))}</span>` : ""}</span><button data-key="${k}">${esc(waiting === k ? say("Press a key") : keyName(p.keys[k]))}</button></div>`;
  return `<section class="row opts">${seg("panel", "Panel", [["focus", "One step"], ["full", "Everything"]])}${range("size", "Size", sizes)}${range("ground", "Background", grounds)}
    ${seg("arrow", "Arrow", onOff)}${seg("trail", "Trail on the floor", [["chevrons", "Chevrons"], ["line", "Line"], ["off", "Off"]])}${seg("chests", "Chests nearby", onOff)}
    ${seg("radar", "Enemies on the minimap", onOff)}${seg("card", "Enemy card", [["strong", "Strong ones"], ["all", "All"], ["off", "Off"]])}${seg("calm", "Quiet in a fight", onOff)}</section>
    <section class="row opts"><h2>${esc(say("Keys"))}</h2>${key("panel", "Options")}${key("map", "Map")}${key("hide", "Show or hide")}</section>
    <div class="row foot"><button data-set="home">${esc(say("Put everything back in place"))}</button><button data-set="defaults">${esc(say("Default options"))}</button></div>`;
}
const keyName = (k) => k.replace("Control", "Ctrl");

function draw() {
  const p = mode.prefs; if (!p || !model) { $hud.hidden = true; return; }
  const L = Words.words(model.lang), say = L.say, full = p.panel === "full", mouse = mode.mouse, now = model.steps[0];
  document.documentElement.lang = model.lang;
  document.documentElement.style.setProperty("--base", FONT * p.size + "px"); document.documentElement.style.setProperty("--ground", p.ground);
  let s = `<header><b>${esc(model.place || say("Guide"))}</b>${model.world && model.world !== model.place ? `<span>${esc(model.world)}</span>` : ""}</header>`;
  if (mouse && options) { /* only the options: the steps come back when they close */ } else if (now) {
    s += `<section class="now ${now.id !== nowId ? "fresh" : ""}">${icon(now.main ? "main" : now.kind)}<div><h1>${esc(now.text)}</h1>${now.sub ? `<p>${esc(now.sub)}</p>` : ""}${ours(now, say)}</div>${mouse && now.kind !== "done" ? `<button class="icon" data-do="skip" data-id="${esc(now.id)}" title="${esc(say("Skip this step"))}" aria-label="${esc(say("Skip this step"))}">${icon("skip")}</button>` : "<i></i>"}</section>`;
    if (model.steps[1] && !full && !mouse) s += `<p class="then">${esc(say("Then"))}: <b>${esc(model.steps[1].text)}</b></p>`;
    if (model.goal) s += `<section class="row goal" aria-label="${esc(say("The game's objective"))}"><h2>${esc(model.goal.name)}</h2><p>${esc(model.goal.text)}</p></section>`;
    if (model.door) s += doorHtml(model.door, say);
    if (model.boss) s += bossHtml(model.boss, full, say);
    if (model.prize) s += prizeHtml(model.prize, say);
    if (full || mouse) { const rest = model.steps.slice(1, 7); if (rest.length) s += `<section class="row"><ol>${rest.map((x) => stepRow(x, mouse, say("Do this one now"), say)).join("")}</ol></section>`; }
    if (mouse && model.skipped) s += `<div class="row"><button data-do="restore">${esc(say("Bring back {n} skipped", { n: model.skipped }))}</button></div>`;
    const finds = [...new Map(model.finds.map((f) => [f.kind + f.name, f])).values()], fresh = finds.filter((f) => !f.have).sort((a, b) => !!b.build - !!a.build);
    if ((full || mouse ? finds : fresh).length || model.chests) s += `<section class="row finds" aria-label="${esc(say("In this area"))}">${(full || mouse ? finds : fresh.slice(0, 4)).map((f) => `<span class="${f.kind}${f.have ? " have" : ""}${f.build ? " mine" : ""}">${icon(f.build ? "build" : f.kind)}<span>${esc(f.name)}${f.have ? `<small>${esc(say("You have it"))}</small>` : f.how && (full || mouse || f.build) ? `<small>${esc(f.how)}</small>` : ""}</span></span>`).join("")}${model.chests ? `<span>${icon("chest")}${esc(L.sayN(model.chests, "{n} chest", "{n} chests"))}</span>` : ""}</section>`;
  } else {
    const text = model.status === "town" ? "Ward 13: go through the World Stone" : model.status === "closed" ? "Waiting for Remnant 2" : "Loading";
    s += `<section class="now">${icon(model.status === "town" ? "story" : "explore")}<div><h1>${esc(say(text))}</h1>${model.status === "town" ? `<p>${esc(say("The guide starts when you're in a world"))}</p>` : ""}</div><i></i></section>`;
    const make = model.crafts || []; // what waits for you in town
    if (make.length) s += `<section class="row prize"><h2>${esc(say("What your materials can become"))}</h2><ul>${(full || mouse ? make : make.slice(0, 4)).map((c) => `<li>${esc(c.name)}${ours(c, say)}<small>${esc(`${c.who} · ${c.from}`)}${c.lack ? ` · ${esc(L.sayN(c.lack, "{n} Lumenite Crystal short", "{n} Lumenite Crystals short"))}` : ""}</small></li>`).join("")}</ul>${!full && !mouse && make.length > 4 ? `<small>${esc(say("and {n} more", { n: make.length - 4 }))}</small>` : ""}</section>`;
  }
  // what to do for your build right here: points to spend, what's in this area, what town can do
  const bn = (model.build && model.build.next) || [], some = full || mouse ? bn : bn.slice(0, model.status === "town" ? 3 : 1);
  if (some.length && !(mouse && options)) s += `<section class="row build"><h2>${icon("build")}${esc(say("Your build"))}</h2><ul>${some.map((b) => `<li>${esc(b.text)}${b.sub ? `<small>${esc(b.sub)}</small>` : ""}</li>`).join("")}</ul>${bn.length + model.build.more > some.length ? `<small>${esc(say("and {n} more", { n: bn.length + model.build.more - some.length }))}</small>` : ""}</section>`;
  if (mouse) s += `<div class="row foot"><button data-do="options" aria-expanded="${options}">${icon("options")}<span>${esc(say("Options"))}</span></button><button data-do="game">${icon("back")}<span>${esc(say("Back to the game"))}</span></button></div>${options ? optionsHtml(p, say) : `<p class="row hint">${esc(say("Drag the panel or the arrow to move them"))}</p>`}`;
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
  window.hud.size([...$hud.children].reduce((h, c) => Math.max(h, c.offsetTop + c.offsetHeight), 0) + 1);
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
const NAMES = { ArrowUp: "", PageUp: "PageUp", PageDown: "PageDown", Insert: "Insert", Delete: "Delete", Home: "Home", End: "End" };
document.addEventListener("keydown", (e) => {
  if (!waiting) { if (e.key === "Escape" && mode.mouse) window.hud.mouse(false); return; }
  e.preventDefault();
  if (e.key === "Escape") { waiting = ""; window.hud.capture(false); return draw(); }
  const mods = [e.ctrlKey && "Control", e.altKey && "Alt", e.shiftKey && "Shift"].filter(Boolean), k = /^F\d+$/.test(e.key) ? e.key : NAMES[e.key] || (/^(Key|Digit)(.)$/.exec(e.code) || [])[2];
  if (!k || (k.length === 1 && !mods.length) || (k.length > 1 && mods.length)) return; // a letter needs Ctrl, Alt or Shift: the game uses the bare ones
  window.hud.set("keys", { name: waiting, key: [...mods, k].join("+") }); waiting = "";
});
window.hud.onModel((m) => { model = m; draw(); });
window.hud.onMode((x) => { if (!x.mouse) { waiting = ""; options = false; } mode = x; draw(); });
