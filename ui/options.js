"use strict";
/* The options, the same in the panel (F6) and in the program's window. What each can be is in src/hud.js. */
const keyName = (k) => String(k || "").replace("Control", "Ctrl");
function optionsHtml(p, say, taken = [], waiting = "") {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const seg = (k, label, xs) => `<div class="opt" role="radiogroup" aria-label="${esc(say(label))}"><span>${esc(say(label))}</span><span class="seg">${xs.map(([v, t]) => `<button role="radio" aria-checked="${p[k] === v}" data-set="${k}" data-value='${JSON.stringify(v)}'>${esc(typeof t === "string" ? say(t) : t)}</button>`).join("")}</span></div>`;
  const onOff = [[true, "On"], [false, "Off"]], sizes = [0.88, 1, 1.15, 1.3], grounds = [0.6, 0.72, 0.86, 0.96];
  const range = (k, label, xs) => { const i = xs.indexOf(p[k]); return `<div class="opt"><span>${esc(say(label))}</span><span class="seg"><button class="icon" aria-label="${esc(`${say(label)}: ${say("Smaller")}`)}" ${i ? "" : "disabled"} data-set="${k}" data-value="${xs[i - 1]}">${icon("minus")}</button><button class="icon" aria-label="${esc(`${say(label)}: ${say("Bigger")}`)}" ${i < xs.length - 1 ? "" : "disabled"} data-set="${k}" data-value="${xs[i + 1]}">${icon("plus")}</button></span></div>`; };
  const key = (k, label) => `<div class="opt"><span>${esc(say(label))}${taken.includes(k) ? ` <span class="bad">${esc(say("Taken by another program"))}</span>` : ""}</span><button data-key="${k}">${esc(waiting === k ? say("Press a key") : keyName(p.keys[k]))}</button></div>`;
  return `<section class="row opts">${seg("panel", "Panel", [["focus", "One step"], ["full", "Everything"]])}${range("size", "Size", sizes)}${range("ground", "Background", grounds)}
    ${seg("arrow", "Arrow", onOff)}${seg("chests", "Chests nearby", onOff)}
    ${seg("radar", "Enemies on the minimap", onOff)}${seg("card", "Enemy card", [["strong", "Strong ones"], ["all", "All"], ["off", "Off"]])}${seg("calm", "Quiet in a fight", onOff)}</section>
    <section class="row opts"><h2>${esc(say("Keys"))}</h2>${key("window", "This window, over the game")}${key("panel", "Panel with the mouse")}${key("map", "Map")}${key("hide", "Show or hide")}</section>
    <div class="row foot"><button data-set="home">${esc(say("Put everything back in place"))}</button><button data-set="defaults">${esc(say("Default options"))}</button></div>`;
}
/** The key pressed for one of them, or "" while it can't be one: a letter needs Ctrl, Alt or Shift, the game uses the bare ones. */
function keyFrom(e) {
  const named = { PageUp: 1, PageDown: 1, Insert: 1, Delete: 1, Home: 1, End: 1 }, mods = [e.ctrlKey && "Control", e.altKey && "Alt", e.shiftKey && "Shift"].filter(Boolean);
  const k = /^F\d+$/.test(e.key) || named[e.key] ? e.key : (/^(Key|Digit)(.)$/.exec(e.code) || [])[2];
  return !k || (k.length === 1 && !mods.length) || (k.length > 1 && mods.length) ? "" : [...mods, k].join("+");
}
