// Memori percakapan JSON: per kunci chat (pengguna / grup+pengguna), terbatas ukurannya,
// pesan asli disimpan (versi terkoreksi hanya sebagai tambahan), informasi sensitif disamarkan.
import fs from "node:fs";
import path from "node:path";
import { logger } from "../logger.js";

const RULES = [
  [/\b(sk|pk|rk)-[A-Za-z0-9_-]{16,}\b/g, "[kunci]"],
  [/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[kunci]"],
  [/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|gsk_[A-Za-z0-9]{20,})\b/g, "[kunci]"],
  [/\bbearer\s+[A-Za-z0-9._~+/=-]{16,}/gi, "bearer [token]"],
  [/\b(password|passwd|pwd|sandi|kata ?sandi|pin|otp|token|secret|api[_ -]?key)\s*[:=]\s*\S+/gi, "$1: [disamarkan]"],
  [/\b\d(?:[ -]?\d){12,18}\b/g, "[nomor]"], // kartu / NIK
];
export function redact(s) {
  let t = String(s ?? "");
  for (const [re, rep] of RULES) t = t.replace(re, rep);
  return t;
}

export class ChatMemory {
  constructor({ file, maxChats = 300, maxMessages = 24, maxMessageChars = 1200, maxBytes = 2097152, ttlDays = 30, saveDelayMs = 3000 } = {}) {
    Object.assign(this, { file, maxChats, maxMessages, maxMessageChars, maxBytes, ttlMs: ttlDays * 864e5, saveDelayMs });
    this.chats = new Map();
    this.timer = null;
    this.dirty = false;
    this.saving = false;
    this.load();
  }

  load() {
    if (!this.file) return;
    for (const f of [this.file, this.file + ".bak"]) {
      try {
        if (!fs.existsSync(f)) continue;
        const d = JSON.parse(fs.readFileSync(f, "utf8"));
        for (const [k, v] of Object.entries(d?.chats || {})) {
          if (v && Array.isArray(v.m)) this.chats.set(k, { u: Number(v.u) || Date.now(), lr: v.lr || "", m: v.m.filter((x) => x && typeof x.t === "string").slice(-this.maxMessages) });
        }
        this.prune();
        return;
      } catch (e) {
        logger.warn("MEMORY", "Berkas memori AI rusak/tidak terbaca; dipindah & dimulai dari kosong", { err: e, file: path.basename(f), code: "MEMORY_CORRUPT", action: "Berkas asli disimpan sebagai .corrupt-<waktu>; cek .bak." });
        try { fs.renameSync(f, f + ".corrupt-" + Date.now()); } catch (e2) { logger.warn("MEMORY", "Gagal memindahkan berkas rusak", { err: e2 }); }
      }
    }
  }

  #key(k) { return String(k ?? "").slice(0, 200); }
  #touch(key) {
    let c = this.chats.get(key);
    if (c) this.chats.delete(key); else c = { u: 0, lr: "", m: [] };
    c.u = Date.now();
    this.chats.set(key, c);
    return c;
  }

  has(key) { return (this.chats.get(this.#key(key))?.m.length || 0) > 0; }
  lastRole(key) { return this.chats.get(this.#key(key))?.lr || ""; }
  setLastRole(key, role) { const c = this.chats.get(this.#key(key)); if (c) { c.lr = role; this.#changed(); } }

  add(key, role, text, corrected) {
    const k = this.#key(key);
    if (!k || (role !== "user" && role !== "assistant")) return;
    const c = this.#touch(k);
    const msg = { r: role, t: redact(text).slice(0, this.maxMessageChars), ts: Date.now() };
    if (role === "user" && typeof corrected === "string" && corrected && corrected !== text) msg.c = redact(corrected).slice(0, this.maxMessageChars);
    c.m.push(msg);
    if (c.m.length > this.maxMessages) c.m.splice(0, c.m.length - this.maxMessages);
    this.prune(false);
    this.#changed();
  }

  /** Jendela riwayat untuk prompt: pesan terbaru yang muat dalam batas jumlah & karakter; selalu diawali pesan user. */
  window(key, { maxMessages = 8, maxChars = 3000 } = {}) {
    const c = this.chats.get(this.#key(key));
    if (!c || !maxMessages || !maxChars) return [];
    const out = []; let used = 0;
    for (let i = c.m.length - 1; i >= 0 && out.length < maxMessages; i--) {
      const text = c.m[i].c || c.m[i].t;
      if (used + text.length > maxChars && out.length) break;
      used += text.length;
      out.unshift({ role: c.m[i].r, content: text.slice(0, maxChars) });
    }
    while (out.length && out[0].role !== "user") out.shift();
    return out;
  }

  /** Teks ringkas untuk peringkas percakapan. */
  recentLines(key, n = 10) {
    const c = this.chats.get(this.#key(key));
    return (c?.m || []).slice(-n).map((m) => `${m.r === "user" ? "Pengguna" : "AI"}: ${m.t}`);
  }

  clear(key) {
    const k = this.#key(key);
    let n = 0;
    for (const x of [k, k + "#code"]) if (this.chats.delete(x)) n++;
    if (n) this.#changed();
    return n > 0;
  }
  /** Hapus semua riwayat yang kuncinya memuat teks tertentu (mis. nomor pengguna). */
  clearMatching(sub) {
    const s = String(sub || "");
    if (s.length < 5) return 0;
    let n = 0;
    for (const k of [...this.chats.keys()]) if (k.includes(s)) { this.chats.delete(k); n++; }
    if (n) this.#changed();
    return n;
  }

  prune(markDirty = true) {
    const now = Date.now();
    if (this.ttlMs > 0) for (const [k, c] of this.chats) if (now - c.u > this.ttlMs) this.chats.delete(k);
    while (this.chats.size > this.maxChats) this.chats.delete(this.chats.keys().next().value);
    if (markDirty) this.#changed();
  }

  stats() {
    let msgs = 0; for (const c of this.chats.values()) msgs += c.m.length;
    return { chats: this.chats.size, messages: msgs };
  }

  #serialize() {
    for (let i = 0; i < 6; i++) {
      const obj = { v: 1, chats: Object.fromEntries(this.chats) };
      const s = JSON.stringify(obj);
      if (s.length <= this.maxBytes || this.chats.size < 2) return s;
      const drop = Math.max(1, Math.ceil(this.chats.size * 0.1));
      for (let j = 0; j < drop; j++) this.chats.delete(this.chats.keys().next().value);
    }
    return JSON.stringify({ v: 1, chats: {} });
  }

  #changed() {
    this.dirty = true;
    if (this.timer || !this.file) return;
    this.timer = setTimeout(() => { this.timer = null; this.#saveAsync(); }, this.saveDelayMs);
    this.timer.unref?.();
  }
  async #saveAsync() {
    if (this.saving || !this.dirty) return;
    this.saving = true;
    try {
      const data = this.#serialize();
      this.dirty = false;
      await fs.promises.mkdir(path.dirname(this.file), { recursive: true });
      const tmp = this.file + ".tmp";
      await fs.promises.writeFile(tmp, data, { mode: 0o600 });
      try { await fs.promises.copyFile(this.file, this.file + ".bak"); } catch {}
      await fs.promises.rename(tmp, this.file);
    } catch (e) { this.dirty = true; logger.warn("MEMORY", "Gagal menyimpan memori AI (akan dicoba lagi)", { err: e, code: "MEMORY_SAVE_FAILED" }); } finally { this.saving = false; }
  }
  /** Simpan sinkron (dipanggil saat shutdown). */
  flush() {
    if (!this.file) return;
    clearTimeout(this.timer); this.timer = null;
    if (!this.dirty) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + ".tmp";
      fs.writeFileSync(tmp, this.#serialize(), { mode: 0o600 });
      try { fs.copyFileSync(this.file, this.file + ".bak"); } catch {}
      fs.renameSync(tmp, this.file);
      this.dirty = false;
    } catch (e) { logger.error("MEMORY", "Gagal menyimpan memori AI saat shutdown; riwayat terbaru bisa hilang", { err: e, code: "MEMORY_FLUSH_FAILED" }); }
  }
}
