// Manajemen siklus hidup model Ollama: ketersediaan, ukuran, rantai fallback sadar-RAM, backoff kegagalan,
// pemastian SATU model termuat (bongkar + verifikasi lewat /api/ps), bongkar saat idle, riwayat pergantian.
import { logger } from "../logger.js";

const L = logger.child("MODEL");
export const norm = (n) => { const s = String(n || "").trim().toLowerCase(); return s.includes(":") ? s : s + ":latest"; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ring = (a, x, n) => { a.push(x); if (a.length > n) a.shift(); };

export class ModelManager {
  constructor({ client, models, downSec = 45, monitor = null, reserveMB = 400 } = {}) {
    Object.assign(this, { client, models, downSec, monitor, reserveMB });
    this.installed = new Map(); this.ok = false; this.tagsAt = 0; this.missingWarnAt = 0;
    this.down = new Map(); this.active = ""; this.verifiedAt = 0; this.loaded = [];
    this.switches = []; this.recent = []; this.durations = []; this.lastUse = null; this.lastUseAt = Date.now();
    this.stats = { switches: 0, downgrades: 0, unverifiedUnloads: 0, idleUnloads: 0 };
  }

  async refresh(force = false, maxAge = 60000) {
    if (!force && Date.now() - this.tagsAt < maxAge) return this.ok;
    try {
      const list = await this.client.tagsDetailed();
      this.installed = new Map(list.map((m) => [norm(m.name), m])); this.ok = true;
      const missing = Object.entries(this.models).filter(([, m]) => m && !this.installed.has(norm(m))).map(([r, m]) => `${r}=${m}`);
      if (missing.length && Date.now() - this.missingWarnAt > 600000) { this.missingWarnAt = Date.now(); L.warn("Model Ollama yang dikonfigurasi belum terpasang", { fn: "refresh", code: "MODEL_NOT_INSTALLED", missing: missing.join(","), reason: "Tag ada di ai.models tetapi tidak ada di `ollama list`.", action: "ollama pull <tag> atau sesuaikan ai.models; sementara dialihkan ke model lain." }); }
    } catch (e) { this.ok = false; L.fail(e, { fn: "refresh", message: "Gagal membaca daftar model Ollama", action: "Cek: systemctl status ollama" }); this.lastRefreshError = e; }
    this.tagsAt = Date.now();
    return this.ok;
  }
  has(m) { return this.installed.has(norm(m)); }
  sizeMB(m) { return this.installed.get(norm(m))?.sizeMB || 0; }
  isDown(m) { return (this.down.get(m)?.until || 0) > Date.now(); }

  order(role) {
    const M = this.models;
    const o = { light: [M.light, M.main, M.coder], main: [M.main, M.coder, M.light], coder: [M.coder, M.main, M.light], deep: [M.deep, M.main, M.coder, M.light] }[role] || [M.main];
    return [...new Set(o.filter(Boolean))];
  }
  /** Model pilihan pertama (tanpa pertimbangan RAM) — dipakai penjadwal untuk afinitas antrean. */
  firstChoice(role) { return this.order(role).find((m) => this.has(m) && !this.isDown(m)) || this.order(role)[0] || ""; }

  fits(model) {
    const sz = this.sizeMB(model);
    if (!sz || !this.monitor) return true;
    if (this.loaded.some((x) => norm(x.name) === norm(model))) return true;
    const freeable = this.loaded.reduce((a, x) => a + (x.sizeMB || this.sizeMB(x.name) || 0), 0); // akan dibongkar lebih dulu
    return this.monitor.availableMB() + freeable >= sz * 1.1 + this.reserveMB;
  }
  /** Rantai fallback: terpasang & tidak sedang gagal; yang muat di RAM didahulukan. */
  chain(role) {
    const cand = this.order(role).filter((m) => this.has(m) && !this.isDown(m));
    const fit = cand.filter((m) => this.fits(m)), unfit = cand.filter((m) => !this.fits(m));
    const out = [...fit, ...unfit];
    if (cand.length && out[0] !== cand[0]) {
      this.stats.downgrades++;
      L.warn(`RAM tidak cukup untuk ${cand[0]}; memakai ${out[0]}`, { fn: "chain", code: "LOW_MEMORY_DOWNGRADE", role, tersediaMB: this.monitor?.availableMB(), butuhMB: Math.round(this.sizeMB(cand[0]) * 1.1 + this.reserveMB), action: "Bebaskan RAM atau tambah swap; jawaban memakai model yang lebih kecil." });
    }
    return out;
  }

  fail(model, err) {
    const n = (this.down.get(model)?.n || 0) + 1;
    const secs = err?.kind === "http" && err.status === 404 ? this.downSec * 4 : Math.min(this.downSec * 2 ** (n - 1), 600);
    this.down.set(model, { n, until: Date.now() + secs * 1000 });
    if (err?.kind === "http" && err.status === 404) this.installed.delete(norm(model));
    L.warn(`Model ${model} ditandai gagal ${secs} dtk (kegagalan beruntun ke-${n})`, { fn: "fail", code: "MODEL_BACKOFF", model, action: "Dicoba lagi otomatis setelah jeda; model lain dipakai sementara." });
  }
  succeed(model) { this.down.delete(model); }

  /** Pastikan hanya `model` yang termuat di Ollama: bongkar yang lain lalu verifikasi lewat /api/ps. */
  async ensureSingleActive(model, { reason = "" } = {}) {
    const target = norm(model);
    if (this.active && norm(this.active) === target && Date.now() - this.verifiedAt < 15000) return { switched: false };
    let loaded;
    try { loaded = await this.client.psDetailed(); }
    catch (e) { L.warn("Gagal membaca model yang termuat (/api/ps); memakai status internal", { fn: "ensureSingleActive", err: e, code: "PS_FAILED" }); loaded = this.active && norm(this.active) !== target ? [{ name: this.active }] : []; }
    this.loaded = loaded;
    const others = loaded.filter((m) => norm(m.name) !== target);
    const t0 = Date.now();
    for (const m of others) { try { await this.client.unload(m.name); } catch (e) { L.warn(`Gagal membongkar model ${m.name}`, { fn: "ensureSingleActive", err: e, code: "MODEL_UNLOAD_FAILED", action: "Cek Ollama; OLLAMA_MAX_LOADED_MODELS=1 membantu." }); } }
    if (others.length) {
      let still = others;
      for (let i = 0; i < 10 && still.length; i++) {
        try { still = (await this.client.psDetailed()).filter((m) => norm(m.name) !== target); } catch { break; }
        if (still.length) await sleep(300);
      }
      if (still.length) { this.stats.unverifiedUnloads++; L.error("Model lama belum terbongkar setelah diminta; dua model mungkin termuat", { fn: "ensureSingleActive", code: "MODEL_UNLOAD_UNVERIFIED", masihTermuat: still.map((m) => m.name).join(","), action: "Set OLLAMA_MAX_LOADED_MODELS=1 di service Ollama dan restart." }); }
    }
    const prev = this.active;
    this.active = model; this.verifiedAt = Date.now();
    this.loaded = this.loaded.filter((m) => norm(m.name) === target);
    if (others.length || (prev && norm(prev) !== target)) {
      const rec = { t: Date.now(), from: others.map((m) => m.name).join(",") || prev, to: model, reason, unloadMs: Date.now() - t0 };
      ring(this.switches, rec, 50); this.stats.switches++;
      L.info("Pergantian model", { dari: rec.from, ke: model, alasan: reason, bongkarMs: rec.unloadMs });
    }
    return { switched: others.length > 0 };
  }

  recordUse(rec) {
    this.lastUseAt = Date.now(); this.lastUse = { ...rec, at: Date.now() };
    ring(this.recent, this.lastUse, 50);
    if (typeof rec.ms === "number") ring(this.durations, rec.ms, 200);
  }
  perf() {
    const d = [...this.durations].sort((a, b) => a - b);
    return { n: d.length, avgMs: d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : 0, p95Ms: d.length ? d[Math.min(d.length - 1, Math.floor(d.length * 0.95))] : 0, lastMs: this.durations.at(-1) || 0 };
  }

  /** Bongkar model bila idle (dipanggil DI DALAM antrean agar tidak berebut dengan inferensi). */
  async idleUnload(idleMs) {
    if (Date.now() - this.lastUseAt < idleMs) return false;
    let loaded; try { loaded = await this.client.psDetailed(); } catch { return false; }
    this.loaded = loaded;
    if (!loaded.length) { this.active = ""; return false; }
    for (const m of loaded) { try { await this.client.unload(m.name); } catch (e) { L.warn(`Gagal membongkar ${m.name} saat idle`, { err: e, code: "MODEL_UNLOAD_FAILED" }); return false; } }
    this.stats.idleUnloads++; L.info("Model dibongkar karena idle (RAM dibebaskan)", { fn: "idleUnload", code: "MODEL_IDLE_UNLOAD", model: loaded.map((m) => m.name).join(","), idleDtk: Math.round((Date.now() - this.lastUseAt) / 1000) });
    this.active = ""; this.loaded = [];
    return true;
  }

  snapshot() {
    const roles = {}; for (const [r, n] of Object.entries(this.models)) roles[r] = n || null;
    const models = Object.entries(this.models).filter(([, n]) => n).map(([role, name]) => ({ role, name, installed: this.has(name), sizeMB: this.sizeMB(name), cooling: this.isDown(name), active: !!this.active && norm(this.active) === norm(name), loaded: this.loaded.some((x) => norm(x.name) === norm(name)) }));
    return { ollamaUp: this.ok, active: this.active || null, loaded: this.loaded.map((m) => m.name), models, lastUse: this.lastUse, switches: this.switches.slice(-20).reverse(), recent: this.recent.slice(-15).reverse(), perf: this.perf(), stats: this.stats };
  }
}
