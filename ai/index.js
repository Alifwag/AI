// Orkestrator Multi-Model AI (Ollama): router, koreksi typo, memori, antrean, fallback.
import path from "node:path";
import { resolveConfig } from "./config.js";
import { OllamaClient, OllamaError } from "./ollama.js";
import { TaskQueue } from "./queue.js";
import { ChatMemory } from "./memory.js";
import { routeIntent } from "./router.js";
import { correctText } from "./correct.js";
import { createApi } from "./api.js";
import { logger } from "../logger.js";

const L = logger.child("AI");

const norm = (n) => { const s = String(n || "").trim().toLowerCase(); return s.includes(":") ? s : s + ":latest"; };
const nowWIB = () => new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "full", timeStyle: "short" });
const tooLarge = () => Object.assign(new Error("TOO_LARGE"), { code: "TOO_LARGE" });
const fit = (s, max) => (s.length <= max ? s : s.slice(0, Math.floor(max * 0.7)) + "\n…[dipotong]…\n" + s.slice(-Math.floor(max * 0.3)));

const CHAT_NOTE = "Pesan pengguna bisa memuat singkatan atau typo; pahami maksudnya dan jangan menyebut koreksi apa pun. " +
  "Ikuti gaya bahasa pengguna (santai bila pengguna santai). Jawab ringkas dan jelas; di WhatsApp pakai *tebal* (bukan **). " +
  "Bila pesan kurang jelas, beri jawaban terbaik lalu ajukan SATU pertanyaan klarifikasi singkat. Gunakan riwayat percakapan untuk memahami pertanyaan lanjutan.";
const MULTI_NOTE = "Pesan ini memuat beberapa pertanyaan. Jawab SEMUANYA secara berurutan dengan penomoran singkat (1., 2., ...); jangan ada yang terlewat.";
const CODE_NOTE = "Berikan kode di dalam blok ``` lalu penjelasan singkat. Jangan mengklaim sudah menjalankan atau menguji kode.";

export function createBrain({ cfg: rootCfg = {}, defaultSystem = "", dataDir = "data", log = console } = {}) {
  const c = resolveConfig(rootCfg.ai);
  const brain = { enabled: false };
  if (!c.ollamaLocal) L.error("baseUrl Ollama harus lokal; modul AI Ollama dimatikan", { fn: "createBrain", code: "CONFIG_OLLAMA_NOT_LOCAL", reason: `ai.baseUrl="${c.baseUrl}" bukan 127.0.0.1/localhost.`, action: "Ubah ai.baseUrl ke http://127.0.0.1:11434/v1." });
  if (!c.enabled) return Object.assign(brain, stub());

  const client = new OllamaClient({ baseUrl: c.baseUrl, keepAlive: c.keepAlive, numCtx: c.numCtx });
  const mem = new ChatMemory({ ...c.memory, file: path.join(dataDir, path.basename(String(c.memory.file || "ai-memory.json"))) });
  const queue = new TaskQueue({ max: c.queueMax });
  const started = Date.now();
  const st = { requests: 0, ok: 0, failed: 0, fallthrough: 0, busy: 0, corrected: 0, modelCorrections: 0, tooLarge: 0, truncated: 0, lastFail: null, totalMs: 0, byModel: {}, byRole: {}, lastError: "" };
  const avail = { at: 0, set: new Set(), ok: false };
  const down = new Map(); // model -> sampai kapan dilewati
  let ollamaDownUntil = 0, active = "", synced = false, missingWarnAt = 0;

  async function refreshTags(force = false, maxAge = 60000) {
    if (!force && Date.now() - avail.at < maxAge) return avail.ok;
    try {
      avail.set = new Set((await client.tags()).map(norm)); avail.ok = true; ollamaDownUntil = 0;
      const missing = Object.entries(c.models).filter(([, m]) => m && !avail.set.has(norm(m))).map(([r, m]) => `${r}=${m}`);
      if (missing.length && Date.now() - missingWarnAt > 600000) { missingWarnAt = Date.now(); L.warn("Model Ollama yang dikonfigurasi belum terpasang", { fn: "refreshTags", code: "MODEL_NOT_INSTALLED", missing: missing.join(","), reason: "Tag ada di ai.models tetapi tidak ada di `ollama list`.", action: "ollama pull <tag> atau sesuaikan ai.models; sementara dialihkan ke model lain." }); }
    } catch (e) { avail.ok = false; if (e.kind === "down" || e.kind === "timeout") ollamaDownUntil = Date.now() + c.downSec * 1000; L.fail(e, { fn: "refreshTags", message: "Gagal membaca daftar model Ollama", action: "Cek: systemctl status ollama" }); }
    avail.at = Date.now();
    return avail.ok;
  }

  function chain(role) {
    const M = c.models;
    const order = { light: [M.light, M.main, M.coder], main: [M.main, M.coder, M.light], coder: [M.coder, M.main, M.light], deep: [M.deep, M.main, M.coder, M.light] }[role] || [M.main];
    return [...new Set(order.filter(Boolean))].filter((m) => avail.set.has(norm(m)) && (down.get(m) || 0) <= Date.now());
  }

  // Pastikan hanya satu model termuat: bongkar model aktif sebelumnya sebelum pindah.
  async function activate(model) {
    if (!synced) {
      synced = true;
      try { for (const m of await client.ps()) if (norm(m) !== norm(model)) await client.unload(m).catch(() => {}); } catch {}
      active = model;
      return;
    }
    if (active && norm(active) !== norm(model)) await client.unload(active).catch(() => {});
    active = model;
  }

  async function generate({ role, messages, maxTokens, temperature, deadline, signal, meta = {} }) {
    if (!(await refreshTags())) throw new OllamaError("down", "Ollama tidak merespons (daftar model gagal dibaca)");
    let models = chain(role);
    if (!models.length) { await refreshTags(true); models = chain(role); }
    if (models.length) L.info("Model dipilih", { role, model: models[0], urutan: models.join(">"), intent: meta.intent, alasan: meta.reason, pertanyaan: meta.questions, koreksi: meta.corrected, maxTokens });
    else L.error("Tidak ada model yang tersedia untuk role ini", { fn: "generate", code: "NO_MODEL_AVAILABLE", role, reason: "Semua model di rantai fallback tidak terpasang atau sedang ditandai gagal.", action: "Cek `ollama list` dan ai.models." });
    let last;
    for (const model of models) {
      if (last) L.warn("Fallback ke model berikutnya", { fn: "generate", code: "MODEL_FALLBACK", ke: model, role });
      for (let attempt = 0; attempt <= c.retries; attempt++) {
        const left = deadline - Date.now();
        if (left < 2000) throw last || new OllamaError("timeout", "deadline");
        try {
          await activate(model);
          const r = await client.chat({ model, messages, maxTokens, temperature, timeoutMs: left, signal });
          return { ...r, model };
        } catch (e) {
          last = e; st.lastError = `${e.kind || "err"}:${e.status || ""}`;
          L.fail(e, { fn: "generate", message: `Model ${model} gagal (percobaan ${attempt + 1}/${c.retries + 1})`, model, role });
          if (e.kind === "down") { ollamaDownUntil = Date.now() + c.downSec * 1000; avail.at = 0; if (attempt < c.retries) { await new Promise((r) => setTimeout(r, 500)); continue; } throw e; }
          if (e.kind === "http" && e.status === 404) { avail.set.delete(norm(model)); down.set(model, Date.now() + c.downSec * 1000 * 4); break; }
          if (e.kind === "aborted") throw e;
          if (e.kind === "timeout") { down.set(model, Date.now() + c.downSec * 1000); break; }
          if (attempt >= c.retries) { down.set(model, Date.now() + c.downSec * 1000); break; }
        }
      }
    }
    throw last || new OllamaError("down", "no model");
  }

  const roleTokens = (role, intent, o) => Math.min(1500, o.maxTokens || (role === "coder" ? c.codeMaxTokens : role === "light" ? c.lightMaxTokens : intent === "complex" ? c.complexMaxTokens : c.maxTokens));

  // Koreksi dengan model 0.8B: hanya bila diaktifkan DAN teks tampak kacau (jarang).
  async function modelCorrect(text, deadline) {
    if (!c.correct.useModel || !chain("light").length) return null;
    try {
      const r = await generate({ role: "light", deadline: Math.min(deadline, Date.now() + 30000), maxTokens: 120, temperature: 0.1, messages: [
        { role: "system", content: "Perbaiki typo dan ejaan pada pesan berikut tanpa mengubah maksud, bahasa, atau gaya santai penulis. Keluarkan HANYA teks hasil perbaikan." },
        { role: "user", content: text }] });
      const o = r.text.trim();
      if (o.length < text.length * 0.5 || o.length > text.length * 1.8 + 10) return null;
      st.modelCorrections++;
      return o;
    } catch { return null; }
  }

  async function work(key, message, o) {
    const t0 = Date.now();
    const stateless = !!o.stateless;
    const deadline = t0 + Math.min(900, o.timeoutSec || c.timeoutSec) * 1000;
    let original = String(message ?? "");
    if (!stateless && original.length > c.maxInputChars) {
      L.warn("Pesan pengguna terlalu panjang; bagian akhir dipotong", { fn: "work", code: "INPUT_TRUNCATED", panjang: original.length, batas: c.maxInputChars, action: "Naikkan ai.maxInputChars bila perlu (maks 8000)." });
      original = original.slice(0, c.maxInputChars) + "\n[pesan terlalu panjang; bagian akhir dipotong]";
    }
    const hkey = o.tag ? `${key}#${o.tag}` : key;
    const chatMode = !stateless && o.tag !== "agen";

    // 1) koreksi lokal (tanpa inferensi) untuk chat biasa & kode
    let text = original, info = { changed: 0, informal: false, garbled: 0 };
    if (c.correct.enabled && chatMode) {
      info = correctText(original);
      text = info.text;
      if (info.changed) st.corrected++;
      else if (info.garbled >= 2 && original.length <= 200) { const m = await modelCorrect(original, deadline); if (m) { text = m; info.changed = 1; } }
    }

    // 2) pilih model berdasarkan maksud
    const forceRole = o.role || (o.tag === "code" || o.tag === "agen" ? "coder" : undefined);
    const route = routeIntent(text, { forceRole, lastRole: stateless ? "" : mem.lastRole(hkey), hasDeep: !!c.models.deep, hasHistory: !stateless && mem.has(hkey) });
    if (stateless && route.role === "light") route.role = "main"; // tugas terstruktur tidak diserahkan ke 0.8B

    // 3) susun prompt (riwayat + anggaran konteks)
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

    // 4) generate (fallback model & retry ada di dalam)
    const r = await generate({ role: route.role, messages, maxTokens, temperature: route.role === "main" ? 0.6 : 0.3, deadline, meta: { intent: route.intent, reason: route.reason, questions: route.questions, corrected: info.changed } });
    let out = r.text;
    // Jawaban terpotong batas token: tutup blok kode yang menggantung & beri petunjuk (hanya chat/kode, bukan keluaran terstruktur)
    if (r.truncated && chatMode && !o.raw) {
      if ((out.match(/```/g) || []).length % 2 === 1) out += "\n```";
      out += "\n\n_(Jawaban terpotong karena batas panjang. Balas *lanjut* untuk melanjutkan.)_";
      st.truncated++;
      L.warn("Jawaban terpotong batas token", { fn: "work", code: "OUTPUT_TRUNCATED", model: r.model, maxTokens, action: "Pengguna dapat membalas 'lanjut'. Naikkan ai.maxTokens/codeMaxTokens bila sering." });
    }

    if (!stateless) {
      mem.add(hkey, "user", original, text);
      mem.add(hkey, "assistant", out);
      mem.setLastRole(hkey, route.role === "light" ? mem.lastRole(hkey) : route.role);
    }
    const ms = Date.now() - t0;
    st.ok++; st.totalMs += ms;
    st.byModel[r.model] = (st.byModel[r.model] || 0) + 1;
    st.byRole[route.role] = (st.byRole[route.role] || 0) + 1;
    L.info("AI selesai", { model: r.model, role: route.role, ms, token: r.evalCount || undefined, terpotong: r.truncated || undefined });
    return { text: out, model: r.model, role: route.role, intent: route.intent, corrected: info.changed > 0, durationMs: ms };
  }

  /**
   * Dipanggil dari askAI0. Mengembalikan {text,...} atau null bila Ollama/model tidak tersedia
   * (pemanggil lalu memakai jalur lama). Melempar Error("BUSY") bila antrean penuh.
   */
  async function ask(key, message, o = {}) {
    st.requests++;
    if (Date.now() < ollamaDownUntil) {
      st.fallthrough++; st.lastFail = { code: "OLLAMA_DOWN", kind: "temporary", at: Date.now() };
      L.debug("Ollama sedang ditandai down; dilewati sementara", { fn: "ask", code: "OLLAMA_DOWN", sisaDetik: Math.ceil((ollamaDownUntil - Date.now()) / 1000) });
      return null;
    }
    L.info("AI mulai memproses", { mode: o.stateless ? "stateless" : "chat", tag: o.tag, panjang: String(message ?? "").length, antrean: queue.size });
    try {
      return await queue.run(() => work(String(key), message, o), { priority: o.priority || 0, rejectIfFull: !o.isOwner });
    } catch (e) {
      if (e?.code === "BUSY") { st.busy++; L.warn("Antrean AI penuh; permintaan ditolak", { fn: "ask", code: "QUEUE_FULL", antrean: queue.size, batas: c.queueMax, action: "Pengguna diminta mengulang. Naikkan ai.queueMax bila CPU masih longgar." }); throw e; }
      if (e?.code === "TOO_LARGE") { st.tooLarge++; st.fallthrough++; L.warn("Prompt melebihi anggaran konteks; memakai jalur lama", { fn: "ask", code: "REQUEST_TOO_LARGE", numCtx: c.numCtx }); return null; }
      st.failed++; st.fallthrough++;
      if (e?.kind === "aborted") return null;
      const cls = L.fail(e, { fn: "ask", message: "Ollama gagal menjawab; memakai jalur cadangan (cloud/model lokal)", action: undefined });
      st.lastFail = { code: cls.code, kind: cls.kind, at: Date.now() };
      return null;
    }
  }

  /** Untuk API internal: kegagalan dilempar sebagai UNAVAILABLE. */
  async function chat(message, { user = "default", reset = false, role } = {}) {
    const key = `api:${user}`;
    if (reset) mem.clear(key);
    const r = await ask(key, message, { role, system: defaultSystem, isOwner: false });
    if (!r) throw Object.assign(new Error("UNAVAILABLE"), { code: "UNAVAILABLE" });
    return r;
  }

  async function health() {
    const ok = await refreshTags(false, 10000);
    let loaded = [];
    if (ok) { try { loaded = await client.ps(); } catch {} }
    return { ok, ollama: ok ? "up" : "down", loaded, queue: queue.size, uptimeSec: Math.round((Date.now() - started) / 1000) };
  }
  async function models() {
    const ok = await refreshTags(true);
    const out = {};
    for (const [role, name] of Object.entries(c.models)) {
      if (!name) { out[role] = { model: null, status: "dilewati" }; continue; }
      out[role] = { model: name, available: ok ? avail.set.has(norm(name)) : null, cooling: (down.get(name) || 0) > Date.now() };
    }
    return { ollama: ok ? "up" : "down", active: active || null, models: out, installed: ok ? [...avail.set] : [] };
  }
  const stats = () => ({
    uptimeSec: Math.round((Date.now() - started) / 1000), ...st, queue: queue.size,
    avgMs: st.ok ? Math.round(st.totalMs / st.ok) : 0, memory: mem.stats(),
  });

  let api = null;
  Object.assign(brain, {
    enabled: true, config: c,
    ask, chat, health, models, stats,
    has: (key) => mem.has(key) || mem.has(key + "#code"),
    remember: (key, q, a) => { mem.add(key, "user", q); mem.add(key, "assistant", a); },
    recentLines: (key, n) => mem.recentLines(key, n),
    history: (key) => mem.window(key, { maxMessages: c.historyMessages, maxChars: c.historyChars }),
    clear: (key) => mem.clear(key),
    clearMatching: (sub) => mem.clearMatching(sub),
    busy: () => queue.size > 0,
    /** Kegagalan Ollama terakhir (<60 dtk) agar pemanggil bisa memberi pesan yang tepat ke pengguna. */
    recentFail: () => (st.lastFail && Date.now() - st.lastFail.at < 60000 ? st.lastFail : null),
    flush: () => mem.flush(),
    startApi: () => { if (!c.api.enabled || api) return api; api = createApi({ brain, cfg: c.api, maxInputChars: c.maxInputChars, dataDir, log }); return api; },
    stopApi: () => { try { api?.server.closeAllConnections?.(); api?.server.close(); } catch {} api = null; },
  });
  return brain;
}

function stub() {
  const no = async () => { throw new Error("UNAVAILABLE"); };
  return { ask: async () => null, chat: no, health: async () => ({ ok: false, ollama: "off" }), models: async () => ({ ollama: "off" }), stats: () => ({}),
    has: () => false, history: () => [], recentFail: () => null, remember() {}, recentLines: () => [], clear: () => false, clearMatching: () => 0, busy: () => false, flush() {}, startApi: () => null, stopApi() {} };
}
