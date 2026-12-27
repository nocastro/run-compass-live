"use strict";
/* A build's link: the page opened in an unseen window of its own, as any browser would, and its text read once it's there. It keeps
   nothing (no cookies saved), can't open windows, download or ask for anything, and knows nothing of this program. A site that says no
   is taken at its word. */
const { BrowserWindow } = require("electron");
const isLink = (s) => { const m = /^\s*(https?:\/\/[^\s<>"]+)\s*$/i.exec(String(s)); return m ? m[1] : ""; };
/** { title, text }, or { error: "refused" | "offline" }. enough(text): there's a build in it already (pages fill in after they load). */
async function readPage(url, enough) {
  const w = new BrowserWindow({ show: false, width: 1280, height: 1400, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: "build-page", backgroundThrottling: false } }), c = w.webContents;
  let code = 0, failed = false;
  try {
    c.setAudioMuted(true); c.setWindowOpenHandler(() => ({ action: "deny" })); c.session.setPermissionRequestHandler((_, __, ok) => ok(false));
    c.session.removeAllListeners("will-download"); c.session.on("will-download", (e) => e.preventDefault());
    c.session.webRequest.onBeforeRequest((d, ok) => ok({ cancel: ["image", "media", "font"].includes(d.resourceType) || (d.resourceType === "mainFrame" && !/^https?:/i.test(d.url)) })); // only the words are needed
    c.on("did-navigate", (e, u, status) => { code = status; });
    c.on("did-fail-load", (e, err, d, u, main) => { if (main && err !== -3) failed = true; });
    w.loadURL(url).catch(() => {});
    let last = null, same = 0;
    for (const end = Date.now() + 20000; Date.now() < end && !failed; ) {
      await new Promise((ok) => setTimeout(ok, 500)); if (!code) continue;
      const page = await Promise.race([c.executeJavaScript('({ title: document.title, text: document.body ? document.body.innerText : "", alts: [...document.querySelectorAll("img[alt]")].map((x) => x.alt.replace(/ icon$/, "")).join("\\n") })').catch(() => null), new Promise((ok) => setTimeout(() => ok(null), 3000))]);
      if (!page) continue;
      if (!enough(page.text)) page.text += "\n" + page.alts; // a page that shows its items only as pictures
      same = last && last.text === page.text ? same + 1 : 0; last = page;
      if (code < 400 && enough(page.text) && same >= 1) return page;
      if (same >= 12) break; // nothing more is coming
    }
    return failed || !code ? { error: "offline" } : code >= 400 ? { error: "refused" } : last || { error: "offline" };
  } finally { if (!w.isDestroyed()) w.destroy(); }
}
module.exports = { readPage, isLink };
