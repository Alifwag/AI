// Logger terstruktur untuk terminal: waktu, level, modul, fungsi, lokasi (file:baris:kolom), kode, penyebab, saran, stack.
// Tidak bergantung pada modul lain. Level: debug < info < warn < error < fatal. Atur lewat env LOG_LEVEL (default: info).
import path from "node:path";
import { fileURLToPath } from "node:url";

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, fatal: 50, silent: 99 };
const ROOT = process.cwd();
const SELF = fileURLToPath(import.meta.url);

const state = {
  level: LEVELS[String(process.env.LOG_LEVEL || "info").toLowerCase()] ?? LEVELS.info,
  sink: (text, rec) => (rec.level === "info" || rec.level === "debug" ? process.stdout : process.stderr).write(text + "\n"),
  redactor: (s) => s,
  hooks: [],
  color: !process.env.NO_COLOR && !!process.stderr.isTTY,
  dedupeMs: 5000,
};
const seen = new Map(); // key -> { t, n }

export function configure(o = {}) {
  if (o.level !== undefined) state.level = LEVELS[String(o.level).toLowerCase()] ?? state.level;
  if (o.sink) state.sink = o.sink;
  if (o.redactor) state.redactor = o.redactor;
  if (o.onEvent) state.hooks.push(o.onEvent);
  if (o.color !== undefined) state.color = !!o.color;
  if (o.dedupeMs !== undefined) state.dedupeMs = o.dedupeMs;
  return logger;
}

// ---------- penyamaran data sensitif ----------
const SECRET_PATTERNS = [
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [disamarkan]"],
  [/\b(sk|pk|rk)-[A-Za-z0-9_-]{12,}\b/g, "[kunci]"],
  [/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[kunci]"],
  [/\b(gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}|xox[abprs]-[A-Za-z0-9-]{10,}|gsk_[A-Za-z0-9]{16,})\b/g, "[kunci]"],
  [/\b(password|passwd|pwd|sandi|token|secret|api[_ -]?key|authorization)(\s*[:=]\s*)(["']?)[^\s"',;]+/gi, "$1$2$3[disamarkan]"],
  [/\b[0-9a-f]{32,}\b/gi, "[hex-disamarkan]"], // token API 48 hex dsb.
];
// 8-15 digit (nomor telepon / JID): sisakan 3 digit awal & 3 akhir
export const maskPhone = (s) => String(s).replace(/(?<![\d.])(\d{3})\d{2,9}(\d{3})(?![\d])/g, (m, a, b) => (m.length >= 8 ? `${a}***${b}` : m));
export function sanitize(text) {
  let t = String(text ?? "");
  for (const [re, rep] of SECRET_PATTERNS) t = t.replace(re, rep);
  try { t = state.redactor(t); } catch {}
  return maskPhone(t);
}

// ---------- stack & lokasi ----------
const FRAME_RE = /^\s*at\s+(?:async\s+)?(?:(.*?)\s+\()?(.+?):(\d+):(\d+)\)?\s*$/;
function toRel(f) {
  let p = f.startsWith("file://") ? fileURLToPath(f) : f;
  if (p.startsWith(ROOT + path.sep)) p = path.relative(ROOT, p);
  return p;
}
export function parseStack(stack) {
  const frames = [];
  for (const line of String(stack || "").split("\n")) {
    const m = FRAME_RE.exec(line);
    if (!m) continue;
    const file = m[2];
    if (file.startsWith("node:")) { frames.push({ fn: m[1] || "", file, line: +m[3], col: +m[4], internal: true }); continue; }
    frames.push({ fn: m[1] || "", file: toRel(file), line: +m[3], col: +m[4], internal: false, abs: file.startsWith("file://") ? fileURLToPath(file) : file });
  }
  return frames;
}
const isApp = (f) => !f.internal && !f.file.includes("node_modules") && f.abs !== SELF;
export const appFrames = (stack) => parseStack(stack).filter(isApp);
const cleanFn = (fn) => (fn ? fn.replace(/^(async |Object\.|Module\.|Function\.)/, "").replace(/^new /, "") : "");
export function locate(err) {
  const f = appFrames(err?.stack || new Error().stack)[0];
  return f ? { file: f.file, line: f.line, col: f.col, fn: cleanFn(f.fn) } : null;
}

// ---------- klasifikasi error ----------
// kind: fatal | temporary | timeout | model_unavailable | too_large | queue_full | config | user
export function classify(err) {
  const e = err || {};
  const msg = String(e.message ?? e);
  const code = e.code;
  const out = (c, kind, reason, action) => ({ code: c, kind, reason, action });
  if (e.name === "OllamaError") {
    if (e.kind === "down") return out("OLLAMA_DOWN", "temporary", "Ollama tidak dapat dihubungi (service mati / port salah).", "Cek: systemctl status ollama; curl http://127.0.0.1:11434/api/tags");
    if (e.kind === "timeout") return out("MODEL_TIMEOUT", "timeout", "Model tidak memberikan respons dalam batas waktu (CPU lambat / model sedang dimuat).", "Request dialihkan ke model/jalur cadangan. Naikkan ai.timeoutSec bila sering terjadi.");
    if (e.kind === "http" && e.status === 404) return out("MODEL_NOT_FOUND", "model_unavailable", "Model tidak terpasang di Ollama.", "Jalankan: ollama pull <tag>; cek ai.models di config.json.");
    if (e.kind === "http" && e.status >= 500 && /memory|load|runner|allocate|alloc|CUDA|ggml/i.test(e.detail || "")) return out("MODEL_LOAD_FAILED", "model_unavailable", "Model gagal dimuat (kemungkinan RAM tidak cukup).", "Bebaskan RAM / tambah swap; router otomatis beralih ke model lebih kecil.");
    if (e.kind === "http") return out("OLLAMA_HTTP_ERROR", "temporary", `Ollama membalas HTTP ${e.status ?? "?"}${e.detail ? ": " + String(e.detail).slice(0, 120) : ""}.`, "Cek log Ollama: journalctl -u ollama -n 50.");
    if (e.kind === "empty") return out("MODEL_EMPTY_RESPONSE", "temporary", "Model mengembalikan teks kosong (mungkin hanya berisi thinking).", "Dicoba ulang / dialihkan ke model cadangan.");
    if (e.kind === "aborted") return out("REQUEST_ABORTED", "temporary", "Permintaan dibatalkan.", "Tidak ada.");
    return out("OLLAMA_ERROR", "temporary", msg, "Cek Ollama.");
  }
  if (code === "CANCELLED") return out("REQUEST_CANCELLED", "user", "Permintaan dibatalkan karena sudah tidak relevan (mis. riwayat direset).", "Tidak perlu tindakan.");
  if (code === "QUEUE_TIMEOUT") return out("QUEUE_TIMEOUT", "queue_full", "Permintaan menunggu terlalu lama di antrean.", "Turunkan beban / naikkan ai.queueWaitSec.");
  if (code === "BUSY" || msg === "BUSY") return out("QUEUE_FULL", "queue_full", "Antrean AI penuh.", "Pengguna diminta mencoba lagi. Turunkan beban atau naikkan ai.queueMax.");
  if (code === "TOO_LARGE" || msg === "TOO_LARGE") return out("REQUEST_TOO_LARGE", "too_large", "Prompt melebihi anggaran konteks model.", "Dialihkan ke jalur cadangan; pertimbangkan memperkecil input.");
  if (code === "AI_TIMEOUT" || msg === "AI_TIMEOUT") return out("AI_TIMEOUT", "timeout", "Mesin AI tidak menjawab tepat waktu.", "Coba lagi; cek beban CPU & Ollama.");
  if (code === "AI_UNAVAILABLE" || msg === "AI_UNAVAILABLE" || code === "UNAVAILABLE" || msg === "UNAVAILABLE") return out("AI_UNAVAILABLE", "temporary", "Tidak ada mesin AI yang tersedia (Ollama mati dan tanpa cloud/model lokal).", "Nyalakan Ollama atau isi kunci cloud.");
  if (msg === "KUOTA") return out("QUOTA_EXCEEDED", "user", "Kuota token harian pengguna habis.", "Tidak perlu tindakan; kuota reset harian.");
  if (msg === "CLOUD") return out("CLOUD_UNAVAILABLE", "temporary", "Fitur ini butuh AI cloud dan cloud tidak menjawab.", "Cek kunci API cloud & koneksi internet.");
  if (/Perintah terlalu lama/i.test(msg)) return out("COMMAND_TIMEOUT", "timeout", "Perintah melewati batas waktu 30 menit.", "Periksa proses yang menggantung.");
  if (["ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "ETIMEDOUT", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"].includes(code) || /fetch failed/i.test(msg)) return out("NETWORK_ERROR", "temporary", `Koneksi jaringan gagal${code ? " (" + code + ")" : ""}.`, "Cek internet/DNS atau layanan tujuan.");
  if (["ENOSPC"].includes(code)) return out("DISK_FULL", "fatal", "Disk penuh.", "Kosongkan ruang: df -h; hapus cache/log lama.");
  if (["ENOENT", "EACCES", "EPERM", "EEXIST", "EISDIR", "ENOTDIR"].includes(code)) return out("FILE_ERROR_" + code, "config", `Operasi berkas gagal (${code}).`, "Cek path & izin berkas/folder.");
  if (code === "ERR_MODULE_NOT_FOUND" || /belum terpasang|Cannot find (module|package)/i.test(msg)) return out("DEPENDENCY_MISSING", "config", "Modul/dependency tidak terpasang.", "Jalankan: npm install (tambah --legacy-peer-deps bila ERESOLVE).");
  if (e instanceof SyntaxError && /JSON/i.test(msg)) return out("JSON_PARSE_ERROR", "config", "Isi JSON tidak valid (config / respons).", "Validasi JSON: node -e \"JSON.parse(require('fs').readFileSync('config.json','utf8'))\"");
  if (e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError) return out("BUG_" + e.name.toUpperCase(), "fatal", `Kesalahan program (${e.name}): ${msg.slice(0, 160)}`, "Ini bug kode: lihat lokasi & stack di atas, lalu perbaiki.");
  return out("UNEXPECTED_ERROR", "fatal", msg.slice(0, 200), "Lihat stack trace untuk menemukan sumbernya.");
}
const KIND_LEVEL = { fatal: "error", config: "error", temporary: "warn", timeout: "warn", model_unavailable: "warn", too_large: "warn", queue_full: "warn", user: "info" };

// ---------- pemformatan ----------
const C = { debug: "\x1b[90m", info: "\x1b[36m", warn: "\x1b[33m", error: "\x1b[31m", fatal: "\x1b[1;41;97m", off: "\x1b[0m" };
const hhmmss = (d = new Date()) => d.toLocaleTimeString("id-ID", { hour12: false, timeZone: process.env.TZ || undefined }).replace(/\./g, ":");
const RESERVED = new Set(["fn", "code", "reason", "action", "err", "module", "location", "kind", "cause", "message", "level"]);

function callerFrame() {
  return appFrames(new Error().stack)[0] || null;
}

function emit(levelName, mod, message, d = {}) {
  if (LEVELS[levelName] < state.level) return;
  const err = d.err;
  const cls = err ? classify(err) : null;
  const caller = callerFrame();
  const origin = err ? locate(err) : null;
  const code = d.code || cls?.code;
  const rec = {
    time: new Date().toISOString(), level: levelName, module: String(mod || "APP").toUpperCase(),
    file: d.module || caller?.file || "-", fn: d.fn || cleanFn(caller?.fn) || "-",
    location: d.location || (origin ? `${origin.file}:${origin.line}:${origin.col}` : caller ? `${caller.file}:${caller.line}:${caller.col}` : "-"),
    code, kind: d.kind || cls?.kind, message: sanitize(message ?? err?.message ?? ""),
    reason: d.reason ?? cls?.reason, action: d.action ?? cls?.action, fields: {},
  };
  for (const [k, v] of Object.entries(d)) if (!RESERVED.has(k) && v !== undefined) rec.fields[k] = typeof v === "string" ? sanitize(v) : v;

  // peredam log berulang (mis. Ollama mati -> tiap pesan memicu error yang sama)
  const key = `${levelName}|${rec.module}|${code || ""}|${rec.message}`;
  const now = Date.now(), prev = seen.get(key);
  let suffix = "";
  if (state.dedupeMs > 0 && levelName !== "fatal") {
    if (prev && now - prev.t < state.dedupeMs) { prev.n++; return; }
    if (prev?.n) suffix = ` (+${prev.n} kejadian serupa disembunyikan)`;
    seen.set(key, { t: now, n: 0 });
    if (seen.size > 500) seen.delete(seen.keys().next().value);
  }
  rec.message += suffix;

  const lvl = levelName.toUpperCase().padEnd(5);
  const col = (s) => (state.color ? `${C[levelName]}${s}${C.off}` : s);
  const head = `[${hhmmss()}] ${col(`[${lvl.trim()}]`)} [${rec.module}]`;
  let text;
  if (levelName === "info" || levelName === "debug") {
    const kv = Object.entries(rec.fields).map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`).join(" ");
    text = `${head} ${rec.message}${kv ? "  " + kv : ""}${code ? `  [${code}]` : ""}`;
  } else {
    const L = [head];
    L.push(`Module   : ${rec.file}`, `Function : ${rec.fn === "-" ? "-" : rec.fn + "()"}`, `Location : ${rec.location}`);
    if (code) L.push(`Code     : ${code}${rec.kind ? `  (${rec.kind})` : ""}`);
    L.push(`Message  : ${rec.message}`);
    if (rec.reason) L.push(`Reason   : ${sanitize(rec.reason)}`);
    if (rec.action) L.push(`Action   : ${sanitize(rec.action)}`);
    const kv = Object.entries(rec.fields).map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`).join(" ");
    if (kv) L.push(`Context  : ${kv}`);
    if (err?.stack && (levelName === "error" || levelName === "fatal")) {
      const fr = appFrames(err.stack).slice(0, 6).map((f) => `    at ${cleanFn(f.fn) || "<anonim>"} (${f.file}:${f.line}:${f.col})`);
      L.push("Stack    :", ...(fr.length ? fr : String(err.stack).split("\n").slice(1, 4).map((s) => sanitize(s))));
    }
    text = L.join("\n");
  }
  try { state.sink(text, rec); } catch {}
  for (const h of state.hooks) { try { h(rec); } catch {} }
}

// ---------- API ----------
export const logger = {
  configure, classify, locate, sanitize, maskPhone, appFrames, parseStack,
  debug: (mod, msg, d) => emit("debug", mod, msg, d),
  info: (mod, msg, d) => emit("info", mod, msg, d),
  warn: (mod, msg, d) => emit("warn", mod, msg, d),
  error: (mod, msg, d) => emit("error", mod, msg, d),
  fatal: (mod, msg, d) => emit("fatal", mod, msg, d),
  /** Catat error dengan level otomatis dari klasifikasinya. Mengembalikan klasifikasi (untuk memilih pesan ke pengguna). */
  fail(mod, err, d = {}) {
    const cls = classify(err);
    const lv = d.level || KIND_LEVEL[cls.kind] || "error";
    emit(lv, mod, d.message || err?.message || cls.code, { ...d, err });
    return cls;
  },
  /** Pengganti `.catch(() => {})` / `catch {}`: error tidak hilang, tercatat (default debug, atau warn bila level diberikan). */
  swallow(tag, lv = "debug") {
    return (err) => emit(lv, "SWALLOWED", `${tag}: ${err?.message || err}`, { err, kind: "ignored" });
  },
  child: (mod) => ({
    debug: (m, d) => emit("debug", mod, m, d), info: (m, d) => emit("info", mod, m, d), warn: (m, d) => emit("warn", mod, m, d),
    error: (m, d) => emit("error", mod, m, d), fatal: (m, d) => emit("fatal", mod, m, d), fail: (e, d) => logger.fail(mod, e, d),
  }),
  _resetDedupe: () => seen.clear(),
};
export default logger;
