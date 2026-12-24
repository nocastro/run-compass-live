"use strict";
/* Draws the overlay from what the main window sends (follow.js flModel). Never stores or changes anything. */
const $hud = document.getElementById("hud");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ICON = { story: "★", chest: "▣", choice: "⚠", puzzle: "◈", item: "◆", wait: "⧗", go: "➜", back: "↩", done: "✓" };
let model = null, mouse = false, lastStep = "";

function draw() {
  if (!model) { $hud.hidden = true; return; }
  const m = model, t = m.t || {}; // t: the words around the names, in the game's language (follow.js flModel)
  const head = `<div class="head"><span class="dot ${m.status}"></span><div class="where">
      <div class="kind">${esc(m.run ? m.kind : "Run Compass")}</div>
      <h1>${esc(m.run ? m.place : m.status === "menu" ? t.menu : m.status === "game" ? (m.guest ? t.someone : t.first) : "Remnant 2")}</h1>
      <div class="sub">${esc([m.coop ? t.coop : "", m.run && m.place !== m.world ? m.world : "", m.run && m.story !== m.world ? m.story : "", m.coop ? "" : m.saved].filter(Boolean).join(" · "))}</div></div>
      ${m.stepCount ? `<span class="count">${esc(m.stepWord)}</span>` : ""}</div>`;
  let body = "";
  // co-op as a guest, and the Run Compass mod in the game isn't running (yet): it starts with the game
  const guest = m.guest ? `<div class="alert">${esc(m.guestText)}</div>` : "";
  if (!m.run && m.status === "game" && m.guest) body = guest;
  else if (!m.run && m.status === "game") // in the game, but no world saved yet: the prologue and Ward 13 come first
    body = `<div class="now"><span class="tag">${esc(t.now)}</span><b>➜ ${esc(t.crystal)}</b><p>${esc(t.crystalSub)}</p></div>`;
  else if (!m.run) body = `<div class="idle">${esc(m.status === "menu" ? t.load : t.start)}</div>`;
  else {
    const [now, ...next] = m.steps || [];
    const fresh = now && now.id !== lastStep;
    if (now) lastStep = now.id;
    body += guest + (m.left ? `<div class="alert">↩ ${esc(m.left)}</div>` : "");
    body += now ? `<div class="now ${now.kind} ${fresh ? "fresh" : ""}"><span class="tag">${esc(t.now)}</span><b>${ICON[now.kind] || "•"} ${esc(now.text)}</b>${now.sub ? `<p>${esc(now.sub)}</p>` : ""}</div>` : "";
    body += next.length ? `<ol class="next">${next.map((s) => `<li class="${s.kind}"><i>${ICON[s.kind] || "•"}</i><span><b>${esc(s.text)}</b>${s.sub ? `<small>${esc(s.sub)}</small>` : ""}</span></li>`).join("")}</ol>` : "";
    if (m.boss) { // how to beat the boss ahead: weak spot, elements, how the fight changes, attacks, tips
      const b = m.boss, row = (k, v) => (v ? `<p><b>${esc(k)}:</b> ${esc(v)}</p>` : "");
      const list = (h, xs) => (xs.length ? `<h3>${esc(h)}</h3><ul>${xs.map((x) => { const c = x.indexOf(": "); return `<li>${c > 0 ? `<b>${esc(x.slice(0, c))}</b>: ${esc(x.slice(c + 2))}` : esc(x)}</li>`; }).join("")}</ul>` : "");
      body += `<div class="sect boss"><h2>${esc(t.boss)}: ${esc(b.name)}</h2>${b.weakLeft ? `<p class="weak-left">${esc((b.weakLeft === 1 ? t.weakOne : t.weakMany).replace("{n}", b.weakLeft))}</p>` : ""}${row(t.spot, b.spot)}${row(t.weakTo, b.weak)}${row(t.resists, b.resist)}${row(t.immune, (b.immune || []).join(", "))}${b.full ? row(t.phases, b.phases) + list(t.attacks, b.attacks || []) + list(t.tips, b.tips || []) : ""}</div>`;
    }
    if (m.choices.length) body += `<div class="sect"><h2>${esc(t.choice)}</h2>${m.choices.map((c) => `<div class="choice-box"><b>${esc(c.title)}</b><small>${esc(t.undo)}</small>
        ${c.options.map((o) => `<div class="opt ${o.best ? "best" : ""}"><b>${esc(o.label)}</b>${o.best ? `<em>${esc(t.best)}</em>` : ""}<span>${o.gives.length ? esc(o.gives.join(", ")) : esc(t.nothing)}</span></div>`).join("")}</div>`).join("")}</div>`;
    if (m.items.length) body += `<div class="sect"><h2>${esc(t.here)}</h2>${m.items.map((it) => `<div class="item"><span class="ic"><img src="${esc(it.img)}" alt="" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createTextNode(${esc(JSON.stringify(it.icon || "◆"))}))"></span>
        <span><b>${esc(it.name)}</b>${it.how ? `<small>${esc(it.how)}</small>` : ""}</span></div>`).join("")}${m.more ? `<div class="more">${esc((t.more || "").replace("{n}", m.more))}</div>` : ""}</div>`;
    if (m.puzzles.length) body += `<div class="sect"><h2>${esc(t.puzzle)}</h2>${m.puzzles.map((z) => `<div class="puzzle"><b>${esc(z.title)}</b>${z.gives.length ? ` <small style="color:var(--dim)">→ ${esc(z.gives.join(", "))}</small>` : ""}
        <ol>${z.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>`).join("")}</div>`;
  }
  const hint = mouse ? `<div class="hint">${esc(t.mouse)} <kbd>Ctrl+Shift+M</kbd> ${esc(t.back)}</div>` : "";
  $hud.className = "hud" + (mouse ? " mouse" : "");
  $hud.innerHTML = head + (body ? `<div class="scroll">${body}</div>` : "") + hint;
  $hud.hidden = false;
}

// the window is as tall as the panel
new ResizeObserver(() => window.hud.size($hud.hidden ? 0 : $hud.offsetHeight + 12)).observe($hud);
window.hud.onModel((m) => { model = m; draw(); });
window.hud.onMode((x) => { mouse = !!x.mouse; draw(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && mouse) window.hud.mouse(false); });
