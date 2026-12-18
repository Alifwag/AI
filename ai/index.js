// Orkestrator Multi-Model AI (Ollama): koreksi typo -> router -> antrean (satu inferensi) -> model manager -> memori.
import path from "node:path";
import crypto from "node:crypto";
import { resolveConfig } from "./config.js";
import { OllamaClient, OllamaError } from "./ollama.js";
import { TaskQueue } from "./queue.js";
import { ChatMemory } from "./memory.js";
import { routeIntent } from "./router.js";
import { correctText } from "./correct.js";
import { ModelManager, norm } from "./models.js";
import { SystemMonitor } from "./monitor.js";
import { buildDashboardData } from "./dashboard.js";
import { createApi } from "./api.js";
import { logger } from "../logger.js";

const L = logger.child("AI");

const nowWIB = () => new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "full", timeStyle: "short" });
const tooLarge = () => Object.assign(new Error("TOO_LARGE"), { code: "TOO_LARGE" });
const cancelled = (m = "dibatalkan") => Object.assign(new Error(m), { code: "CANCELLED" });
const fit = (s, max) => (s.length <= max ? s : s.slice(0, Math.floor(max * 0.7)) + "\n…[dipotong]…\n" + s.slice(-Math.floor(max * 0.3)));
const sha = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 16);

const CHAT_NOTE = "Pesan pengguna bisa memuat singkatan atau typo; pahami maksudnya dan jangan menyebut koreksi apa pun. " +
  "Ikuti gaya bahasa pengguna (santai bila pengguna santai). Jawab ringkas dan jelas; di WhatsApp pakai *tebal* (bukan **). " +
  "Bila pesan kurang jelas, beri jawaban terbaik lalu ajukan SATU pertanyaan klarifikasi singkat. Gunakan riwayat percakapan untuk memahami pertanyaan lanjutan.";
const MULTI_NOTE = "Pesan ini memuat beberapa pertanyaan. Jawab SEMUANYA secara berurutan dengan penomoran singkat (1., 2., ...); jangan ada yang terlewat.";
const CODE_NOTE = "Berikan kode di dalam blok ``` lalu penjelasan singkat. Jangan mengklaim sudah menjalankan atau menguji kode.";

export function createBrain({ cfg: rootCfg = {}, defaultSystem = "", dataDir = "data" } = {}) {
  const c = resolveConfig(rootCfg.ai);
  const brain = { enabled: false };
  if (!c.ollamaLocal) L.error("baseUrl Ollama harus lokal; modul AI Ollama dimatikan", { fn: "createBrain", code: "CONFIG_OLLAMA_NOT_LOCAL", reason: `ai.baseUrl="${c.baseUrl}" bukan 127.0.0.1/localhost.`, action: "Ubah ai.baseUrl ke http://127.0.0.1:11434/v1." });
  if (!c.enabled) return Object.assign(brain, stub());

  const client = new OllamaClient({ baseUrl: c.baseUrl, keepAlive: c.keepAlive, numCtx: c.numCtx });
  const mem = new ChatMemory({ ...c.memory, file: path.join(dataDir, path.basename(String(c.memory.file || "ai-memory.json"))) });
  const queue = new TaskQueue({ max: c.queueMax, maxWaitMs: c.queueWaitSec * 1000 });
  const monitor = c.ram.monitor ? new SystemMonitor({ intervalMs: c.ram.intervalSec * 1000, warnAvailMB: c.ram.warnAvailMB, critAvailMB: c.ram.critAvailMB }).start() : null;
  const mm = new ModelManager({ client, models: c.models, downSec: c.downSec, monitor, reserveMB: c.ram.reserveMB });
  const started = Date.now();
  const st = { requests: 0, ok: 0, failed: 0, fallthrough: 0, busy: 0, deduped: 0, cancelled: 0, queueTimeouts: 0, corrected: 0, modelCorrections: 0, tooLarge: 0, truncated: 0, lastFail: null, totalMs: 0, byModel: {}, byRole: {}, lastError: "" };
  const inference = { active: false, model: null, role: null, since: 0 };
  const inflight = new Map(); // kunci permintaan identik -> Promise (mencegah inferensi ganda)
  let ollamaDownUntil = 0, statusProvider = null, idleTimer = null;

  // Mulai kapan pun Ollama dinyatakan hidup lagi, jeda "down" dibatalkan oleh refresh yang berhasil.
  const refresh = async (force, maxAge) => { const ok = await mm.refresh(force, maxAge); if (ok) ollamaDownUntil = 0; else if (mm.lastRefreshError && ["down", "timeout"].includes(mm.lastRefreshError.kind)) ollamaDownUntil = Date.now() + c.downSec * 1000; return ok; };

  async function generate({ role, messages, maxTokens, temperature, deadline, signal, meta = {} }) {
    if (!(await refresh())) throw new OllamaError("down", "Ollama tidak merespons (daftar model gagal dibaca)");
    let models = mm.chain(role);
    if (!models.length) { await refresh(true); models = mm.chain(role); }
    if (models.length) L.info("Model dipilih", { role, model: models[0], urutan: models.join(">"), intent: meta.intent, alasan: meta.reason, pertanyaan: meta.questions, koreksi: meta.corrected, maxTokens });
    else L.error("Tidak ada model yang tersedia untuk role ini", { fn: "generate", code: "NO_MODEL_AVAILABLE", role, reason: "Semua model di rantai fallback tidak terpasang atau sedang ditandai gagal.", action: "Cek `ollama list` dan ai.models." });
    let last;
    for (const model of models) {
      if (last) L.warn("Fallback ke model berikutnya", { fn: "generate", code: "MODEL_FALLBACK", ke: model, role });
      for (let attempt = 0; attempt <= c.retries; attempt++) {
        if (signal?.aborted) throw cancelled();
        const left = deadline - Date.now();
        if (left < 2000) throw last || new OllamaError("timeout", "deadline");
        try {
          await mm.ensureSingleActive(model, { reason: `${meta.intent || role}: ${meta.reason || ""}` });
          Object.assign(inference, { active: true, model, role, since: Date.now() });
          const r = await client.chat({ model, messages, maxTokens, temperature, timeoutMs: left, signal });
          mm.succeed(model);
          return { ...r, model };
        } catch (e) {
          if (signal?.aborted) throw cancelled();
          last = e; st.lastError = `${e.kind || "err"}:${e.status || ""}`;
          L.fail(e, { fn: "generate", message: `Model ${model} gagal (percobaan ${attempt + 1}/${c.retries + 1})`, model, role });
          if (e.kind === "down") { ollamaDownUntil = Date.now() + c.downSec * 1000; mm.tagsAt = 0; if (attempt < c.retries) { await new Promise((r) => setTimeout(r, 500)); continue; } throw e; }
          if (e.kind === "http" && e.status === 404) { mm.fail(model, e); break; }
          if (e.kind === "aborted") throw e;
          if (e.kind === "timeout") { mm.fail(model, e); break; }
          if (e.kind === "http" && e.status >= 500) { try { await client.unload(model); } catch (e2) { L.warn(`Gagal membongkar ${model} setelah error server`, { fn: "generate", err: e2, code: "MODEL_UNLOAD_FAILED" }); } mm.active = ""; }
          if (attempt >= c.retries) { mm.fail(model, e); break; }
        } finally { inference.active = false; }
      }
    }
    throw last || new OllamaError("down", "no model");
  }

  const roleTokens = (role, intent, o) => Math.min(1500, o.maxTokens || (role === "coder" ? c.codeMaxTokens : role === "light" ? c.lightMaxTokens : intent === "complex" ? c.complexMaxTokens : c.maxTokens));

  // Koreksi dengan model 0.8B: hanya bila diaktifkan DAN teks tampak kacau (jarang).
  async function modelCorrect(text, deadline, signal) {
    if (!c.correct.useModel || !mm.chain("light").length) return null;
    try {
      const r = await generate({ role: "light", deadline: Math.min(deadline, Date.now() + 30000), maxTokens: 120, temperature: 0.1, signal, meta: { intent: "koreksi-typo" }, messages: [
        { role: "system", content: "Perbaiki typo dan ejaan pada pesan berikut tanpa mengubah maksud, bahasa, atau gaya santai penulis. Keluarkan HANYA teks hasil perbaikan." },
        { role: "user", content: text }] });
      const o = r.text.trim();
      if (o.length < text.length * 0.5 || o.length > text.length * 1.8 + 10) return null;
      st.modelCorrections++;
      return o;
    } catch (e) { if (e?.code === "CANCELLED") throw e; L.warn("Koreksi typo via model gagal; memakai teks asli", { fn: "modelCorrect", err: e }); return null; }
  }

  /** Tahap ringan (sinkron, tanpa inferensi): potong input, koreksi kamus, pilih role. Dipakai juga untuk afinitas antrean. */
  function plan(key, message, o) {
    const stateless = !!o.stateless, hkey = o.tag ? `${key}#${o.tag}` : key, chatMode = !stateless && o.tag !== "agen";
    let original = String(message ?? ""), truncatedInput = false;
    if (!stateless && original.length > c.maxInputChars) { truncatedInput = original.length; original = original.slice(0, c.maxInputChars) + "\n[pesan terlalu panjang; bagian akhir dipotong]"; }
    let text = original, info = { changed: 0, informal: false, garbled: 0 };
    if (c.correct.enabled && chatMode) { info = correctText(original); text = info.text; }
    const forceRole = o.role || (o.tag === "code" || o.tag === "agen" ? "coder" : undefined);
    const route = routeIntent(text, { forceRole, lastRole: stateless ? "" : mem.lastRole(hkey), hasDeep: !!c.models.deep, hasHistory: !stateless && mem.has(hkey) });
    if (stateless && route.role === "light") route.role = "main"; // tugas terstruktur tidak diserahkan ke 0.8B
    return { stateless, hkey, chatMode, original, text, info, route, truncatedInput, forceRole };
  }

  async function work(key, message, o, signal) {
    const t0 = Date.now();
    if (signal?.aborted) throw cancelled();
    const deadline = t0 + Math.min(900, o.timeoutSec || c.timeoutSec) * 1000;
    let p = plan(key, message, o);
    const { stateless, hkey, chatMode, original } = p;
    if (p.truncatedInput) L.warn("Pesan pengguna terlalu panjang; bagian akhir dipotong", { fn: "work", code: "INPUT_TRUNCATED", panjang: p.truncatedInput, batas: c.maxInputChars, action: "Naikkan ai.maxInputChars bila perlu (maks 8000)." });
    let { text, info, route } = p;
    if (c.correct.enabled && chatMode) {
      if (info.changed) st.corrected++;
      else if (info.garbled >= 2 && original.length <= 200) {
        const m = await modelCorrect(original, deadline, signal);
        if (m) { text = m; info = { ...info, changed: 1 }; route = routeIntent(text, { forceRole: p.forceRole, lastRole: stateless ? "" : mem.lastRole(hkey), hasDeep: !!c.models.deep, hasHistory: !stateless && mem.has(hkey) }); }
      }
    }

    // susun prompt (riwayat + anggaran konteks)
    let maxTokens = roleTokens(route.role, route.intent, o);
    const multi = chatMode && route.questions >= 2;
    if (multi && !o.maxTokens) maxTokens = Math.min(1500, Math.round(maxTokens * Math.min(2, 1 + 0.4 * (route.questions - 1))));
    const budget = Math.max(800, (c.numCtx - maxTokens - 200) * 3);
    let system = o.system || defaultSystem || "";
    if (chatMode) system += `\n${CHAT_NOTE}${info.informal ? " Pengguna sedang berbahasa santai." : ""} Waktu sekarang: ${nowWIB()} WIB.`;
    if (route.role === "coder" && chatMode) system += `\n${CODE_NOTE}`;
    if (multi) system += `\n${MULTI_NOTE}`;
    // Prompt terstruktur (sistem/stateless/agen) TIDAK boleh dipotong diam-diam: terlalu besar -> serahkan ke jalur lama.
    if (system.length > budget * 0.6) throw tooLarge();
    let user = text;
    if (user.length > budget - system.length - 200) {
      if (!chatMode) throw tooLarge();
      user = fit(text, Math.max(400, budget - system.length - 200));
    }
    const hist = stateless ? [] : mem.window(hkey, { maxMessages: c.historyMessages, maxChars: Math.max(0, Math.min(c.historyChars, budget - system.length - user.length - 200)) });
    const messages = [...(system ? [{ role: "system", content: system }] : []), ...hist, { role: "user", content: user }];

    const r = await generate({ role: route.role, messages, maxTokens, temperature: route.role === "main" ? 0.6 : 0.3, deadline, signal, meta: { intent: route.intent, reason: route.reason, questions: route.questions, corrected: info.changed } });
    let out = r.text;
    // Jawaban terpotong batas token: tutup blok kode yang menggantung & beri petunjuk (hanya chat/kode, bukan keluaran terstruktur)
    if (r.truncated && chatMode && !o.raw) {
      if ((out.match(/```/g) || []).length % 2 === 1) out += "\n```";
      out += "\n\n_(Jawaban terpotong karena batas panjang. Balas *lanjut* untuk melanjutkan.)_";
      st.truncated++;
      L.warn("Jawaban terpotong batas token", { fn: "work", code: "OUTPUT_TRUNCATED", model: r.model, maxTokens, action: "Pengguna dapat membalas 'lanjut'. Naikkan ai.maxTokens/codeMaxTokens bila sering." });
    }
    if (signal?.aborted) throw cancelled();

    // Riwayat dipakai bersama oleh semua model (kunci = chat, bukan model) sehingga konteks utuh saat model berganti.
    if (!stateless) {
      mem.add(hkey, "user", original, text);
      mem.add(hkey, "assistant", out);
      mem.setLastRole(hkey, route.role === "light" ? mem.lastRole(hkey) : route.role);
    }
    const ms = Date.now() - t0;
    st.ok++; st.totalMs += ms;
    st.byModel[r.model] = (st.byModel[r.model] || 0) + 1;
    st.byRole[route.role] = (st.byRole[route.role] || 0) + 1;
    mm.recordUse({ model: r.model, role: route.role, intent: route.intent, reason: route.reason, questions: route.questions, ms, ok: true });
    L.info("AI selesai", { model: r.model, role: route.role, ms, token: r.evalCount || undefined, terpotong: r.truncated || undefined });
    return { text: out, model: r.model, role: route.role, intent: route.intent, reason: route.reason, corrected: info.changed > 0, durationMs: ms };
  }

  async function runAsk(key, message, o) {
    const p0 = plan(String(key), message, o);
    L.info("AI mulai memproses", { mode: o.stateless ? "stateless" : "chat", tag: o.tag, panjang: String(message ?? "").length, antrean: queue.size });
    try {
      return await queue.run(({ signal }) => work(String(key), message, o, signal), {
        priority: o.background ? -5 : o.priority || 0, rejectIfFull: !o.isOwner, affinity: mm.firstChoice(p0.route.role),
        key: p0.hkey, signal: o.signal, maxWaitMs: c.queueWaitSec * 1000,
      });
    } catch (e) {
      const fail = (cls) => mm.recordUse({ model: "-", role: p0.route.role, intent: p0.route.intent, reason: p0.route.reason, ok: false, code: cls, ms: undefined });
      if (e?.code === "BUSY") { st.busy++; fail("QUEUE_FULL"); L.warn("Antrean AI penuh; permintaan ditolak", { fn: "ask", code: "QUEUE_FULL", antrean: queue.size, batas: c.queueMax, action: "Pengguna diminta mengulang. Naikkan ai.queueMax bila CPU masih longgar." }); throw e; }
      if (e?.code === "QUEUE_TIMEOUT") { st.busy++; st.queueTimeouts++; fail("QUEUE_TIMEOUT"); L.warn("Permintaan dibuang: terlalu lama menunggu di antrean", { fn: "ask", code: "QUEUE_TIMEOUT", batasDtk: c.queueWaitSec, action: "Beban AI terlalu tinggi; naikkan ai.queueWaitSec atau kurangi pemakaian." }); throw Object.assign(new Error("BUSY"), { code: "BUSY" }); }
      if (e?.code === "CANCELLED") { st.cancelled++; L.info("Permintaan AI dibatalkan (sudah tidak relevan)", { fn: "ask", code: "REQUEST_CANCELLED", alasan: e.message }); throw e; }
      if (e?.code === "TOO_LARGE") { st.tooLarge++; st.fallthrough++; L.warn("Prompt melebihi anggaran konteks; memakai jalur lama", { fn: "ask", code: "REQUEST_TOO_LARGE", numCtx: c.numCtx }); return null; }
      st.failed++; st.fallthrough++;
      if (e?.kind === "aborted") return null;
      const cls = L.fail(e, { fn: "ask", message: "Ollama gagal menjawab; memakai jalur cadangan (cloud/model lokal)", action: undefined });
      st.lastFail = { code: cls.code, kind: cls.kind, at: Date.now() };
      fail(cls.code);
      return null;
    }
  }

  /**
   * Dipanggil dari askAI0. Mengembalikan {text,...} atau null bila Ollama/model tidak tersedia (pemanggil memakai jalur lama).
   * Melempar: BUSY (antrean penuh / menunggu terlalu lama), CANCELLED (dibatalkan; jangan dijawab).
   */
  async function ask(key, message, o = {}) {
    st.requests++;
    if (Date.now() < ollamaDownUntil) {
      st.fallthrough++; st.lastFail = { code: "OLLAMA_DOWN", kind: "temporary", at: Date.now() };
      L.debug("Ollama sedang ditandai down; dilewati sementara", { fn: "ask", code: "OLLAMA_DOWN", sisaDetik: Math.ceil((ollamaDownUntil - Date.now()) / 1000) });
      return null;
    }
    // Pencegah inferensi ganda: permintaan identik (chat+pesan sama) yang sedang berjalan memakai hasil yang sama.
    const dk = c.coalesce && !o.noCoalesce ? `${o.tag ? key + "#" + o.tag : key}|${o.stateless ? 1 : 0}|${o.role || ""}|${sha(String(message ?? "") + "|" + (o.system ? sha(String(o.system)) : ""))}` : null;
    if (dk && inflight.has(dk)) {
      st.deduped++;
      L.info("Permintaan identik sedang diproses; tidak diinferensi dua kali", { fn: "ask", code: "DUPLICATE_INFERENCE_PREVENTED" });
      return inflight.get(dk);
    }
    const pr = runAsk(key, message, o);
    if (dk) { inflight.set(dk, pr); pr.then(() => inflight.delete(dk), () => inflight.delete(dk)); }
    return pr;
  }

  /** Untuk API internal: kegagalan dilempar sebagai UNAVAILABLE. */
  async function chat(message, { user = "default", reset = false, role } = {}) {
    const key = `api:${user}`;
    if (reset) { cancel(key); mem.clear(key); }
    const r = await ask(key, message, { role, system: defaultSystem, isOwner: false });
    if (!r) throw Object.assign(new Error("UNAVAILABLE"), { code: "UNAVAILABLE" });
    return r;
  }

  /** Batalkan permintaan yang masih menunggu/berjalan untuk sebuah chat (mis. saat riwayat direset). */
  const cancel = (key, reason = "riwayat direset") => queue.cancelKey((k) => k === key || k === key + "#code" || k === key + "#agen", reason);

  async function health() {
    const ok = await refresh(false, 10000);
    let loaded = [];
    if (ok) { try { loaded = await client.ps(); } catch (e) { L.warn("Gagal membaca /api/ps", { fn: "health", err: e, code: "PS_FAILED" }); } }
    return { ok, ollama: ok ? "up" : "down", loaded, queue: queue.size, uptimeSec: Math.round((Date.now() - started) / 1000) };
  }
  async function models() {
    const ok = await refresh(true);
    const out = {};
    for (const [role, name] of Object.entries(c.models)) {
      if (!name) { out[role] = { model: null, status: "dilewati" }; continue; }
      out[role] = { model: name, available: ok ? mm.has(name) : null, cooling: mm.isDown(name), sizeMB: mm.sizeMB(name) || undefined };
    }
    return { ollama: ok ? "up" : "down", active: mm.active || null, models: out, installed: ok ? [...mm.installed.keys()] : [] };
  }
  const stats = () => ({
    uptimeSec: Math.round((Date.now() - started) / 1000), ...st, queue: queue.size,
    avgMs: st.ok ? Math.round(st.totalMs / st.ok) : 0, memory: mem.stats(),
    scheduler: { ...queue.stats, switchesAvoided: queue.stats.reordered }, modelSwitches: mm.stats.switches, downgrades: mm.stats.downgrades,
  });
  const dashboard = () => buildDashboardData({ c, mm, monitor, queue, st, inference, mem, started, external: (() => { try { return statusProvider?.() || {}; } catch (e) { L.warn("statusProvider gagal", { err: e }); return {}; } })() });

  // Bongkar model saat idle (di dalam antrean agar tidak berebut dengan inferensi).
  if (c.idleUnloadSec > 0) {
    idleTimer = setInterval(() => { if (queue.size === 0 && Date.now() - mm.lastUseAt > c.idleUnloadSec * 1000) queue.run(() => mm.idleUnload(c.idleUnloadSec * 1000), { priority: -100, rejectIfFull: false, key: "__idle" }).catch((e) => e?.code !== "CANCELLED" && L.warn("Bongkar idle gagal", { err: e })); }, Math.min(30000, Math.max(1000, c.idleUnloadSec * 250)));
    idleTimer.unref?.();
  }

  let api = null;
  Object.assign(brain, {
    enabled: true, config: c,
    ask, chat, cancel, health, models, stats, dashboard,
    /** Seperti dashboard() tetapi menyegarkan status Ollama dulu (agar tidak menampilkan "mati" sebelum permintaan pertama). */
    dashboardLive: async () => { await refresh(false, 10000); try { mm.loaded = await client.psDetailed(); } catch { /* status termuat memakai data terakhir */ } return dashboard(); },
    has: (key) => mem.has(key) || mem.has(key + "#code"),
    remember: (key, q, a) => { mem.add(key, "user", q); mem.add(key, "assistant", a); },
    recentLines: (key, n) => mem.recentLines(key, n),
    history: (key) => mem.window(key, { maxMessages: c.historyMessages, maxChars: c.historyChars }),
    clear: (key) => mem.clear(key),
    clearMatching: (sub) => mem.clearMatching(sub),
    busy: () => queue.size > 0,
    /** Kegagalan Ollama terakhir (<60 dtk) agar pemanggil bisa memberi pesan yang tepat ke pengguna. */
    recentFail: () => (st.lastFail && Date.now() - st.lastFail.at < 60000 ? st.lastFail : null),
    setStatusProvider: (fn) => { statusProvider = fn; },
    flush: () => mem.flush(),
    close: () => { monitor?.stop(); clearInterval(idleTimer); },
    _internals: { mm, queue, monitor, st, inference },
    startApi: () => { if (!c.api.enabled || api) return api; api = createApi({ brain, cfg: c.api, maxInputChars: c.maxInputChars, dataDir }); return api; },
    stopApi: () => { try { api?.server.closeAllConnections?.(); api?.server.close(); } catch {} api = null; },
  });
  return brain;
}

function stub() {
  const no = async () => { throw new Error("UNAVAILABLE"); };
  return { ask: async () => null, chat: no, cancel: () => 0, dashboardLive: async () => ({ enabled: false }), health: async () => ({ ok: false, ollama: "off" }), models: async () => ({ ollama: "off" }), stats: () => ({}), dashboard: () => ({ enabled: false }),
    has: () => false, history: () => [], recentFail: () => null, setStatusProvider() {}, close() {}, remember() {}, recentLines: () => [], clear: () => false, clearMatching: () => 0, busy: () => false, flush() {}, startApi: () => null, stopApi() {} };
}
