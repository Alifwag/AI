import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import * as U from "../../updater.js";

const mkd = () => fs.mkdtempSync(path.join(os.tmpdir(), "upd-"));
const w = (root, rel, txt) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, txt); };
const rd = (root, rel) => fs.readFileSync(path.join(root, rel), "utf8");
const PKG = (v, extra = {}) => JSON.stringify({ name: "nova", version: v, type: "module", dependencies: { a: "1.0.0" }, ...extra });
function tree(root, v, over = {}) {
  w(root, "package.json", over.pkg || PKG(v)); w(root, "index.js", over.index ?? `export const v = "${v}";\n`); w(root, "logger.js", "export const l = 1;\n");
  w(root, "ai/index.js", "export const a = 1;\n"); w(root, "CHANGELOG.md", over.changelog || `# Changelog\n## [${v}]\n- rilis ${v}\n## [1.0.0]\n- awal\n`);
  for (const [k, val] of Object.entries(over.files || {})) w(root, k, val);
}
// aplikasi terpasang (v1.0.0) dengan data pengguna yang TIDAK BOLEH berubah
function app() { const d = mkd(); tree(d, "1.0.0", { files: { "old-only.js": "export const o = 1;\n" } }); w(d, "config.json", '{"botNumber":"628111","geminiKey":"RAHASIA"}'); w(d, "session/creds.json", '{"creds":"SESI"}'); w(d, "data/db.json", '{"users":{"a":1}}'); w(d, "pengguna/a/x.txt", "milik pengguna"); w(d, "models/m.bin", "model"); return d; }
const snapshot = (d) => ["config.json", "session/creds.json", "data/db.json", "pengguna/a/x.txt", "models/m.bin"].map((f) => rd(d, f)).join("|");

test("cmpVersion: urutan semver & pra-rilis", () => {
  assert.ok(U.cmpVersion("1.2.0", "1.1.9") > 0); assert.ok(U.cmpVersion("2.0.0", "10.0.0") < 0); assert.equal(U.cmpVersion("v1.0.0", "1.0.0"), 0);
  assert.ok(U.cmpVersion("1.0.0", "1.0.0-beta") > 0, "rilis > pra-rilis"); assert.ok(U.cmpVersion("1.0.0-rc2", "1.0.0-rc1") > 0);
});

test("rencana (dry-run): baru/berubah/sama; file lokal yang tak ada di rilis hanya DILAPORKAN; berkas terlindungi diabaikan", () => {
  const a = app(), r = mkd(); tree(r, "1.1.0", { files: { "tools/baru.mjs": "export {}\n", "config.json": '{"timpa":"JAHAT"}', "session/x.json": "x", "data/evil.json": "x" } });
  const p = U.planUpdate(r, a);
  assert.deepEqual(p.added.sort(), ["tools/baru.mjs"]); assert.ok(p.modified.includes("index.js") && p.modified.includes("package.json") && p.modified.includes("CHANGELOG.md"));
  assert.deepEqual(p.notInRelease, ["old-only.js"], "berkas root lokal yang tak ada di rilis dilaporkan (tidak dihapus)");
  assert.ok(p.protectedSkipped.includes("config.json") && p.protectedSkipped.includes("session/x.json") && p.protectedSkipped.includes("data/evil.json"));
  assert.ok(![...p.added, ...p.modified].some((f) => /^(config\.json|session|data)/.test(f)));
  assert.equal(p.depsChanged, false); assert.equal(p.from, "1.0.0"); assert.equal(p.to, "1.1.0");
});

test("validasi: paket dengan syntax error ditolak SEBELUM ada perubahan (tanpa backup, tanpa tulis)", async () => {
  const a = app(), r = mkd(); tree(r, "1.1.0", { index: "export const = ;;; rusak\n" }); const before = snapshot(a), idx = rd(a, "index.js");
  assert.ok(U.validateTree(r).some((e) => /syntax error di index\.js/.test(e)));
  await assert.rejects(U.runUpdate({ source: r, appDir: a, dryRun: false }), { code: "UPDATE_INVALID_PACKAGE" });
  assert.equal(rd(a, "index.js"), idx); assert.equal(fs.existsSync(path.join(a, "backups")), false, "tidak ada backup/perubahan"); assert.equal(snapshot(a), before);
});

test("terapkan: backup kode+data (mode 600), data pengguna utuh, journal; lalu rollback memulihkan & menghapus berkas tambahan", async () => {
  const a = app(), r = mkd(); tree(r, "1.1.0", { files: { "tools/baru.mjs": "export const n = 1;\n" } }); const before = snapshot(a), oldIdx = rd(a, "index.js");
  const res = await U.runUpdate({ source: r, appDir: a, dryRun: false });
  assert.equal(res.status, "applied"); assert.equal(res.needsRestart, true);
  assert.equal(U.readVersion(a), "1.1.0"); assert.match(rd(a, "index.js"), /1\.1\.0/); assert.ok(fs.existsSync(path.join(a, "tools/baru.mjs")));
  assert.equal(snapshot(a), before, "config/session/data/pengguna/models tidak berubah sedikit pun");
  assert.equal(rd(a, "old-only.js"), "export const o = 1;\n", "berkas lokal tidak dihapus");
  for (const f of [res.backup.code, res.backup.data]) assert.equal(fs.statSync(f).mode & 0o777, 0o600);
  assert.ok(execFileSync("tar", ["-tzf", res.backup.data]).toString().includes("config.json"), "backup data memuat config.json");
  assert.ok(!execFileSync("tar", ["-tzf", res.backup.code]).toString().includes("session"), "backup kode tidak memuat session");
  assert.ok(JSON.parse(rd(a, "backups/last-update.json")).added.includes("tools/baru.mjs"));
  w(a, "data/db.json", '{"users":{"a":2}}'); // data berubah SETELAH update: rollback tidak boleh menimpanya
  const rb = U.rollback(a);
  assert.equal(U.readVersion(a), "1.0.0"); assert.equal(rd(a, "index.js"), oldIdx); assert.equal(fs.existsSync(path.join(a, "tools/baru.mjs")), false);
  assert.equal(rd(a, "data/db.json"), '{"users":{"a":2}}', "rollback kode tidak menimpa data baru"); assert.equal(rd(a, "config.json"), '{"botNumber":"628111","geminiKey":"RAHASIA"}');
  assert.ok(rb.restoredFrom.startsWith("code-"));
});

test("gagal setelah diterapkan -> rollback OTOMATIS, versi lama pulih, status failed-rolled-back", async () => {
  const a = app(), r = mkd(); tree(r, "1.1.0", { files: { "tools/baru.mjs": "export const n = 1;\n" } }); const before = snapshot(a), oldIdx = rd(a, "index.js");
  const res = await U.runUpdate({ source: r, appDir: a, dryRun: false, hooks: { afterApply() { throw new Error("simulasi gagal"); } } });
  assert.equal(res.status, "failed-rolled-back"); assert.equal(U.readVersion(a), "1.0.0"); assert.equal(rd(a, "index.js"), oldIdx);
  assert.equal(fs.existsSync(path.join(a, "tools/baru.mjs")), false); assert.equal(snapshot(a), before);
});

test("sudah terbaru -> up-to-date; versi lebih lama tidak dianggap update; dua update bersamaan -> terkunci", async () => {
  const a = app(), same = mkd(); tree(same, "1.0.0");
  assert.equal((await U.runUpdate({ source: same, appDir: a })).status, "up-to-date");
  const r = mkd(); tree(r, "1.1.0"); w(a, "data/update.lock", JSON.stringify({ pid: 1, at: Date.now() }));
  await assert.rejects(U.runUpdate({ source: r, appDir: a, dryRun: false }), { code: "UPDATE_LOCKED" });
});

test("changelogSince memotong sampai versi terpasang", () => {
  const t = "# Changelog\n## [1.2.0]\n- C\n## [1.1.0]\n- B\n## [1.0.0]\n- A\n";
  const x = U.changelogSince(t, "1.0.0"); assert.ok(x.includes("1.2.0") && x.includes("1.1.0") && !x.includes("- A"));
});

test("sumber jarak jauh (manifest + tarball): cek, checksum, penolakan arsip tak aman, HTTPS wajib", async () => {
  const rel = mkd(); tree(rel, "1.2.0", { files: { "tools/x.mjs": "export {}\n" } });
  const top = path.join(mkd(), "owner-repo-abc123"); fs.cpSync(rel, top, { recursive: true });
  const tgz = path.join(mkd(), "pkg.tgz"); execFileSync("tar", ["-czf", tgz, "-C", path.dirname(top), path.basename(top)]);
  const sum = crypto.createHash("sha256").update(fs.readFileSync(tgz)).digest("hex");
  // arsip jahat: ../ dan symlink
  const evil = mkd(); w(evil, "a/index.js", "x"); execFileSync("python3", ["-c", `import tarfile,io\nt=tarfile.open('${evil}/evil.tgz','w:gz')\ni=tarfile.TarInfo('../../pwned.txt');d=b'x';i.size=len(d);t.addfile(i,io.BytesIO(d))\nt.close()\nt=tarfile.open('${evil}/link.tgz','w:gz')\ni=tarfile.TarInfo('top/l');i.type=tarfile.SYMTYPE;i.linkname='/etc/passwd';t.addfile(i)\nt.close()`]);
  let good = sum;
  const srv = http.createServer((q, s) => {
    if (q.url === "/manifest.json") { s.setHeader("content-type", "application/json"); return s.end(JSON.stringify({ version: "1.2.0", changelog: "## [1.2.0]\n- fitur baru", tarball: `http://127.0.0.1:${srv.address().port}/pkg.tgz`, sha256: good })); }
    if (q.url === "/evil.json") { s.setHeader("content-type", "application/json"); return s.end(JSON.stringify({ version: "9.9.9", tarball: `http://127.0.0.1:${srv.address().port}/evil.tgz` })); }
    if (q.url === "/link.json") { s.setHeader("content-type", "application/json"); return s.end(JSON.stringify({ version: "9.9.9", tarball: `http://127.0.0.1:${srv.address().port}/link.tgz` })); }
    const f = q.url === "/pkg.tgz" ? tgz : q.url === "/evil.tgz" ? path.join(evil, "evil.tgz") : path.join(evil, "link.tgz"); s.end(fs.readFileSync(f));
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const a = app();
    const info = await U.checkUpdate({ source: `${base}/manifest.json`, appDir: a }); assert.equal(info.newer, true); assert.equal(info.version, "1.2.0");
    const plan = await U.runUpdate({ source: `${base}/manifest.json`, appDir: a, dryRun: true }); assert.equal(plan.status, "planned"); assert.ok(plan.plan.added.includes("tools/x.mjs")); fs.rmSync(plan.pkg.tmp, { recursive: true });
    assert.equal(U.readVersion(a), "1.0.0", "dry-run tidak mengubah apa pun");
    const applied = await U.runUpdate({ source: `${base}/manifest.json`, appDir: a, dryRun: false }); assert.equal(applied.status, "applied"); assert.equal(U.readVersion(a), "1.2.0");
    good = "0".repeat(64); const a2 = app();
    await assert.rejects(U.runUpdate({ source: `${base}/manifest.json`, appDir: a2, dryRun: true }), { code: "UPDATE_CHECKSUM_MISMATCH" }); assert.equal(U.readVersion(a2), "1.0.0");
    await assert.rejects(U.runUpdate({ source: `${base}/evil.json`, appDir: a2, dryRun: true }), { code: "UNSAFE_PACKAGE" });
    await assert.rejects(U.runUpdate({ source: `${base}/link.json`, appDir: a2, dryRun: true }), { code: "UNSAFE_PACKAGE" });
    assert.equal(fs.existsSync(path.join(os.tmpdir(), "pwned.txt")), false);
    await assert.rejects(U.checkUpdate({ source: "http://example.com/manifest.json", appDir: a2 }), { code: "UPDATE_INSECURE_URL" });
    await assert.rejects(U.checkUpdate({ source: "", appDir: a2 }), { code: "UPDATE_NOT_CONFIGURED" });
    await assert.rejects(U.checkUpdate({ source: "github:bukan repo valid!", appDir: a2 }), { code: "UPDATE_BAD_SOURCE" });
  } finally { srv.closeAllConnections?.(); srv.close(); }
});

test("backup: pruning menyisakan N terbaru; daftar terurut", async () => {
  const a = app();
  for (let i = 0; i < 4; i++) { U.createBackup(a, "t" + i, 2); await new Promise((r) => setTimeout(r, 1100)); }
  assert.equal(U.listBackups(a).length, 2); assert.ok(U.listBackups(a)[0] > U.listBackups(a)[1]);
});

test("CLI tools/update.mjs: check / plan / apply butuh --yes / rollback, tanpa menyentuh data", () => {
  const a = app(), r = mkd(); const here = path.resolve(import.meta.dirname, "../..");
  for (const f of ["updater.js", "logger.js", "tools/update.mjs"]) { fs.mkdirSync(path.dirname(path.join(a, f)), { recursive: true }); fs.copyFileSync(path.join(here, f), path.join(a, f)); }
  tree(r, "1.3.0", { files: { "tools/update.mjs": rd(a, "tools/update.mjs"), "updater.js": rd(a, "updater.js"), "logger.js": rd(a, "logger.js"), "tools/baru.mjs": "export {}\n" } });
  const before = snapshot(a), run = (...x) => { try { return { out: execFileSync(process.execPath, ["tools/update.mjs", ...x, `--source=${r}`], { cwd: a, encoding: "utf8", env: { ...process.env, LOG_LEVEL: "silent" } }), code: 0 }; } catch (e) { return { out: String(e.stdout || "") + String(e.stderr || ""), code: e.status }; } };
  assert.match(run("check").out, /ADA UPDATE/); const pl = run("plan"); assert.match(pl.out, /1\.0\.0 -> 1\.3\.0/); assert.match(pl.out, /Ini hanya rencana/); assert.equal(U.readVersion(a), "1.0.0");
  const noYes = run("apply"); assert.equal(noYes.code, 2); assert.equal(U.readVersion(a), "1.0.0", "apply tanpa --yes tidak mengubah apa pun");
  const ap = run("apply", "--yes"); assert.equal(ap.code, 0, ap.out); assert.equal(U.readVersion(a), "1.3.0"); assert.equal(snapshot(a), before);
  assert.equal(run("rollback").code, 2); const rb = execFileSync(process.execPath, ["tools/update.mjs", "rollback", "--yes"], { cwd: a, encoding: "utf8", env: { ...process.env, LOG_LEVEL: "silent" } }); assert.match(rb, /Rollback/); assert.equal(U.readVersion(a), "1.0.0");
});

test("folder aplikasi dengan symlink (data/ atau node_modules di disk lain) tidak membuat update gagal; symlink di RILIS tetap ditolak", async () => {
  const a = app(), r = mkd(); tree(r, "1.1.0"); const elsewhere = mkd(); w(elsewhere, "x.json", "{}");
  fs.rmSync(path.join(a, "models"), { recursive: true }); fs.symlinkSync(elsewhere, path.join(a, "models")); fs.symlinkSync(elsewhere, path.join(a, "node_modules"));
  const res = await U.runUpdate({ source: r, appDir: a, dryRun: false }); assert.equal(res.status, "applied");
  const bad = mkd(); tree(bad, "1.2.0"); fs.symlinkSync("/etc", path.join(bad, "ai", "link"));
  await assert.rejects(U.runUpdate({ source: bad, appDir: a, dryRun: true }), { code: "UNSAFE_PACKAGE" });
});

test("modul BARU di root rilis ikut terpasang (mis. msgguard-baru.js) dan ikut dibackup; berkas terlindungi tidak", async () => {
  const a = app(), r = mkd(); tree(r, "1.1.0", { files: { "modul-baru.js": "export const m = 1;\n", ".env": "RAHASIA=1", "config.json": "{}", "backups/x.tgz": "x" } });
  const res = await U.runUpdate({ source: r, appDir: a, dryRun: false }); assert.equal(res.status, "applied");
  assert.equal(rd(a, "modul-baru.js"), "export const m = 1;\n"); assert.equal(fs.existsSync(path.join(a, ".env")), false, ".env tidak disentuh"); assert.equal(rd(a, "config.json"), '{"botNumber":"628111","geminiKey":"RAHASIA"}');
  const listing = execFileSync("tar", ["-tzf", res.backup.code]).toString(); assert.ok(listing.includes("old-only.js") && listing.includes("index.js") && !listing.includes("config.json") && !listing.includes("session"));
  U.rollback(a); assert.equal(fs.existsSync(path.join(a, "modul-baru.js")), false, "rollback menghapus modul yang ditambahkan update");
});
