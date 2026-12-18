// Sistem update aman untuk Nova AI.
// Prinsip: tidak pernah menyentuh config.json / session/ / data/ / pengguna/ / models/ / logs/ / node_modules/;
// semua file baru divalidasi (node --check) SEBELUM diterapkan; backup kode (dan data) dibuat dulu; rollback otomatis bila gagal.
// Hanya memakai `tar` dan `node` bawaan sistem (tanpa dependency baru). Tidak pernah memakai shell (argumen array).
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { logger } from "./logger.js";

const L = logger.child("UPDATE");

// --- apa yang boleh diperbarui / tidak boleh disentuh ---
// (daftar kode dihitung dinamis: lihat isCode / codeMembers)
export const PROTECTED = ["config.json", "session", "data", "pengguna", "models", "logs", "node_modules", "backups", ".env"];
const isProtected = (rel) => PROTECTED.some((p) => rel === p || rel.startsWith(p + "/")) || /\.(bak|corrupt-\d+)$/.test(rel);
// Kode = semua berkas di root (modul baru di rilis ikut terbawa) + folder kode (ai/, tools/, docs/); selain yang dilindungi.
const CODE_DIRS = ["ai", "tools", "docs"];
const isCode = (rel) => !isProtected(rel) && !/\.nova-new$/.test(rel) && (!rel.includes("/") || CODE_DIRS.some((d) => rel.startsWith(d + "/")));
/** Anggota arsip backup kode untuk folder aplikasi: berkas root non-terlindungi + folder kode. */
export function codeMembers(appDir) {
  const out = [];
  for (const ent of fs.existsSync(appDir) ? fs.readdirSync(appDir, { withFileTypes: true }) : []) {
    if (isProtected(ent.name) || ent.isSymbolicLink() || /\.nova-new$/.test(ent.name)) continue;
    if (ent.isDirectory() ? CODE_DIRS.includes(ent.name) : true) out.push(ent.name);
  }
  return out;
}
const E = (code, message) => Object.assign(new Error(message), { code });

export function readVersion(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version || "0.0.0"; } catch { return "0.0.0"; }
}
/** Bandingkan semver sederhana: >0 bila a lebih baru dari b. Pra-rilis (-x) dianggap lebih lama dari rilis. */
export function cmpVersion(a, b) {
  const p = (v) => { const [core, pre] = String(v).replace(/^v/, "").split("-"); return { n: core.split(".").map((x) => parseInt(x, 10) || 0), pre: pre || "" }; };
  const x = p(a), y = p(b);
  for (let i = 0; i < 3; i++) { const d = (x.n[i] || 0) - (y.n[i] || 0); if (d) return d; }
  if (x.pre === y.pre) return 0; if (!x.pre) return 1; if (!y.pre) return -1; return x.pre < y.pre ? -1 : 1;
}

// strict=true (pohon RILIS): symlink ditolak. strict=false (folder aplikasi): symlink diabaikan (mis. data/ atau node_modules yang di-symlink ke disk lain).
function walk(dir, base = dir, out = [], strict = true) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name === ".git") continue;
    const full = path.join(dir, ent.name), rel = path.relative(base, full).split(path.sep).join("/");
    if (ent.isSymbolicLink()) { if (strict) throw E("UNSAFE_PACKAGE", `symlink dalam paket update ditolak: ${rel}`); continue; }
    if (ent.isDirectory()) walk(full, base, out, strict); else out.push(rel);
  }
  return out;
}
const sha256File = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const same = (a, b) => { try { return fs.statSync(a).size === fs.statSync(b).size && sha256File(a) === sha256File(b); } catch { return false; } };

// ---------- 1. cek versi ----------
async function fetchJson(url, timeoutMs = 15000) {
  const u = new URL(url);
  if (u.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(u.hostname)) throw E("UPDATE_INSECURE_URL", "Sumber update harus HTTPS");
  const r = await fetch(url, { headers: { "user-agent": "nova-ai-updater", accept: "application/vnd.github+json, application/json" }, signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw E("UPDATE_HTTP_ERROR", `HTTP ${r.status} dari ${u.hostname}`);
  return r.json();
}

/** source: "github:owner/repo" | URL manifest JSON | path folder / .tgz lokal. */
export async function checkUpdate({ source, appDir = process.cwd() } = {}) {
  const current = readVersion(appDir);
  if (!source) throw E("UPDATE_NOT_CONFIGURED", 'Isi "update.source" di config.json (mis. "github:pemilik/repo")');
  let info;
  if (/^github:/.test(source)) {
    const repo = source.slice(7);
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw E("UPDATE_BAD_SOURCE", "Format github:owner/repo tidak valid");
    const rel = await fetchJson(`https://api.github.com/repos/${repo}/releases/latest`);
    info = { version: String(rel.tag_name || "").replace(/^v/, ""), changelog: String(rel.body || ""), tarball: rel.tarball_url, sha256: undefined, name: rel.name || rel.tag_name, publishedAt: rel.published_at };
  } else if (/^https?:\/\//.test(source)) {
    const m = await fetchJson(source);
    info = { version: String(m.version || "").replace(/^v/, ""), changelog: String(m.changelog || ""), tarball: m.tarball, sha256: m.sha256 };
  } else {
    const p = path.resolve(source);
    if (!fs.existsSync(p)) throw E("UPDATE_BAD_SOURCE", `Path sumber tidak ditemukan: ${p}`);
    const dir = fs.statSync(p).isDirectory();
    info = { version: dir ? readVersion(p) : "?", changelog: dir && fs.existsSync(path.join(p, "CHANGELOG.md")) ? fs.readFileSync(path.join(p, "CHANGELOG.md"), "utf8").slice(0, 4000) : "", local: p, localIsDir: dir };
  }
  if (!info.version) throw E("UPDATE_BAD_MANIFEST", "Versi rilis tidak terbaca dari sumber update");
  return { current, ...info, newer: info.version === "?" ? true : cmpVersion(info.version, current) > 0, source };
}

/** Potongan changelog yang relevan (bagian di atas versi saat ini), maksimal `max` karakter. */
export function changelogSince(text, current, max = 900) {
  const t = String(text || "").trim(); if (!t) return "(tidak ada changelog)";
  const idx = t.search(new RegExp(`^##\\s*\\[?v?${current.replace(/\./g, "\\.")}\\b`, "m"));
  const part = idx > 0 ? t.slice(0, idx) : t;
  return part.length > max ? part.slice(0, max).trimEnd() + "\n…" : part;
}

// ---------- 2. unduh + ekstrak ----------
function listTar(file) {
  const r = spawnSync("tar", ["-tzvf", file], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw E("UPDATE_BAD_ARCHIVE", "Arsip tidak dapat dibaca: " + String(r.stderr).slice(0, 150));
  return r.stdout.split("\n").filter(Boolean);
}
function assertSafeArchive(file) {
  for (const line of listTar(file)) {
    const type = line[0];
    const name = line.replace(/^\S+\s+\S+\s+\S+\s+\S+\s+\S+\s+/, "").replace(/ -> .*$/, "");
    if (type === "l" || type === "h") throw E("UNSAFE_PACKAGE", `link dalam arsip ditolak: ${name}`);
    if (path.isAbsolute(name) || name.split("/").includes("..")) throw E("UNSAFE_PACKAGE", `path tidak aman dalam arsip: ${name}`);
  }
}
/** Mengembalikan folder berisi pohon rilis (tmp), memverifikasi sha256 bila tersedia. Pemanggil wajib membersihkan `tmp`. */
export async function fetchPackage(info, { maxBytes = 120 * 1024 * 1024 } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nova-update-"));
  try {
    if (info.local && info.localIsDir) { fs.cpSync(info.local, path.join(tmp, "tree"), { recursive: true, filter: (s) => !/node_modules|\.git(\/|$)/.test(s) }); return { tmp, dir: path.join(tmp, "tree") }; }
    let tgz = path.join(tmp, "pkg.tgz");
    if (info.local) fs.copyFileSync(info.local, tgz);
    else {
      const u = new URL(info.tarball || "");
      if (u.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(u.hostname)) throw E("UPDATE_INSECURE_URL", "Unduhan harus HTTPS");
      const r = await fetch(u, { headers: { "user-agent": "nova-ai-updater" }, signal: AbortSignal.timeout(120000), redirect: "follow" });
      if (!r.ok) throw E("UPDATE_HTTP_ERROR", `Unduhan gagal: HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > maxBytes) throw E("UPDATE_TOO_LARGE", "Paket update terlalu besar");
      fs.writeFileSync(tgz, buf);
    }
    if (info.sha256) { const got = sha256File(tgz); if (got !== String(info.sha256).toLowerCase()) throw E("UPDATE_CHECKSUM_MISMATCH", "SHA-256 paket tidak cocok; update dibatalkan"); }
    assertSafeArchive(tgz);
    const out = path.join(tmp, "tree"); fs.mkdirSync(out);
    // GitHub membungkus isi dalam satu folder teratas -> buang 1 tingkat bila memang hanya satu
    const tops = new Set(listTar(tgz).map((l) => l.replace(/^\S+\s+\S+\s+\S+\s+\S+\s+\S+\s+/, "").split("/")[0]).filter(Boolean));
    const strip = tops.size === 1 && ![...tops][0].includes(".") ? ["--strip-components=1"] : [];
    execFileSync("tar", ["-xzf", tgz, "-C", out, "--no-same-owner", "--no-same-permissions", ...strip], { stdio: "pipe" });
    return { tmp, dir: out };
  } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
}

// ---------- 3. validasi ----------
export function validateTree(dir, { strict = true } = {}) {
  const errors = []; let errs_i = 0;
  for (const need of ["index.js", "package.json", "ai/index.js", "logger.js"]) if (!fs.existsSync(path.join(dir, need))) errors.push(`berkas wajib hilang: ${need}`);
  try { const pj = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")); if (!pj.version) errors.push("package.json tanpa version"); } catch (e) { errors.push("package.json tidak valid: " + e.message.slice(0, 80)); }
  if (errors.length) return errors;
  const files = walk(dir, dir, [], strict).filter((f) => /\.(js|mjs|cjs)$/.test(f) && isCode(f));
  let isModule = false; try { isModule = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).type === "module"; } catch {}
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "nova-chk-"));
  for (const f of files) {
    // Node 22 mendeteksi modul otomatis dan bisa meloloskan kode rusak: periksa .js sebagai ESM/CJS sesuai "type" paket (salinan .mjs/.cjs = ketat).
    let target = path.join(dir, f);
    if (f.endsWith(".js")) { target = path.join(scratch, `${errs_i++}.${isModule ? "mjs" : "cjs"}`); fs.copyFileSync(path.join(dir, f), target); }
    const r = spawnSync(process.execPath, ["--check", target], { encoding: "utf8" });
    if (r.status !== 0) errors.push(`syntax error di ${f}: ${String(r.stderr).split("\n").find((x) => /Error/.test(x)) || String(r.stderr).split("\n").find((x) => x.trim()) || ""}`.slice(0, 200));
  }
  fs.rmSync(scratch, { recursive: true, force: true });
  return errors;
}

// ---------- 4. rencana (dry-run) ----------
export function planUpdate(srcDir, appDir) {
  const plan = { added: [], modified: [], unchanged: 0, notInRelease: [], protectedSkipped: [], from: readVersion(appDir), to: readVersion(srcDir), depsChanged: false };
  const src = walk(srcDir);
  for (const rel of src) {
    if (isProtected(rel)) { plan.protectedSkipped.push(rel); continue; }
    if (!isCode(rel)) continue;
    const dst = path.join(appDir, rel);
    if (!fs.existsSync(dst)) plan.added.push(rel); else if (!same(path.join(srcDir, rel), dst)) plan.modified.push(rel); else plan.unchanged++;
  }
  // file kode lama yang tidak ada di rilis baru: DILAPORKAN saja, tidak dihapus
  for (const rel of fs.existsSync(appDir) ? walk(appDir, appDir, [], false) : []) if (isCode(rel) && !src.includes(rel)) plan.notInRelease.push(rel);
  const deps = (d) => { try { const j = JSON.parse(fs.readFileSync(path.join(d, "package.json"), "utf8")); return JSON.stringify([j.dependencies, j.optionalDependencies]); } catch { return ""; } };
  plan.depsChanged = deps(srcDir) !== deps(appDir);
  plan.changeCount = plan.added.length + plan.modified.length;
  return plan;
}

// ---------- 5. backup ----------
const ts = () => new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
export function backupDir(appDir) { const d = path.join(appDir, "backups"); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); return d; }
function tarCreate(outFile, appDir, members) {
  const present = members.filter((m) => fs.existsSync(path.join(appDir, m)));
  if (!present.length) return null;
  execFileSync("tar", ["-czf", outFile, "-C", appDir, ...present], { stdio: "pipe" });
  fs.chmodSync(outFile, 0o600);
  execFileSync("tar", ["-tzf", outFile], { stdio: "pipe", maxBuffer: 64 * 1024 * 1024 }); // verifikasi terbaca
  return outFile;
}
/** Dua arsip: kode (untuk rollback) dan data penting (config/data/session/pengguna; untuk pemulihan manual). */
export function createBackup(appDir, label = "manual", keep = 5) {
  const dir = backupDir(appDir), stamp = `${ts()}-v${readVersion(appDir)}-${label}`.replace(/[^\w.-]/g, "_");
  const code = tarCreate(path.join(dir, `code-${stamp}.tgz`), appDir, codeMembers(appDir));
  const data = tarCreate(path.join(dir, `data-${stamp}.tgz`), appDir, ["config.json", "data", "session", "pengguna"]);
  const olds = fs.readdirSync(dir).filter((f) => /^code-.*\.tgz$/.test(f)).sort();
  for (const f of olds.slice(0, Math.max(0, olds.length - keep))) for (const p of [f, f.replace(/^code-/, "data-")]) fs.rmSync(path.join(dir, p), { force: true });
  return { code, data, stamp };
}
export const listBackups = (appDir) => { try { return fs.readdirSync(backupDir(appDir)).filter((f) => /^code-.*\.tgz$/.test(f)).sort().reverse(); } catch { return []; } };

// ---------- 6. terapkan + rollback ----------
function lockFile(appDir) { return path.join(appDir, "data", "update.lock"); }
function acquireLock(appDir) {
  const f = lockFile(appDir); fs.mkdirSync(path.dirname(f), { recursive: true });
  try { const t = JSON.parse(fs.readFileSync(f, "utf8")); if (Date.now() - t.at < 15 * 60 * 1000) throw E("UPDATE_LOCKED", "Update lain sedang berjalan"); } catch (e) { if (e.code === "UPDATE_LOCKED") throw e; }
  fs.writeFileSync(f, JSON.stringify({ pid: process.pid, at: Date.now() }), { mode: 0o600 });
  return () => fs.rmSync(f, { force: true });
}
function writeAtomic(dst, srcFile) { fs.mkdirSync(path.dirname(dst), { recursive: true }); const tmp = dst + ".nova-new"; fs.copyFileSync(srcFile, tmp); try { fs.chmodSync(tmp, fs.statSync(srcFile).mode & 0o755); } catch {} fs.renameSync(tmp, dst); }

export function rollback(appDir, codeBackup) {
  const dir = backupDir(appDir);
  const file = codeBackup ? path.resolve(codeBackup) : path.join(dir, listBackups(appDir)[0] || "");
  if (!file || !fs.existsSync(file)) throw E("ROLLBACK_NO_BACKUP", "Tidak ada backup kode untuk rollback");
  assertSafeArchive(file);
  const journalFile = path.join(dir, "last-update.json"); let added = [];
  try { added = JSON.parse(fs.readFileSync(journalFile, "utf8")).added || []; } catch {}
  execFileSync("tar", ["-xzf", file, "-C", appDir, "--no-same-owner"], { stdio: "pipe" }); // hanya berisi jalur kode
  for (const rel of added) if (isCode(rel)) fs.rmSync(path.join(appDir, rel), { force: true }); // file yang ditambahkan update dihapus
  L.warn("Rollback kode selesai", { fn: "rollback", code: "UPDATE_ROLLED_BACK", backup: path.basename(file), dihapus: added.length });
  return { restoredFrom: path.basename(file), removed: added };
}

/**
 * Jalankan update. dryRun=true hanya mengembalikan rencana.
 * @returns {{status:'up-to-date'|'planned'|'applied'|'failed-rolled-back', ...}}
 */
export async function runUpdate({ source, appDir = process.cwd(), dryRun = true, installDeps = false, keep = 5, prepared, hooks = {} } = {}) {
  const info = prepared?.info || (await checkUpdate({ source, appDir }));
  if (!info.newer) return { status: "up-to-date", current: info.current, latest: info.version };
  const pkg = prepared?.pkg || (await fetchPackage(info));
  if (dryRun && !prepared) process.once("exit", () => { try { fs.rmSync(pkg.tmp, { recursive: true, force: true }); } catch {} });
  // dry-run tanpa paket siap-pakai: paket dipertahankan (dikembalikan ke pemanggil untuk tahap "ya"); pemanggil wajib fs.rmSync(pkg.tmp).
  const cleanup = () => { if (!prepared && !dryRun) fs.rmSync(pkg.tmp, { recursive: true, force: true }); };
  try {
    const errs = validateTree(pkg.dir);
    if (errs.length) { if (!prepared) fs.rmSync(pkg.tmp, { recursive: true, force: true }); }
    if (errs.length) throw E("UPDATE_INVALID_PACKAGE", "Paket update tidak lolos validasi: " + errs.slice(0, 3).join("; "));
    if (info.version !== "?" && readVersion(pkg.dir) !== info.version) throw E("UPDATE_VERSION_MISMATCH", `Versi di paket (${readVersion(pkg.dir)}) tidak sama dengan rilis (${info.version})`);
    const plan = planUpdate(pkg.dir, appDir);
    if (dryRun) { L.info("Rencana update dibuat", { dari: plan.from, ke: plan.to, tambah: plan.added.length, ubah: plan.modified.length }); return { status: "planned", info, plan, pkg }; }
    const unlock = acquireLock(appDir);
    try {
      const bk = createBackup(appDir, "pre-update", keep);
      const journal = { at: Date.now(), from: plan.from, to: plan.to, backup: path.basename(bk.code || ""), added: plan.added, modified: plan.modified };
      fs.writeFileSync(path.join(backupDir(appDir), "last-update.json"), JSON.stringify(journal, null, 2), { mode: 0o600 });
      try {
        for (const rel of [...plan.added, ...plan.modified]) writeAtomic(path.join(appDir, rel), path.join(pkg.dir, rel));
        await hooks.afterApply?.(); // titik uji: simulasi kegagalan setelah berkas diterapkan
        const post = validateTree(appDir, { strict: false });
        if (post.length) throw E("UPDATE_POSTCHECK_FAILED", "Validasi setelah penerapan gagal: " + post[0]);
        if (installDeps && plan.depsChanged) {
          const r = spawnSync("npm", ["install", "--no-audit", "--no-fund", "--legacy-peer-deps"], { cwd: appDir, encoding: "utf8", timeout: 10 * 60 * 1000 });
          if (r.status !== 0) throw E("UPDATE_NPM_FAILED", "npm install gagal: " + String(r.stderr).slice(-200));
        }
      } catch (e) {
        L.fail("UPDATE", e, { fn: "runUpdate", message: "Update gagal diterapkan; melakukan rollback otomatis", level: "error" });
        rollback(appDir, bk.code);
        return { status: "failed-rolled-back", error: e.message, code: e.code, backup: bk, plan };
      }
      L.info("Update diterapkan", { dari: plan.from, ke: plan.to, berkas: plan.changeCount, backup: path.basename(bk.code || "") });
      return { status: "applied", info, plan, backup: bk, needsRestart: true, needsInstall: plan.depsChanged && !installDeps };
    } finally { unlock(); }
  } finally { cleanup(); }
}
