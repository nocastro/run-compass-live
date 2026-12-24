/* Browser version on this PC (start.bat / npm start): gives the page the same save reading the
   Windows app has (window.runCompass.readSave / watchSave / watchGame), through the local server.
   So the characters show up by themselves and runs follow the game live, without picking files.
   Inside the Windows app window.runCompass already exists and this does nothing. */
(function () {
  if (window.runCompass || !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;
  const get = (url) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
  const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const onSave = [], onGame = [];
  let polling = false;
  // Like the app: look every 2 seconds, and tell the page once the files stopped changing
  function poll() {
    if (polling) return;
    polling = true;
    let told, last, first = true;
    setInterval(async () => {
      const s = await get("/api/save/state").catch(() => null);
      if (!s) return;
      if (first) { told = last = s.state; first = false; }
      else {
        if (s.state && s.state === last && s.state !== told) { told = s.state; onSave.forEach((cb) => cb()); }
        last = s.state;
      }
      onGame.forEach((cb) => cb(s.game));
    }, 2000);
  }
  window.runCompass = {
    bridge: true, // not the Windows app: no updates, no backups, no progress import dialog
    readSave: async () => {
      const r = await get("/api/save");
      if (!r || !r.files) return null;
      return { dir: r.dir, files: r.files.map((f) => ({ name: f.name, mtime: f.mtime, data: bytes(f.data) })) };
    },
    watchSave: (cb) => { onSave.push(cb); poll(); },
    watchGame: (cb) => { onGame.push(cb); poll(); },
  };
})();
