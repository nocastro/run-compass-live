"use strict";
/* The small window: how it's going (src/main.js "home") and the keys. */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
window.hud.onHome((h) => {
  const { say } = Words.words(h.lang), k = h.keys, key = (n) => `<dt><kbd>${esc((k[n] || "").replace("Control", "Ctrl"))}</kbd></dt>`;
  const [title, text] = { waiting: [say("Waiting for Remnant 2"), say("Open the game and this follows you by itself.")], open: [say("The game is open, waiting for a world"), ""], following: [say("Following your game"), [h.place, h.world !== h.place && h.world].filter(Boolean).join(", ")], failed: [say("The reader couldn't find the game's data. See {x}", { x: "RunCompassReader.log" }), h.log] }[h.state];
  const s = `<h1>${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ""}
    <dl>${key("panel")}<dd>${esc(say("use the panel with the mouse, options"))}</dd>${key("map")}<dd>${esc(say("the map: around you, whole area, off"))}</dd>${key("hide")}<dd>${esc(say("show or hide everything"))}</dd></dl>
    <div class="notes">${h.data ? "" : `<p class="bad">${esc(say("Map data missing: run install.bat"))}</p>`}<p>${esc(say("The game has to be in borderless window mode."))}</p><p>${esc(say("Closing this window turns the guide off. You can minimize it."))}</p></div>`;
  document.documentElement.lang = h.lang; const el = document.getElementById("home"); if (el.dataset.s !== s) { el.dataset.s = s; el.innerHTML = s; }
});
