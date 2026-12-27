"use strict";
/* The game's own pictures (data/pictures, made from your game by reader/pictures.js): its items, the signs of its HUD, and the card
   that says what an item is. Nothing here is needed: without a picture a sign drawn by hand takes its place. */
const Pics = (() => {
  const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); let of = {};
  const ready = fetch("../data/pictures.json").then((r) => (r.ok ? r.json() : null)).then((x) => { if (x) of = x.of || {}; }).catch(() => {});
  const src = (cls) => (of[cls] ? `../data/pictures/${of[cls]}.webp` : "");
  // which of the game's signs says what: the white discs are the ones it puts in the world, the others are from its map and menus
  const SIGNS = { attention: "t_ui_core_hud_icon_attention", arrow: "t_ui_core_hud_icon_arrow", stone: "t_ui_core_hud_icon_worldstone", exit: "t_ui_core_hud_icon_exit", deny: "t_ui_core_hud_icon_deny", spot: "t_ui_core_hud_icon_interact", take: "t_ui_icon_pickupitem",
    main: "ui_icon_minimap_zone_objective", done: "ui_icon_minimap_zone_completed", story: "t_ui_core_hud_icon_attention", talk: "t_ui_core_hud_icon_attention", go: "t_ui_core_hud_icon_exit", back: "t_ui_core_hud_icon_worldstone",
    explore: "t_ui_travel_icon_mode_02", book: "t_ui_travel_icon_mode_01", boss: "t_ui_travel_icon_difficulty_01", lock: "t_ui_icon_travel_lock_basic", key: "t_ui_core_icon_category_quest", ring: "t_ui_core_icon_category_trinket", amulet: "t_ui_core_icon_category_trinket", simulacrum: "t_ui_core_icon_category_misc",
    place: "t_icon_ping_gothisway", chest: "t_ui_icon_pickupitem", options: "t_ui_core_icon_settings", leave: "t_ui_core_icon_leave" };
  const file = (n) => (SIGNS[n] ? `../data/pictures/${SIGNS[n]}.webp` : ""), gone = new Set();
  /** One of the game's signs, for a page; the one of icons.js when there's none. */
  const OURS = '<svg class="ico sign ours-sign" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.4" fill="#8b4dff" stroke="#fff" stroke-width="1.5"/><path d="M12 6.2v7" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/><circle cx="12" cy="17.3" r="1.7" fill="#fff"/></svg>'; // the guide's own "!": the game's are white, orange and gold
  const sign = (n) => (["attention", "story", "talk"].includes(n) ? OURS : file(n) && !gone.has(n) ? `<img class="ico sign" src="${file(n)}" data-sign="${n}" alt="" draggable="false" />` : icon(n));
  document.addEventListener("error", (x) => { const n = x.target.dataset && x.target.dataset.sign; if (n) { gone.add(n); x.target.outerHTML = icon(n); } }, true);
  /** The picture, or a plain sign when there's none. id: what the card is asked for. */
  const html = (cls, id = "", alt = "build") => `<span class="pic${/^Trait_/.test(cls) ? " tall" : ""}"${id ? ` data-item="${e(id)}"` : ""}>${src(cls) ? `<img src="${src(cls)}" alt="" loading="lazy" draggable="false" />` : icon(alt)}</span>`;
  const rich = (xs) => xs.map(([t, b]) => (b ? `<b>${e(t)}</b>` : e(t))).join("").replace(/\n/g, "<br>");
  /** c: from src/item.js. */
  const card = (c, say) => `<div class="card"><header>${html(c.cls)}<div><h3>${e(c.name)}${c.level ? ` <em>+${c.level}</em>` : ""}</h3><p>${e(c.kind)}${c.own ? ` · <span class="own">${e(say("You have it"))}</span>` : ""}${c.build ? ` · <span class="violet">${e(say("From your build"))}</span>` : ""}</p></div></header>
    ${c.text.length ? `<p class="does">${rich(c.text)}</p>` : ""}${c.lines.length ? `<dl>${c.lines.map(([k, v]) => `<div><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join("")}</dl>` : ""}${c.note ? `<p class="note">${e(c.note)}</p>` : ""}
    ${c.more ? `<section><h4>${e(c.more.name)}</h4><p class="does">${rich(c.more.text)}</p></section>` : ""}${c.how || c.where ? `<section><h4>${e(say("Where to get it"))}</h4><p>${c.where ? `<span class="violet">${e(c.where)}</span>${c.how ? ". " : ""}` : ""}${e(c.how || "")}</p></section>` : ""}${c.lore ? `<p class="lore">${e(c.lore.length > 230 ? c.lore.slice(0, 228).replace(/\s+\S*$/, "") + "…" : c.lore)}</p>` : ""}</div>`;
  /** What something costs, with what's short in red. */
  const price = (xs) => `<span class="price">${xs.map((c) => `<span class="${c.have >= c.need ? "" : "short"}" title="${e(c.name)}">${html(c.cls)}${c.have < c.need ? `${c.have.toLocaleString()}/` : ""}${c.need.toLocaleString()}</span>`).join("")}</span>`;
  return { ready, html, card, price, src, sign, file };
})();
