// For whoever develops this: turns a working copy of the app into files/ (whole files that are ours) and changes.json
// (our lines in the author's files: where, how many lines go, which lines come; none of the author's lines).
//   node tools/make-changes.mjs <official v1.6.2 folder> <working copy>
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { spawnSync } from "node:child_process";
const [up, work] = process.argv.slice(2), root = path.join(import.meta.dirname, "..");
if (!up || !work) { console.error("node tools/make-changes.mjs <official folder> <working copy>"); process.exit(1); }
const SKIP = /^(node_modules|\.git|\.runcompass-app|dist|_saves|public\/gamedata|public\/i18n)(\/|$)|^(progress\.json.*|smoke-test\.log)$/;
const text = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const walk = (d, rel = "") => fs.readdirSync(path.join(d, rel), { withFileTypes: true }).flatMap((e) => { const r = rel ? rel + "/" + e.name : e.name; return SKIP.test(r) ? [] : e.isDirectory() ? walk(d, r) : [r]; });
fs.rmSync(path.join(root, "files"), { recursive: true, force: true });
const changes = {}, tmp = fs.mkdtempSync(path.join(root, ".tmp-"));
for (const f of walk(work).sort()) {
  const a = path.join(up, f), b = path.join(work, f);
  if (!fs.existsSync(a)) { const to = path.join(root, "files", f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(b, to); continue; }
  if (fs.readFileSync(a).equals(fs.readFileSync(b))) continue;
  const x = text(a), y = text(b); if (x === y) continue;
  fs.writeFileSync(path.join(tmp, "a"), x); fs.writeFileSync(path.join(tmp, "b"), y);
  const out = spawnSync("git", ["-c", "core.autocrlf=false", "diff", "--no-index", "--no-color", "-U0", path.join(tmp, "a"), path.join(tmp, "b")], { encoding: "utf8", maxBuffer: 1e8 }).stdout;
  const hunks = []; let h = null;
  for (const l of out.split("\n")) {
    const m = /^@@ -(\d+)(?:,(\d+))? \+/.exec(l);
    if (m) { const del = m[2] === undefined ? 1 : +m[2]; hunks.push(h = { line: del ? +m[1] : +m[1] + 1, remove: del, add: [] }); } else if (h && l[0] === "+") h.add.push(l.slice(1));
  }
  changes[f] = { before: sha(x), after: sha(y), hunks };
}
fs.rmSync(tmp, { recursive: true });
fs.writeFileSync(path.join(root, "changes.json"), JSON.stringify(changes, null, 1) + "\n");
console.log(Object.keys(changes).length, "files changed:", Object.keys(changes).join(", "));
