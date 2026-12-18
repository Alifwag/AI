// AI lokal (tanpa API key) + bot WhatsApp dalam 1 proses, cocok untuk Pterodactyl.
import fs from "node:fs";
import nodeCrypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import dns from "node:dns/promises";
import net from "node:net";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import path from "node:path";
import os from "node:os";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
  downloadMediaMessage,
} from "@whiskeysockets/baileys";
import pino from "pino";
import { createBrain } from "./ai/index.js";
import { logger } from "./logger.js";
import { createMessageGuard, createUserQueue, isPureGreeting } from "./msgguard.js";
import * as updater from "./updater.js";

let getLlama = null, LlamaChatSession = null, LLAMA_ERR = "";
try { ({ getLlama, LlamaChatSession } = await import("node-llama-cpp")); } catch (e) { LLAMA_ERR = String(e.message || e); }

// ---------- Konfigurasi (config.json) ----------
const cfg = {
  botNumber: "",
  prefix: ".",
  autoPrivate: true,
  model: "0.5b",
  threads: 1,
  contextSize: 1024,
  maxTokens: 150,
  maxQueue: 5,
  maxHistory: 6,
  codeMaxTokens: 300,
  ownerNumber: "",
  cooldownSec: 3,
  autoSearch: true,
  voiceLang: "id",
  voiceMaxChars: 500,
  rejectCalls: true,
  geminiKey: "",
  geminiModel: "gemini-flash-latest",
  geminiSearch: true,
  geminiTts: true,
  geminiTtsModel: "gemini-2.5-flash-preview-tts",
  groqKey: "",
  groqModel: "openai/gpt-oss-120b",
  groqSttModel: "whisper-large-v3-turbo",
  sttLang: "id",
  openrouterKey: "",
  openrouterModel: "",
  cloudMaxTokens: 900,
  cloudHistory: 12,
  voiceChat: true,
  agent: true,
  docDefault: "pdf",
  cacheMax: 2000,
  voiceDefault: "lembut",
  statusAudience: "kontak",
  localServerUrl: "",
  localServerModel: "",
  localServerKey: "",
  localServerTimeoutSec: 180,
  autoTune: true,
  githubToken: "",
  githubDefaultRepo: "",
  githubAllowedRepos: [],
  githubBranch: "main",
  githubMaxMB: 20,
  logChats: true,
  logOptOut: true,
  retentionDays: 0,
  userLogMaxMB: 50,
  saveMedia: false,
  userMediaMaxMB: 300,
  privacyNotice: true,
  silentOnArchive: true,
  silentOnMute: true,
  silentOnBlock: true,
  floodMax: 8,
  floodWindowSec: 10,
  floodMuteMin: 5,
  floodBanStrikes: 3,
  markRead: true,
  reactions: true,
  humanDelayMs: 1200,
  chatCache: true,
  chatCacheHours: 12,
  mrMaxChunks: 12,
  autoIndex: true,
  autoSummary: true,
  summaryEvery: 5,
  embedModel: "Xenova/multilingual-e5-small",
  semThreshold: 0.84,
  docMaxTokens: 800,
  docSections: 5,
  docSectionTokens: 220,
  sandbox: true,
  sandboxInGroups: false,
  sandboxIsolation: "auto",
  sandboxGuard: true,
  sandboxAutoSend: true,
  sandboxTimeoutSec: 60,
  sandboxMemMB: 1500,
  sandboxDiskMB: 2000,
  agentSteps: 8,
  agentTokens: 500,
  useCloud: false,
  botName: "Nova",
  creator: "",
  sttModel: "Xenova/whisper-base",
  ttsModel: "Xenova/mms-tts-ind",
  captionModel: "Xenova/vit-gpt2-image-captioning",
  ocrLang: "ind+eng",
  ttsWebFallback: true,
  allowExternalImage: false,
  genTimeoutSec: 150,
  systemPrompt: "",
  ...JSON.parse(fs.readFileSync(path.resolve("config.json"), "utf8")),
};

function hostInfo() {
  const rd = (f) => { try { return fs.readFileSync(f, "utf8").trim(); } catch { return ""; } };
  let cores = 1;
  try { cores = os.cpus().length || (typeof os.availableParallelism === "function" ? os.availableParallelism() : 1) || 1; } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:128)", { err: e }); }
  const cm = rd("/sys/fs/cgroup/cpu.max");
  let cpuLimit = null;
  if (cm) { const [q, p] = cm.split(" "); if (q !== "max" && Number(p) > 0) cpuLimit = Math.round((Number(q) / Number(p)) * 100) / 100; }
  const mraw = Number(rd("/sys/fs/cgroup/memory.max") || rd("/sys/fs/cgroup/memory/memory.limit_in_bytes"));
  const memMB = Number.isFinite(mraw) && mraw > 0 && mraw < 1e15 ? Math.round(mraw / 1048576) : Math.round(os.totalmem() / 1048576);
  return { cores, cpuLimit, memMB };
}
function detectPlatform(env = process.env, exists = fs.existsSync, plat = process.platform) {
  if ((env.PREFIX && env.PREFIX.includes("com.termux")) || exists("/data/data/com.termux")) return "termux";
  if (env.P_SERVER_UUID || env.P_SERVER_LOCATION || (env.STARTUP && exists("/home/container"))) return "pterodactyl";
  if (exists("/.dockerenv") || env.container) return "docker";
  return plat === "win32" ? "windows" : plat === "darwin" ? "mac" : "vps";
}
const HOST = hostInfo();
const PLATFORM = detectPlatform();
if (!cfg.threads || cfg.threads === "auto") cfg.threads = Math.max(1, Math.min(HOST.cores, Math.ceil(HOST.cpuLimit || HOST.cores)));
if (cfg.model === "auto") cfg.model = HOST.memMB >= 6000 ? "3b" : HOST.memMB >= 3000 ? "1.5b" : HOST.memMB >= 1400 ? "0.5b" : "off";
if (cfg.autoTune !== false) {
  if (HOST.memMB < 3000) cfg.contextSize = Math.min(cfg.contextSize, 2048);
  if (HOST.memMB < 1800) cfg.contextSize = Math.min(cfg.contextSize, 1024);
}
const BOT_NUMBER = String(process.env.BOT_NUMBER || cfg.botNumber).replace(/\D/g, "");
const PREFIX = cfg.prefix;
const SYSTEM_PROMPT =
  cfg.systemPrompt ||
  `Kamu adalah ${cfg.botName}, asisten AI yang ramah di WhatsApp${cfg.creator ? ", dibuat oleh " + cfg.creator : ""}. ` +
    "Selalu jawab dalam bahasa Indonesia yang santai tapi sopan, singkat dan jelas. " +
    "Kalau tidak tahu, bilang terus terang dan jangan mengarang jawaban. " +
    "Jangan menulis jawaban terlalu panjang.";

const MODELS = {
  "0.5b": {
    file: "qwen2.5-0.5b-instruct-q4_k_m.gguf",
    url: "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf",
  },
  "3b": {
    file: "qwen2.5-3b-instruct-q4_k_m.gguf",
    url: "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf",
  },
  "coder-3b": {
    file: "qwen2.5-coder-3b-instruct-q4_k_m.gguf",
    url: "https://huggingface.co/Qwen/Qwen2.5-Coder-3B-Instruct-GGUF/resolve/main/qwen2.5-coder-3b-instruct-q4_k_m.gguf",
  },
  "coder-1.5b": {
    file: "qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
    url: "https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/main/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
  },
  "1.5b": {
    file: "qwen2.5-1.5b-instruct-q4_k_m.gguf",
    url: "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf",
  },
};

process.on("unhandledRejection", (e) => logger.error("PROCESS", "Promise ditolak tanpa penanganan (.catch hilang)", { err: e instanceof Error ? e : new Error(String(e)), code: "UNHANDLED_REJECTION", action: "Tambahkan .catch / try-catch pada promise yang menjadi sumber (lihat Location & Stack)." }));

// ---------- Unduh model otomatis kalau belum ada ----------
async function ensureModel() {
  const pick = MODELS[cfg.model];
  if (!pick) {
    throw new Error('"model" di config.json harus "0.5b", "1.5b", "3b", "coder-1.5b", "coder-3b", "auto" atau "off"');
  }
  const dir = path.resolve("models");
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, pick.file);
  if (fs.existsSync(dest)) return dest;

  console.log("Mengunduh model", pick.file, "(sekali saja)...");
  const res = await fetch(pick.url, { redirect: "follow" });
  if (!res.ok || !res.body) {
    throw new Error("Gagal unduh model. HTTP " + res.status);
  }
  const total = Number(res.headers.get("content-length") || 0);
  let done = 0;
  let last = -1;
  const body = Readable.fromWeb(res.body);
  body.on("data", (c) => {
    done += c.length;
    if (total) {
      const pct = Math.floor((done / total) * 100);
      if (pct !== last && pct % 10 === 0) {
        last = pct;
        console.log(`  unduh ${pct}%`);
      }
    }
  });
  await pipeline(body, fs.createWriteStream(dest + ".part"));
  fs.renameSync(dest + ".part", dest);
  console.log("Model selesai diunduh.");
  return dest;
}

// ---------- Multi-Model AI (Ollama) -- modul di folder ai/ ----------
const aiBrain = createBrain({ cfg, defaultSystem: SYSTEM_PROMPT, dataDir: path.resolve("data"), log: console });
aiBrain.startApi();
aiBrain.setStatusProvider(() => ({ whatsapp: { state: connState, sinceMs: Date.now() - lastStateAt, reconnects: reconnectN } }));
// Logger terstruktur: samarkan rahasia dengan redact() bot, dan teruskan WARN/ERROR/FATAL ke buffer `${PREFIX}error` milik owner.
logger.configure({
  redactor: (s) => redact(s),
  onEvent: (r) => { if (r.level === "warn" || r.level === "error" || r.level === "fatal") { ERRS.push(`${r.time.slice(11, 19)} [${r.code || r.level.toUpperCase()}] ${r.location} ${String(r.message).slice(0, 160)}`.slice(0, 300)); if (ERRS.length > 40) ERRS.shift(); } },
});

// ---------- Mesin AI ----------
let context = null;
if (cfg.model !== "off" && getLlama) {
  try {
    const modelPath = await ensureModel();
    console.log("Memuat model...");
    const llama = await getLlama();
    const model = await llama.loadModel({ modelPath });
    context = await model.createContext({
      contextSize: cfg.contextSize,
      threads: cfg.threads,
    });
    console.log("Model lokal siap.");
  } catch (e) {
    console.error("Model lokal gagal dimuat:", e.message);
    context = null;
  }
} else {
  console.log(cfg.model !== "off" ? `Model lokal tidak bisa dipakai di platform ini (${LLAMA_ERR.slice(0, 120)}). Bot tetap jalan tanpa model lokal.` : "Model lokal dimatikan.");
}

const sessions = new Map();
function getHistory(key) {
  const h = sessions.get(key) || [];
  sessions.delete(key);
  sessions.set(key, h);
  while (sessions.size > 200) sessions.delete(sessions.keys().next().value);
  return h;
}

let pending = 0;
const jobs = [];
let pumping = false;
function enqueue(task, prio = 0) {
  pending++;
  return new Promise((resolve, reject) => {
    let i = jobs.length;
    while (i > 0 && jobs[i - 1].prio < prio) i--;
    jobs.splice(i, 0, { task, prio, resolve, reject });
    pump();
  });
}
async function pump() {
  if (pumping) return;
  pumping = true;
  while (jobs.length) {
    const j = jobs.shift();
    try { j.resolve(await j.task()); } catch (e) { j.reject(e); } finally { pending--; }
  }
  pumping = false;
}

async function generate(key, message, opts = {}) {
  const hkey = opts.tag ? `${key}#${opts.tag}` : key;
  const history = opts.stateless ? [] : getHistory(hkey);
  const sequence = context.getSequence();
  const session = new LlamaChatSession({ contextSequence: sequence });
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), (opts.timeoutSec || cfg.genTimeoutSec) * 1000);
  try {
    session.setChatHistory([{ type: "system", text: opts.system || SYSTEM_PROMPT }, ...history]);
    const reply = await session.prompt(message, {
      maxTokens: opts.maxTokens || cfg.maxTokens,
      temperature: 0.6,
      topP: 0.9,
      signal: ac.signal,
      stopOnAbortSignal: true,
    });
    if (!opts.stateless) {
      const updated = session
        .getChatHistory()
        .filter((h) => h.type !== "system")
        .slice(-cfg.maxHistory);
      while (updated.length && updated[0].type !== "user") updated.shift();
      sessions.set(hkey, updated);
    }
    return reply.trim() || "Maaf, aku belum bisa menjawab itu.";
  } finally {
    clearTimeout(timer);
    try { session.dispose(); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:308)", { err: e }); }
    try { sequence.dispose(); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:309)", { err: e }); }
  }
}

// ---------- Fitur tambahan (semua tanpa API key) ----------
const OWNER = String(cfg.ownerNumber || "").replace(/\D/g, "");
const BOOT = Date.now();
const nomor = (s) => String(s || "").split("@")[0].split(":")[0];
const fmt = (t) => t.split(/(```[\s\S]*?```)/).map((p, i) => (i % 2 ? p : p.replace(/\*\*(.+?)\*\*/g, "*$1*").replace(/^#{1,6}\s*(.+)$/gm, "*$1*"))).join("");
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---- Data tersimpan: catatan, pengingat, ban, persona ----
const DB_FILE = path.resolve("data/db.json");
let db = { users: {}, banned: [], notes: {}, reminders: [], stat: { ai: 0 } };
db = { ...db, ...loadJson(DB_FILE) };
let saveT;
function saveDb() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
      writeJsonAtomic(DB_FILE, db);
    } catch (e) { console.error("Gagal simpan data:", e.message); }
  }, 2000);
}

// ---- AI ----
const CODE_PROMPT =
  "Kamu adalah asisten pemrograman. Jawab dalam bahasa Indonesia. " +
  "Berikan kode yang benar dan ringkas di dalam blok ``` lalu penjelasan singkat.";

const PERSONAS = {
  santai: "Gaya bicaramu santai seperti teman dekat, boleh bahasa gaul yang sopan.",
  formal: "Gaya bicaramu formal dan profesional.",
  guru: "Kamu guru yang sabar; jelaskan langkah demi langkah dengan contoh sederhana.",
  programmer: "Kamu programmer senior; jawab teknis dan singkat, beri contoh kode bila perlu.",
  motivator: "Kamu motivator yang positif dan menyemangati.",
  lucu: "Kamu suka bercanda; beri jawaban yang benar dengan sentuhan humor ringan.",
};

// ---- AI cloud GRATIS (opsional) + cadangan model lokal ----
const envKey = (n, v) => String(process.env[n] || v || "").trim();
const GEMINI_KEY = cfg.useCloud ? envKey("GEMINI_API_KEY", cfg.geminiKey) : "";
const GROQ_KEY = cfg.useCloud ? envKey("GROQ_API_KEY", cfg.groqKey) : "";
const OR_KEY = cfg.useCloud ? envKey("OPENROUTER_API_KEY", cfg.openrouterKey) : "";
const cloudHist = new Map();
const down = new Map();
const nowWIB = () => new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "full", timeStyle: "short" });
const cloudSystem = (custom) =>
  `${custom || SYSTEM_PROMPT} Waktu sekarang: ${nowWIB()} WIB. Boleh menjawab agak lengkap bila perlu, tetapi tetap rapi dan mudah dibaca di WhatsApp (pakai *tebal*, bukan markdown **).`;

async function gemini(model, body) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": GEMINI_KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw new Error(`gemini HTTP ${r.status}`);
  return r.json();
}

function geminiText(d) {
  const cand = d.candidates?.[0];
  const text = (cand?.content?.parts || []).map((p) => p.text || "").join("").trim();
  if (!text) throw new Error("gemini kosong (" + (cand?.finishReason || d.promptFeedback?.blockReason || "?") + ")");
  const src = [...new Set((cand.groundingMetadata?.groundingChunks || []).map((g) => g.web?.title).filter(Boolean))].slice(0, 3);
  return src.length ? `${text}\n\n_🔎 ${src.join(", ")}_` : text;
}

async function callGemini(msgs, system, opts) {
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: msgs.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
    generationConfig: { maxOutputTokens: cfg.cloudMaxTokens, temperature: 0.7 },
  };
  if (cfg.geminiSearch && !opts.noWeb) body.tools = [{ google_search: {} }];
  return geminiText(await gemini(cfg.geminiModel, body));
}

function oaiProvider(name, base, key, model, ms = 60000) {
  return {
    name,
    call: async (msgs, system) => {
      const r = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, messages: [{ role: "system", content: system }, ...msgs], max_tokens: cfg.cloudMaxTokens, temperature: 0.7 }),
        signal: AbortSignal.timeout(ms),
      });
      if (!r.ok) throw new Error(`${name} HTTP ${r.status}`);
      const t = (await r.json()).choices?.[0]?.message?.content?.trim();
      if (!t) throw new Error(name + " kosong");
      return t;
    },
  };
}

function providers() {
  const l = [];
  if (cfg.localServerUrl) l.push(oaiProvider("server-lokal", String(cfg.localServerUrl).replace(/\/+$/, ""), cfg.localServerKey || "lokal", cfg.localServerModel || "default", (cfg.localServerTimeoutSec || 180) * 1000));
  if (GEMINI_KEY) l.push({ name: "gemini", call: callGemini });
  if (GROQ_KEY && cfg.groqModel) l.push(oaiProvider("groq", "https://api.groq.com/openai/v1", GROQ_KEY, cfg.groqModel));
  if (OR_KEY && cfg.openrouterModel) l.push(oaiProvider("openrouter", "https://openrouter.ai/api/v1", OR_KEY, cfg.openrouterModel));
  return l;
}

async function cloudAsk(key, message, opts) {
  const list = providers();
  if (!list.length) return null;
  const hkey = opts.tag ? `${key}#${opts.tag}` : key;
  const hist = opts.stateless ? [] : cloudHist.get(hkey) || [];
  const msgs = [...hist, { role: "user", content: message }];
  for (const p of list) {
    if ((down.get(p.name) || 0) > Date.now()) continue;
    try {
      const out = await p.call(msgs, cloudSystem(opts.system), opts);
      if (!opts.stateless) {
        cloudHist.delete(hkey);
        cloudHist.set(hkey, [...msgs, { role: "assistant", content: out }].slice(-cfg.cloudHistory));
        while (cloudHist.size > 200) cloudHist.delete(cloudHist.keys().next().value);
      }
      return out;
    } catch (e) {
      console.error(`AI ${p.name}:`, e.message);
      if (/HTTP (429|5\d\d)/.test(e.message)) down.set(p.name, Date.now() + 60000); // istirahat 1 menit
    }
  }
  return null;
}

async function askAI(key, message, opts = {}) {
  const out = await askAI0(key, message, opts);
  addTok(key, message, out);
  return out;
}
async function askAI0(key, message, opts = {}) {
  { const n = userOfKey(key), lim = limitsOf(n); if (lim && (usageOf(n).tok || 0) >= lim.tok * 1.25) throw new Error("KUOTA"); }
  db.stat.ai++;
  const hk = opts.tag ? `${key}#${opts.tag}` : key, useMem = aiBrain.enabled && !opts.cloudOnly && !opts.stateless;
  // needWeb: butuh pencarian web milik cloud -> jangan dijawab Ollama bila cloud tersedia.
  if (aiBrain.enabled && !opts.cloudOnly && !(opts.needWeb && providers().length)) {
    // Ollama multi-model; null = Ollama/model tidak tersedia -> lanjut ke jalur lama (cloud / model lokal). Antrean penuh melempar BUSY.
    const o = await aiBrain.ask(key, message, { ...opts, priority: prioOf(key), isOwner: isOwnerKey(key) });
    if (o) return opts.raw ? o.text : fmt(o.text);
  }
  if (aiBrain.enabled && !opts.cloudOnly) logger.info("AI", "Memakai jalur lama (cloud / model lokal)", { alasan: aiBrain.recentFail?.()?.code || (opts.needWeb ? "butuh pencarian web" : "Ollama tidak menjawab"), cloud: providers().length > 0, modelLokal: !!context });
  // Jalur lama. Sinkronkan riwayat dua arah agar konteks tidak hilang saat berpindah mesin.
  if (useMem && providers().length && !cloudHist.has(hk)) { const h = aiBrain.history(hk); if (h.length) cloudHist.set(hk, h); }
  const out = await legacyAsk(key, message, opts);
  if (useMem) { try { aiBrain.remember(hk, message, out); } catch (e) { logger.warn("AI", "Gagal mencatat jawaban jalur lama ke memori AI", { err: e }); } }
  return out;
}
async function legacyAsk(key, message, opts = {}) {
  const t = await cloudAsk(key, message, opts);
  if (t) return opts.raw ? t : fmt(t);
  if (opts.cloudOnly) throw new Error("CLOUD");
  if (!context) { // cloud gagal/tidak ada & model lokal mati -> bukan "antrean penuh": beri tahu penyebab sebenarnya
    const f = aiBrain.recentFail?.();
    throw Object.assign(new Error(f?.kind === "timeout" ? "AI terlalu lama menjawab" : "Mesin AI sedang tidak tersedia"), { code: f?.kind === "timeout" ? "AI_TIMEOUT" : "AI_UNAVAILABLE" });
  }
  if (pending >= cfg.maxQueue && !isOwnerKey(key)) throw new Error("BUSY");
  return enqueue(async () => { const r = await generate(key, message, opts); return opts.raw ? r : fmt(r); }, prioOf(key));
}

// ---- Suara ke teks (Groq Whisper gratis) & suara AI (Gemini TTS gratis) ----
async function transcribeGroq(buf) {
  const fd = new FormData();
  fd.append("file", new Blob([buf], { type: "audio/ogg" }), "voice.ogg");
  fd.append("model", cfg.groqSttModel);
  if (cfg.sttLang) fd.append("language", cfg.sttLang);
  const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { authorization: `Bearer ${GROQ_KEY}` },
    body: fd,
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw new Error("STT HTTP " + r.status);
  return ((await r.json()).text || "").trim();
}

const VOICES = ["Kore", "Puck", "Charon", "Fenrir", "Aoede", "Zephyr", "Leda", "Orus"];
async function geminiTts(text, voice) {
  const [vn, st] = String(voice || "").split("|"), style = VOICE_PRESETS[st]?.style;
  const d = await gemini(cfg.geminiTtsModel, {
    contents: [{ parts: [{ text: style ? `Ucapkan ${style}: ${text}` : text }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: vn || "Kore" } } } },
  });
  const b64 = d.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData?.data;
  if (!b64) throw new Error("TTS kosong");
  return Buffer.from(b64, "base64"); // PCM 16-bit 24 kHz
}


// Alat tulis: nama -> [instruksi sistem, contoh pemakaian]
const TOOLS = {
  terjemah: ["Kamu penerjemah. Jika teks bukan bahasa Indonesia, terjemahkan ke bahasa Indonesia; jika sudah bahasa Indonesia, terjemahkan ke bahasa Inggris. Keluarkan hanya hasil terjemahan.", "good morning"],
  ringkas: ["Ringkas teks berikut menjadi poin-poin singkat dalam bahasa Indonesia.", "<teks panjang> (atau balas pesan)"],
  perbaiki: ["Perbaiki ejaan dan tata bahasa teks berikut tanpa mengubah maksudnya. Keluarkan hanya teks hasil perbaikan.", "aku kemaren pergi ke pasar beli sayur"],
  jelaskan: ["Jelaskan topik berikut dengan bahasa sederhana untuk pelajar SMP, singkat dan dengan contoh.", "apa itu inflasi"],
  pantun: ["Buat pantun empat baris (pola a-b-a-b) dalam bahasa Indonesia dengan tema berikut.", "persahabatan"],
  puisi: ["Tulis puisi pendek (maksimal 8 baris) dalam bahasa Indonesia dengan tema berikut.", "hujan malam"],
  caption: ["Buat 3 pilihan caption media sosial yang singkat dan menarik dalam bahasa Indonesia untuk topik berikut.", "liburan ke pantai"],
  ide: ["Beri 5 ide kreatif dalam bentuk daftar singkat untuk topik berikut, bahasa Indonesia.", "konten youtube tentang kuliner"],
  email: ["Tulis email singkat yang sopan dan jelas dalam bahasa Indonesia sesuai permintaan berikut.", "izin tidak masuk kerja karena sakit"],
};

// ---- Pengambil data ----

async function wikiSearch(q, limit = 2, chars = 450) {
  for (const lang of ["id", "en"]) {
    const url =
      `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search` +
      `&gsrsearch=${encodeURIComponent(q)}&gsrlimit=${limit}&prop=extracts&exintro=1` +
      `&explaintext=1&exchars=${chars}&format=json`;
    const data = await getJson(url).catch(() => null);
    const pages = Object.values(data?.query?.pages || {}).sort((a, b) => a.index - b.index);
    const text = pages.filter((p) => p.extract).map((p) => `${p.title}: ${p.extract.replace(/\s+/g, " ")}`).join("\n\n");
    if (text) return text;
  }
  return "";
}

async function sendImg(c, url, caption, ms = 90000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok || !(r.headers.get("content-type") || "").startsWith("image/")) throw new Error("img HTTP " + r.status);
  await c.sock.sendMessage(c.jid, { image: Buffer.from(await r.arrayBuffer()), caption }, { quoted: c.m });
  return null;
}

function hitung(expr) {
  const e = expr.replace(/,/g, ".").replace(/\^/g, "**");
  if (!/^[\d\s+\-*/().%]+$/.test(e)) return null;
  try { const v = Function(`"use strict"; return (${e})`)(); return Number.isFinite(v) ? v : null; } catch { return null; }
}

// ---- Pengingat ----
let sockRef = null;
let armed = false;
const timers = new Map();
function schedule(r) {
  const delay = Math.min(Math.max(r.at - Date.now(), 3000), 2 ** 31 - 1);
  timers.set(r.id, setTimeout(async () => {
    timers.delete(r.id);
    try {
      await sockRef.sendMessage(r.chat, { text: `⏰ @${nomor(r.who)} Pengingat: ${r.text}`, mentions: [r.who] });
      db.reminders = db.reminders.filter((x) => x.id !== r.id);
      saveDb();
    } catch { r.at = Date.now() + 30000; schedule(r); }
  }, delay));
}

// ---- Perintah ----
const ALIAS = { tanya: "ai", kode: "code", search: "cari", gambar: "img", help: "menu", translate: "terjemah", waktu: "jam", crypto: "kripto", ss: "ssweb" };
const CH = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*";
const KRIPTO = { btc: "bitcoin", eth: "ethereum", bnb: "binancecoin", sol: "solana", doge: "dogecoin", xrp: "ripple", ton: "the-open-network", usdt: "tether" };
const ZONA = { wib: "Asia/Jakarta", wita: "Asia/Makassar", wit: "Asia/Jayapura", tokyo: "Asia/Tokyo", seoul: "Asia/Seoul", singapura: "Asia/Singapore", london: "Europe/London", paris: "Europe/Paris", newyork: "America/New_York", losangeles: "America/Los_Angeles", sydney: "Australia/Sydney", dubai: "Asia/Dubai", mekah: "Asia/Riyadh" };
const FACT_RE = /^(siapa|apa itu|apa yang dimaksud|apa arti|ceritakan tentang|jelaskan tentang)\b/i;

async function chatAI(c, q) {
  const r = await chatAI0(c, q);
  maybeSummarize(c);
  return r;
}
async function chatAI0(c, q) {
  q = q.slice(0, 1000);
  const own = await ownBrain(c, q);
  if (own !== undefined) return own;
  if (cfg.agent && providers().length) {
    try { return await agentAsk(c, q); } catch (e) { console.error("agen:", e.message); }
  }
  if (cfg.autoSearch && !providers().length && FACT_RE.test(q)) {
    const info = await webContext(q).catch(() => "");
    if (info) {
      const a = await askAI(c.key, `Informasi:\n${info}\n\nPertanyaan: ${q}\n\nJawab singkat dalam bahasa Indonesia berdasarkan informasi di atas.`, { stateless: true, system: sysCtx(c) });
      return `${a}\n\n_Sumber: ${lastSrc}_`;
    }
  }
  return cachedChat(c, q);
}

const CMDS = {
  menu: () => HELP,
  ping: () => "🏓 Pong!",
  reset: (c) => { aiBrain.cancel(c.key); aiBrain.clear(c.key); sessions.delete(c.key); sessions.delete(c.key + "#code"); cloudHist.delete(c.key); cloudHist.delete(c.key + "#code"); if (db.convSum) delete db.convSum[c.key]; return "Ingatan percakapan sudah dihapus ✅"; },
  status: () => {
    const up = Math.floor((Date.now() - BOOT) / 1000);
    return `🤖 *Status Bot*\nModel: ${cfg.model}\nAktif: ${Math.floor(up / 3600)} jam ${Math.floor((up % 3600) / 60)} menit\nRAM: ${Math.round(process.memoryUsage().rss / 1048576)} MB\nPenyedia AI: ${providers().map((p) => p.name).join(" → ") || "lokal"}${context ? " + lokal" : ""}\nAntrean AI: ${pending}\nTotal permintaan AI: ${db.stat.ai}`;
  },

  // AI
  ai: (c) => (c.args ? chatAI(c, c.args) : c.usage("ai apa itu gravitasi?")),
  code: (c) => (c.args ? askAI(c.key, c.args.slice(0, 1500), { system: CODE_PROMPT, maxTokens: cfg.codeMaxTokens, tag: "code" }) : c.usage("code fungsi js untuk balik string")),
  cari: async (c) => {
    if (!c.args) return c.usage("cari Candi Borobudur");
    if (providers().length) return askAI(c.key, c.args.slice(0, 300), { stateless: true, needWeb: true, system: "Cari informasi terbaru yang akurat lalu jawab dalam bahasa Indonesia secara ringkas." });
    const info = await webContext(c.args.slice(0, 200));
    if (!info) return "Aku tidak menemukan info soal itu 🙏";
    const a = await askAI(c.key, `Informasi:\n${info}\n\nPertanyaan: ${c.args}\n\nJawab singkat dalam bahasa Indonesia hanya berdasarkan informasi di atas.`, { stateless: true });
    return `${a}\n\n_Sumber: ${lastSrc}_`;
  },
  persona: (c) => {
    const a = c.args.toLowerCase();
    const u = (db.users[c.sender] ||= {});
    if (a === "reset") { delete u.persona; saveDb(); return "Persona dikembalikan ke default ✅"; }
    if (!PERSONAS[a]) return `Pilih persona: ${Object.keys(PERSONAS).join(", ")}\nContoh: ${PREFIX}persona guru\nKembali normal: ${PREFIX}persona reset`;
    u.persona = a; saveDb();
    return `Persona diganti: *${a}* ✅`;
  },

  // Gambar
  img: (c) => (c.args ? sendImg(c, `https://image.pollinations.ai/prompt/${encodeURIComponent(c.args.slice(0, 300))}?width=768&height=768&nologo=true`, `🖼️ ${c.args}`) : c.usage("img kucing astronot di bulan")),
  qr: (c) => (c.args ? sendImg(c, `https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(c.args.slice(0, 500))}`, "📱 QR Code", 20000) : c.usage("qr https://contoh.com")),
  ssweb: (c) => (/^https?:\/\//i.test(c.args) ? sendImg(c, `https://image.thum.io/get/width/1024/crop/768/${c.args}`, `🌐 ${c.args}`, 60000) : c.usage("ssweb https://contoh.com")),

  // Info
  cuaca: async (c) => {
    if (!c.args) return c.usage("cuaca Jakarta");
    const r = await fetch(`https://wttr.in/${encodeURIComponent(c.args.slice(0, 80))}?format=3&lang=id`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error("cuaca HTTP " + r.status);
    return "🌤️ " + (await r.text()).trim();
  },
  gempa: async (c) => {
    const g = (await getJson("https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json")).Infogempa.gempa;
    const cap = `🌋 *Gempa Terkini (BMKG)*\n${g.Tanggal} ${g.Jam}\nMagnitudo: ${g.Magnitude}\nKedalaman: ${g.Kedalaman}\nLokasi: ${g.Wilayah}\n${g.Potensi || ""}`;
    try { return await sendImg(c, `https://data.bmkg.go.id/DataMKG/TEWS/${g.Shakemap}`, cap, 20000); } catch { return cap; }
  },
  sholat: async (c) => {
    if (!c.args) return c.usage("sholat Bandung");
    const t = (await getJson(`https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(c.args)}&country=Indonesia&method=20`)).data.timings;
    return `🕌 *Jadwal Sholat ${c.args}*\nSubuh ${t.Fajr}\nTerbit ${t.Sunrise}\nDzuhur ${t.Dhuhr}\nAshar ${t.Asr}\nMaghrib ${t.Maghrib}\nIsya ${t.Isha}`;
  },
  kurs: async (c) => {
    const t = c.args.toUpperCase().split(/\s+/).filter(Boolean);
    let amt = 1;
    if (t.length && /^[\d.,]+$/.test(t[0])) amt = parseFloat(t.shift().replace(",", "."));
    const [from = "USD", to = "IDR"] = t;
    const d = await getJson(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`).catch(() => null);
    const rate = d?.rates?.[to];
    if (!rate) return "Kode mata uang tidak dikenal. Contoh: .kurs 10 usd idr";
    return `💱 ${amt} ${from} = ${(amt * rate).toLocaleString("id-ID", { maximumFractionDigits: 2 })} ${to}`;
  },
  kripto: async (c) => {
    const k = c.args.toLowerCase().trim() || "bitcoin";
    const id = KRIPTO[k] || k;
    const d = (await getJson(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(id)}&vs_currencies=idr,usd&include_24hr_change=true`))[id];
    if (!d) return "Koin tidak ditemukan. Contoh: .kripto btc";
    return `🪙 *${id}*\nRp ${d.idr.toLocaleString("id-ID")}\n$ ${d.usd.toLocaleString("en-US")}\n24 jam: ${(d.usd_24h_change ?? 0).toFixed(2)}%`;
  },
  jam: (c) => {
    const tz = ZONA[c.args.toLowerCase().replace(/\s+/g, "")] || c.args || "Asia/Jakarta";
    try { return `🕒 ${new Date().toLocaleString("id-ID", { timeZone: tz, dateStyle: "full", timeStyle: "short" })} (${tz})`; }
    catch { return "Zona waktu tidak dikenal. Contoh: .jam tokyo"; }
  },

  // Alat
  hitung: (c) => {
    if (!c.args) return c.usage("hitung 12*(3+4)");
    const v = hitung(c.args);
    return v === null ? "Hitungan tidak valid." : `🧮 ${c.args} = ${v}`;
  },
  pendekin: async (c) => {
    if (!/^https?:\/\//i.test(c.args)) return c.usage("pendekin https://contoh.com/halaman-panjang");
    const r = await fetch(`https://is.gd/create.php?format=simple&url=${encodeURIComponent(c.args)}`, { signal: AbortSignal.timeout(15000) });
    return "🔗 " + (await r.text()).trim();
  },
  base64: (c) => {
    const [m, ...r] = c.args.split(/\s+/);
    const t = r.join(" ");
    if (!t || !["enc", "dec"].includes(m)) return "Contoh: .base64 enc halo  atau  .base64 dec aGFsbw==";
    try { return m === "enc" ? Buffer.from(t).toString("base64") : Buffer.from(t, "base64").toString(); } catch { return "Gagal memproses."; }
  },
  password: (c) => {
    const n = Math.min(Math.max(parseInt(c.args) || 14, 6), 64);
    return "🔐 " + Array.from(nodeCrypto.randomBytes(n), (b) => CH[b % CH.length]).join("");
  },
  dadu: () => `🎲 ${1 + Math.floor(Math.random() * 6)}`,
  koin: () => pick(["🪙 Gambar", "🪙 Angka"]),
  pilih: (c) => {
    const o = c.args.split(/[|,]/).map((s) => s.trim()).filter(Boolean);
    return o.length < 2 ? c.usage("pilih nasi | mie | roti") : `🎯 ${pick(o)}`;
  },
  acak: (c) => {
    const [a = 1, b = 100] = c.args.split(/\s+/).filter(Boolean).map(Number);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) return c.usage("acak 1 100");
    return `🎰 ${a + Math.floor(Math.random() * (b - a + 1))}`;
  },

  // Catatan & pengingat
  catat: (c) => {
    if (!c.args) return c.usage("catat beli beras");
    const n = (db.notes[c.sender] ||= []);
    if (n.length >= 30) return "Catatan penuh (maksimal 30).";
    n.push(c.args.slice(0, 500)); saveDb();
    return `📝 Tersimpan (#${n.length})`;
  },
  catatan: (c) => {
    const n = db.notes[c.sender] || [];
    return n.length ? "📝 *Catatanmu*\n" + n.map((t, i) => `${i + 1}. ${t}`).join("\n") : "Belum ada catatan.";
  },
  hapuscatatan: (c) => {
    const n = db.notes[c.sender] || [];
    if (c.args === "semua") { db.notes[c.sender] = []; saveDb(); return "Semua catatan dihapus 🗑️"; }
    const i = parseInt(c.args) - 1;
    if (!(i >= 0 && i < n.length)) return "Contoh: .hapuscatatan 2  atau  .hapuscatatan semua";
    n.splice(i, 1); saveDb();
    return "Catatan dihapus 🗑️";
  },
  ingatkan: (c) => {
    const mt = c.args.match(/^(\d+)\s*(detik|s|menit|m|jam|j|hari|d)\s+(.+)$/i);
    if (!mt) return c.usage("ingatkan 10 menit minum obat");
    const U = { detik: 1e3, s: 1e3, menit: 6e4, m: 6e4, jam: 36e5, j: 36e5, hari: 864e5, d: 864e5 };
    const ms = parseInt(mt[1]) * U[mt[2].toLowerCase()];
    if (ms < 10000 || ms > 7 * 864e5) return "Waktu minimal 10 detik dan maksimal 7 hari.";
    if (db.reminders.filter((r) => r.who === c.sender).length >= 10) return "Maksimal 10 pengingat aktif.";
    const r = { id: Date.now().toString(36), chat: c.jid, who: c.sender, at: Date.now() + ms, text: mt[3].slice(0, 300) };
    db.reminders.push(r); saveDb(); schedule(r);
    return `⏰ Oke, aku ingatkan ${mt[1]} ${mt[2]} lagi (ID: ${r.id})`;
  },
  pengingat: (c) => {
    const l = db.reminders.filter((r) => r.who === c.sender);
    return l.length ? "⏰ *Pengingatmu*\n" + l.map((r) => `${r.id} • ${new Date(r.at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} • ${r.text}`).join("\n") : "Belum ada pengingat.";
  },
  batalingat: (c) => {
    const r = db.reminders.find((x) => x.id === c.args && x.who === c.sender);
    if (!r) return c.usage("batalingat <ID dari .pengingat>");
    clearTimeout(timers.get(r.id)); timers.delete(r.id);
    db.reminders = db.reminders.filter((x) => x !== r); saveDb();
    return "Pengingat dibatalkan ✅";
  },

  // Khusus owner
  ban: (c) => {
    if (!c.isOwner) return null;
    const n = c.args.replace(/\D/g, "");
    if (!n) return "Contoh: .ban 628123456789";
    if (!db.banned.includes(n)) db.banned.push(n);
    saveDb();
    return `🚫 ${n} diblokir dari bot`;
  },
  unban: (c) => {
    if (!c.isOwner) return null;
    const n = c.args.replace(/\D/g, "");
    db.banned = db.banned.filter((x) => x !== n); saveDb();
    return `✅ ${n} dibuka blokirnya`;
  },
};

// Alat tulis jadi perintah otomatis (bisa pakai teks atau balas pesan)
for (const [name, [sys, ex]] of Object.entries(TOOLS)) {
  CMDS[name] = (c) => {
    const t = (c.args || c.quoted || "").slice(0, 1200);
    if (!t) return c.usage(`${name} ${ex}`);
    return askAI(c.key, t, { system: sys, stateless: true, maxTokens: 250 });
  };
}

// ---------- Suara: voice note AI + voice changer (butuh ffmpeg) ----------
async function findFfmpeg() {
  try { const m = await import("@ffmpeg-installer/ffmpeg"); const p = m.default?.path || m.path; if (p && spawnSync(p, ["-version"], { timeout: 8000 }).status === 0) return p; } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:768)", { err: e }); }
  try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return "ffmpeg"; } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:769)", { err: e }); }
  return null;
}
const FFMPEG = await findFfmpeg();
console.log(FFMPEG ? "ffmpeg siap: fitur suara aktif." : "ffmpeg TIDAK ditemukan: fitur suara dimatikan.");
const NOFF = "Fitur suara belum aktif (ffmpeg tidak terpasang di server) 🙏";

const pitch = (r) => `aresample=48000,asetrate=${Math.round(48000 * r)},aresample=48000,atempo=${(1 / r).toFixed(4)}`;
const EFEK = {
  normal: "",
  cowok: pitch(0.82),
  cewek: pitch(1.22),
  anak: pitch(1.5),
  raksasa: pitch(0.65),
  alien: pitch(1.3) + ",vibrato=f=7:d=0.6",
  robot: "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75",
  gema: "aecho=0.8:0.88:60|120:0.4|0.3",
  hantu: pitch(0.8) + ",aecho=0.8:0.9:700:0.5",
  radio: "highpass=f=400,lowpass=f=3000,volume=1.6",
  cepat: "atempo=1.4",
  lambat: "atempo=0.8",
};
const LANGS = new Set(["id", "en", "ja", "ko", "ar", "zh-CN", "jw", "su", "ms", "hi", "es", "fr", "de"]);

let ffChain = Promise.resolve();
function ff(input, filter, inArgs = []) {
  const run = ffChain.then(() => new Promise((resolve, reject) => {
    const a = ["-hide_banner", "-loglevel", "error", ...inArgs, "-i", "pipe:0", "-t", "60", "-vn",
      ...(filter ? ["-af", filter] : []),
      "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", "-application", "voip", "-f", "ogg", "pipe:1"];
    const p = spawn(FFMPEG, a);
    const out = [];
    let err = "";
    const to = setTimeout(() => p.kill("SIGKILL"), 60000);
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => (err += d));
    p.stdin.on("error", () => {});
    p.on("error", (e) => { clearTimeout(to); reject(e); });
    p.on("close", (code) => {
      clearTimeout(to);
      code === 0 && out.length ? resolve(Buffer.concat(out)) : reject(new Error("ffmpeg gagal: " + err.slice(0, 200)));
    });
    p.stdin.end(input);
  }));
  ffChain = run.catch(logger.swallow("index.js:813"));
  return run;
}

// Teks -> suara (Google Translate TTS, tanpa key; tidak resmi, bisa sewaktu-waktu berubah)
async function tts(text, lang) {
  const clean = text.replace(/[*_~`#>]/g, "").replace(/\s+/g, " ").trim().slice(0, cfg.voiceMaxChars);
  if (!clean) throw new Error("teks kosong");
  const chunks = [];
  let cur = "";
  for (const w of clean.split(" ")) {
    if ((cur + " " + w).length > 180) { chunks.push(cur); cur = w; } else cur = cur ? cur + " " + w : w;
  }
  if (cur) chunks.push(cur);
  const bufs = [];
  for (const ch of chunks) {
    const r = await fetch(
      `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang || cfg.voiceLang}&q=${encodeURIComponent(ch)}`,
      { signal: AbortSignal.timeout(20000), headers: { "user-agent": "Mozilla/5.0" } }
    );
    if (!r.ok) throw new Error("TTS HTTP " + r.status);
    bufs.push(Buffer.from(await r.arrayBuffer()));
  }
  return Buffer.concat(bufs);
}

async function sendVoice(c, text, efek, lang) {
  const P = voiceProfile(c.sender, c.voiceOverride);
  const eff = effKey(c.sender, efek && efek !== "normal" ? efek : P.efek);
  const ogg = await makeVoice(text, eff, lang || P.lang, voiceArg(c.sender, c.voiceOverride));
  await c.sock.sendMessage(c.jid, { audio: ogg, mimetype: "audio/ogg; codecs=opus", ptt: true }, { quoted: c.m });
  return null;
}

async function quotedAudio(c) {
  const ci = c.m.message.extendedTextMessage?.contextInfo;
  const qm = ci?.quotedMessage;
  if (!qm?.audioMessage) return null;
  return downloadMediaMessage(
    { key: { remoteJid: c.jid, id: ci.stanzaId, participant: ci.participant }, message: qm },
    "buffer", {},
    { logger: pino({ level: "silent" }), reuploadRequest: c.sock.updateMediaMessage }
  );
}

const cleanAns = (t) => t.replace(/\n\n_Sumber:.*$/s, "");
const games = new Map();

Object.assign(CMDS, {
  // ----- Suara -----
  vn: (c) => {
    if (!FFMPEG) return NOFF;
    if (!c.args && !c.quoted) return c.usage("vn halo, apa kabar?");
    const v = db.users[c.sender]?.voice;
    return sendVoice(c, c.args || c.quoted, v?.efek, v?.lang);
  },
  efek: (c) => {
    if (!FFMPEG) return NOFF;
    const [nm, ...r] = c.args.split(/\s+/);
    const t = r.join(" ") || c.quoted;
    if (!(nm in EFEK) || !t) return c.usage("efek robot halo semuanya");
    return sendVoice(c, t, nm, db.users[c.sender]?.voice?.lang);
  },
  ubahsuara: async (c) => {
    if (!FFMPEG) return NOFF;
    const nm = c.args.toLowerCase();
    if (!(nm in EFEK) || nm === "normal") return `Balas (reply) voice note dengan:\n${PREFIX}ubahsuara <efek>\nEfek: ${Object.keys(EFEK).filter((k) => k !== "normal").join(", ")}`;
    const buf = await quotedAudio(c);
    if (!buf) return "Balas sebuah voice note dulu, lalu ketik perintahnya 🎙️";
    if (buf.length > 3e6) return "Voice note terlalu panjang (maks ±1 menit).";
    await c.sock.sendMessage(c.jid, { audio: await ff(buf, EFEK[nm]), mimetype: "audio/ogg; codecs=opus", ptt: true }, { quoted: c.m });
    return null;
  },
  efeklist: () => `🎛️ *Efek suara*\n${Object.keys(EFEK).filter((k) => k !== "normal").join(", ")}\n\nPakai:\n${PREFIX}efek <nama> <teks>\n${PREFIX}ubahsuara <nama> (balas voice note)`,
  vai: async (c) => {
    if (!FFMPEG) return NOFF;
    if (!c.args) return c.usage("vai ceritakan lelucon singkat");
    const a = await chatAI(c, c.args);
    await c.reply(a);
    const v = db.users[c.sender]?.voice;
    return sendVoice(c, cleanAns(a), v?.efek, v?.lang);
  },
  suara: (c) => {
    if (!FFMPEG) return NOFF;
    const [a, b] = c.args.toLowerCase().split(/\s+/);
    const u = (db.users[c.sender] ||= {});
    const v = (u.voice ||= { on: false, efek: "normal", lang: cfg.voiceLang });
    if (a === "on") v.on = true;
    else if (a === "off") v.on = false;
    else if (a === "efek" && b in EFEK) v.efek = b;
    else if (a === "bahasa" && LANGS.has(c.args.split(/\s+/)[1])) v.lang = c.args.split(/\s+/)[1];
    else return `🎙️ *Mode suara*\nStatus: ${v.on ? "ON" : "OFF"} | efek: ${v.efek} | bahasa: ${v.lang}\n\n${PREFIX}suara on / off\n${PREFIX}suara efek <nama>\n${PREFIX}suara bahasa <${[...LANGS].join("/")}>\n\nSaat ON, jawaban AI juga dikirim sebagai voice note.`;
    saveDb();
    return `🎙️ Mode suara: ${v.on ? "ON" : "OFF"} | efek: ${v.efek} | bahasa: ${v.lang}`;
  },

  // ----- Info & alat tambahan -----
  berita: async (c) => {
    const k = { terkini: "terkini", ekonomi: "ekonomi", olahraga: "olahraga", bola: "olahraga", tekno: "tekno", hiburan: "hiburan" }[c.args.toLowerCase() || "terkini"];
    if (!k) return "Pilih: terkini, ekonomi, olahraga, tekno, hiburan";
    const r = await fetch(`https://www.antaranews.com/rss/${k}.xml`, { signal: AbortSignal.timeout(15000), headers: { "user-agent": "Mozilla/5.0" } });
    const items = [...(await r.text()).matchAll(/<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>[\s\S]*?<link>([\s\S]*?)<\/link>/g)].slice(0, 5);
    if (!items.length) return "Gagal membaca berita sekarang 🙏";
    return `📰 *Berita ${k}* (Antara)\n\n` + items.map((m, i) => `${i + 1}. ${m[1].trim()}\n${m[2].trim()}`).join("\n\n");
  },
  kamus: async (c) => {
    if (!c.args) return c.usage("kamus beautiful");
    const e = (await getJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(c.args.split(" ")[0])}`).catch(() => null))?.[0];
    if (!e) return "Kata tidak ditemukan (kamus bahasa Inggris).";
    const defs = e.meanings.slice(0, 3).map((m) => `• (${m.partOfSpeech}) ${m.definitions[0].definition}`).join("\n");
    return `📖 *${e.word}* ${e.phonetic || ""}\n${defs}\n\nArti Indonesia: ${PREFIX}terjemah ${e.word}`;
  },
  konversi: (c) => {
    const m = c.args.toLowerCase().replace(/°/g, "").match(/^([\d.,]+)\s*([a-z]+)\s+(?:ke\s+)?([a-z]+)$/);
    if (!m) return c.usage("konversi 10 km mil  |  konversi 30 c f  |  konversi 5 kg lb");
    const v = parseFloat(m[1].replace(",", "."));
    const [f, t] = [m[2], m[3]];
    const L = { m: 1, km: 1000, cm: 0.01, mm: 0.001, mil: 1609.344, ft: 0.3048, inch: 0.0254, in: 0.0254 };
    const W = { kg: 1, g: 0.001, lb: 0.45359237, oz: 0.0283495, ton: 1000 };
    const fmtN = (x) => x.toLocaleString("id-ID", { maximumFractionDigits: 4 });
    for (const T of [L, W]) if (T[f] && T[t]) return `🔁 ${v} ${f} = ${fmtN((v * T[f]) / T[t])} ${t}`;
    const toC = { c: v, f: ((v - 32) * 5) / 9, k: v - 273.15 }[f];
    if (toC !== undefined && ["c", "f", "k"].includes(t)) return `🌡️ ${v}°${f.toUpperCase()} = ${fmtN({ c: toC, f: (toC * 9) / 5 + 32, k: toC + 273.15 }[t])}°${t.toUpperCase()}`;
    return "Satuan tidak dikenal. Bisa: m km cm mm mil ft inch | kg g lb oz ton | c f k";
  },
  bmi: (c) => {
    const [kg, cm] = c.args.split(/\s+/).map(Number);
    if (!(kg > 0 && cm > 0)) return c.usage("bmi 60 170  (berat kg, tinggi cm)");
    const b = kg / (cm / 100) ** 2;
    const k = b < 18.5 ? "Kurus" : b < 25 ? "Normal" : b < 30 ? "Gemuk" : "Obesitas";
    return `⚖️ BMI ${b.toFixed(1)} (${k})\nIni hanya perkiraan kasar, bukan diagnosis.`;
  },
  tebakangka: (c) => { games.set(c.jid, { n: 1 + Math.floor(Math.random() * 100), tries: 0 }); return `🎯 Aku memikirkan angka 1-100. Tebak dengan ${PREFIX}tebak <angka>`; },
  tebak: (c) => {
    const g = games.get(c.jid);
    if (!g) return `Mulai dulu dengan ${PREFIX}tebakangka`;
    const x = parseInt(c.args);
    if (!x) return c.usage("tebak 50");
    g.tries++;
    if (x === g.n) { games.delete(c.jid); return `🎉 Benar! Angkanya ${g.n} (${g.tries} tebakan)`; }
    return x < g.n ? "⬆️ Terlalu kecil" : "⬇️ Terlalu besar";
  },

  // ----- Grup -----
  infogrup: async (c) => {
    if (!c.isGroup) return "Perintah ini khusus grup.";
    const md = await c.sock.groupMetadata(c.jid);
    return `👥 *${md.subject}*\nAnggota: ${md.participants.length}\nAdmin: ${md.participants.filter((p) => p.admin).length}\nDibuat: ${new Date((md.creation || 0) * 1000).toLocaleDateString("id-ID")}\n${md.desc ? "\n" + md.desc.slice(0, 300) : ""}`;
  },
  tagall: async (c) => {
    if (!c.isGroup) return "Perintah ini khusus grup.";
    const md = await c.sock.groupMetadata(c.jid);
    if (!(c.isOwner || md.participants.find((p) => p.id === c.sender)?.admin)) return "Khusus admin grup.";
    const ids = md.participants.map((p) => p.id);
    await c.sock.sendMessage(c.jid, { text: `📢 ${c.args || "Perhatian!"}\n\n` + ids.map((i) => `@${nomor(i)}`).join(" "), mentions: ids });
    return null;
  },
});

// ---------- Perintah yang memakai API gratis ----------
async function makeVoice(text, efek, lang, voice) {
  const filter = EFEK[efek] ?? "";
  if (GEMINI_KEY && cfg.geminiTts) {
    try {
      const clean = text.replace(/[*_~`#>]/g, "").replace(/\s+/g, " ").trim().slice(0, cfg.voiceMaxChars);
      return await ff(await geminiTts(clean, voice), filter, ["-f", "s16le", "-ar", "24000", "-ac", "1"]);
    } catch (e) { console.error("Gemini TTS:", e.message); }
  }
  return localOrWebVoice(text, lang, filter);
}

async function getMedia(c, kind) {
  const ci = c.m.message.extendedTextMessage?.contextInfo;
  const msg = c.m.message[kind]
    ? c.m
    : ci?.quotedMessage?.[kind]
      ? { key: { remoteJid: c.jid, id: ci.stanzaId, participant: ci.participant }, message: ci.quotedMessage }
      : null;
  if (!msg) return null;
  return downloadMediaMessage(msg, "buffer", {}, { logger: pino({ level: "silent" }), reuploadRequest: c.sock.updateMediaMessage });
}

Object.assign(CMDS, {
  lihat: async (c) => {
    if (!GEMINI_KEY) return "Fitur ini butuh Gemini API key gratis (isi geminiKey di config.json).";
    const buf = await getMedia(c, "imageMessage");
    if (!buf) return `Kirim gambar dengan caption ${PREFIX}lihat <pertanyaan>, atau balas sebuah gambar dengan ${PREFIX}lihat`;
    if (buf.length > 8e6) return "Gambar terlalu besar.";
    const mime = c.m.message.imageMessage?.mimetype || c.m.message.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage?.mimetype || "image/jpeg";
    const d = await gemini(cfg.geminiModel, {
      systemInstruction: { parts: [{ text: cloudSystem() }] },
      contents: [{ role: "user", parts: [{ inline_data: { mime_type: mime, data: buf.toString("base64") } }, { text: c.args || "Jelaskan isi gambar ini dalam bahasa Indonesia." }] }],
      generationConfig: { maxOutputTokens: cfg.cloudMaxTokens },
    });
    db.stat.ai++;
    return fmt(geminiText(d));
  },
  dengar: async (c) => {
    const buf = await getMedia(c, "audioMessage");
    if (!buf) return `Balas sebuah voice note dengan ${PREFIX}dengar`;
    if (buf.length > 5e6) return "Voice note terlalu panjang.";
    const t = await transcribe(buf);
    return t ? `📝 ${t}` : "Suaranya tidak terdengar jelas 🙏";
  },
  gantisuara: (c) => {
    const n = VOICES.find((v) => v.toLowerCase() === c.args.toLowerCase());
    if (!n) return `Pilih suara AI: ${VOICES.join(", ")}\nContoh: ${PREFIX}gantisuara Puck\n(Hanya aktif jika Gemini API key terisi)`;
    const u = (db.users[c.sender] ||= {});
    (u.voice ||= { on: false, efek: "normal", lang: cfg.voiceLang }).nama = n;
    saveDb();
    return `🎙️ Suara AI: *${n}* ✅`;
  },
  // Obrolan suara: kirim voice note di chat pribadi -> bot mendengar, menjawab teks + voice note
  _vc: async (c) => {
    const buf = await getMedia(c, "audioMessage");
    if (!buf || buf.length > 3e6) return "Voice note terlalu panjang (maks ±1 menit) 🙏";
    const t = await transcribe(buf);
    if (!t) return "Aku belum bisa mendengar suaranya dengan jelas 🙏";
    const a = await chatAI(c, t);
    await c.reply(`🎙️ _${t}_\n\n${a}`);
    if (!FFMPEG) return null;
    const v = db.users[c.sender]?.voice;
    return sendVoice(c, cleanAns(a), v?.efek, v?.lang);
  },
});

// ---------- Otak pintar: agen alat, ingatan jangka panjang, rangkum grup, baca PDF ----------
const AGENT_TOOLS = { cuaca: "cuaca", kurs: "kurs", kripto: "kripto", gempa: "gempa", hitung: "hitung", waktu: "jam", berita: "berita", gambar: "img", catat: "catat", ingatkan: "ingatkan", ingat: "ingat" };
const SIDE_EFFECT = new Set(["gambar", "catat", "ingatkan", "ingat"]);
const AGENT_DOC =
  `\n\nKamu punya alat. Gunakan alat HANYA bila benar-benar perlu data nyata atau aksi; untuk obrolan dan pertanyaan umum jawab langsung. ` +
  `Untuk memakai alat, balas HANYA satu baris persis seperti ini: ALAT {"nama":"cuaca","isi":"Jakarta"}\n` +
  `Alat: cuaca(kota), kurs("10 usd idr"), kripto(koin, mis. btc), gempa(""), hitung(ekspresi), waktu(zona, mis. tokyo), berita(terkini/ekonomi/olahraga/tekno/hiburan), ` +
  `gambar(deskripsi gambar yang dibuat), catat(teks catatan), ingatkan("10 menit minum obat"), ingat(fakta tentang pengguna, hanya jika pengguna memintanya). ` +
  `Setelah menerima pesan "HASIL ALAT ...", jawab pengguna dalam bahasa Indonesia berdasarkan hasil itu.`;

async function runTool(c, nama, isi) {
  const cmd = AGENT_TOOLS[nama];
  if (!cmd || !CMDS[cmd]) return "alat tidak dikenal";
  const r = await CMDS[cmd]({ ...c, args: String(isi ?? "").slice(0, 300) });
  return r || "selesai (hasilnya sudah dikirim langsung ke pengguna)";
}

async function agentAsk(c, q) {
  const system = (sysCtx(c) || SYSTEM_PROMPT) + AGENT_DOC;
  let msg = q;
  let sideUsed = false;
  let out = "";
  for (let step = 0; step < 3; step++) {
    out = await askAI(c.key, msg, { system, cloudOnly: true });
    const m = out.match(/ALAT\s*(\{[^\n]*\})/);
    if (!m) return out;
    let call;
    try { call = JSON.parse(m[1]); } catch { return out.replace(/ALAT\s*\{[^\n]*\}/, "").trim() || out; }
    let res;
    if (SIDE_EFFECT.has(call.nama) && sideUsed) res = "dilewati: hanya satu aksi per permintaan";
    else {
      if (SIDE_EFFECT.has(call.nama)) sideUsed = true;
      try { res = await runTool(c, call.nama, call.isi); } catch (e) { res = "alat gagal: " + e.message; }
    }
    msg = `HASIL ALAT ${call.nama}: ${String(res).slice(0, 1500)}\n(Jawab pengguna sekarang berdasarkan hasil ini.)`;
  }
  return out.replace(/ALAT\s*\{[^\n]*\}/, "").trim() || "Maaf, aku belum berhasil menyelesaikannya 🙏";
}

// Ringkasan grup: simpan pesan terakhir di memori (tidak ditulis ke disk)
const recent = new Map();
function pushRecent(jid, who, text) {
  const l = recent.get(jid) || [];
  l.push(`${who}: ${text.slice(0, 300)}`);
  recent.delete(jid);
  recent.set(jid, l.slice(-80));
  while (recent.size > 100) recent.delete(recent.keys().next().value);
}

Object.assign(CMDS, {
  ingat: (c) => {
    if (!c.args) return c.usage("ingat aku suka kopi tanpa gula");
    const f = ((db.users[c.sender] ||= {}).facts ||= []);
    if (f.length >= 20) f.shift();
    f.push(c.args.slice(0, 150));
    saveDb();
    return `🧠 Oke, aku ingat: ${c.args.slice(0, 150)}`;
  },
  ingatan: (c) => {
    const f = db.users[c.sender]?.facts || [];
    return f.length ? "🧠 *Yang kuingat tentangmu*\n" + f.map((t, i) => `${i + 1}. ${t}`).join("\n") + `\n\nHapus: ${PREFIX}lupa <no> atau ${PREFIX}lupa semua` : `Belum ada. Tambah dengan ${PREFIX}ingat <fakta>`;
  },
  lupa: (c) => {
    const u = (db.users[c.sender] ||= {});
    const f = (u.facts ||= []);
    if (c.args === "semua") { u.facts = []; saveDb(); return "🧠 Semua ingatan tentangmu dihapus."; }
    const i = parseInt(c.args) - 1;
    if (!(i >= 0 && i < f.length)) return `Contoh: ${PREFIX}lupa 2  atau  ${PREFIX}lupa semua`;
    f.splice(i, 1); saveDb();
    return "🧠 Dihapus dari ingatan.";
  },
  pikir: (c) =>
    c.args
      ? askAI(c.key, c.args.slice(0, 1500), { stateless: true, system: "Selesaikan masalah berikut dengan penalaran bertahap yang teliti. Tunjukkan langkah singkatnya, lalu beri jawaban akhir yang jelas dalam bahasa Indonesia." })
      : c.usage("pikir jika 3 pekerja selesai 3 hari, berapa hari untuk 6 pekerja?"),
  rangkum: async (c) => {
    if (!c.isGroup) return "Perintah ini khusus grup.";
    if (!providers().length) return "Fitur ini butuh AI cloud (isi geminiKey/groqKey di config.json).";
    const l = recent.get(c.jid) || [];
    if (l.length < 5) return "Belum cukup pesan yang kucatat. Aku hanya mencatat sejak bot menyala 🙏";
    return askAI(c.key, l.join("\n").slice(-7000), {
      stateless: true,
      system: "Rangkum percakapan grup WhatsApp berikut dalam bahasa Indonesia: topik utama, keputusan yang diambil, dan pertanyaan/tugas yang belum terjawab. Singkat dalam poin-poin.",
    });
  },
  baca: async (c) => {
    if (!GEMINI_KEY) return "Fitur ini butuh Gemini API key gratis (isi geminiKey di config.json).";
    const dm = c.m.message.documentMessage || c.m.message.extendedTextMessage?.contextInfo?.quotedMessage?.documentMessage;
    if (!dm) return `Kirim dokumen PDF dengan caption ${PREFIX}baca <pertanyaan>, atau balas dokumennya dengan ${PREFIX}baca`;
    const mime = dm.mimetype || "";
    if (!/pdf|text\/plain/.test(mime)) return "Saat ini hanya PDF dan teks (.txt) yang bisa dibaca.";
    const buf = await getMedia(c, "documentMessage");
    if (!buf) return "Gagal mengambil dokumennya 🙏";
    if (buf.length > 12e6) return "Dokumen terlalu besar (maks ±12 MB).";
    const d = await gemini(cfg.geminiModel, {
      systemInstruction: { parts: [{ text: cloudSystem() }] },
      contents: [{ role: "user", parts: [{ inline_data: { mime_type: mime, data: buf.toString("base64") } }, { text: c.args || "Ringkas isi dokumen ini dalam bahasa Indonesia." }] }],
      generationConfig: { maxOutputTokens: cfg.cloudMaxTokens },
    });
    db.stat.ai++;
    return fmt(geminiText(d));
  },
});

// ---------- Media pintar: baca foto/video/suara/dokumen/link + edit lewat bahasa biasa ----------
const MEDIA_KINDS = ["imageMessage", "videoMessage", "stickerMessage", "documentMessage", "audioMessage"];
const VISUAL = ["imageMessage", "videoMessage", "stickerMessage"];
const MEDIA_TTL = 10 * 60 * 1000;
const mediaRefs = new Map();
const clamp = (x, a, b) => Math.min(b, Math.max(a, Number.isFinite(+x) ? +x : a));
const dl = (c, msg) => downloadMediaMessage(msg, "buffer", {}, { logger: pino({ level: "silent" }), reuploadRequest: c.sock.updateMediaMessage });

function rememberMedia(jid, m) {
  const k = MEDIA_KINDS.find((x) => m.message[x]);
  if (!k) return;
  const key = `${jid}|${k}`;
  mediaRefs.delete(key);
  mediaRefs.set(key, { m, at: Date.now() });
  while (mediaRefs.size > 400) mediaRefs.delete(mediaRefs.keys().next().value);
}
const freshMedia = (jid, kinds) => kinds.some((k) => { const r = mediaRefs.get(`${jid}|${k}`); return r && Date.now() - r.at < MEDIA_TTL; });

// Cari media: pesan ini -> pesan yang dibalas -> media terakhir di chat (10 menit)
function findMedia(c, kinds = MEDIA_KINDS) {
  const own = kinds.find((k) => c.m.message[k]);
  if (own) return { msg: c.m, kind: own, info: c.m.message[own] };
  const ci = c.m.message.extendedTextMessage?.contextInfo;
  const q = ci?.quotedMessage;
  const qk = q && kinds.find((k) => q[k]);
  if (qk) return { msg: { key: { remoteJid: c.jid, id: ci.stanzaId, participant: ci.participant }, message: q }, kind: qk, info: q[qk] };
  let best = null;
  for (const k of kinds) {
    const r = mediaRefs.get(`${c.jid}|${k}`);
    if (r && Date.now() - r.at < MEDIA_TTL && (!best || r.at > best.at)) best = { ...r, k };
  }
  return best ? { msg: best.m, kind: best.k, info: best.m.message[best.k] } : null;
}

// ---- ffmpeg serbaguna (gambar/video/stiker) ----
function ffRun(input, outArgs, { inArgs = [], asFile = false, ms = 120000 } = {}) {
  const run = ffChain.then(() => new Promise((resolve, reject) => {
    let tmp = null;
    if (asFile) {
      fs.mkdirSync("tmp", { recursive: true });
      tmp = path.resolve("tmp", nodeCrypto.randomBytes(6).toString("hex") + ".bin");
      fs.writeFileSync(tmp, input);
    }
    const done = () => { if (tmp) fs.rm(tmp, () => {}); };
    const p = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...inArgs, "-i", asFile ? tmp : "pipe:0", ...outArgs, "pipe:1"]);
    const out = [];
    let err = "";
    const to = setTimeout(() => p.kill("SIGKILL"), ms);
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => (err += d));
    p.stdin.on("error", () => {});
    p.on("error", (e) => { clearTimeout(to); done(); reject(e); });
    p.on("close", (code) => {
      clearTimeout(to); done();
      code === 0 && out.length ? resolve(Buffer.concat(out)) : reject(new Error("ffmpeg gagal: " + err.slice(0, 200)));
    });
    asFile ? p.stdin.end() : p.stdin.end(input);
  }));
  ffChain = run.catch(logger.swallow("index.js:1201"));
  return run;
}

// ---- Edit: instruksi bebas -> daftar operasi aman (whitelist) -> ffmpeg ----
const OPS = {
  hitamputih: () => "hue=s=0",
  sepia: () => "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131",
  negatif: () => "negate",
  blur: (n) => `gblur=sigma=${clamp(n ?? 6, 1, 30)}`,
  tajam: () => "unsharp=5:5:1.5:5:5:0",
  terang: (n) => `eq=brightness=${clamp(n ?? 0.2, -0.8, 0.8)}`,
  kontras: (n) => `eq=contrast=${clamp(n ?? 1.3, 0.3, 3)}`,
  saturasi: (n) => `eq=saturation=${clamp(n ?? 1.6, 0, 3)}`,
  putar: (n) => ({ 90: "transpose=1", 180: "transpose=1,transpose=1", 270: "transpose=2" })[Number(n) || 90] || null,
  balik: (n) => (n === "v" ? "vflip" : "hflip"),
  pixel: (n) => { const k = Math.round(clamp(n ?? 12, 2, 60)); return `scale=trunc(iw/${k}):trunc(ih/${k}),scale=iw*${k}:ih*${k}:flags=neighbor`; },
  vignette: () => "vignette=PI/4",
  lebar: (n) => `scale=${Math.round(clamp(n ?? 800, 64, 2048))}:-2`,
  persegi: () => "crop=min(iw\\,ih):min(iw\\,ih)",
  potong169: () => "crop=if(gt(iw/ih\\,16/9)\\,ih*16/9\\,iw):if(gt(iw/ih\\,16/9)\\,ih\\,iw*9/16)",
};
const EDIT_SYS =
  `Ubah instruksi edit foto/video dari pengguna menjadi JSON array operasi. Operasi tersedia: ` +
  `hitamputih, sepia, negatif, blur(n 1-30), tajam, terang(n -0.8..0.8; negatif = lebih gelap), kontras(n 0.3..3), saturasi(n 0..3), putar(n 90/180/270), balik(n "h" atau "v"), ` +
  `pixel(n 2..60), vignette, lebar(n piksel), persegi, potong169, dan khusus video: cepat, lambat, bisu. ` +
  `Balas HANYA JSON, contoh: [{"op":"blur","n":8},{"op":"hitamputih"}]. ` +
  `Jika instruksi butuh mengubah ISI gambar (ganti background, hapus/tambah objek, ganti wajah/baju) atau tidak ada operasinya, balas {"tidakbisa":"alasan singkat"}.`;

function kwOps(t) {
  t = t.toLowerCase();
  const num = parseFloat(((t.match(/(\d+(?:[.,]\d+)?)/) || [])[1] || "").replace(",", "."));
  const o = [];
  if (/hitam\s*putih|monokrom|grayscale|abu-?abu/.test(t)) o.push({ op: "hitamputih" });
  if (/sepia|jadul|vintage/.test(t)) o.push({ op: "sepia" });
  if (/negatif|negative|invert/.test(t)) o.push({ op: "negatif" });
  if (/blur|buram|kabur|samar/.test(t)) o.push({ op: "blur", n: num || undefined });
  if (/tajam|sharp|jernih/.test(t)) o.push({ op: "tajam" });
  if (/terang|cerah/.test(t)) o.push({ op: "terang", n: 0.2 });
  if (/gelap/.test(t)) o.push({ op: "terang", n: -0.2 });
  if (/kontras/.test(t)) o.push({ op: "kontras" });
  if (/saturasi|warna(nya)? (lebih )?hidup/.test(t)) o.push({ op: "saturasi" });
  if (/putar|rotate|rotasi/.test(t)) o.push({ op: "putar", n: [90, 180, 270].includes(num) ? num : 90 });
  if (/cermin|mirror|balik/.test(t)) o.push({ op: "balik", n: /vertikal|atas bawah/.test(t) ? "v" : "h" });
  if (/pixel|piksel|mosaik/.test(t)) o.push({ op: "pixel", n: num || undefined });
  if (/vignette/.test(t)) o.push({ op: "vignette" });
  if (/persegi|square|1:1/.test(t)) o.push({ op: "persegi" });
  if (/16:9|16x9/.test(t)) o.push({ op: "potong169" });
  if (/perkecil|kecilkan|resize|lebar/.test(t) && num) o.push({ op: "lebar", n: num });
  if (/percepat|cepat/.test(t)) o.push({ op: "cepat" });
  if (/perlambat|lambat/.test(t)) o.push({ op: "lambat" });
  if (/bisu|mute|tanpa suara/.test(t)) o.push({ op: "bisu" });
  return o;
}

async function planEdit(c, instr) {
  if (providers().length) {
    try {
      const out = await askAI(c.key, instr.slice(0, 300), { stateless: true, cloudOnly: true, system: EDIT_SYS, noWeb: true });
      const j = JSON.parse(out.match(/[\[{][\s\S]*[\]}]/)[0]);
      if (j.tidakbisa) return { no: String(j.tidakbisa) };
      if (Array.isArray(j) && j.length) return { ops: j };
    } catch (e) { console.error("planEdit:", e.message); }
  }
  const ops = kwOps(instr);
  return ops.length ? { ops } : { no: "aku belum paham maksud editnya" };
}

function buildEdit(ops, isVideo) {
  const vf = [];
  let af = "", mute = false;
  for (const o of ops.slice(0, 6)) {
    if (o.op === "cepat" && isVideo) { vf.push("setpts=PTS/2"); af = "atempo=2"; }
    else if (o.op === "lambat" && isVideo) { vf.push("setpts=PTS*2"); af = "atempo=0.5"; }
    else if (o.op === "bisu" && isVideo) mute = true;
    else if (OPS[o.op]) { const f = OPS[o.op](o.n); if (f) vf.push(f); }
  }
  return { vf: vf.join(","), af, mute };
}

const CAN_DO = `Yang bisa: hitam putih, sepia, negatif, blur, tajam, terang/gelap, kontras, warna lebih hidup, putar, balik/cermin, pixel, vignette, ubah lebar, potong persegi/16:9, jadikan stiker (video: cepat, lambat, bisu).\nMengubah ISI gambar (ganti background, hapus/tambah objek) belum bisa karena AI pengedit gambar tidak ada yang gratis.`;
const STK_VF = "scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000";

// ---- Baca dokumen kantor / teks / zip ----
const xmlText = (s) => s.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, "&");
async function extractOffice(buf, ext) {
  const { unzipSync, strFromU8 } = await import("fflate");
  const z = unzipSync(new Uint8Array(buf));
  const get = (p) => (z[p] ? strFromU8(z[p]) : "");
  const num = (k) => parseInt((k.match(/(\d+)\.xml$/) || [0, 0])[1]);
  if (ext === "docx") return xmlText(get("word/document.xml").replace(/<\/w:p>/g, "\n").replace(/<w:tab\/>/g, "\t"));
  if (ext === "pptx") return Object.keys(z).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => num(a) - num(b)).map((k, i) => `--- Slide ${i + 1} ---\n` + xmlText(get(k).replace(/<\/a:p>/g, "\n"))).join("\n");
  if (ext === "xlsx") {
    const ss = [...get("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xmlText(m[1]));
    return Object.keys(z).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => num(a) - num(b)).map((k) => {
      const rows = [...get(k).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) =>
        [...r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((cm) => {
          const t = /t="(\w+)"/.exec(cm[1])?.[1];
          const v = /<v>([\s\S]*?)<\/v>/.exec(cm[2] || "")?.[1] ?? /<t[^>]*>([\s\S]*?)<\/t>/.exec(cm[2] || "")?.[1] ?? "";
          return t === "s" ? ss[+v] ?? "" : xmlText(v);
        }).join(" | "));
      return `--- ${k.split("/").pop()} ---\n` + rows.join("\n");
    }).join("\n");
  }
  if (ext === "zip") return "Isi arsip ZIP:\n" + Object.entries(z).slice(0, 60).map(([k, v]) => `${k} (${v.length} B)`).join("\n");
  return "";
}
const TEXT_EXT = new Set(["txt", "md", "csv", "json", "xml", "html", "htm", "js", "ts", "py", "java", "c", "cpp", "cs", "go", "rs", "php", "rb", "sh", "sql", "yml", "yaml", "ini", "log", "css", "kt", "swift", "lua"]);

// ---- Transkripsi suara: Groq Whisper, atau Gemini bila tidak ada key Groq ----
async function transcribeGemini(buf) {
  const d = await gemini(cfg.geminiModel, {
    contents: [{ role: "user", parts: [{ inline_data: { mime_type: "audio/ogg", data: buf.toString("base64") } }, { text: "Transkripsikan audio ini apa adanya dalam bahasa aslinya. Keluarkan hanya teks transkripnya." }] }],
    generationConfig: { maxOutputTokens: 1200 },
  });
  return geminiText(d);
}
async function transcribe(buf) {
  return GROQ_KEY ? transcribeGroq(buf) : GEMINI_KEY ? transcribeGemini(buf) : transcribeLocal(buf);
}

// ---- Tanya apa saja soal media ----
const NOGEM = "Untuk membaca gambar/video/PDF aku butuh Gemini API key gratis (isi geminiKey di config.json).";
async function mediaAsk(c, question, kinds) {
  const f = findMedia(c, kinds);
  if (!f) return `Kirim atau balas dulu mediannya (foto, video, voice note, atau dokumen), lalu ulangi perintahnya 📎`;
  const { kind, info } = f;
  const mime = (info.mimetype || "").split(";")[0];
  const buf = await dl(c, f.msg);
  if (!buf) return "Gagal mengambil medianya 🙏";

  if (kind === "audioMessage") {
    if (buf.length > 5e6) return "Audio terlalu panjang (maks ±5 MB).";
    const t = await transcribe(buf);
    if (!t) return "Suaranya tidak terdengar jelas 🙏";
    if (!question) return `🎙️ *Isi voice note:*\n${t}`;
    return askAI(c.key, `Transkrip audio:\n${t}\n\nPermintaan: ${question}`, { stateless: true });
  }

  if (VISUAL.includes(kind)) {
    if (!GEMINI_KEY) return localVision(c, buf, kind, question);
    const isVid = kind === "videoMessage";
    if (buf.length > (isVid ? 14e6 : 8e6)) return isVid ? "Video terlalu besar (maks ±14 MB). Coba yang lebih pendek 🙏" : "Gambar terlalu besar.";
    const q = question || (isVid ? "Jelaskan isi video ini (kejadian, orang/objek, dan ucapan penting) dalam bahasa Indonesia." : "Jelaskan isi gambar ini secara jelas dalam bahasa Indonesia. Jika ada teks, sebutkan juga.");
    const d = await gemini(cfg.geminiModel, {
      systemInstruction: { parts: [{ text: cloudSystem() }] },
      contents: [{ role: "user", parts: [{ inline_data: { mime_type: kind === "stickerMessage" ? "image/webp" : mime || (isVid ? "video/mp4" : "image/jpeg"), data: buf.toString("base64") } }, { text: q }] }],
      generationConfig: { maxOutputTokens: cfg.cloudMaxTokens },
    });
    db.stat.ai++;
    return fmt(geminiText(d));
  }

  // dokumen
  const name = info.fileName || "dokumen";
  const ext = (name.split(".").pop() || "").toLowerCase();
  const q = question || "Ringkas isi dokumen ini dalam bahasa Indonesia.";
  if (buf.length > 12e6) return "Dokumen terlalu besar (maks ±12 MB).";
  if (/pdf/.test(mime) || ext === "pdf") {
    if (!GEMINI_KEY) return localPdf(c, buf, q);
    const d = await gemini(cfg.geminiModel, {
      systemInstruction: { parts: [{ text: cloudSystem() }] },
      contents: [{ role: "user", parts: [{ inline_data: { mime_type: "application/pdf", data: buf.toString("base64") } }, { text: q }] }],
      generationConfig: { maxOutputTokens: cfg.cloudMaxTokens },
    });
    db.stat.ai++;
    return fmt(geminiText(d));
  }
  let text = "";
  if (["docx", "pptx", "xlsx", "zip"].includes(ext)) text = await extractOffice(buf, ext).catch(() => "");
  else if (TEXT_EXT.has(ext) || mime.startsWith("text/")) text = buf.toString("utf8");
  else return `Tipe file *.${ext || mime}* belum bisa kubaca. Yang bisa: PDF, DOCX, XLSX, PPTX, ZIP (daftar isi), TXT/CSV/JSON/kode.`;
  if (!text.trim()) return "Isi file kosong atau tidak bisa dibaca 🙏";
  return askDocText(c, name, text, q, !question);
}

// ---- Ringkas link (dengan penjagaan agar tidak mengakses jaringan internal) ----
const isPrivIp = (ip) => { ip = ip.replace(/^::ffff:/i, ""); return /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) || /^(::1|::$|fc|fd|fe80)/i.test(ip); };
async function assertPublic(host) {
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new Error("alamat tidak diizinkan");
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivIp(a.address))) throw new Error("alamat tidak diizinkan");
}
async function fetchPage(url) {
  let cur = url, r;
  for (let i = 0; i < 4; i++) {
    await assertPublic(new URL(cur).hostname);
    r = await fetch(cur, { redirect: "manual", signal: AbortSignal.timeout(20000), headers: { "user-agent": "Mozilla/5.0", "accept-language": "id,en;q=0.8" } });
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc) { cur = new URL(loc, cur).href; continue; }
    break;
  }
  if (!r.ok) throw new Error("HTTP " + r.status);
  if (!/text|json|xml/.test(r.headers.get("content-type") || "")) throw new Error("bukan halaman teks");
  const html = (await r.text()).slice(0, 700000);
  const title = xmlText(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || "").trim();
  const body = xmlText(html.replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|section|article)>/gi, "\n")).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  return { title, text: body.slice(0, 14000) };
}
async function linkSummary(c, url) {
  const { title, text } = await fetchPage(url);
  autoIndex(c, title || url, text);
  if (text.length < 80) return "Halamannya hampir tidak berisi teks yang bisa dibaca 🙏";
  return askAI(c.key, `Isi halaman "${title}" (${url}):\n${text.slice(0, providers().length ? 14000 : Math.floor(CC() * 0.85))}\n\nRingkas dalam bahasa Indonesia: inti utama dalam poin-poin singkat.`, { stateless: true });
}

const EDIT_WORD = /\b(blur|buram|kabur|hitam\s*putih|monokrom|grayscale|sepia|negatif|putar|rotasi|rotate|balik|mirror|cermin|pixel|piksel|mosaik|terang|gelap|tajam|kontras|saturasi|persegi|crop|potong|perbesar|perkecil|kecilkan|resize|vignette|bisu|mute|cepat|percepat|lambat|perlambat)\b/i;
const EDIT_ACT = /\b(edit|ubah|ganti|hapus|tambah(?:kan)?|jadikan|jadiin|bikin(?:kan)?|buat(?:kan)?)\b/i;
const EDIT_NOUN = /\b(background|latar|warna|gambar|foto|video|ini|nya|baju|rambut|wajah|objek|orang)\b/i;
const ASK_WORD = /\b(ini|itu|tadi|barusan|gambar|foto|video|dokumen|file|berkas|voice|suara|isinya|isi)\b/i;

// Chat pribadi tanpa awalan: kirim media / lanjutan obrolan tentang media / link
function routeFollowUp(m, jid, text, who = {}) {
  const bf = berkasFollow(m, jid, text, who);
  if (bf) return bf;
  if (MEDIA_KINDS.some((k) => m.message[k])) return { name: "_media", args: text };
  if (/^https?:\/\/\S+$/i.test(text)) return { name: "_link", args: text };
  if (docFollow(jid, text)) return { name: "_revisi", args: text };
  const q = m.message.extendedTextMessage?.contextInfo?.quotedMessage;
  const quoted = q && MEDIA_KINDS.some((k) => q[k]);
  if (!quoted && !freshMedia(jid, MEDIA_KINDS)) return null;
  const visual = quoted ? VISUAL.some((k) => q[k]) : freshMedia(jid, VISUAL);
  if (visual && /\b(stiker|sticker)\b/i.test(text)) return { name: "stiker", args: text };
  if (/\bmp3\b/i.test(text)) return { name: "mp3", args: text };
  if (visual && (EDIT_WORD.test(text) || (EDIT_ACT.test(text) && EDIT_NOUN.test(text)))) return { name: "edit", args: text };
  if (quoted || ASK_WORD.test(text)) return { name: "_media", args: text };
  return null;
}

Object.assign(CMDS, {
  lihat: (c) => mediaAsk(c, c.args),
  baca: (c) => mediaAsk(c, c.args),
  ocr: (c) => mediaAsk(c, "Salin semua teks yang terlihat apa adanya, persis sesuai aslinya.", [...VISUAL, "documentMessage"]),
  soal: (c) => mediaAsk(c, "Selesaikan soal atau pertanyaan pada gambar/dokumen ini langkah demi langkah dalam bahasa Indonesia, lalu tulis jawaban akhirnya dengan jelas.", [...VISUAL, "documentMessage"]),
  tgambar: (c) => mediaAsk(c, "Terjemahkan semua teks pada gambar ini ke bahasa Indonesia (jika sudah bahasa Indonesia, terjemahkan ke bahasa Inggris). Tulis hasil terjemahannya saja.", [...VISUAL, "documentMessage"]),
  _media: async (c) => {
    const out = await mediaAsk(c, c.args);
    const f = findMedia(c);
    const hint = !c.args && f && VISUAL.includes(f.kind) ? `\n\n_✏️ Mau diedit? Bilang aja, mis. "jadikan hitam putih", "blur 10", "putar 90", "bikin stiker"._` : "";
    return out + hint;
  },
  _link: (c) => linkSummary(c, c.args),
  ringkaslink: (c) => (/^https?:\/\/\S+$/i.test(c.args) ? linkSummary(c, c.args) : c.usage("ringkaslink https://contoh.com/artikel")),
  _lokasi: async (c) => {
    const l = c.m.message.locationMessage;
    const d = await getJson(`https://nominatim.openstreetmap.org/reverse?format=json&accept-language=id&lat=${l.degreesLatitude}&lon=${l.degreesLongitude}`).catch(() => null);
    return `📍 ${d?.display_name || "Alamat tidak ditemukan"}\nKoordinat: ${l.degreesLatitude.toFixed(5)}, ${l.degreesLongitude.toFixed(5)}\nPeta: https://maps.google.com/?q=${l.degreesLatitude},${l.degreesLongitude}`;
  },

  edit: async (c) => {
    if (!FFMPEG) return NOFF;
    const f = findMedia(c, VISUAL);
    if (!f) return `Kirim/balas foto atau video dulu, lalu bilang mau diedit apa.\nContoh: ${PREFIX}edit jadikan hitam putih dan blur`;
    if (!c.args) return c.usage("edit jadikan hitam putih dan blur");
    const plan = await planEdit(c, c.args);
    if (plan.no) return `Belum bisa: ${plan.no}.\n\n${CAN_DO}`;
    const isVid = f.kind === "videoMessage";
    const { vf, af, mute } = buildEdit(plan.ops, isVid);
    if (!vf && !mute) return `Belum ada operasi yang bisa kujalankan.\n\n${CAN_DO}`;
    const buf = await dl(c, f.msg);
    if (!buf || buf.length > (isVid ? 14e6 : 8e6)) return "Medianya terlalu besar atau gagal diunduh 🙏";
    if (!isVid) {
      const out = await ffRun(buf, ["-vf", vf, "-frames:v", "1", "-q:v", "3", "-f", "image2pipe", "-c:v", "mjpeg"]);
      await c.sock.sendMessage(c.jid, { image: out, caption: "✅ Selesai! Mau diubah lagi? Bilang saja." }, { quoted: c.m });
      return null;
    }
    await c.reply("⏳ Memproses video, mohon tunggu sebentar...");
    const out = await ffRun(buf, [
      "-t", "30", "-vf", `${vf || "null"},scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p`,
      ...(mute ? ["-an"] : [...(af ? ["-af", af] : []), "-c:a", "aac", "-b:a", "96k"]),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-movflags", "frag_keyframe+empty_moov", "-f", "mp4",
    ], { asFile: true, ms: 240000 });
    await c.sock.sendMessage(c.jid, { video: out, mimetype: "video/mp4", caption: "✅ Selesai!" }, { quoted: c.m });
    return null;
  },
  stiker: async (c) => {
    if (!FFMPEG) return NOFF;
    const f = findMedia(c, VISUAL);
    if (!f) return "Kirim/balas foto atau video dulu, lalu ketik perintahnya 🖼️";
    const buf = await dl(c, f.msg);
    if (!buf || buf.length > 14e6) return "Medianya terlalu besar 🙏";
    let out;
    if (f.kind === "videoMessage") {
      for (const [fps, q] of [[12, 45], [8, 25]]) {
        out = await ffRun(buf, ["-t", "6", "-vf", `fps=${fps},${STK_VF}`, "-loop", "0", "-an", "-c:v", "libwebp", "-q:v", String(q), "-compression_level", "5", "-f", "webp"], { asFile: true, ms: 180000 });
        if (out.length < 950000) break;
      }
    } else {
      out = await ffRun(buf, ["-vf", STK_VF, "-frames:v", "1", "-c:v", "libwebp", "-q:v", "70", "-f", "webp"]);
    }
    await c.sock.sendMessage(c.jid, { sticker: out }, { quoted: c.m });
    return null;
  },
  toimg: async (c) => {
    if (!FFMPEG) return NOFF;
    const f = findMedia(c, ["stickerMessage"]);
    if (!f) return "Balas sebuah stiker dengan perintah ini 🖼️";
    const out = await ffRun(await dl(c, f.msg), ["-frames:v", "1", "-f", "image2pipe", "-c:v", "png"]);
    await c.sock.sendMessage(c.jid, { image: out, caption: "✅" }, { quoted: c.m });
    return null;
  },
  mp3: async (c) => {
    if (!FFMPEG) return NOFF;
    const f = findMedia(c, ["videoMessage", "audioMessage"]);
    if (!f) return "Kirim/balas video atau audio dulu, lalu ketik perintahnya 🎵";
    const buf = await dl(c, f.msg);
    if (!buf || buf.length > 14e6) return "Medianya terlalu besar 🙏";
    const out = await ffRun(buf, ["-vn", "-c:a", "libmp3lame", "-b:a", "128k", "-f", "mp3"], { asFile: true, ms: 180000 });
    await c.sock.sendMessage(c.jid, { audio: out, mimetype: "audio/mpeg" }, { quoted: c.m });
    return null;
  },
});

// ---------- MODE MANDIRI: semua jalan di server sendiri, tanpa API AI lain ----------
let lastSrc = "Wikipedia";

// ---- Model lokal (transformers.js) dimuat sesuai kebutuhan lalu dibuang saat idle ----
let TFM, idleT;
const pipes = new Map();
async function tfm() {
  if (!TFM) {
    try { TFM = await import("@huggingface/transformers"); }
    catch { throw new Error("modul @huggingface/transformers belum terpasang (lihat README)"); }
    TFM.env.cacheDir = path.resolve("models/hf");
    TFM.env.allowLocalModels = false;
  }
  return TFM;
}
async function getPipe(task, model, opts = {}) {
  const key = task + "|" + model;
  if (!pipes.has(key)) {
    for (const p of pipes.values()) await p.dispose?.().catch?.(() => {}); // hemat RAM: hanya 1 model aktif
    pipes.clear();
    pipes.set(key, await (await tfm()).pipeline(task, model, opts));
  }
  clearTimeout(idleT);
  idleT = setTimeout(async () => {
    for (const p of pipes.values()) await p.dispose?.().catch?.(() => {});
    pipes.clear();
  }, (cfg.idleSec || 180) * 1000);
  return pipes.get(key);
}

// ---- Telinga: suara -> teks (Whisper lokal) ----
async function whisperPcm(pcm) {
  const f32 = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength));
  const asr = await getPipe("automatic-speech-recognition", cfg.sttModel, { dtype: "q8" });
  const o = await asr(f32, { language: cfg.sttLang === "id" ? "indonesian" : cfg.sttLang, task: "transcribe", chunk_length_s: 30 });
  return (o.text || "").trim();
}
function transcribeLocal(buf) {
  if (!FFMPEG) throw new Error("ffmpeg diperlukan untuk mendengar suara");
  return enqueue(async () => whisperPcm(await ffRun(buf, ["-vn", "-t", "60", "-f", "f32le", "-ar", "16000", "-ac", "1"])));
}

// ---- Mulut: teks -> suara (MMS-TTS Indonesia lokal), cadangan Google TTS ----
const SAT = ["nol", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
function terbilang(n) {
  n = Math.floor(n);
  const r = (x, d, w) => terbilang(Math.floor(x / d)) + " " + w + (x % d ? " " + terbilang(x % d) : "");
  if (n < 12) return SAT[n];
  if (n < 20) return terbilang(n - 10) + " belas";
  if (n < 100) return r(n, 10, "puluh");
  if (n < 200) return "seratus" + (n - 100 ? " " + terbilang(n - 100) : "");
  if (n < 1000) return r(n, 100, "ratus");
  if (n < 2000) return "seribu" + (n - 1000 ? " " + terbilang(n - 1000) : "");
  if (n < 1e6) return r(n, 1e3, "ribu");
  if (n < 1e9) return r(n, 1e6, "juta");
  if (n < 1e12) return r(n, 1e9, "miliar");
  return String(n).split("").map((d) => SAT[+d]).join(" ");
}
function ttsLocal(text) {
  const clean = text.toLowerCase().replace(/\d+/g, (m) => " " + terbilang(+m) + " ").replace(/[^a-z\s,.!?']/g, " ").replace(/\s+/g, " ").trim().slice(0, cfg.voiceMaxChars);
  if (!clean) throw new Error("teks kosong");
  return enqueue(async () => {
    const t = await getPipe("text-to-speech", cfg.ttsModel);
    const o = await t(clean);
    return { pcm: Buffer.from(o.audio.buffer, o.audio.byteOffset, o.audio.byteLength), rate: o.sampling_rate };
  });
}
async function localOrWebVoice(text, lang, filter) {
  if (lang && lang !== "id") return ff(await tts(text, lang), filter);
  try {
    const { pcm, rate } = await ttsLocal(text);
    return await ff(pcm, filter, ["-f", "f32le", "-ar", String(rate), "-ac", "1"]);
  } catch (e) {
    console.error("TTS lokal:", e.message);
    if (!cfg.ttsWebFallback) throw e;
  }
  return ff(await tts(text, lang), filter);
}

// ---- Mata: OCR + deskripsi gambar lokal ----
const toJpeg = (buf) => (FFMPEG ? ffRun(buf, ["-vf", "scale='min(1280,iw)':-2", "-frames:v", "1", "-q:v", "3", "-f", "image2pipe", "-c:v", "mjpeg"]) : buf);
async function captionImg(jpeg) {
  const { RawImage } = await tfm();
  const img = await RawImage.fromBlob(new Blob([jpeg], { type: "image/jpeg" }));
  const cap = await getPipe("image-to-text", cfg.captionModel);
  return ((await cap(img, { max_new_tokens: 40 }))[0]?.generated_text || "").trim();
}
async function ocrImg(jpeg) {
  let w;
  try {
    const { createWorker } = await import("tesseract.js");
    w = await createWorker(cfg.ocrLang, 1, { cachePath: path.resolve("models/tess") });
    return ((await w.recognize(jpeg)).data.text || "").trim();
  } catch (e) { console.error("OCR:", e.message); return ""; }
  finally { await w?.terminate().catch(logger.swallow("index.js:1608")); }
}

async function localVision(c, buf, kind, question) {
  const isVid = kind === "videoMessage";
  if (isVid && !FFMPEG) return NOFF;
  if (buf.length > (isVid ? 14e6 : 8e6)) return "Medianya terlalu besar 🙏";
  await c.reply("⏳ Menganalisis di server sendiri (tanpa API luar), agak lama ya...");
  let facts = cGet("vision", sha(buf) + kind);
  if (facts === undefined) facts = await enqueue(async () => {
    const frames = [];
    let speech = "";
    if (isVid) {
      for (const ss of ["0.5", "4", "9"]) {
        try { frames.push(await ffRun(buf, ["-frames:v", "1", "-vf", "scale=480:-2", "-q:v", "4", "-f", "image2pipe", "-c:v", "mjpeg"], { inArgs: ["-ss", ss], asFile: true })); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:1622)", { err: e }); }
      }
      try {
        const pcm = await ffRun(buf, ["-vn", "-t", "45", "-f", "f32le", "-ar", "16000", "-ac", "1"], { asFile: true });
        if (pcm.length > 32000) speech = await whisperPcm(pcm);
      } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:1627)", { err: e }); }
    } else frames.push(await toJpeg(buf));
    const caps = [];
    for (const f of frames) caps.push(await captionImg(f).catch((e) => { console.error("caption:", e.message); return ""; }));
    const ocr = isVid ? "" : await ocrImg(frames[0]);
    return [
      caps.some(Boolean) ? (isVid ? "Cuplikan video (bahasa Inggris): " + caps.map((x, i) => `${i + 1}) ${x}`).join("; ") : "Deskripsi gambar (bahasa Inggris): " + caps[0]) : "",
      ocr.length > 8 ? `Teks pada gambar:\n${ocr.slice(0, 1500)}` : "",
      speech ? `Ucapan dalam video: ${speech.slice(0, 800)}` : "",
    ].filter(Boolean).join("\n");
  });
  if (facts) cSet("vision", sha(buf) + kind, facts, 14 * 86400);
  if (!facts) return "Aku belum berhasil menganalisis medianya 🙏 (pastikan modul AI lokal terpasang, lihat README).";
  if (!context) return facts;
  const task = question || (isVid ? "Jelaskan isi video ini secara singkat." : "Jelaskan isi gambar ini secara singkat.");
  return askAI(c.key, `Data hasil analisis otomatis:\n${facts}\n\nTugas: ${task}\nJawab dalam bahasa Indonesia berdasarkan data di atas saja; jangan mengarang detail yang tidak ada.`, { stateless: true });
}

// ---- Pembaca dokumen lokal ----
async function pdfText(buf) {
  const { getDocumentProxy, extractText } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  return (await extractText(pdf, { mergePages: true })).text;
}
async function docToText(buf, info) {
  const mime = (info.mimetype || "").split(";")[0];
  const ext = ((info.fileName || "").split(".").pop() || "").toLowerCase();
  if (/pdf/.test(mime) || ext === "pdf") return pdfText(buf);
  if (["docx", "pptx", "xlsx"].includes(ext)) return extractOffice(buf, ext);
  if (TEXT_EXT.has(ext) || mime.startsWith("text/")) return buf.toString("utf8");
  return null;
}

// ---- Pengetahuan sendiri: tanya-jawab yang diajarkan + dokumen (pencarian BM25) ----
const KB_FILE = path.resolve("data/kb.json");
let kb = { qa: [], docs: [] };
kb = { ...kb, ...loadJson(KB_FILE) };
let kbT;
function saveKb() {
  clearTimeout(kbT);
  kbT = setTimeout(() => { try { fs.mkdirSync(path.dirname(KB_FILE), { recursive: true }); writeJsonAtomic(KB_FILE, kb); } catch (e) { console.error("Gagal simpan KB:", e.message); } }, 2000);
}
const STOP = new Set("yang dan di ke dari untuk dengan ini itu adalah apa siapa bagaimana kapan dimana mengapa kenapa pada dalam atau juga akan sudah bisa saya aku kamu kita nya the of is are and for".split(" "));
const toks = (s) => (s.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((w) => !STOP.has(w));
function chunkText(t) {
  const out = [];
  let cur = "";
  for (const p of t.replace(/\r/g, "").split(/\n{2,}|(?<=[.!?])\s+/)) {
    if ((cur + " " + p).length > 500 && cur) { out.push(cur.trim()); cur = p; } else cur += " " + p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.slice(0, 300);
}
function bm25(items, text, q, k = 3) {
  const qt = [...new Set(toks(q))];
  if (!qt.length || !items.length) return [];
  const tk = items.map((x) => toks(text(x)));
  const df = new Map();
  tk.forEach((t) => new Set(t).forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
  const N = items.length, avg = tk.reduce((a, t) => a + t.length, 0) / N || 1;
  return items.map((x, i) => {
    const tf = new Map();
    tk[i].forEach((w) => tf.set(w, (tf.get(w) || 0) + 1));
    let s = 0;
    for (const w of qt) {
      const f = tf.get(w) || 0;
      if (!f) continue;
      const d = df.get(w) || 0;
      s += Math.log(1 + (N - d + 0.5) / (d + 0.5)) * ((f * 2.2) / (f + 1.2 * (0.25 + (0.75 * tk[i].length) / avg)));
    }
    return { x, s };
  }).filter((r) => r.s > 0).sort((a, b) => b.s - a.s).slice(0, k);
}
function kbExact(q, who) {
  const qt = new Set(toks(q));
  if (qt.size < 2) return null;
  let best = null, bs = 0;
  for (const p of kb.qa) {
    if (p.owner && p.owner !== who) continue;
    const pt = new Set(toks(p.q));
    const inter = [...qt].filter((w) => pt.has(w)).length;
    const j = inter / (qt.size + pt.size - inter);
    if (j > bs) { bs = j; best = p; }
  }
  return bs >= 0.7 ? best.a : null;
}
const kbHits = (q) => bm25(kb.docs.flatMap((d) => d.chunks.map((ch) => ({ d, ch }))), (x) => x.ch, q, 3).filter((r) => r.s >= 2).map((r) => r.x);
const canTeach = (c) => c.isOwner;

// Teks panjang -> muat ke konteks model kecil
async function localPdf(c, buf, q) {
  const t = (await pdfText(buf).catch((e) => { console.error("PDF:", e.message); return ""; })).trim();
  if (t.length < 20) return "PDF-nya tidak berisi teks yang bisa dibaca (mungkin hasil scan) 🙏";
  return askDocText(c, "dokumen.pdf", t, q, q.startsWith("Ringkas"));
}

// ---- Pencarian web tanpa API (DuckDuckGo HTML + Wikipedia) ----
async function ddgSearch(q) {
  const r = await fetch("https://html.duckduckgo.com/html/", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "Mozilla/5.0" },
    body: "q=" + encodeURIComponent(q) + "&kl=id-id",
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error("ddg " + r.status);
  const html = await r.text();
  return [...html.matchAll(/<a[^>]*class="result__a"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g)]
    .map((m) => ({ title: xmlText(m[1]).trim(), snippet: xmlText(m[2]).replace(/\s+/g, " ").trim() }))
    .filter((x) => x.snippet);
}
async function webContext(q) {
  const parts = [];
  const ddg = await ddgSearch(q).catch(() => []);
  if (ddg.length) { parts.push(...ddg.slice(0, 3).map((r) => `${r.title}: ${r.snippet}`)); lastSrc = "DuckDuckGo"; }
  const w = await wikiSearch(q, 1, 450).catch(() => "");
  if (w) { parts.push(w); lastSrc = ddg.length ? "DuckDuckGo & Wikipedia" : "Wikipedia"; }
  return parts.join("\n\n").slice(0, 2200);
}

// ---- Router niat (tanpa AI): pertanyaan umum langsung ke alat yang tepat ----
const CUR = { dolar: "USD", usd: "USD", euro: "EUR", eur: "EUR", yen: "JPY", jpy: "JPY", ringgit: "MYR", myr: "MYR", pound: "GBP", poundsterling: "GBP", sgd: "SGD", rupiah: "IDR", idr: "IDR" };
async function smartRoute(c, q) {
  const t = q.toLowerCase().trim().replace(/[?!.]+$/, "");
  const call = async (cmd, args) => (await CMDS[cmd]({ ...c, args })) || "✅ Sudah kukirim.";
  let m;
  if ((m = t.match(/^(?:gimana |bagaimana |apa )?(?:cuaca|prakiraan cuaca)(?: hari ini| besok| sekarang)?(?: di| untuk)?\s+([a-z .]{2,40})$/))) return call("cuaca", m[1]);
  if (/^(?:ada )?gempa(?: terbaru| terkini| hari ini| barusan)?$/.test(t)) return call("gempa", "");
  if ((m = t.match(/^(?:jadwal )?(?:sholat|salat|solat)(?: hari ini)?(?: di| untuk)?\s+([a-z .]{2,40})$/))) return call("sholat", m[1]);
  if ((m = t.match(/^harga\s+(bitcoin|btc|ethereum|eth|bnb|solana|sol|doge|dogecoin|xrp|ton)$/))) return call("kripto", m[1]);
  if ((m = t.match(/^(?:kurs|nilai tukar)\s+([a-z]+)(?:\s+(?:ke|to|terhadap)?\s*([a-z]+))?$/)) && CUR[m[1]]) return call("kurs", `${CUR[m[1]]} ${CUR[m[2]] || "IDR"}`);
  if ((m = t.match(/^berapa\s+([\d.,]+)\s*([a-z]+)\s+(?:dalam |ke |jadi )?([a-z]+)$/)) && CUR[m[2]] && CUR[m[3]]) return call("kurs", `${m[1]} ${CUR[m[2]]} ${CUR[m[3]]}`);
  if ((m = t.match(/^(?:hitung|berapa)\s+(?:hasil\s+)?([\d\s+\-*/().,^%x×÷]+)$/)) && /[+\-*/^x×÷]/.test(m[1])) return call("hitung", m[1].replace(/[x×]/g, "*").replace(/÷/g, "/"));
  if ((m = t.match(/^jam berapa(?: sekarang)?(?: di\s+(.+))?$/))) return call("jam", m[1] || "");
  if ((m = t.match(/^(?:berita|kabar)(?: terbaru| terkini| hari ini)?(?: tentang| soal)?\s*(ekonomi|olahraga|bola|tekno|hiburan|terkini)?$/))) return call("berita", m[1] || "");
  if ((m = t.match(/^ingatkan(?: aku| saya)?\s+(\d+)\s*(detik|menit|jam|hari)(?: lagi)?\s+(.+)$/))) return call("ingatkan", `${m[1]} ${m[2]} ${m[3]}`);
  if (cfg.sandbox && sbGate(c) === null) {
    if (/```[\s\S]*```/.test(q) && /\b(jalankan|run|eksekusi|coba|tes|test)\b/i.test(q)) return call("jalankan", q);
    if (/^(?:tolong |coba |bisa )?(?:buat(?:kan)?|tulis(?:kan)?|bikin(?:kan)?)\s+(?:program|script|skrip|kode|aplikasi|bot|website|situs|web)\b.+?\s+(?:dan|lalu|kemudian|terus)\s+(?:jalankan|tes|test|coba|uji)\b/i.test(q)) return call("coding", q);
  }
  if ((m = q.match(/^(?:tolong |bisa |coba |boleh )?(?:buat(?:kan)?|bikin(?:kan)?|tulis(?:kan)?|susun(?:kan)?|generate|cetak(?:kan)?)\s+(.+)$/i))) {
    const x = m[1].toLowerCase();
    if (/\b(poster|kartu ucapan|ucapan|sertifikat|kartu nama|logo|banner|quote|kutipan|wallpaper|grafik|diagram|meme|spanduk)\b/.test(x)) return call("desain", m[1]);
    if (/\b(surat|dokumen|proposal|makalah|laporan|cv|resume|notulen|notulensi|rpp|soal|undangan|kontrak|artikel|esai|essay|rangkuman|ringkasan|panduan|modul|sop|invoice|kwitansi|tabel|anggaran|rab|spreadsheet|excel|word|docx|pdf|presentasi|ppt|pptx|slide|brosur|proker)\b/.test(x)) return call("buat", m[1]);
    if (/\b(gambar|foto|ilustrasi|lukisan)\b/.test(x)) return call("img", m[1]);
  }
}
// Otak sendiri: router alat -> jawaban yang diajarkan -> pengetahuan tersimpan
async function ownBrain(c, q) {
  const sr = await selfRoute(c, q).catch((e) => { console.error("selfRoute:", e.message); });
  if (sr !== undefined) return sr;
  const r = await smartRoute(c, q).catch((e) => { console.error("route:", e.message); });
  if (r !== undefined) return r;
  const exact = kbExact(q, nomor(c.sender));
  if (exact) return exact;
  const hits = await kbHitsHybrid(q, nomor(c.sender));
  if (hits.length) {
    lastSrc = "pengetahuan bot: " + [...new Set(hits.map((h) => h.d.title))].join(", ");
    const a = await askAI(c.key, `Informasi:\n${hits.map((h) => h.ch).join("\n---\n")}\n\nPertanyaan: ${q}\n\nJawab dalam bahasa Indonesia berdasarkan informasi di atas. Jika jawabannya tidak ada di sana, katakan tidak tahu.`, { stateless: true, system: sysCtx(c) });
    return `${a}\n\n_Sumber: ${lastSrc}_`;
  }
}

const imgExternal = CMDS.img;
Object.assign(CMDS, {
  img: (c) => (cfg.allowExternalImage ? imgExternal(c) : "Membuat gambar dengan AI belum bisa dilakukan sendiri di server sekecil ini 🙏\n(Perlu GPU/RAM besar. Kamu bisa menyalakan layanan luar dengan \"allowExternalImage\": true di config.json, tapi itu memakai AI pihak lain.)"),
  ocr: async (c) => {
    const f = findMedia(c, VISUAL);
    if (!f) return "Kirim/balas foto dulu, lalu ketik perintahnya 🖼️";
    if (GEMINI_KEY) return mediaAsk(c, "Salin semua teks yang terlihat apa adanya, persis sesuai aslinya.", VISUAL);
    const buf = await dl(c, f.msg);
    if (!buf || buf.length > 8e6) return "Gambar terlalu besar 🙏";
    const t = await enqueue(async () => ocrImg(await toJpeg(buf)));
    return t ? `📝 ${t}` : "Tidak ada teks yang terbaca (atau modul OCR belum terpasang) 🙏";
  },
  ajari: (c) => {
    if (!canTeach(c)) return "Hanya owner yang boleh mengajariku 🙏";
    const [q, ...r] = c.args.split("|");
    const a = r.join("|").trim();
    if (!q.trim() || !a) return c.usage("ajari siapa pembuatmu? | Aku dibuat oleh ...");
    kb.qa = kb.qa.filter((p) => p.q.toLowerCase() !== q.trim().toLowerCase());
    kb.qa.push({ q: q.trim().slice(0, 200), a: a.slice(0, 1500) });
    if (kb.qa.length > 500) kb.qa.shift();
    saveKb();
    return `📚 Siap, aku sudah belajar! (${kb.qa.length} pasangan tanya-jawab)`;
  },
  simpan: async (c) => {
    if (!canTeach(c)) return "Hanya owner yang boleh menambah pengetahuanku 🙏";
    let title = c.args.trim(), text = "";
    if (title.includes("|")) { const [t, ...r] = title.split("|"); title = t.trim(); text = r.join("|").trim(); }
    else if (c.quoted) text = c.quoted;
    else {
      const f = findMedia(c, ["documentMessage"]);
      if (f) {
        const buf = await dl(c, f.msg);
        text = (buf && (await docToText(buf, f.info).catch(() => ""))) || "";
        title = title || f.info.fileName || "dokumen";
      }
    }
    if (!text.trim()) return `Cara pakai:\n${PREFIX}simpan <judul> | <teks>\natau balas sebuah pesan/dokumen (PDF, DOCX, TXT, dll) dengan ${PREFIX}simpan <judul>`;
    kbAdd((title || "catatan").slice(0, 60), text, null);
    while (kb.docs.length > 50 || kb.docs.reduce((a, d) => a + d.chunks.length, 0) > 3000) kb.docs.shift();
    saveKb();
    return `📚 Tersimpan: "${(title || "catatan").slice(0, 60)}" (${kb.docs.at(-1).chunks.length} bagian). Sekarang aku bisa menjawab dari isinya.`;
  },
  pengetahuan: () =>
    kb.qa.length || kb.docs.length
      ? `📚 *Pengetahuanku*\n${kb.qa.length} tanya-jawab diajarkan\n${kb.docs.length} dokumen:\n` + kb.docs.map((d, i) => `${i + 1}. ${d.title} (${d.chunks.length} bagian)`).join("\n") + `\n\nHapus: ${PREFIX}hapuspengetahuan <no|qa|semua>`
      : `Belum ada. Ajari aku dengan ${PREFIX}ajari atau ${PREFIX}simpan`,
  hapuspengetahuan: (c) => {
    if (!canTeach(c)) return "Hanya owner 🙏";
    if (c.args === "semua") { kb = { qa: [], docs: [] }; saveKb(); return "📚 Semua pengetahuan dihapus."; }
    if (c.args === "qa") { kb.qa = []; saveKb(); return "📚 Semua tanya-jawab dihapus."; }
    const i = parseInt(c.args) - 1;
    if (!(i >= 0 && i < kb.docs.length)) return `Contoh: ${PREFIX}hapuspengetahuan 2  |  qa  |  semua`;
    kb.docs.splice(i, 1); saveKb();
    return "📚 Dokumen dihapus dari pengetahuanku.";
  },
});

// ---------- STUDIO: bot membuat dokumen, file, dan gambar sendiri lalu mengirimkannya ----------
const MIMES = {
  pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  csv: "text/csv", txt: "text/plain", md: "text/markdown", html: "text/html", json: "application/json", js: "text/javascript",
  py: "text/x-python", png: "image/png", jpg: "image/jpeg", zip: "application/zip", mp3: "audio/mpeg", mp4: "video/mp4",
};
async function optImport(name) {
  try { return await import(name); } catch { throw new Error(`modul ${name} belum terpasang (lihat README)`); }
}
const OUT_DIR = path.resolve("data/files");
const lastDoc = new Map();
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const today = () => new Date().toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "long" });
const fileName = (title, ext) => (String(title).replace(/[^\w\- ]+/g, "").trim().slice(0, 40).replace(/\s+/g, "_") || "dokumen") + "." + ext;
const parseNum = (s) => { s = String(s).trim(); if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, "").replace(",", ".")); return Number(s.replace(",", ".")); };
const isNum = (s) => /^-?\d{1,3}(\.\d{3})+(,\d+)?$|^-?\d+([.,]\d+)?$/.test(String(s).trim());
const fmtNum = (v) => Number(v).toLocaleString("id-ID", { maximumFractionDigits: 2 });

// ---- Simpan & kirim file ----
function saveFile(owner, name, buf) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const id = Date.now().toString(36);
  fs.writeFileSync(path.join(OUT_DIR, `${id}_${name}`), buf);
  try { userFileCopy(owner, name, buf); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:1872)", { err: e }); }
  db.files ||= [];
  db.files.push({ id, owner, name, at: Date.now() });
  while (db.files.length > 40 || (db.files[0] && Date.now() - db.files[0].at > 14 * 864e5)) {
    const o = db.files.shift();
    fs.rm(path.join(OUT_DIR, `${o.id}_${o.name}`), () => {});
  }
  saveDb();
}
async function sendFile(c, name, buf, caption) {
  const ext = name.split(".").pop().toLowerCase();
  if (buf.length > 90e6) throw new Error("file terlalu besar");
  await c.sock.sendMessage(c.jid, { document: buf, mimetype: MIMES[ext] || "application/octet-stream", fileName: name, caption }, { quoted: c.m });
  saveFile(c.sender, name, buf);
  return null;
}
const progress = async (c, t) => { try { return await c.reply(t); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:1888)", { err: e }); } };
const editMsg = async (c, sent, t) => { try { if (sent?.key) await c.sock.sendMessage(c.jid, { text: t, edit: sent.key }); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:1889)", { err: e }); } };

// ---- Markdown -> blok ----
function parseMd(md) {
  const blocks = [], lines = md.replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    let m;
    if (!t) continue;
    if ((m = t.match(/^(#{1,3})\s+(.*)$/))) blocks.push({ t: "h" + m[1].length, x: m[2] });
    else if (/^[-*•]\s+/.test(t)) blocks.push({ t: "li", x: t.replace(/^[-*•]\s+/, "") });
    else if ((m = t.match(/^(\d+)[.)]\s+(.*)$/))) blocks.push({ t: "ol", n: m[1], x: m[2] });
    else if (t.startsWith("|")) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const r = lines[i].trim();
        if (!/^\|[\s:|-]+\|?$/.test(r)) rows.push(r.replace(/^\||\|$/g, "").split("|").map((x) => x.trim()));
        i++;
      }
      i--;
      blocks.push({ t: "table", rows });
    } else if (/^[-_*]{3,}$/.test(t)) blocks.push({ t: "hr" });
    else blocks.push({ t: "p", x: t });
  }
  return blocks;
}
const plain = (s) => String(s).replace(/\*\*(.+?)\*\*/g, "$1").replace(/(?<![*\w])\*(?!\s)(.+?)\*(?!\w)/g, "$1").replace(/`/g, "");
const runs = (s, TextRun, extra = {}) => String(s).split(/(\*\*.+?\*\*)/).filter(Boolean).map((p) => (p.startsWith("**") && p.endsWith("**") ? new TextRun({ text: p.slice(2, -2), ...extra, bold: true }) : new TextRun({ text: p, ...extra })));
const mdToTxt = (md) => parseMd(md).map((b) => (b.t === "table" ? b.rows.map((r) => r.map(plain).join(" | ")).join("\n") : b.t === "li" ? "• " + plain(b.x) : b.t === "ol" ? `${b.n}. ${plain(b.x)}` : b.t === "hr" ? "----" : plain(b.x))).join("\n\n");
const rowsToMd = (rows) => (rows.length ? `| ${rows[0].join(" | ")} |\n|${rows[0].map(() => "---").join("|")}|\n` + rows.slice(1).map((r) => `| ${r.join(" | ")} |`).join("\n") : "");
const slidesToMd = (sl) => sl.map((s, i) => (i === 0 ? `# ${s.title}\n${s.sub || ""}` : `## ${s.title}\n` + s.bullets.map((b) => `- ${b}`).join("\n"))).join("\n\n");
function mdToSlides(md) {
  const sl = [];
  let cur = null;
  for (const b of parseMd(md)) {
    if (b.t === "h1") { cur = { title: plain(b.x), sub: "", bullets: [] }; sl.push(cur); }
    else if (b.t === "h2" || b.t === "h3") { cur = { title: plain(b.x), bullets: [] }; sl.push(cur); }
    else if (cur && (b.t === "li" || b.t === "ol")) cur.bullets.push(plain(b.x));
    else if (cur && b.t === "p") { if (sl.length === 1 && !cur.sub) cur.sub = plain(b.x); else cur.bullets.push(plain(b.x)); }
    else if (cur && b.t === "table") cur.bullets.push(...b.rows.map((r) => r.map(plain).join(" • ")));
  }
  return sl.length ? sl : [{ title: "Presentasi", sub: "", bullets: [] }];
}
function mdToRows(md) {
  const bl = parseMd(md), t = bl.find((b) => b.t === "table");
  return t ? t.rows.map((r) => r.map(plain)) : bl.filter((b) => b.x).map((b) => [plain(b.x)]);
}
function parseCsv(txt) {
  txt = txt.replace(/```\w*\n?|```/g, "").trim();
  if (/^\s*\|/m.test(txt)) { const t = parseMd(txt).find((b) => b.t === "table"); if (t) return t.rows; }
  const semi = !txt.split("\n")[0].includes(",");
  return txt.split("\n").filter((l) => l.trim()).map((line) => {
    const cells = [];
    let cur = "", q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === "," || (semi && ch === ";")) { cells.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  });
}
const toCsv = (rows) => rows.map((r) => r.map((v) => (/[",\n;]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(",")).join("\n");

// ---- Palet warna (dipakai gambar & presentasi) ----
const PAL = {
  laut: ["#0f2027", "#2c5364", "#ffffff", "#4fc3f7"], senja: ["#7f1d1d", "#f97316", "#ffffff", "#fde68a"],
  hutan: ["#052e16", "#166534", "#ffffff", "#86efac"], royal: ["#1e1b4b", "#4c1d95", "#ffffff", "#c4b5fd"],
  mawar: ["#831843", "#db2777", "#ffffff", "#fbcfe8"], emas: ["#1c1917", "#78350f", "#ffffff", "#fcd34d"],
  malam: ["#020617", "#1e293b", "#ffffff", "#38bdf8"], terang: ["#f8fafc", "#cbd5e1", "#0f172a", "#2563eb"],
};
const PAL_KW = { laut: /laut|pantai|biru|air|ocean/, senja: /senja|sunset|oranye|jingga|merah|api/, hutan: /hutan|hijau|alam|daun|forest/, royal: /ungu|royal|mewah|galaksi/, mawar: /mawar|pink|cinta|romantis|ulang tahun/, emas: /emas|gold|elegan|premium/, malam: /malam|gelap|hitam|bulan|teknologi/, terang: /terang|putih|bersih|minimalis/ };
const palFor = (txt, seed) => { const t = String(txt).toLowerCase(); for (const [k, re] of Object.entries(PAL_KW)) if (re.test(t)) return PAL[k]; const ks = Object.keys(PAL); return PAL[ks[seed % ks.length]]; };
const COLORS = ["#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f", "#edc948", "#b07aa1", "#ff9da7", "#9c755f", "#bab0ac"];

// ---- Render dokumen ----
async function renderDocx(blocks) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, AlignmentType } = await optImport("docx");
  const H = { h1: HeadingLevel.HEADING_1, h2: HeadingLevel.HEADING_2, h3: HeadingLevel.HEADING_3 };
  const kids = [];
  for (const b of blocks) {
    if (H[b.t]) kids.push(new Paragraph({ heading: H[b.t], alignment: b.t === "h1" ? AlignmentType.CENTER : undefined, children: runs(b.x, TextRun), spacing: { before: 200, after: 100 } }));
    else if (b.t === "p") kids.push(new Paragraph({ children: runs(b.x, TextRun), spacing: { after: 120 }, alignment: AlignmentType.JUSTIFIED }));
    else if (b.t === "li") kids.push(new Paragraph({ children: runs(b.x, TextRun), bullet: { level: 0 } }));
    else if (b.t === "ol") kids.push(new Paragraph({ children: runs(`${b.n}. ${b.x}`, TextRun), indent: { left: 360 } }));
    else if (b.t === "table") kids.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: b.rows.map((r, ri) => new TableRow({ children: r.map((cell) => new TableCell({ children: [new Paragraph({ children: runs(cell, TextRun, ri === 0 ? { bold: true } : {}) })] })) })) }), new Paragraph(""));
    else if (b.t === "hr") kids.push(new Paragraph({ border: { bottom: { style: "single", size: 6, color: "999999", space: 1 } } }));
  }
  return Packer.toBuffer(new Document({ styles: { default: { document: { run: { font: "Calibri", size: 24 } } } }, sections: [{ children: kids }] }));
}
async function renderPdf(blocks, images = []) {
  const PDFDocument = (await optImport("pdfkit")).default;
  const doc = new PDFDocument({ size: "A4", margin: 60 });
  const chunks = [];
  doc.on("data", (d) => chunks.push(d));
  const done = new Promise((r) => doc.on("end", r));
  const W = doc.page.width - 120;
  const clean = (s) => plain(s).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, "");
  const ensure = (h) => { if (doc.y + h > doc.page.height - 60) doc.addPage(); };
  for (const b of blocks) {
    doc.x = 60;
    if (b.t === "h1") { doc.font("Helvetica-Bold").fontSize(20).text(clean(b.x), { align: "center" }); doc.moveDown(0.6); }
    else if (b.t === "h2") { ensure(50); doc.moveDown(0.4).font("Helvetica-Bold").fontSize(15).text(clean(b.x)); doc.moveDown(0.3); }
    else if (b.t === "h3") { ensure(40); doc.font("Helvetica-Bold").fontSize(12.5).text(clean(b.x)); doc.moveDown(0.2); }
    else if (b.t === "p") { doc.font("Helvetica").fontSize(11.5).text(clean(b.x), { align: "justify" }); doc.moveDown(0.5); }
    else if (b.t === "li") doc.font("Helvetica").fontSize(11.5).text("•  " + clean(b.x), { indent: 12 });
    else if (b.t === "ol") doc.font("Helvetica").fontSize(11.5).text(`${b.n}. ${clean(b.x)}`, { indent: 12 });
    else if (b.t === "hr") { doc.moveTo(60, doc.y).lineTo(60 + W, doc.y).stroke("#999999"); doc.moveDown(0.5); }
    else if (b.t === "table") {
      const cols = Math.max(...b.rows.map((r) => r.length)), cw = W / cols;
      b.rows.forEach((r, ri) => {
        doc.font(ri === 0 ? "Helvetica-Bold" : "Helvetica").fontSize(10.5);
        const h = Math.max(...r.map((cell) => doc.heightOfString(clean(cell), { width: cw - 10 }))) + 10;
        ensure(h);
        const y = doc.y;
        r.forEach((cell, ci) => { doc.rect(60 + ci * cw, y, cw, h).stroke("#888888"); doc.text(clean(cell), 65 + ci * cw, y + 5, { width: cw - 10 }); });
        doc.y = y + h;
        doc.x = 60;
      });
      doc.moveDown(0.5);
    }
  }
  for (const im of images) { doc.addPage(); doc.image(im, 40, 40, { fit: [doc.page.width - 80, doc.page.height - 80], align: "center", valign: "center" }); }
  doc.end();
  await done;
  return Buffer.concat(chunks);
}
async function renderXlsx(rows) {
  const ExcelJS = (await optImport("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Data");
  rows.forEach((r) => ws.addRow(r.map((v) => (typeof v === "string" && /^=/.test(v) ? { formula: v.slice(1) } : typeof v === "string" && isNum(v) ? parseNum(v) : v))));
  const hr = ws.getRow(1);
  hr.font = { bold: true, color: { argb: "FFFFFFFF" } };
  hr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2F5597" } };
  ws.columns.forEach((col) => { let m = 8; col.eachCell({ includeEmpty: false }, (cell) => { m = Math.max(m, String(cell.value?.formula ?? cell.value ?? "").length + 2); }); col.width = Math.min(m, 50); });
  return Buffer.from(await wb.xlsx.writeBuffer());
}
async function renderPptx(slides) {
  const P = (await optImport("pptxgenjs")).default;
  const p = new P();
  p.layout = "LAYOUT_16x9";
  const pal = palFor(slides[0]?.title || "", hash(slides[0]?.title || "x"));
  const hex = (c) => c.replace("#", "");
  slides.forEach((s, i) => {
    const sl = p.addSlide();
    sl.background = { color: hex(pal[0]) };
    if (i === 0) {
      sl.addShape(p.ShapeType.rect, { x: 0, y: 3.9, w: 10, h: 0.12, fill: { color: hex(pal[3]) } });
      sl.addText(s.title, { x: 0.7, y: 1.2, w: 8.6, h: 2.2, fontSize: 38, bold: true, color: hex(pal[2]), align: "center", valign: "middle" });
      if (s.sub) sl.addText(s.sub, { x: 0.7, y: 4.1, w: 8.6, h: 1, fontSize: 20, color: hex(pal[3]), align: "center" });
    } else {
      sl.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 10, h: 1.1, fill: { color: hex(pal[1]) } });
      sl.addText(s.title, { x: 0.5, y: 0.1, w: 9, h: 0.9, fontSize: 28, bold: true, color: hex(pal[2]), valign: "middle" });
      if (s.bullets?.length) sl.addText(s.bullets.slice(0, 8).map((t) => ({ text: t, options: { bullet: true, breakLine: true } })), { x: 0.7, y: 1.5, w: 8.6, h: 3.7, fontSize: 20, color: hex(pal[2]), valign: "top", paraSpaceAfter: 8 });
    }
  });
  return Buffer.from(await p.write({ outputType: "nodebuffer" }));
}
const renderHtml = (blocks, title) =>
  `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.6;color:#222}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:6px 10px}th{background:#f1f5f9}</style></head><body>` +
  blocks.map((b) => { const x = esc(b.x || "").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"); return b.t[0] === "h" ? `<${b.t}>${x}</${b.t}>` : b.t === "li" ? `<ul><li>${x}</li></ul>` : b.t === "ol" ? `<p>${b.n}. ${x}</p>` : b.t === "hr" ? "<hr>" : b.t === "table" ? "<table>" + b.rows.map((r, i) => "<tr>" + r.map((cc) => `<${i ? "td" : "th"}>${esc(cc)}</${i ? "td" : "th"}>`).join("") + "</tr>").join("") + "</table>" : `<p>${x}</p>`; }).join("\n") + "</body></html>";

async function deliver(c, d, caption) {
  let buf;
  if (d.fmt === "xlsx") buf = await renderXlsx(d.rows);
  else if (d.fmt === "csv") buf = Buffer.from(toCsv(d.rows));
  else if (d.fmt === "pptx") buf = await renderPptx(d.slides);
  else {
    const bl = parseMd(d.md);
    buf = d.fmt === "docx" ? await renderDocx(bl) : d.fmt === "pdf" ? await renderPdf(bl) : d.fmt === "html" ? Buffer.from(renderHtml(bl, d.title)) : Buffer.from(d.fmt === "md" ? d.md : mdToTxt(d.md));
  }
  await sendFile(c, fileName(d.title, d.fmt), buf, caption);
  d.at = Date.now();
  lastDoc.set(c.key, d);
  return null;
}
// ubah isi dokumen agar cocok dengan format tujuan
function reshape(d, fmt) {
  const out = { ...d, fmt };
  if (fmt === "xlsx" || fmt === "csv") { out.rows = d.rows || mdToRows(d.md || slidesToMd(d.slides)); }
  else if (fmt === "pptx") { out.slides = d.slides || mdToSlides(d.md || rowsToMd(d.rows)); }
  else { out.md = d.md || (d.rows ? `# ${d.title}\n\n${rowsToMd(d.rows)}` : slidesToMd(d.slides)); }
  return out;
}

// ---- Penulis dokumen (model lokal; bertahap bila panjang) ----
const DOC_SYS = () => `Kamu penulis dokumen profesional berbahasa Indonesia. Tanggal hari ini: ${today()}. Tulis dokumen LENGKAP dalam Markdown sederhana: judul dengan "# ", bagian dengan "## ", daftar dengan "- ", tabel dengan "|" bila perlu. Jangan beri penjelasan di luar dokumen. Data pribadi yang tidak diketahui (nama, alamat, nomor) tulis sebagai [placeholder] jangan mengarang.`;
const SHEET_SYS = `Kamu asisten spreadsheet. Buat tabel data sebagai CSV (pemisah koma, baris pertama header). Tanpa penjelasan dan tanpa blok kode. Tulis angka tanpa pemisah ribuan. Boleh pakai rumus Excel seperti =SUM(B2:B6) untuk total.`;
const SLIDE_SYS = `Kamu pembuat presentasi. Buat kerangka dalam Markdown: "# Judul" lalu satu baris subjudul; tiap slide "## Judul Slide" diikuti 3-5 poin singkat "- ...". Total 6-8 slide. Tanpa penjelasan lain.`;
const titleFrom = (md, topik) => (md.match(/^#\s+(.+)$/m)?.[1] || String(topik).split(/\s+/).slice(0, 8).join(" ")).replace(/\*/g, "").trim();
const gen = (c, topik, system, maxTokens) => askAI(c.key, topik, { stateless: true, raw: true, noWeb: true, system, maxTokens, timeoutSec: 420 });

async function genDoc(c, topik) {
  const long = /\b(makalah|laporan|proposal|artikel|esai|essay|panduan|modul|rangkuman|ringkasan|analisis|studi|materi|ebook|buku)\b/i.test(topik) && !providers().length;
  if (!long) return (await gen(c, topik, DOC_SYS(), cfg.docMaxTokens)).trim();
  const sent = await progress(c, "📝 Menyusun kerangka dokumen...");
  let secs = [];
  try { secs = JSON.parse((await gen(c, `${topik}\n\nBuat daftar ${cfg.docSections} judul bagian untuk dokumen ini. Balas HANYA array JSON berisi string.`, "Kamu perencana dokumen. Balas hanya JSON.", 160)).match(/\[[\s\S]*\]/)[0]).map(String).slice(0, cfg.docSections); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2090)", { err: e }); }
  if (secs.length < 2) secs = ["Pendahuluan", "Pembahasan", "Penutup"];
  const title = (await gen(c, `Buat satu judul singkat (maks 10 kata) untuk dokumen: ${topik}. Balas judulnya saja.`, "Balas hanya judul.", 30).catch(() => "")).replace(/["#*\n]/g, "").trim() || titleFrom("", topik);
  let md = `# ${title}\n`;
  for (let i = 0; i < secs.length; i++) {
    await editMsg(c, sent, `✍️ Menulis bagian ${i + 1}/${secs.length}: ${secs[i]}`);
    const body = await gen(c, `Dokumen: ${topik}\nDaftar bagian: ${secs.join("; ")}\n\nTulis isi bagian "${secs[i]}" (1-2 paragraf, bahasa Indonesia formal). Tanpa judul bagian, tanpa daftar bagian.`, "Kamu penulis dokumen profesional berbahasa Indonesia. Tulis paragraf saja.", cfg.docSectionTokens);
    md += `\n## ${secs[i]}\n\n${body.trim()}\n`;
  }
  await editMsg(c, sent, "✅ Naskah selesai, membuat file...");
  return md;
}

const FMT_RE = /\b(pdf|word|docx|excel|xlsx|spreadsheet|csv|ppt|pptx|powerpoint|presentasi|slide|txt|html|markdown)\b/i;
const FMT_MAP = { pdf: "pdf", word: "docx", docx: "docx", excel: "xlsx", xlsx: "xlsx", spreadsheet: "xlsx", csv: "csv", ppt: "pptx", pptx: "pptx", powerpoint: "pptx", presentasi: "pptx", slide: "pptx", txt: "txt", html: "html", markdown: "md" };
async function buatDokumen(c, req, forceFmt) {
  req = req.trim();
  if (!req) return c.usage("buat surat izin sakit untuk kantor dalam bentuk pdf");
  const fm = req.match(FMT_RE);
  let fmtOut = forceFmt || (fm && FMT_MAP[fm[1].toLowerCase()]);
  if (!fmtOut) fmtOut = /\b(tabel|anggaran|rab|spreadsheet)\b/i.test(req) ? "xlsx" : cfg.docDefault || "pdf";
  const kind = fmtOut === "xlsx" || fmtOut === "csv" ? "sheet" : fmtOut === "pptx" ? "slides" : "doc";
  const note = providers().length ? "" : " (di server sendiri, bisa 1–5 menit)";
  let sent = null;
  if (!(kind === "doc" && /\b(makalah|laporan|proposal|artikel|esai|essay|panduan|modul|rangkuman|ringkasan|analisis|studi|materi|ebook|buku)\b/i.test(req) && !providers().length)) sent = await progress(c, `⏳ Menulis ${kind === "sheet" ? "tabel" : kind === "slides" ? "presentasi" : "dokumen"}${note}...`);
  let d;
  if (kind === "sheet") {
    const rows = parseCsv(await gen(c, req, SHEET_SYS, cfg.docMaxTokens));
    if (rows.length < 1) return "Aku belum berhasil membuat tabelnya 🙏 Coba jelaskan kolom yang diinginkan.";
    d = { kind, fmt: fmtOut, rows, title: req.split(/\s+/).slice(0, 6).join(" ") };
  } else if (kind === "slides") {
    const md = (await gen(c, req, SLIDE_SYS, cfg.docMaxTokens)).trim();
    const slides = mdToSlides(md);
    d = { kind, fmt: fmtOut, slides, title: slides[0].title };
  } else {
    const md = await genDoc(c, req);
    d = { kind, fmt: fmtOut, md, title: titleFrom(md, req) };
  }
  await deliver(c, d, `📄 ${d.title}\n\nMau diubah? Bilang saja, mis. "tambahkan bagian kesimpulan", "ubah judulnya jadi ...", atau "jadikan word/pdf/excel/ppt".`);
  return null;
}

// ---- Revisi dokumen terakhir lewat bahasa biasa ----
const REV_RE = /\b(jadikan|jadiin|ubah|ganti|hapus|tambah(?:kan)?|revisi|perbaiki|edit|kirim ulang|dalam bentuk|ke (?:pdf|word|excel|ppt))\b/i;
const docFollow = (jid, text) => { const d = lastDoc.get(jid); return !!d && Date.now() - d.at < 30 * 60 * 1000 && REV_RE.test(text) && text.split(/\s+/).length <= 40; };
async function revisiDoc(c, instr) {
  let d = lastDoc.get(c.key);
  if (!d || Date.now() - d.at > 30 * 60 * 1000) {
    const f = findMedia(c, ["documentMessage"]);
    if (!f) return "Belum ada dokumen yang baru kubuat. Buat dulu dengan .buat, atau kirim/balas dokumen (DOCX/PDF/TXT) lalu ketik .revisi <instruksi>.";
    const text = await docToText(await dl(c, f.msg), f.info).catch(() => "");
    if (!text?.trim()) return "Dokumennya tidak bisa kubaca 🙏";
    d = { kind: "doc", fmt: ["docx", "pdf"].includes(((f.info.fileName || "").split(".").pop() || "").toLowerCase()) ? ((f.info.fileName || "").split(".").pop() || "").toLowerCase() : cfg.docDefault || "pdf", md: text, title: (f.info.fileName || "Dokumen").replace(/\.\w+$/, "") };
  }
  d = { ...d };
  const t = instr.toLowerCase();
  let m;
  const fm = t.match(/\b(?:jadi(?:kan)?|ubah ke|konversi ke|dalam bentuk|dalam format|ke)\s+(pdf|word|docx|excel|xlsx|csv|ppt|pptx|presentasi|powerpoint|txt|html|markdown)\b/);
  if (fm) { d = reshape(d, FMT_MAP[fm[1]]); return deliver(c, d, `✅ Dikonversi ke ${d.fmt.toUpperCase()}`); }
  if (d.kind !== "doc") return `Untuk ${d.kind === "sheet" ? "tabel" : "presentasi"} aku bisa mengubah format saja (mis. "jadikan pdf"). Untuk isi baru, buat ulang dengan .buat.`;
  if ((m = instr.match(/(?:ubah|ganti) judul(?:nya)?(?: jadi| menjadi| ke)?\s+(.+)/i))) {
    d.title = m[1].trim().replace(/^["']|["']$/g, "");
    d.md = /^#\s/m.test(d.md) ? d.md.replace(/^#\s+.*$/m, `# ${d.title}`) : `# ${d.title}\n\n${d.md}`;
    return deliver(c, d, "✅ Judul diubah");
  }
  if ((m = t.match(/hapus bagian\s+(.+)/))) {
    const secs = d.md.split(/(?=^## )/m);
    const key = m[1].trim();
    const idx = /^\d+$/.test(key) ? parseInt(key) : secs.findIndex((s, i) => i > 0 && s.toLowerCase().includes(key));
    if (!(idx >= 1 && idx < secs.length)) return "Bagian itu tidak ketemu. Sebut nomornya (mis. 2) atau judulnya.";
    secs.splice(idx, 1);
    d.md = secs.join("");
    return deliver(c, d, "✅ Bagian dihapus");
  }
  if ((m = instr.match(/tambah(?:kan)?\s+bagian\s+(.+)/i))) {
    const sent = await progress(c, `✍️ Menulis bagian baru: ${m[1]}...`);
    const body = await gen(c, `Dokumen: ${d.title}\n\nTulis isi bagian "${m[1]}" (1-2 paragraf, bahasa Indonesia). Tanpa judul bagian.`, "Kamu penulis dokumen profesional berbahasa Indonesia. Tulis paragraf saja.", cfg.docSectionTokens);
    d.md += `\n\n## ${m[1].trim().replace(/^./, (ch) => ch.toUpperCase())}\n\n${body.trim()}\n`;
    await editMsg(c, sent, "✅ Bagian baru selesai");
    return deliver(c, d, "✅ Bagian ditambahkan");
  }
  if (d.md.length > 4500) return "Dokumennya cukup panjang untuk ditulis ulang sekaligus. Coba perintah yang lebih spesifik: \"ubah judulnya jadi ...\", \"hapus bagian 2\", \"tambahkan bagian ...\", atau \"jadikan word\".";
  await progress(c, `⏳ Merevisi dokumen${providers().length ? "" : " (bisa 1–4 menit)"}...`);
  d.md = (await gen(c, `Dokumen saat ini:\n${d.md}\n\nInstruksi revisi: ${instr}\n\nTulis ulang dokumen LENGKAP hasil revisi dalam Markdown yang sama.`, DOC_SYS(), cfg.docMaxTokens)).trim();
  d.title = titleFrom(d.md, d.title);
  return deliver(c, d, "✅ Revisi selesai");
}

// ---- Desain gambar sendiri (SVG -> PNG), tanpa AI generatif ----
let FONTS = null;
function findFonts() {
  if (FONTS) return FONTS;
  const out = [];
  const walk = (d, depth = 0) => { try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory() && depth < 3) walk(p, depth + 1); else if (/^DejaVuSans(-Bold)?\.ttf$/i.test(e.name)) out.push(p); } } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2183)", { err: e }); } };
  walk(path.resolve("node_modules/dejavu-fonts-ttf"));
  return (FONTS = out);
}
async function svgToPng(svg, width) {
  const { Resvg } = await optImport("@resvg/resvg-js");
  const fonts = findFonts();
  if (!fonts.length) console.error("Font DejaVu tidak ditemukan: teks pada gambar tidak akan tampil");
  return new Resvg(svg, { font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: "DejaVu Sans" }, fitTo: { mode: "width", value: width } }).render().asPng();
}
function wrapText(s, size, maxW) {
  const cpl = Math.max(6, Math.floor(maxW / (size * 0.6)));
  const lines = [];
  let cur = "";
  for (const w of String(s).split(/\s+/).filter(Boolean)) { if ((cur + " " + w).trim().length > cpl && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}
function tblock(text, o) {
  const lines = wrapText(text, o.size, o.w).slice(0, o.max || 8), lh = o.size * (o.lh || 1.25);
  return { svg: lines.map((l, i) => `<text x="${o.x}" y="${(o.y + i * lh).toFixed(1)}" font-size="${o.size}" font-weight="${o.weight || "normal"}" fill="${o.fill}" text-anchor="${o.anchor || "middle"}"${o.extra || ""}>${esc(l)}</text>`).join(""), h: lines.length * lh, n: lines.length };
}
const svgRoot = (W, H, body, bg = "") => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="DejaVu Sans, sans-serif">${bg}${body}</svg>`;
function bgGrad(W, H, pal, seed, dots = 8) {
  const r = rng(seed);
  let s = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${pal[0]}"/><stop offset="1" stop-color="${pal[1]}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>`;
  for (let i = 0; i < dots; i++) s += `<circle cx="${Math.round(r() * W)}" cy="${Math.round(r() * H)}" r="${Math.round(60 + r() * 220)}" fill="${i % 2 ? pal[3] : "#ffffff"}" opacity="${(0.04 + r() * 0.08).toFixed(3)}"/>`;
  return s;
}

const TPL = {
  quote([text = "Tetap semangat!", by = ""], pal, seed) {
    const W = 1080, H = 1080, size = text.length > 160 ? 44 : text.length > 90 ? 54 : 66;
    const n = wrapText(text, size, 860).length, y0 = (H - n * size * 1.3) / 2 + size * 0.8;
    const b = tblock(text, { x: W / 2, y: y0, size, w: 860, fill: pal[2], weight: "bold", lh: 1.3, max: 9 });
    return { w: W, svg: svgRoot(W, H, `<text x="80" y="${y0 - size * 1.2}" font-size="230" fill="${pal[3]}" opacity=".55" font-weight="bold">“</text>${b.svg}${by ? `<text x="${W / 2}" y="${y0 + b.h + 50}" font-size="38" fill="${pal[3]}" text-anchor="middle">— ${esc(by)}</text>` : ""}`, bgGrad(W, H, pal, seed)) };
  },
  ucapan([jenis = "Selamat Ulang Tahun", nama = "", pesan = ""], pal, seed) {
    const W = 1080, H = 1350, r = rng(seed + 7);
    let conf = "";
    for (let i = 0; i < 46; i++) conf += `<rect x="${Math.round(r() * W)}" y="${Math.round(r() * H)}" width="${10 + Math.round(r() * 18)}" height="${10 + Math.round(r() * 18)}" fill="${COLORS[i % COLORS.length]}" opacity=".75" transform="rotate(${Math.round(r() * 90)} ${Math.round(r() * W)} ${Math.round(r() * H)})"/>`;
    const t = tblock(jenis, { x: W / 2, y: 380, size: 96, w: 900, fill: pal[2], weight: "bold", max: 3 });
    let y = 380 + t.h + 70, body = t.svg;
    if (nama) { const n = tblock(nama, { x: W / 2, y, size: 80, w: 900, fill: pal[3], weight: "bold", max: 2 }); body += n.svg; y += n.h + 40; }
    body += `<rect x="${W / 2 - 120}" y="${y - 20}" width="240" height="6" rx="3" fill="${pal[3]}"/>`;
    if (pesan) body += tblock(pesan, { x: W / 2, y: y + 60, size: 42, w: 840, fill: pal[2], lh: 1.4, max: 8 }).svg;
    return { w: W, svg: svgRoot(W, H, conf + body, bgGrad(W, H, pal, seed, 5)) };
  },
  sertifikat([nama = "Nama Penerima", judul = "Sertifikat Penghargaan", ket = "", tanggal = today(), penerbit = ""]) {
    const W = 1600, H = 1130;
    let b = `<rect width="${W}" height="${H}" fill="#fffdf5"/><rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="none" stroke="#b8860b" stroke-width="14"/><rect x="62" y="62" width="${W - 124}" height="${H - 124}" fill="none" stroke="#b8860b" stroke-width="3"/>`;
    b += `<text x="${W / 2}" y="250" font-size="104" font-weight="bold" fill="#1f2937" text-anchor="middle">SERTIFIKAT</text>`;
    b += tblock(judul, { x: W / 2, y: 330, size: 46, w: 1200, fill: "#b8860b", max: 2 }).svg;
    b += `<text x="${W / 2}" y="470" font-size="34" fill="#4b5563" text-anchor="middle">diberikan kepada</text>`;
    b += tblock(nama, { x: W / 2, y: 590, size: nama.length > 26 ? 64 : 88, w: 1300, fill: "#111827", weight: "bold", max: 2 }).svg + `<rect x="${W / 2 - 420}" y="620" width="840" height="4" fill="#b8860b"/>`;
    if (ket) b += tblock(ket, { x: W / 2, y: 710, size: 34, w: 1200, fill: "#374151", max: 3, lh: 1.4 }).svg;
    b += `<text x="260" y="${H - 190}" font-size="30" fill="#374151" text-anchor="middle">${esc(tanggal)}</text><rect x="120" y="${H - 175}" width="280" height="3" fill="#374151"/>`;
    b += `<rect x="${W - 400}" y="${H - 175}" width="280" height="3" fill="#374151"/><text x="${W - 260}" y="${H - 135}" font-size="28" fill="#374151" text-anchor="middle">${esc(penerbit || "Penyelenggara")}</text>`;
    return { w: W, svg: svgRoot(W, H, b) };
  },
  poster([judul = "JUDUL POSTER", sub = "", info = ""], pal, seed) {
    const W = 1080, H = 1350, ts = judul.length > 34 ? 70 : judul.length > 18 ? 88 : 104;
    const t = tblock(judul.toUpperCase(), { x: W / 2, y: 300, size: ts, w: 900, fill: pal[2], weight: "bold", max: 4 });
    let y = 300 + t.h + 20, b = t.svg + `<rect x="${W / 2 - 150}" y="${y}" width="300" height="10" rx="5" fill="${pal[3]}"/>`;
    y += 90;
    if (sub) { const s = tblock(sub, { x: W / 2, y, size: 48, w: 880, fill: pal[3], max: 3 }); b += s.svg; y += s.h + 50; }
    for (const line of info.split(/;|\n/).map((x) => x.trim()).filter(Boolean).slice(0, 7)) { const l = tblock("• " + line, { x: 120, y, size: 40, w: 840, fill: pal[2], anchor: "start", max: 2 }); b += l.svg; y += l.h + 22; }
    return { w: W, svg: svgRoot(W, H, b, bgGrad(W, H, pal, seed)) };
  },
  kartunama([nama = "Nama Lengkap", jab = "", telp = "", email = "", alamat = ""], pal, seed) {
    const W = 1050, H = 600;
    let b = `<rect width="22" height="${H}" fill="${pal[3]}"/>${tblock(nama, { x: 80, y: 150, size: 62, w: 900, fill: pal[2], weight: "bold", anchor: "start", max: 2 }).svg}`;
    if (jab) b += `<text x="80" y="215" font-size="34" fill="${pal[3]}">${esc(jab)}</text>`;
    let y = 340;
    for (const [lab, v] of [["Telp", telp], ["Email", email], ["Alamat", alamat]]) if (v) { b += `<text x="80" y="${y}" font-size="28" fill="${pal[3]}">${lab}</text><text x="210" y="${y}" font-size="28" fill="${pal[2]}">${esc(v.slice(0, 48))}</text>`; y += 56; }
    return { w: W, svg: svgRoot(W, H, b, bgGrad(W, H, pal, seed, 4)) };
  },
  banner([judul = "Judul Banner", sub = ""], pal, seed) {
    const W = 1500, H = 500, t = tblock(judul, { x: W / 2, y: sub ? 210 : 270, size: judul.length > 30 ? 64 : 88, w: 1300, fill: pal[2], weight: "bold", max: 2 });
    return { w: W, svg: svgRoot(W, H, t.svg + (sub ? tblock(sub, { x: W / 2, y: 210 + t.h + 20, size: 38, w: 1200, fill: pal[3], max: 2 }).svg : ""), bgGrad(W, H, pal, seed, 6)) };
  },
  logo([nama = "Brand", slogan = ""], pal, seed) {
    const W = 800, ini = nama.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "B", k = seed % 3;
    const shape = k === 0 ? `<circle cx="400" cy="300" r="200" fill="url(#g)"/>` : k === 1 ? `<rect x="200" y="100" width="400" height="400" rx="90" fill="url(#g)"/>` : `<polygon points="400,90 590,195 590,405 400,510 210,405 210,195" fill="url(#g)"/>`;
    const b = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${pal[1]}"/><stop offset="1" stop-color="${pal[0]}"/></linearGradient></defs><rect width="${W}" height="${W}" fill="#ffffff"/>${shape}<text x="400" y="365" font-size="${ini.length > 1 ? 190 : 230}" font-weight="bold" fill="${pal[3]}" text-anchor="middle">${esc(ini)}</text>${tblock(nama, { x: 400, y: 600, size: 62, w: 700, fill: "#111827", weight: "bold", max: 1 }).svg}${slogan ? tblock(slogan, { x: 400, y: 665, size: 30, w: 700, fill: "#6b7280", max: 1 }).svg : ""}`;
    return { w: W, svg: svgRoot(W, W, b) };
  },
  wallpaper([tema = ""], pal, seed) {
    const W = 1080, H = 1920, r = rng(seed);
    let b = `<circle cx="${Math.round(250 + r() * 580)}" cy="${Math.round(380 + r() * 300)}" r="${Math.round(110 + r() * 110)}" fill="${pal[3]}" opacity=".85"/>`;
    for (let i = 0; i < 5; i++) {
      const y = H * 0.42 + i * H * 0.115, a = 60 + r() * 140;
      let d = `M0 ${y}`;
      for (let x = 0; x < W; x += W / 4) d += ` Q ${x + W / 8} ${(y + (r() - 0.5) * 2 * a).toFixed(0)} ${x + W / 4} ${y}`;
      b += `<path d="${d} L${W} ${H} L0 ${H} Z" fill="${i % 2 ? pal[3] : "#ffffff"}" opacity="${(0.08 + i * 0.05).toFixed(2)}"/>`;
    }
    if (tema) b += `<text x="${W / 2}" y="${H - 120}" font-size="44" fill="${pal[2]}" opacity=".8" text-anchor="middle">${esc(tema.slice(0, 40))}</text>`;
    return { w: W, svg: svgRoot(W, H, b, bgGrad(W, H, pal, seed, 4)) };
  },
};

function chartSvg(type, title, pts) {
  const W = 1080, H = 760, n = pts.length, maxV = Math.max(...pts.map((p) => p.v), 1);
  let b = `<rect width="${W}" height="${H}" fill="#ffffff"/>` + (title ? `<text x="${W / 2}" y="70" font-size="40" font-weight="bold" fill="#111827" text-anchor="middle">${esc(title.slice(0, 50))}</text>` : "");
  if (type === "pie") {
    const cx = 330, cy = 440, R = 250, tot = pts.reduce((a, p) => a + Math.max(p.v, 0), 0) || 1;
    let a0 = -Math.PI / 2;
    pts.forEach((p, i) => {
      const frac = Math.max(p.v, 0) / tot, a1 = a0 + frac * 2 * Math.PI, col = COLORS[i % COLORS.length];
      if (frac >= 0.9999) b += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${col}"/>`;
      else if (frac > 0) b += `<path d="M${cx} ${cy} L${(cx + R * Math.cos(a0)).toFixed(1)} ${(cy + R * Math.sin(a0)).toFixed(1)} A${R} ${R} 0 ${frac > 0.5 ? 1 : 0} 1 ${(cx + R * Math.cos(a1)).toFixed(1)} ${(cy + R * Math.sin(a1)).toFixed(1)} Z" fill="${col}" stroke="#fff" stroke-width="3"/>`;
      b += `<rect x="650" y="${190 + i * 48}" width="28" height="28" rx="6" fill="${col}"/><text x="692" y="${213 + i * 48}" font-size="26" fill="#111827">${esc(p.l.slice(0, 16))} — ${(frac * 100).toFixed(1)}%</text>`;
      a0 = a1;
    });
    return svgRoot(W, H, b);
  }
  const x0 = 120, base = H - 130, top = 130, aw = W - 180, ah = base - top;
  for (let i = 0; i <= 5; i++) { const y = base - (ah * i) / 5; b += `<line x1="${x0}" y1="${y}" x2="${W - 50}" y2="${y}" stroke="#e5e7eb" stroke-width="2"/><text x="${x0 - 12}" y="${y + 8}" font-size="22" fill="#6b7280" text-anchor="end">${fmtNum((maxV * i) / 5)}</text>`; }
  const step = aw / n, X = (i) => x0 + step * i + step / 2, Y = (v) => base - (Math.max(v, 0) / maxV) * ah;
  if (type === "line") {
    b += `<polyline points="${pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(" ")}" fill="none" stroke="${COLORS[0]}" stroke-width="6" stroke-linejoin="round"/>`;
    pts.forEach((p, i) => { b += `<circle cx="${X(i)}" cy="${Y(p.v)}" r="9" fill="${COLORS[1]}"/><text x="${X(i)}" y="${Y(p.v) - 18}" font-size="22" fill="#111827" text-anchor="middle">${fmtNum(p.v)}</text>`; });
  } else {
    const bw = Math.min(110, step * 0.62);
    pts.forEach((p, i) => { b += `<rect x="${(X(i) - bw / 2).toFixed(1)}" y="${Y(p.v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(base - Y(p.v)).toFixed(1)}" rx="8" fill="${COLORS[i % COLORS.length]}"/><text x="${X(i)}" y="${Y(p.v) - 12}" font-size="22" fill="#111827" text-anchor="middle">${fmtNum(p.v)}</text>`; });
  }
  pts.forEach((p, i) => { b += n > 6 ? `<text x="${X(i)}" y="${base + 34}" font-size="21" fill="#374151" text-anchor="end" transform="rotate(-35 ${X(i)} ${base + 34})">${esc(p.l.slice(0, 12))}</text>` : `<text x="${X(i)}" y="${base + 38}" font-size="24" fill="#374151" text-anchor="middle">${esc(p.l.slice(0, 12))}</text>`; });
  return svgRoot(W, H, b + `<line x1="${x0}" y1="${base}" x2="${W - 50}" y2="${base}" stroke="#111827" stroke-width="3"/>`);
}
function parsePts(txt) {
  return txt.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean).map((s) => { const m = s.match(/^(.*?)\s*[=:]\s*(-?[\d.,]+)\s*$/) || s.match(/^(.*\S)\s+(-?[\d.,]+)$/); return m ? { l: m[1].trim(), v: parseNum(m[2]) } : null; }).filter((p) => p && Number.isFinite(p.v)).slice(0, 12);
}

async function sendPng(c, png, name, caption) {
  await c.sock.sendMessage(c.jid, { image: png, caption }, { quoted: c.m });
  saveFile(c.sender, name + ".png", png);
  return null;
}
async function makeDesign(c, name, args) {
  const wm = args.match(/\bwarna\s*[:=]\s*(\w+)/i);
  if (wm) args = args.replace(wm[0], "").trim();
  const seed = hash(args) + Date.now() % 9973;
  const pal = (wm && PAL[wm[1].toLowerCase()]) || palFor(args + " " + name, hash(args));
  const a = args.split("|").map((s) => s.trim());
  if (name === "grafik") {
    const bar = a.length > 1 ? a[0] : "", data = a.length > 1 ? a.slice(1).join(",") : a[0];
    const tm = bar.match(/^(batang|bar|garis|line|pie|lingkaran|donat)?\s*(.*)$/i) || [];
    const type = /garis|line/i.test(tm[1] || "") ? "line" : /pie|lingkaran|donat/i.test(tm[1] || "") ? "pie" : "bar";
    const pts = parsePts(data);
    if (pts.length < 2) return c.usage("grafik batang Penjualan | Jan=10, Feb=20, Mar=15");
    return sendPng(c, await svgToPng(chartSvg(type, tm[2] || "", pts), 1080), "grafik", "📊 Grafik selesai");
  }
  if (name === "meme") {
    const f = findMedia(c, VISUAL);
    if (!f) return "Kirim/balas sebuah foto dulu, lalu ketik .meme teks atas | teks bawah 🖼️";
    const raw = await dl(c, f.msg);
    const jpg = await toJpeg(raw);
    const sz = jpegSize(jpg), W = 1080, H = Math.min(1600, Math.round((W * sz.h) / sz.w));
    const stroke = (S) => ` stroke="#000000" stroke-width="${Math.round(S / 7)}" stroke-linejoin="round" paint-order="stroke"`;
    const mk = (t, bottom) => {
      if (!t) return "";
      const S = Math.round(Math.max(40, Math.min(100, 112 - t.length * 1.3))), lines = wrapText(t.toUpperCase(), S, 1000).slice(0, 3), lh = S * 1.15;
      const y0 = bottom ? H - 40 - (lines.length - 1) * lh : S + 25;
      return lines.map((l, i) => `<text x="${W / 2}" y="${(y0 + i * lh).toFixed(1)}" font-size="${S}" font-weight="bold" fill="#ffffff" text-anchor="middle"${stroke(S)}>${esc(l)}</text>`).join("");
    };
    const svg = svgRoot(W, H, `<image href="data:image/jpeg;base64,${jpg.toString("base64")}" x="0" y="0" width="${W}" height="${H}"/>${mk(a[0], false)}${mk(a[1], true)}`);
    return sendPng(c, await svgToPng(svg, W), "meme", "😆 Meme selesai");
  }
  const t = TPL[name];
  if (!t) return "Template tidak dikenal.";
  const r = t(a, pal, seed);
  return sendPng(c, await svgToPng(r.svg, r.w), name, `🎨 ${name[0].toUpperCase() + name.slice(1)} selesai! Mau warna lain? Tambahkan "warna:${Object.keys(PAL).join("/")}"`);
}
function jpegSize(b) {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xc3) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return { w: 1080, h: 1080 };
}
async function desainAI(c, text) {
  const sys = `Kamu desainer grafis. Ubah permintaan pengguna menjadi JSON untuk membuat gambar. Template: quote(args:[teks,penulis]), ucapan(args:[jenis ucapan,nama,pesan]), sertifikat(args:[nama,judul,keterangan,tanggal,penerbit]), poster(args:[judul,subjudul,"info1; info2; info3"]), kartunama(args:[nama,jabatan,telepon,email,alamat]), banner(args:[judul,subjudul]), logo(args:[nama,slogan]), wallpaper(args:[tema]). warna salah satu: ${Object.keys(PAL).join(", ")}. Balas HANYA JSON: {"template":"poster","args":["..."],"warna":"laut"}. Teks singkat, menarik, bahasa Indonesia; jangan mengarang data pribadi, kosongkan jika tidak diketahui.`;
  try {
    const out = await askAI(c.key, text.slice(0, 500), { stateless: true, raw: true, noWeb: true, system: sys, maxTokens: 260, timeoutSec: 180 });
    const j = JSON.parse(out.match(/\{[\s\S]*\}/)[0]);
    if (TPL[j.template]) return { name: j.template, args: j.args.map(String).join("|") + (j.warna && PAL[j.warna] ? ` warna:${j.warna}` : "") };
  } catch (e) { console.error("desainAI:", e.message); }
  return null;
}

// ---- Perintah ----
Object.assign(ALIAS, { dokumen: "buat", tulisdok: "buat", pdf: "buatpdf", word: "buatword", excel: "buatexcel", ppt: "buatppt" });
const imgPrev = CMDS.img;
Object.assign(CMDS, {
  img: (c) => (cfg.allowExternalImage ? imgPrev(c) : `Foto/lukisan realistis dari AI belum bisa dibuat sendiri di server ini 🙏 (perlu GPU).\nTapi aku bisa membuat desain sendiri: ${PREFIX}poster, ${PREFIX}ucapan, ${PREFIX}quote, ${PREFIX}sertifikat, ${PREFIX}kartunama, ${PREFIX}banner, ${PREFIX}logo, ${PREFIX}wallpaper, ${PREFIX}grafik, ${PREFIX}meme.\nCoba: ${PREFIX}desain poster lomba 17 agustus di balai desa`),
  buat: (c) => buatDokumen(c, c.args),
  _revisi: (c) => revisiDoc(c, c.args),
  revisi: (c) => (c.args ? revisiDoc(c, c.args) : c.usage("revisi tambahkan bagian kesimpulan")),
  desain: async (c) => {
    if (!c.args) return `Contoh:\n${PREFIX}desain poster lomba 17 agustus di balai desa, hadiah jutaan\n${PREFIX}desain kartu ucapan ulang tahun untuk Sinta\nAtau langsung: ${PREFIX}poster Judul | Subjudul | info1; info2\nTemplate: ${Object.keys(TPL).join(", ")}, grafik, meme`;
    const first = c.args.split(/\s+/)[0].toLowerCase();
    if ((TPL[first] || first === "grafik" || first === "meme") && c.args.includes("|")) return makeDesign(c, first, c.args.slice(first.length).trim());
    await progress(c, "🎨 Merancang desain...");
    const plan = await desainAI(c, c.args);
    if (plan) return makeDesign(c, plan.name, plan.args);
    const name = TPL[first] ? first : "poster";
    return makeDesign(c, name, TPL[first] ? c.args.slice(first.length).trim() : c.args);
  },
  fileku: async (c) => {
    const mine = (db.files || []).filter((f) => f.owner === c.sender).slice(-10);
    if (!c.args) return mine.length ? "🗂️ *File yang pernah kubuat untukmu*\n" + mine.map((f, i) => `${i + 1}. ${f.name} (${new Date(f.at).toLocaleDateString("id-ID")})`).join("\n") + `\n\nKirim ulang: ${PREFIX}fileku <no>` : "Belum ada file.";
    const f = mine[parseInt(c.args) - 1];
    if (!f) return "Nomor tidak ada.";
    const p = path.join(OUT_DIR, `${f.id}_${f.name}`);
    if (!fs.existsSync(p)) return "File sudah dihapus dari server 🙏";
    const buf = fs.readFileSync(p), ext = f.name.split(".").pop().toLowerCase();
    await c.sock.sendMessage(c.jid, ["png", "jpg"].includes(ext) ? { image: buf, caption: f.name } : { document: buf, mimetype: MIMES[ext] || "application/octet-stream", fileName: f.name }, { quoted: c.m });
    return null;
  },
  hapusfile: (c) => {
    const mine = (db.files || []).filter((f) => f.owner === c.sender);
    const del = c.args === "semua" ? mine : [mine.slice(-10)[parseInt(c.args) - 1]].filter(Boolean);
    if (!del.length) return c.usage("hapusfile 2  atau  hapusfile semua");
    for (const f of del) { fs.rm(path.join(OUT_DIR, `${f.id}_${f.name}`), () => {}); db.files = db.files.filter((x) => x !== f); }
    saveDb();
    return `🗑️ ${del.length} file dihapus.`;
  },
  kirimfile: async (c) => {
    if (!/^https?:\/\/\S+$/i.test(c.args)) return c.usage("kirimfile https://contoh.com/berkas.pdf");
    let cur = c.args, r;
    for (let i = 0; i < 4; i++) {
      await assertPublic(new URL(cur).hostname);
      r = await fetch(cur, { redirect: "manual", signal: AbortSignal.timeout(60000), headers: { "user-agent": "Mozilla/5.0" } });
      const loc = r.headers.get("location");
      if (r.status >= 300 && r.status < 400 && loc) { cur = new URL(loc, cur).href; continue; }
      break;
    }
    if (!r.ok) return `Gagal mengunduh (HTTP ${r.status}) 🙏`;
    if (Number(r.headers.get("content-length") || 0) > 40e6) return "File terlalu besar (maks 40 MB).";
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 40e6) return "File terlalu besar (maks 40 MB).";
    const ct = (r.headers.get("content-type") || "").split(";")[0];
    const name = decodeURIComponent(new URL(cur).pathname.split("/").pop() || "file") || "file";
    const msg = ct.startsWith("image/") ? { image: buf } : ct.startsWith("video/") ? { video: buf } : ct.startsWith("audio/") ? { audio: buf, mimetype: ct } : { document: buf, mimetype: ct || "application/octet-stream", fileName: name };
    await c.sock.sendMessage(c.jid, msg, { quoted: c.m });
    return null;
  },
  buatfile: async (c) => {
    const i = c.args.indexOf("|");
    const name = (i > 0 ? c.args.slice(0, i) : "").trim().replace(/[^\w.\-]/g, "_");
    const body = i > 0 ? c.args.slice(i + 1).trim() : "";
    if (!/\.\w{1,6}$/.test(name) || !body) return c.usage("buatfile catatan.txt | isi file di sini");
    return sendFile(c, name, Buffer.from(body + "\n"), `📎 ${name}`);
  },
  kodefile: async (c) => {
    if (!c.args) return c.usage("kodefile skrip python untuk menghitung nilai rata-rata, nama file nilai.py");
    await progress(c, `⏳ Menulis kode${providers().length ? "" : " (di server sendiri, bisa 1–4 menit)"}...`);
    const out = await gen(c, c.args, "Kamu programmer senior. Tulis HANYA kode lengkap yang siap dijalankan dalam SATU blok ``` dengan bahasa sesuai permintaan. Komentar singkat dalam bahasa Indonesia boleh.", cfg.docMaxTokens);
    const m = out.match(/```(\w*)\n([\s\S]*?)(?:```|$)/), code = (m ? m[2] : out).trim(), lang = (m?.[1] || "").toLowerCase();
    const EXT = { python: "py", py: "py", javascript: "js", js: "js", typescript: "ts", ts: "ts", html: "html", css: "css", json: "json", bash: "sh", sh: "sh", java: "java", php: "php", c: "c", cpp: "cpp", go: "go", rust: "rs", sql: "sql", yaml: "yml", markdown: "md" };
    const nm = c.args.match(/(?:nama file|bernama|file)\s+([\w.-]+\.\w{1,5})/i)?.[1];
    return sendFile(c, nm || `kode.${EXT[lang] || "txt"}`, Buffer.from(code + "\n"), "💻 Kode selesai. Belum diuji, cek dulu sebelum dipakai ya.");
  },
  topdf: async (c) => {
    const f = findMedia(c, ["imageMessage"]);
    if (f && !c.quoted) {
      const raw = await dl(c, f.msg);
      return sendFile(c, "gambar.pdf", await renderPdf([], [await toJpeg(raw)]), "📄 Gambar dijadikan PDF");
    }
    const text = (c.args || c.quoted || "").trim();
    if (!text) return `Balas sebuah foto atau pesan teks dengan ${PREFIX}topdf, atau tulis: ${PREFIX}topdf <teks>`;
    return sendFile(c, "teks.pdf", await renderPdf(parseMd(text)), "📄 Teks dijadikan PDF");
  },
});
for (const [cmd, f] of [["buatpdf", "pdf"], ["buatword", "docx"], ["buatexcel", "xlsx"], ["buatppt", "pptx"], ["buatcsv", "csv"], ["buattxt", "txt"], ["buathtml", "html"]]) CMDS[cmd] = (c) => buatDokumen(c, c.args, f);
for (const n of [...Object.keys(TPL), "grafik", "meme"]) CMDS[n] = (c) => (c.args || n === "meme" ? makeDesign(c, n, c.args) : c.usage(`${n} ...  (ketik ${PREFIX}desain untuk contoh)`));

// ---------- SANDBOX: ruang kerja coding untuk AI (internet bebas, khusus owner/terpercaya) ----------
const SB_ROOT = path.resolve("data/sandbox");
const SB_LOG = path.resolve("data/sandbox.log");
const BOT_DIR = process.cwd();
const RT = {};
const PAGE = Number(spawnSync("getconf", ["PAGESIZE"], { encoding: "utf8" }).stdout) || 4096;
for (const [k, cmd, arg] of [["node", process.execPath, "-v"], ["python", "python3", "--version"], ["pip", "pip3", "--version"], ["npm", "npm", "-v"], ["bash", "bash", "--version"], ["gcc", "gcc", "--version"], ["php", "php", "-v"], ["git", "git", "--version"], ["curl", "curl", "--version"], ["go", "go", "version"], ["java", "java", "-version"], ["bwrap", "bwrap", "--version"]]) {
  const r = spawnSync(cmd, [arg], { encoding: "utf8", timeout: 5000 });
  if (!r.error && r.status === 0) RT[k] = ((r.stdout || r.stderr || "").split("\n")[0] || "ada").trim();
}
const LANG = { js: "js", node: "js", javascript: "js", mjs: "js", py: "py", python: "py", sh: "sh", bash: "sh", shell: "sh", php: "php", c: "c", cpp: "cpp", "c++": "cpp" };
function bwrapArgs(dir) {
  const a = ["--unshare-user", "--unshare-pid", "--unshare-ipc", "--unshare-uts", "--die-with-parent", "--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp"];
  const seen = new Set();
  for (const p of ["/usr", "/bin", "/sbin", "/lib", "/lib64", "/lib32", "/etc", "/opt", path.dirname(process.execPath)]) if (fs.existsSync(p) && !seen.has(p)) { seen.add(p); a.push("--ro-bind", p, p); }
  a.push("--bind", dir, "/work", "--chdir", "/work");
  return a;
}
let SB_ISO = false;
if (RT.bwrap && cfg.sandboxIsolation !== "off") {
  fs.mkdirSync(SB_ROOT, { recursive: true });
  SB_ISO = spawnSync("bwrap", [...bwrapArgs(SB_ROOT), "true"], { timeout: 8000 }).status === 0;
}
console.log(`Sandbox: ${cfg.sandbox ? "aktif" : "mati"} | isolasi OS: ${SB_ISO ? "ya (bubblewrap)" : "TIDAK (hanya batas waktu/memori; khusus owner)"} | runtime: ${Object.keys(RT).join(", ")}`);

const sbTrusted = (c) => !!OWNER && (c.isOwner || (db.sandboxUsers || []).includes(nomor(c.sender)));
function sbGate(c) {
  if (!cfg.sandbox) return "Sandbox dimatikan di config.json.";
  if (!OWNER) return 'Sandbox butuh "ownerNumber" di config.json supaya hanya kamu (owner) yang boleh memakainya. Ketik .idku untuk melihat ID-mu.';
  if (db.sandboxOff) return "Sandbox sedang dimatikan owner (.sandbox on untuk menyalakan).";
  if (!sbTrusted(c)) return "Sandbox hanya untuk owner dan pengguna yang diizinkan owner 🔒";
  if (c.isGroup && !cfg.sandboxInGroups) return "Sandbox hanya bisa dipakai di chat pribadi demi keamanan.";
  return null;
}
function sbDir(c) {
  const d = path.join(SB_ROOT, nomor(c.sender).replace(/\D/g, "") || "anon");
  fs.mkdirSync(path.join(d, "tmp"), { recursive: true });
  return d;
}
const SKIP = new Set(["node_modules", "tmp", ".npm", ".local", ".cache", ".git"]);
function dirSize(d, limit = 60000) {
  let total = 0, n = 0;
  const walk = (p) => { for (const e of fs.readdirSync(p, { withFileTypes: true })) { if (++n > limit) return; const f = path.join(p, e.name); if (e.isDirectory()) walk(f); else try { total += fs.statSync(f).size; } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2505)", { err: e }); } } };
  try { walk(d); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2506)", { err: e }); }
  return total;
}
function snapshot(d) {
  const m = new Map();
  const walk = (p, depth) => { try { for (const e of fs.readdirSync(p, { withFileTypes: true })) { if (SKIP.has(e.name)) continue; const f = path.join(p, e.name); if (e.isDirectory()) { if (depth < 3) walk(f, depth + 1); } else { const st = fs.statSync(f); m.set(path.relative(d, f), `${st.mtimeMs}:${st.size}`); } } } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2511)", { err: e }); } };
  walk(d, 0);
  return m;
}
function safePath(dir, rel) {
  const p = path.resolve(dir, String(rel).replace(/^\/+/, ""));
  if (p !== dir && !p.startsWith(dir + path.sep)) throw new Error("path di luar folder kerja");
  return p;
}
function sbLog(c, lang, code, res) {
  try {
    fs.mkdirSync(path.dirname(SB_LOG), { recursive: true });
    if (fs.existsSync(SB_LOG) && fs.statSync(SB_LOG).size > 1e6) fs.renameSync(SB_LOG, SB_LOG + ".old");
    fs.appendFileSync(SB_LOG, JSON.stringify({ t: new Date().toISOString(), u: nomor(c.sender), lang, exit: res.code, code: code.slice(0, 300) }) + "\n");
  } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2525)", { err: e }); }
}
function guardCheck(code) {
  const esc2 = BOT_DIR.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rules = [
    [new RegExp(`${esc2}(?!/data/sandbox)`), "mengakses folder bot"],
    [/(^|[\s"'=:(\/])(\.\.\/){2,}/, "keluar dari folder kerja (../../)"],
    [/\brm\s+-[a-zA-Z]*[rf][a-zA-Z]*\s+(\/|~|\$HOME|\*)(\s|$|;|&|\|)/, "penghapusan massal"],
    [/:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/, "fork bomb"],
    [/\b(mkfs|shutdown|reboot|halt|poweroff)\b/, "perintah sistem berbahaya"],
    [/\b(pkill|killall)\b|\bkill\s+(-\d+\s+)?(-1|1)\b/, "mematikan proses lain"],
    [/\/proc\/(\d+|self)\/(environ|mem|maps)/, "membaca memori/lingkungan proses"],
    [/\bdd\s+.*of=\/dev\//, "menulis ke perangkat"],
    [/(session|config\.json|db\.json|kb\.json)(?![\w.])/, "menyentuh data bot"],
  ];
  for (const [re, why] of rules) if (re.test(code)) return why;
  return null;
}
function groupRssMB(pgid) {
  let kb = 0;
  try {
    for (const e of fs.readdirSync("/proc")) {
      if (!/^\d+$/.test(e)) continue;
      try {
        const st = fs.readFileSync(`/proc/${e}/stat`, "utf8");
        if (+st.slice(st.lastIndexOf(")") + 2).split(" ")[2] === pgid) kb += (parseInt(fs.readFileSync(`/proc/${e}/statm`, "utf8").split(" ")[1]) * PAGE) / 1024;
      } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2551)", { err: e }); }
    }
  } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2553)", { err: e }); }
  return kb / 1024;
}

let sbChain = Promise.resolve();
function sbRun(c, lang, code, opts = {}) {
  const job = sbChain.then(() => sbExec(c, lang, code, opts));
  sbChain = job.catch(logger.swallow("index.js:2560"));
  return job;
}
async function sbExec(c, lang, code, { guard = false, timeoutSec = cfg.sandboxTimeoutSec, runFile = null, runArgs = [], stdin = null } = {}) {
  const dir = sbDir(c), L = LANG[String(lang).toLowerCase()];
  if (runFile && !code) { try { code = fs.readFileSync(safePath(dir, runFile), "utf8").slice(0, 60000); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2565)", { err: e }); } }
  const fail = (out) => ({ code: -1, out, files: [], ms: 0 });
  if (!L) return fail(`Bahasa "${lang}" belum didukung. Bisa: js, py, sh, php, c, cpp`);
  const need = { js: "node", py: "python", sh: "bash", php: "php", c: "gcc", cpp: "gcc" }[L];
  if (!RT[need]) return fail(`${need} tidak terpasang di server ini. Terpasang: ${Object.keys(RT).join(", ")}`);
  if (guard && cfg.sandboxGuard) { const bad = guardCheck(code); if (bad) return fail("Diblokir pengaman: " + bad); }
  if (dirSize(dir) > cfg.sandboxDiskMB * 1048576) return fail(`Folder kerja penuh (${cfg.sandboxDiskMB} MB). Hapus file dengan .hapusws`);
  const id = Date.now().toString(36), mem = cfg.sandboxMemMB, base = SB_ISO ? "/work" : dir;
  let body, arg;
  const nodeBin = JSON.stringify(SB_ISO ? "node" : process.execPath);
  if (L === "sh" && !runFile) { body = 'exec bash -c "$1"'; arg = code; }
  else {
    const ext = L === "js" ? (/^\s*import\s|\bawait\b/m.test(code) ? "mjs" : "js") : L;
    if (runFile) arg = runFile;
    else { arg = `tmp/r_${id}.${ext}`; fs.writeFileSync(path.join(dir, arg), code); }
    body = 'F="$1"; shift; ' + (L === "sh" ? 'exec bash "$F" "$@"' : L === "js" ? `exec ${nodeBin} --max-old-space-size=${Math.floor(mem * 0.7)} "$F" "$@"` : L === "py" ? 'exec python3 -u "$F" "$@"' : L === "php" ? 'exec php "$F" "$@"' : `${L === "c" ? "gcc" : "g++"} "$F" -o tmp/p_${id} -lm && exec ./tmp/p_${id} "$@"`);
  }
  const pre = `ulimit -f 2000000; ulimit -u 1024; ulimit -t ${timeoutSec * 2}; ${["py", "php", "c", "cpp"].includes(L) ? `ulimit -v ${mem * 1024};` : ""} `;
  const env = {
    PATH: [path.dirname(process.execPath), "/usr/local/sbin", "/usr/local/bin", "/usr/sbin", "/usr/bin", "/sbin", "/bin", `${base}/node_modules/.bin`, `${base}/.local/bin`].join(":"),
    HOME: base, TMPDIR: `${base}/tmp`, LANG: "C.UTF-8", TERM: "dumb", PYTHONUNBUFFERED: "1", PYTHONUSERBASE: `${base}/.local`, PIP_USER: "1",
    PIP_BREAK_SYSTEM_PACKAGES: "1", PIP_DISABLE_PIP_VERSION_CHECK: "1", npm_config_cache: `${base}/.npm`, npm_config_update_notifier: "false", NODE_PATH: `${base}/node_modules`,
  };
  const before = snapshot(dir), t0 = Date.now();
  const res = await new Promise((resolve) => {
    const sh = RT.bash ? "bash" : "sh";
    const p = SB_ISO
      ? spawn("bwrap", [...bwrapArgs(dir), sh, "-c", pre + body, "_", arg, ...runArgs], { env, detached: true, stdio: [stdin == null ? "ignore" : "pipe", "pipe", "pipe"] })
      : spawn(sh, ["-c", pre + body, "_", arg, ...runArgs], { cwd: dir, env, detached: true, stdio: [stdin == null ? "ignore" : "pipe", "pipe", "pipe"] });
    if (stdin != null) { p.stdin.on("error", () => {}); p.stdin.end(String(stdin)); }
    let out = "", flag = "";
    const add = (d) => { if (out.length < 60000) out += d.toString(); };
    p.stdout.on("data", add);
    p.stderr.on("data", add);
    const kill = (why) => { flag = flag || why; try { process.kill(-p.pid, "SIGKILL"); } catch { try { p.kill("SIGKILL"); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2599)", { err: e }); } } };
    const to = setTimeout(() => kill("waktu habis"), timeoutSec * 1000);
    const wd = setInterval(() => { if (groupRssMB(p.pid) > mem) kill(`memori melebihi ${mem} MB`); }, 1000);
    p.on("error", (e) => { clearTimeout(to); clearInterval(wd); resolve({ code: -1, out: "Gagal menjalankan: " + e.message }); });
    p.on("close", (code) => { clearTimeout(to); clearInterval(wd); resolve({ code: flag ? -9 : code, out: out + (flag ? `\n[dihentikan: ${flag}]` : ""), flag }); });
  });
  fs.rm(path.join(dir, arg.startsWith("tmp/") ? arg : "tmp/none"), () => {});
  const after = snapshot(dir);
  const files = [...after].filter(([k, v]) => before.get(k) !== v).map(([k]) => k).filter((k) => !k.startsWith("tmp/")).slice(0, 30);
  const out = { ...res, ms: Date.now() - t0, files };
  sbLog(c, L, code, out);
  return out;
}
const cleanOut = (s) => redact(s).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").replace(/\r/g, "").trimEnd();
function fmtRun(r, lang) {
  let o = cleanOut(r.out || "");
  const cut = o.length > 3500;
  if (cut) o = "(…dipotong)\n" + o.slice(-3500);
  return `💻 *${lang}* • exit ${r.code} • ${(r.ms / 1000).toFixed(1)} dtk\n\`\`\`\n${o || "(tidak ada output)"}\n\`\`\`${r.files?.length ? `\n📁 File baru/berubah: ${r.files.slice(0, 12).join(", ")}${r.files.length > 12 ? ", …" : ""}` : ""}`;
}
async function sendWs(c, dir, rel) {
  const p = safePath(dir, rel), st = fs.statSync(p);
  if (!st.isFile()) throw new Error("bukan file");
  if (st.size > 40e6) throw new Error("file terlalu besar (maks 40 MB)");
  const buf = fs.readFileSync(p), ext = rel.split(".").pop().toLowerCase();
  const msg = ["png", "jpg", "jpeg", "gif", "webp"].includes(ext) ? { image: buf, caption: rel } : ext === "mp4" ? { video: buf, caption: rel } : ext === "mp3" ? { audio: buf, mimetype: "audio/mpeg" } : { document: buf, mimetype: MIMES[ext] || "application/octet-stream", fileName: path.basename(rel) };
  await c.sock.sendMessage(c.jid, msg, { quoted: c.m });
}
const AUTO_EXT = new Set(["png", "jpg", "jpeg", "gif", "webp", "pdf", "csv", "xlsx", "docx", "pptx", "txt", "json", "md", "html", "zip", "mp3", "mp4"]);
async function autoSend(c, dir, files) {
  if (!cfg.sandboxAutoSend) return;
  for (const f of files.filter((x) => AUTO_EXT.has(x.split(".").pop().toLowerCase())).slice(0, 3)) {
    try { if (fs.statSync(path.join(dir, f)).size <= 8e6) await sendWs(c, dir, f); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2631)", { err: e }); }
  }
}

// ---- Parsing perintah ----
const guessLang = (s) => (/<\?php/.test(s) ? "php" : /#include\s*</.test(s) ? "c" : /^\s*(import\s+\w+|from\s+\w+\s+import|def\s+\w+\(|print\()/m.test(s) ? "py" : /console\.log|require\(|\bconst\b|\blet\b|=>/.test(s) ? "js" : "sh");
function parseRun(args, quoted) {
  const src = (args.trim() || quoted || "").trim();
  if (!src) return null;
  let m = src.match(/```(\w*)\n?([\s\S]*?)```/);
  if (m) return { lang: m[1] || guessLang(m[2]), code: m[2].trim() };
  m = src.match(/^(js|node|javascript|py|python|sh|bash|shell|php|c|cpp)\s+([\s\S]+)$/i);
  if (m) return { lang: m[1], code: m[2].trim() };
  return { lang: guessLang(src), code: src };
}

// ---- Agen coding otonom ----
const AGEN_SYS = () =>
  `Kamu agen pemrograman otonom dengan akses SANDBOX (Linux, internet bebas, folder kerja milikmu = direktori saat ini). Runtime tersedia: ${["node", "python", "pip", "npm", "bash", "gcc", "php", "git", "curl"].filter((k) => RT[k]).join(", ")}. Lingkungan: ${envLine()}. Kerjakan tugas langkah demi langkah: tulis kode, jalankan, baca hasilnya, perbaiki bila error.\n` +
  `Format jawaban (satu langkah per balasan, tanpa basa-basi):\nFILE nama.ext\n\`\`\`\nisi file\n\`\`\`\n(boleh beberapa FILE berurutan), lalu opsional:\nRUN\n\`\`\`bash\nperintah atau kode (bash/python/js/php/c)\n\`\`\`\n` +
  `Setelah itu kamu menerima "HASIL ...". Ulangi sampai berhasil. Jika selesai, balas:\nSELESAI: ringkasan singkat bahasa Indonesia\nKIRIM: nama_file (satu per baris, hanya file hasil yang perlu dikirim)\n` +
  `Jika tugas melanjutkan proyek sebelumnya, mulai dengan RUN \`ls\`. Jangan menyentuh file di luar folder kerja.`;
function parseAct(out) {
  const files = [...out.matchAll(/FILE[ \t]+([\w./\-]+)[ \t]*\n```\w*\n([\s\S]*?)(?:```|$)/g)].map((m) => ({ name: m[1], content: m[2] }));
  const rm = out.match(/RUN[ \t]*\n```(\w*)\n([\s\S]*?)(?:```|$)/);
  const dm = out.match(/SELESAI\s*[:：]?\s*([\s\S]*)/i);
  return { files, run: rm ? { lang: rm[1] || "sh", code: rm[2].trim() } : null, done: dm ? { text: dm[1].replace(/^KIRIM:.*$/gim, "").trim(), send: [...dm[1].matchAll(/^KIRIM\s*:\s*(.+)$/gim)].map((m) => m[1].trim()) } : null };
}
async function agenCoding(c, task, aopts = {}) {
  const key = c.key + "#agen", dir = sbDir(c);
  const snap0 = snapshot(dir);
  if (/^baru\b/i.test(task)) { sessions.delete(key); cloudHist.delete(key); task = task.replace(/^baru\s*/i, "") || "Mulai proyek baru."; aiBrain.clear(key); }
  let msg = `Tugas: ${task}${aopts.preface ? "\n" + aopts.preface : ""}`, final = null, step = 0;
  const log = [], sent = await progress(c, `🧑‍💻 Agen coding mulai${providers().length ? "" : " (model lokal: tiap langkah bisa 1–2 menit)"}...`);
  for (step = 1; step <= cfg.agentSteps; step++) {
    const out = await askAI(c.key, msg, { tag: "agen", system: AGEN_SYS(), raw: true, noWeb: true, maxTokens: cfg.agentTokens, timeoutSec: 300 });
    const a = parseAct(out);
    if (!a.files.length && !a.run) { final = a.done || { text: out.trim(), send: [] }; break; }
    const notes = [];
    for (const f of a.files) {
      try {
        const bad = cfg.sandboxGuard && (guardCheck(f.name) || guardCheck(f.content));
        if (bad) { notes.push(`file ${f.name} DIBLOKIR (${bad})`); continue; }
        const p = safePath(dir, f.name);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, f.content);
        notes.push(`file ${f.name} tersimpan (${f.content.length} B)`);
        log.push(`📝 ${f.name}`);
      } catch (e) { notes.push(`file ${f.name} gagal: ${e.message}`); }
    }
    if (a.run) {
      const r = await sbRun(c, a.run.lang, a.run.code, { guard: true });
      log.push(`▶️ ${a.run.code.split("\n")[0].slice(0, 50)} (exit ${r.code})`);
      notes.push(`Perintah dijalankan, exit ${r.code}:\n${cleanOut(r.out || "").slice(-1500) || "(tanpa output)"}`);
    }
    msg = `HASIL:\n${notes.join("\n")}`;
    await editMsg(c, sent, `🧑‍💻 Langkah ${step}/${cfg.agentSteps}\n${log.slice(-5).join("\n")}`);
    if (a.done) { final = a.done; break; }
  }
  if (!final) final = { text: `Batas ${cfg.agentSteps} langkah tercapai. Ketik ".coding lanjutkan" untuk meneruskan.`, send: [] };
  await editMsg(c, sent, `✅ Agen selesai (${Math.min(step, cfg.agentSteps)} langkah)\n${log.slice(-6).join("\n")}`);
  await c.reply(final.text || "Selesai.");
  const sentNames = new Set(final.send);
  for (const f of final.send.slice(0, 5)) { try { await sendWs(c, dir, f); } catch (e) { await c.reply(`Gagal mengirim ${f}: ${e.message}`); } }
  if (aopts.autoSendChanged) {
    const snap1 = snapshot(dir);
    for (const [k, v] of snap1) {
      if (sentNames.has(k) || k.endsWith(".bak") || snap0.get(k) === v || sentNames.size >= 4) continue;
      try { if (fs.statSync(path.join(dir, k)).size <= 8e6) { await sendWs(c, dir, k); sentNames.add(k); } } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2699)", { err: e }); }
    }
  }
  return null;
}

const wsLine = (p, name) => { const st = fs.statSync(p); return st.isDirectory() ? `📂 ${name}/` : `📄 ${name} (${st.size > 1048576 ? (st.size / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(st.size / 1024)) + " KB"})`; };
const gated = (fn) => (c) => sbGate(c) || fn(c);
Object.assign(ALIAS, { run: "jalankan", eksekusi: "jalankan", agen: "coding", sh: "shell" });
Object.assign(CMDS, {
  idku: (c) => `ID-mu: ${nomor(c.sender)}\nTerdeteksi sebagai owner: ${c.isOwner ? "ya ✅" : "tidak"}\n${OWNER ? "ownerNumber di config: " + OWNER : "ownerNumber belum diisi di config.json"}`,
  cekruntime: gated(() => `🧰 *Isi sandbox*\n${Object.entries(RT).map(([k, v]) => `• ${k}: ${v.slice(0, 40)}`).join("\n")}\n\nIsolasi OS: ${SB_ISO ? "ya (bubblewrap)" : "TIDAK — hanya batas waktu & memori, jadi khusus owner/terpercaya"}\nBatas: ${cfg.sandboxTimeoutSec} dtk, ${cfg.sandboxMemMB} MB RAM, ${cfg.sandboxDiskMB} MB disk. Internet: bebas.`),
  jalankan: gated(async (c) => {
    const j = parseRun(c.args, c.quoted);
    if (!j) return `Cara pakai:\n${PREFIX}jalankan py print("halo")\natau kirim blok kode:\n${PREFIX}jalankan\n\`\`\`python\nprint(2+2)\n\`\`\`\n(atau balas pesan berisi kode). Bahasa: js, py, sh, php, c, cpp`;
    const r = await sbRun(c, j.lang, j.code, { guard: !c.isOwner });
    await c.reply(fmtRun(r, LANG[j.lang.toLowerCase()] || j.lang));
    await autoSend(c, sbDir(c), r.files || []);
    return null;
  }),
  shell: gated(async (c) => {
    if (!c.args) return c.usage("shell ls -la  |  shell curl -s https://example.com | head");
    const r = await sbRun(c, "sh", c.args, { guard: !c.isOwner });
    await c.reply(fmtRun(r, "shell"));
    await autoSend(c, sbDir(c), r.files || []);
    return null;
  }),
  coding: gated((c) => (c.args ? agenCoding(c, c.args) : c.usage("coding buat program python yang mengambil harga bitcoin dari internet, simpan ke grafik png"))),
  ws: gated((c) => {
    const dir = sbDir(c), p = safePath(dir, c.args || ".");
    if (!fs.existsSync(p)) return "Path tidak ada.";
    if (fs.statSync(p).isFile()) return wsLine(p, c.args);
    const es = fs.readdirSync(p).filter((n) => !SKIP.has(n) || c.args).slice(0, 40);
    return `🗂️ *Folder kerja* /${path.relative(dir, p)} (${(dirSize(dir) / 1048576).toFixed(1)} MB terpakai)\n` + (es.length ? es.map((n) => wsLine(path.join(p, n), n)).join("\n") : "(kosong)") + `\n\n${PREFIX}ambil <file> | ${PREFIX}lihatws <file> | ${PREFIX}zipws | ${PREFIX}hapusws <file|semua>`;
  }),
  lihatws: gated((c) => {
    if (!c.args) return c.usage("lihatws hasil.txt");
    const p = safePath(sbDir(c), c.args);
    if (!fs.existsSync(p) || !fs.statSync(p).isFile()) return "File tidak ada.";
    const t = fs.readFileSync(p, "utf8");
    return `📄 ${c.args}\n\`\`\`\n${t.slice(0, 3500)}${t.length > 3500 ? "\n(…dipotong)" : ""}\n\`\`\``;
  }),
  ambil: gated(async (c) => { if (!c.args) return c.usage("ambil hasil.png"); try { await sendWs(c, sbDir(c), c.args); } catch (e) { return "Gagal: " + e.message; } return null; }),
  simpanws: gated(async (c) => {
    const f = findMedia(c);
    if (!f) return `Kirim/balas file (dokumen, foto, video, audio) dengan ${PREFIX}simpanws [nama]`;
    const buf = await dl(c, f.msg);
    if (!buf || buf.length > 40e6) return "File terlalu besar atau gagal diunduh (maks 40 MB).";
    const ext = ((f.info.mimetype || "").split("/")[1] || "bin").split(";")[0];
    const name = (c.args || f.info.fileName || `${f.kind.replace("Message", "")}_${Date.now().toString(36)}.${ext}`).replace(/[^\w.\-]/g, "_");
    fs.writeFileSync(safePath(sbDir(c), name), buf);
    return `📥 Tersimpan di folder kerja: ${name} (${Math.round(buf.length / 1024)} KB). Sekarang bisa dipakai oleh kode/agen.`;
  }),
  hapusws: gated((c) => {
    const dir = sbDir(c);
    if (c.args === "semua") { fs.rmSync(dir, { recursive: true, force: true }); sbDir(c); return "🗑️ Seluruh folder kerja dikosongkan."; }
    if (!c.args) return c.usage("hapusws hasil.png  atau  hapusws semua");
    fs.rmSync(safePath(dir, c.args), { recursive: true, force: true });
    return "🗑️ Dihapus.";
  }),
  zipws: gated(async (c) => {
    const { zipSync } = await import("fflate");
    const dir = sbDir(c), files = {};
    let total = 0;
    const walk = (p) => { for (const e of fs.readdirSync(p, { withFileTypes: true })) { if (SKIP.has(e.name)) continue; const f = path.join(p, e.name); if (e.isDirectory()) walk(f); else { const sz = fs.statSync(f).size; if (sz < 20e6 && total + sz < 60e6) { total += sz; files[path.relative(dir, f)] = new Uint8Array(fs.readFileSync(f)); } } } };
    walk(dir);
    if (!Object.keys(files).length) return "Folder kerja kosong.";
    return sendFile(c, "proyek.zip", Buffer.from(zipSync(files, { level: 6 })), `📦 ${Object.keys(files).length} file (tanpa node_modules)`);
  }),
  izinkode: (c) => {
    if (!c.isOwner) return null;
    const n = c.args.replace(/\D/g, "");
    db.sandboxUsers ||= [];
    if (!n) return db.sandboxUsers.length ? "👥 Diizinkan memakai sandbox:\n" + db.sandboxUsers.join("\n") : `Belum ada. Tambah: ${PREFIX}izinkode 628123456789\n(Izinkan hanya orang yang benar-benar kamu percaya: kode berjalan di server-mu.)`;
    if (!db.sandboxUsers.includes(n)) db.sandboxUsers.push(n);
    saveDb();
    return `✅ ${n} boleh memakai sandbox.`;
  },
  cabutkode: (c) => {
    if (!c.isOwner) return null;
    const n = c.args.replace(/\D/g, "");
    db.sandboxUsers = (db.sandboxUsers || []).filter((x) => x !== n);
    saveDb();
    return `🚫 Izin sandbox ${n} dicabut.`;
  },
  sandbox: (c) => {
    if (!c.isOwner) return null;
    if (/^(off|mati)/i.test(c.args)) { db.sandboxOff = true; saveDb(); return "🔴 Sandbox dimatikan."; }
    if (/^(on|nyala)/i.test(c.args)) { db.sandboxOff = false; saveDb(); return "🟢 Sandbox dinyalakan."; }
    return `Sandbox: ${cfg.sandbox && !db.sandboxOff ? "🟢 aktif" : "🔴 mati"}\nIsolasi OS: ${SB_ISO ? "ya" : "tidak"}\nPengguna diizinkan: ${(db.sandboxUsers || []).length}\nGunakan ${PREFIX}sandbox on / off`;
  },
});

// ---------- TAG FILE: balas/tag dokumen atau kode lalu suruh jalankan / cek / ubah ----------
const lastBerkas = new Map();
const CODE_EXT = new Set(["py", "js", "mjs", "cjs", "ts", "sh", "bash", "php", "c", "cpp", "cc", "h", "java", "go", "rs", "rb", "lua", "sql", "html", "css", "json", "yml", "yaml", "xml", "md", "txt", "csv", "ini", "toml", "bat", "kt", "swift", "zip"]);
const EXT_LANG = { py: "py", js: "js", mjs: "js", cjs: "js", sh: "sh", bash: "sh", php: "php", c: "c", cpp: "cpp", cc: "cpp" };
const extOf = (n) => (String(n).split(".").pop() || "").toLowerCase();
const sq = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
const CODE_LIKE = /```|\bdef \w+\(|\bfunction\b|console\.log|#include|<\?php|^\s*import\s|^\s*#!\//m;

function berkasFollow(m, jid, text, who) {
  if (!cfg.sandbox || !OWNER || db.sandboxOff || !who.sender) return null;
  if (!(who.isOwner || (db.sandboxUsers || []).includes(nomor(who.sender)))) return null;
  if (who.isGroup && !cfg.sandboxInGroups) return null;
  if (text.split(/\s+/).length > 40) return null;
  const q = m.message.extendedTextMessage?.contextInfo?.quotedMessage;
  const doc = m.message.documentMessage || q?.documentMessage;
  const qText = q?.conversation || q?.extendedTextMessage?.text || "";
  const lb = lastBerkas.get(jid);
  const recent = lb && Date.now() - lb.at < 15 * 60 * 1000;
  let ok = false;
  if (doc) ok = CODE_EXT.has(extOf(doc.fileName || ""));
  else if (qText && CODE_LIKE.test(qText)) ok = true;
  else if (recent && !q && /\b(jalankan (?:ulang|lagi)|run lagi|coba lagi|perbaiki|fix|debug|cek error|kenapa error)\b|\b(kode|program|skrip|script|file|fitur|fungsi)\b/i.test(text)) ok = true;
  if (!ok) return null;
  if (/\b(jalankan|run|eksekusi|coba jalan|tes|test|uji|start|mulai(?:kan)?)\b/i.test(text)) return { name: "jalankanfile", args: text };
  if (/\b(cek|periksa|review|audit|debug|analisis|kenapa|bug|error|aman|valid)\b/i.test(text) && !/\b(perbaiki|fix)\b/i.test(text)) return { name: "cekfile", args: text };
  if (/\b(tambah(?:kan)?|ubah|ganti|hapus|perbaiki|fix|refactor|rapikan|optimalkan|buat(?:kan)?|upgrade|update|konversi|terjemahkan|kasih|beri|modifikasi)\b/i.test(text)) return { name: "ubahfile", args: text };
  return null;
}

async function importDoc(c, f, dir) {
  const buf = await dl(c, f.msg);
  if (!buf) throw new Error("gagal mengunduh file");
  if (buf.length > 60e6) throw new Error("file terlalu besar (maks 60 MB)");
  const name = (f.info.fileName || `berkas_${Date.now().toString(36)}`).replace(/[^\w.\-]/g, "_");
  if (extOf(name) === "zip") {
    const { unzipSync } = await import("fflate");
    let total = 0;
    const z = unzipSync(new Uint8Array(buf), { filter: (e) => !e.name.endsWith("/") && e.originalSize <= 30e6 && (total += e.originalSize) <= 150e6 });
    const root = name.replace(/\.zip$/i, "");
    let n = 0;
    for (const [k, v] of Object.entries(z)) {
      if (/(^|\/)\.\.(\/|$)/.test(k) || k.startsWith("/") || ++n > 3000) continue;
      const clean = k.split("/").map((s) => s.replace(/[^\w.\- ]/g, "_")).join("/");
      const p = safePath(dir, path.join(root, clean));
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, v);
    }
    if (!n) throw new Error("zip kosong atau isinya terlalu besar");
    let rel = root;
    const tops = fs.readdirSync(path.join(dir, root));
    if (tops.length === 1 && fs.statSync(path.join(dir, root, tops[0])).isDirectory()) rel = path.join(root, tops[0]);
    return { rel, dir: true, n };
  }
  fs.writeFileSync(safePath(dir, name), buf);
  return { rel: name, dir: false };
}

async function resolveTarget(c, dir) {
  const set = (t) => { lastBerkas.set(c.jid, { rel: t.rel, dir: t.dir, at: Date.now() }); return t; };
  const doc = c.m.message.documentMessage || c.m.message.extendedTextMessage?.contextInfo?.quotedMessage?.documentMessage;
  if (doc) return set({ ...(await importDoc(c, findMedia(c, ["documentMessage"]), dir)), rest: c.args, from: "tag" });
  if (c.quoted && CODE_LIKE.test(c.quoted)) {
    const j = parseRun("", c.quoted), L = LANG[j.lang.toLowerCase()];
    const rel = `snippet_${Date.now().toString(36)}.${{ py: "py", js: "js", sh: "sh", php: "php", c: "c", cpp: "cpp" }[L] || "txt"}`;
    fs.writeFileSync(safePath(dir, rel), j.code + "\n");
    return set({ rel, dir: false, rest: c.args, from: "teks" });
  }
  for (const t of c.args.split(/\s+/)) {
    if (!t || t.length > 120) continue;
    try { const p = safePath(dir, t); if (fs.existsSync(p) && !SKIP.has(t)) return set({ rel: t, dir: fs.statSync(p).isDirectory(), rest: c.args.replace(t, "").trim(), from: "ws" }); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2861)", { err: e }); }
  }
  const lb = lastBerkas.get(c.jid);
  if (lb && Date.now() - lb.at < 30 * 60 * 1000 && fs.existsSync(path.join(dir, lb.rel))) return { ...lb, rest: c.args, from: "terakhir" };
  return null;
}
function treeText(abs, max = 40) {
  const out = [];
  const walk = (p, pre, depth) => {
    if (out.length >= max || depth > 3) return;
    for (const e of fs.readdirSync(p, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (SKIP.has(e.name) || e.name === "__pycache__") continue;
      if (out.length >= max) { out.push(pre + "…"); return; }
      out.push(pre + e.name + (e.isDirectory() ? "/" : ""));
      if (e.isDirectory()) walk(path.join(p, e.name), pre + "  ", depth + 1);
    }
  };
  try { walk(abs, "", 0); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2878)", { err: e }); }
  return out.join("\n");
}
function parseRunExtra(text) {
  let stdin = null, args = [];
  const mi = text.match(/\b(?:input|masukan|stdin)\s*[:=]\s*(.+)$/i);
  if (mi) { stdin = mi[1].replace(/\\n/g, "\n") + "\n"; text = text.slice(0, mi.index); }
  const ma = text.match(/\b(?:argumen|argument|arg|parameter|param)\s*[:=]?\s*(.+)$/i);
  if (ma) args = (ma[1].match(/"[^"]*"|'[^']*'|\S+/g) || []).map((s) => s.replace(/^["']|["']$/g, ""));
  return { args, stdin };
}
function detectProject(abs) {
  const has = (f) => fs.existsSync(path.join(abs, f));
  if (has("package.json")) {
    let pj = {};
    try { pj = JSON.parse(fs.readFileSync(path.join(abs, "package.json"), "utf8")); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2893)", { err: e }); }
    const inst = "npm install --no-audit --no-fund 2>&1 | tail -5; ";
    if (pj.scripts?.start) return { desc: "Proyek Node.js: npm install lalu npm start", cmd: inst + "npm start", timeout: 180 };
    if (pj.scripts?.test) return { desc: "Proyek Node.js: npm install lalu npm test", cmd: inst + "npm test", timeout: 180 };
    const main = pj.main || ["index.js", "app.js", "main.js", "server.js"].find(has);
    if (main) return { desc: `Proyek Node.js: npm install lalu node ${main}`, cmd: inst + `node ${sq(main)}`, timeout: 180 };
  }
  const py = ["main.py", "app.py", "run.py", "bot.py", "index.py", "__main__.py"].find(has);
  if (py) return { desc: `Proyek Python: ${has("requirements.txt") ? "pip install -r requirements.txt lalu " : ""}python3 ${py}`, cmd: (has("requirements.txt") ? "pip install -r requirements.txt 2>&1 | tail -5; " : "") + `python3 -u ${sq(py)}`, timeout: 180 };
  if (has("Makefile")) return { desc: "Proyek dengan Makefile: make", cmd: "make 2>&1 | tail -40", timeout: 180 };
  if (has("index.php")) return { desc: "Proyek PHP: php index.php", cmd: "php index.php", timeout: 60 };
  if (fs.readdirSync(abs).some((f) => f.endsWith(".c"))) return { desc: "Proyek C: gcc *.c lalu jalankan", cmd: "gcc *.c -o tmp_app -lm && ./tmp_app", timeout: 90 };
  return null;
}
const SYN = {
  py: (f) => `python3 -m py_compile ${f} && echo "Sintaks Python OK"`,
  js: (f) => `node --check ${f} && echo "Sintaks JavaScript OK"`,
  sh: (f) => `bash -n ${f} && echo "Sintaks bash OK"`,
  php: (f) => `php -l ${f}`,
  c: (f) => `gcc -fsyntax-only -Wall ${f} && echo "Pemeriksaan sintaks C OK"`,
  cpp: (f) => `g++ -fsyntax-only -Wall ${f} && echo "Pemeriksaan sintaks C++ OK"`,
  json: (f) => `node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log("JSON valid")' ${f}`,
};
const NOTARGET = (p) => `Balas (tag) sebuah file/kode atau .zip proyek dengan ${PREFIX}${p}, atau sebut nama file di folder kerja (mis. ${PREFIX}${p} hello.py). Bisa juga ketik biasa: tag filenya lalu tulis "jalankan", "cek", atau "tambahkan fitur ...".`;

Object.assign(ALIAS, { runfile: "jalankanfile", periksafile: "cekfile", editfile: "ubahfile" });
Object.assign(CMDS, {
  jalankanfile: gated(async (c) => {
    const dir = sbDir(c);
    let t;
    try { t = await resolveTarget(c, dir); } catch (e) { return "Gagal menyiapkan berkas: " + e.message; }
    if (!t) return NOTARGET("jalankanfile");
    const note = t.from === "tag" ? `📥 *${t.rel}*${t.dir ? ` diekstrak (${t.n} file)` : ""} masuk ke folder kerja.\n` : "";
    if (t.dir) {
      const proj = detectProject(path.join(dir, t.rel));
      if (!proj) return agenCoding(c, `baru Proyek ada di folder "${t.rel}/". Pelajari strukturnya, jalankan atau uji, lalu laporkan hasilnya.`, { preface: `Struktur proyek:\n${treeText(path.join(dir, t.rel))}` });
      await c.reply(`${note}▶️ ${proj.desc}...`);
      const r = await sbRun(c, "sh", `cd ${sq(t.rel)} && ${proj.cmd}`, { guard: !c.isOwner, timeoutSec: proj.timeout });
      await c.reply(fmtRun(r, t.rel) + (r.code !== 0 ? `\n\n💡 Mau kuperbaiki? Bilang saja: "perbaiki errornya".` : ""));
      return null;
    }
    const L = EXT_LANG[extOf(t.rel)];
    if (!L) return `${note}File .${extOf(t.rel)} tidak bisa dijalankan langsung. Yang bisa: py, js, sh, php, c, cpp, atau .zip proyek. Coba ${PREFIX}cekfile untuk memeriksa isinya.`;
    const ex = parseRunExtra(t.rest || "");
    const r = await sbRun(c, L, "", { runFile: t.rel, runArgs: ex.args, stdin: ex.stdin, guard: !c.isOwner });
    await c.reply(note + fmtRun(r, t.rel) + (r.code !== 0 ? `\n\n💡 Mau kuperbaiki? Bilang saja: "perbaiki errornya".` : ""));
    await autoSend(c, dir, (r.files || []).filter((f) => f !== t.rel));
    return null;
  }),
  cekfile: gated(async (c) => {
    const dir = sbDir(c);
    let t;
    try { t = await resolveTarget(c, dir); } catch (e) { return "Gagal menyiapkan berkas: " + e.message; }
    if (!t) return NOTARGET("cekfile");
    const note = t.from === "tag" ? `📥 *${t.rel}* masuk ke folder kerja.\n` : "";
    const abs = path.join(dir, t.rel), lim = providers().length ? 16000 : Math.floor(CC() * 0.55);
    await c.reply(`${note}🔍 Memeriksa ${t.rel}...`);
    if (t.dir) {
      const tree = treeText(abs, 50);
      const pick = ["README.md", "readme.md", "package.json", "requirements.txt"].filter((f) => fs.existsSync(path.join(abs, f)));
      const proj = detectProject(abs);
      const entry = proj?.cmd.match(/(?:node|python3 -u) '([^']+)'/)?.[1];
      let body = `Struktur:\n${tree}\nPeta kode:\n${codeMapText(abs, Math.floor(lim * 0.4))}\n`;
      for (const f of [...pick, entry].filter(Boolean)) { try { body += `\n--- ${f} ---\n${fs.readFileSync(path.join(abs, f), "utf8").slice(0, Math.floor(lim / 4))}\n`; } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:2956)", { err: e }); } }
      let syn = "";
      if (fs.readdirSync(abs).some((f) => f.endsWith(".py"))) syn = cleanOut((await sbRun(c, "sh", `cd ${sq(t.rel)} && python3 -m compileall -q . 2>&1 | head -20; echo "(pemeriksaan sintaks Python selesai)"`, {})).out);
      const a = await askAI(c.key, `Proyek "${t.rel}".\n${body.slice(0, lim)}\n${syn ? "Hasil sintaks: " + syn + "\n" : ""}\nJelaskan dalam bahasa Indonesia: 1) proyek ini untuk apa, 2) cara menjalankannya, 3) potensi masalah atau kekurangan (maks 5 poin).`, { stateless: true, noWeb: true, timeoutSec: 240 });
      return `📦 *${t.rel}*\n${a}\n\n_Bilang "jalankan" untuk mencobanya, atau "tambahkan ..." untuk mengubahnya._`;
    }
    const ext = extOf(t.rel);
    if (!CODE_EXT.has(ext)) return mediaAsk(c, c.args || undefined);
    const syn = SYN[EXT_LANG[ext] || ext] ? cleanOut((await sbRun(c, "sh", SYN[EXT_LANG[ext] || ext](sq(t.rel)), {})).out) : "";
    const txt = fs.readFileSync(abs, "utf8");
    const a = await askAI(c.key, `Periksa file "${t.rel}"${txt.length > lim ? " (bagian awal)" : ""}:\n\`\`\`\n${txt.slice(0, lim)}\n\`\`\`\n${syn ? `Hasil pemeriksaan sintaks otomatis: ${syn}\n` : ""}${c.args ? `Fokus permintaan: ${c.args}\n` : ""}Jelaskan dalam bahasa Indonesia: 1) fungsi kode ini, 2) bug atau risiko yang kamu lihat (maks 5 poin, sebut barisnya bila bisa), 3) saran perbaikan singkat.`, { stateless: true, noWeb: true, timeoutSec: 240 });
    return `🔍 *${t.rel}*\n${syn ? "```\n" + syn.slice(0, 600) + "\n```\n" : ""}${a}\n\n_Mau diperbaiki atau ditambah fitur? Bilang saja, misalnya "tambahkan validasi input"._`;
  }),
  ubahfile: gated(async (c) => {
    const dir = sbDir(c);
    let t;
    try { t = await resolveTarget(c, dir); } catch (e) { return "Gagal menyiapkan berkas: " + e.message; }
    if (!t) return NOTARGET("ubahfile");
    if (!t.dir && ["docx", "pdf"].includes(extOf(t.rel))) return revisiDoc(c, t.rest || c.args);
    const instr = (t.rest || "").trim();
    if (!instr) return `Tulis mau diubah apa, contoh: ${PREFIX}ubahfile ${t.rel} tambahkan validasi input dan komentar bahasa Indonesia`;
    const abs = path.join(dir, t.rel);
    let preface;
    if (t.dir) preface = `Struktur proyek:\n${treeText(abs)}\n\nPeta kode:\n${codeMapText(abs, Math.floor(CC() * 0.5))}`;
    else {
      fs.copyFileSync(abs, abs + ".bak");
      const txt = fs.readFileSync(abs, "utf8"), lim = providers().length ? 20000 : Math.floor(CC() * 0.5);
      preface = `Isi file ${t.rel}${txt.length > lim ? " (bagian awal)" : ""}:\n\`\`\`\n${txt.slice(0, lim)}\n\`\`\`` + (txt.length > lim ? "\nKerangka file (nomor baris: simbol):\n" + outline(txt, extOf(t.rel)) + "\nFile ini panjang: jangan tulis ulang seluruhnya. Lihat bagian lain dengan RUN lalu ubah hanya bagian yang perlu memakai RUN (sed/python)." : "");
    }
    const task = `${t.dir ? `Proyek di folder "${t.rel}/"` : `File "${t.rel}"`} perlu diubah: ${instr}. ${t.dir ? "" : `Tulis versi lengkap file ${t.rel} (nama sama) lewat FILE, `}uji dengan RUN, lalu KIRIM file hasilnya.`;
    await c.reply(`${t.from === "tag" ? `📥 *${t.rel}* diterima. ` : ""}🛠️ Mengerjakan perubahan${t.dir ? "" : " (cadangan asli: " + t.rel + ".bak)"}...`);
    return agenCoding(c, "baru " + task, { preface, autoSendChanged: true });
  }),
  diff: gated(async (c) => {
    const dir = sbDir(c), f = c.args.split(/\s+/)[0] || lastBerkas.get(c.jid)?.rel;
    if (!f) return c.usage("diff hello.py");
    if (!fs.existsSync(safePath(dir, f + ".bak"))) return "Belum ada cadangan (.bak) untuk file itu.";
    const r = await sbRun(c, "sh", `diff -u ${sq(f + ".bak")} ${sq(f)} | head -c 3500`, {});
    return `🔀 Perubahan pada ${f}\n\`\`\`\n${cleanOut(r.out) || "(tidak ada perbedaan)"}\n\`\`\``;
  }),
  balikkan: gated((c) => {
    const dir = sbDir(c), f = c.args.split(/\s+/)[0] || lastBerkas.get(c.jid)?.rel;
    if (!f) return c.usage("balikkan hello.py");
    const b = safePath(dir, f + ".bak");
    if (!fs.existsSync(b)) return "Belum ada cadangan (.bak) untuk file itu.";
    fs.copyFileSync(b, safePath(dir, f));
    return `↩️ ${f} dikembalikan ke versi sebelum diubah.`;
  }),
});

// ---------- PEMAHAMAN DALAM: baca dokumen panjang, indeks semantik, ringkasan otomatis, peta kode ----------
const CC = () => Math.max(1500, (cfg.contextSize - 700) * 3); // perkiraan karakter yang muat di konteks model lokal

// ---- Embedding (pencarian berdasarkan arti) ----
const b64 = (f32) => Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength).toString("base64");
const VC = new Map();
function vec(d, i) {
  const k = d.id + ":" + i;
  let v = VC.get(k);
  if (!v) { const b = Buffer.from(d.vecs[i], "base64"); v = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); VC.set(k, v); if (VC.size > 6000) VC.delete(VC.keys().next().value); }
  return v;
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
async function embed(texts, kind) {
  const ex = await getPipe("feature-extraction", cfg.embedModel, { dtype: "q8" });
  const out = [];
  for (let i = 0; i < texts.length; i += 8) {
    const batch = texts.slice(i, i + 8).map((t) => `${kind}: ${t.slice(0, 1200)}`);
    const r = await ex(batch, { pooling: "mean", normalize: true });
    const dim = r.dims[1];
    for (let j = 0; j < batch.length; j++) out.push(Float32Array.from(r.data.subarray(j * dim, (j + 1) * dim)));
  }
  return out;
}
let embedWarned = false;
function kbAdd(title, text, owner, h) {
  const doc = { id: Date.now().toString(36) + Math.floor(Math.random() * 1e4), title, chunks: chunkText(text), owner: owner || undefined, hash: h };
  kb.docs.push(doc);
  while (kb.docs.reduce((a, d) => a + d.chunks.length, 0) > 3500 && kb.docs.length > 1) kb.docs.splice(Math.max(0, kb.docs.findIndex((d) => d.owner)), 1);
  saveKb();
  enqueue(async () => { doc.vecs = (await embed(doc.chunks, "passage")).map(b64); saveKb(); }).catch((e) => { if (!embedWarned) { embedWarned = true; console.error("Indeks semantik tidak aktif:", e.message); } });
  return doc;
}
function autoIndex(c, name, text) {
  if (!cfg.autoIndex || !text || text.length < 400) return;
  const who = nomor(c.sender), h = hash(text).toString(36);
  if (kb.docs.some((d) => d.owner === who && d.hash === h)) return;
  kbAdd("bacaan: " + String(name).slice(0, 50), text, who, h);
  const mine = kb.docs.filter((d) => d.owner);
  while (mine.length > 40) kb.docs.splice(kb.docs.indexOf(mine.shift()), 1);
}
// pencarian gabungan: kata kunci (BM25) + arti (embedding); dokumen pribadi hanya terlihat pemiliknya
async function kbHitsHybrid(q, who) {
  const items = kb.docs.filter((d) => !d.owner || d.owner === who).flatMap((d) => d.chunks.map((ch, i) => ({ d, ch, i })));
  if (!items.length) return [];
  const bm = new Map(bm25(items, (x) => x.ch, q, 8).map((r) => [r.x, r.s]));
  const maxBm = Math.max(...bm.values(), 1e-9);
  let sem = new Map();
  if (items.some((x) => x.d.vecs?.[x.i])) {
    try {
      const [qv] = await enqueue(() => embed([q], "query"));
      sem = new Map(items.filter((x) => x.d.vecs?.[x.i]).map((x) => ({ x, s: dot(qv, vec(x.d, x.i)) })).sort((a, b) => b.s - a.s).slice(0, 8).map((r) => [r.x, r.s]));
    } catch (e) { console.error("embed:", e.message); }
  }
  const thr = cfg.semThreshold || 0.84;
  return [...new Set([...bm.keys(), ...sem.keys()])]
    .map((x) => ({ x, b: bm.get(x) || 0, s: sem.get(x) || 0 }))
    .filter((r) => r.b >= 2 || r.s >= thr)
    .map((r) => ({ ...r, score: (0.5 * r.b) / maxBm + 0.5 * Math.max(0, r.s - 0.7) / 0.3 }))
    .sort((a, b) => b.score - a.score).slice(0, 3).map((r) => r.x);
}

// ---- Baca dokumen panjang: map-reduce + cache ringkasan ----
let sumCache = {};
const SUMC_FILE = path.resolve("data/sumcache.json");
sumCache = loadJson(SUMC_FILE);
function cacheSet(k, v) {
  sumCache[k] = v;
  const ks = Object.keys(sumCache);
  if (ks.length > 120) delete sumCache[ks[0]];
  try { fs.mkdirSync(path.dirname(SUMC_FILE), { recursive: true }); writeJsonAtomic(SUMC_FILE, sumCache); } catch (e) { logger.warn("STORAGE", "Gagal menyimpan cache ringkasan", { err: e, code: "SUMCACHE_SAVE_FAILED" }); }
}
async function mapReduce(c, name, text, q) {
  const size = Math.floor(CC() * 0.6), chunks = [];
  for (let i = 0; i < text.length; i += size) chunks.push(text.slice(i, i + size));
  let use = chunks;
  if (chunks.length > cfg.mrMaxChunks) { const step = chunks.length / cfg.mrMaxChunks; use = Array.from({ length: cfg.mrMaxChunks }, (_, k) => chunks[Math.floor(k * step)]); }
  const sent = await progress(c, `📚 Dokumen panjang (${Math.round(text.length / 1000)} rb karakter). Membaca ${use.length} bagian${use.length < chunks.length ? " (contoh merata dari seluruh isi)" : ""}...`);
  const parts = [];
  for (let i = 0; i < use.length; i++) {
    await editMsg(c, sent, `📚 Membaca bagian ${i + 1}/${use.length}...`);
    const p = await askAI(c.key, `Bagian ${i + 1} dari dokumen "${name}":\n${use[i]}\n\nRingkas bagian ini dalam 3-5 poin singkat (bahasa Indonesia). Pertahankan angka, nama, dan istilah penting.`, { stateless: true, noWeb: true, raw: true, maxTokens: 160, timeoutSec: 300 });
    parts.push(p.trim().slice(0, 450));
  }
  await editMsg(c, sent, "📚 Menggabungkan semua bagian...");
  const joined = parts.map((p, k) => `[${k + 1}] ${p}`).join("\n").slice(0, Math.floor(CC() * 0.85));
  return askAI(c.key, `Ringkasan per bagian dari dokumen "${name}":\n${joined}\n\nPermintaan: ${q}\nBerdasarkan ringkasan di atas, jawab dalam bahasa Indonesia secara runtut dan jelas.`, { stateless: true, noWeb: true, timeoutSec: 300 });
}
async function askDocText(c, name, text, q, isDefault) {
  autoIndex(c, name, text);
  const lim = providers().length ? 20000 : CC();
  if (text.length <= lim) return askAI(c.key, `Isi file "${name}":\n${text}\n\nPermintaan: ${q}`, { stateless: true });
  const ck = hash(text).toString(36) + ":" + (isDefault ? "ringkas" : hash(q).toString(36));
  if (sumCache[ck]) return sumCache[ck] + "\n\n_⚡ dari cache (dokumen ini pernah kubaca)_";
  let out;
  if (isDefault || /\b(ringkas|rangkum|intisari|garis besar|tentang apa|poin utama|isi dokumen)\b/i.test(q)) out = await mapReduce(c, name, text, q);
  else {
    const top = bm25(chunkText(text), (x) => x, q, 5).map((r) => r.x);
    out = await askAI(c.key, `Cuplikan paling relevan dari file "${name}":\n${(top.length ? top.join("\n---\n") : text).slice(0, lim)}\n\nPermintaan: ${q}\nJawab dalam bahasa Indonesia berdasarkan cuplikan itu; jika tidak ada jawabannya, katakan tidak ditemukan.`, { stateless: true });
  }
  cacheSet(ck, out);
  return out;
}

// ---- Ringkasan percakapan berjalan (ingatan tidak hilang walau riwayat dipangkas) ----
db.convSum ||= {};
function sysCtx(c) {
  const base = sysFor(c.sender) || SYSTEM_PROMPT, s = db.convSum[c.key];
  return s ? `${base}\nRingkasan percakapan sebelumnya dengan pengguna ini: ${s}` : base;
}
const turnCount = new Map();
function maybeSummarize(c) {
  if (!cfg.autoSummary) return;
  const n = (turnCount.get(c.key) || 0) + 1;
  turnCount.set(c.key, n);
  if (n % cfg.summaryEvery !== 0) return;
  setTimeout(async () => {
    try {
      if (pending > 0 || aiBrain.busy()) return;
      const cl = cloudHist.get(c.key) || [], local = sessions.get(c.key) || [];
      let hist = cl.length ? cl.map((m) => `${m.role === "user" ? "Pengguna" : "AI"}: ${m.content}`) : local.map((h) => (h.type === "user" ? `Pengguna: ${h.text}` : `AI: ${(h.response || []).filter((x) => typeof x === "string").join("")}`));
      if (!hist.length) hist = aiBrain.recentLines(c.key, 10);
      if (hist.length < 4) return;
      const s = await askAI(c.key, `Ringkasan lama: ${db.convSum[c.key] || "(belum ada)"}\n\nPercakapan terbaru:\n${hist.join("\n").slice(-2500)}\n\nTulis ringkasan baru yang padat (maks 90 kata, bahasa Indonesia): topik, fakta tentang pengguna, keputusan, dan hal yang belum selesai.`, { stateless: true, noWeb: true, raw: true, maxTokens: 140, timeoutSec: 180, background: true });
      db.convSum[c.key] = s.trim().slice(0, 700);
      const ks = Object.keys(db.convSum);
      if (ks.length > 300) delete db.convSum[ks[0]];
      saveDb();
    } catch (e) { console.error("ringkas percakapan:", e.message); }
  }, 3000);
}

// ---- Peta kode: paham seluruh proyek sekilas ----
const SYM = {
  py: [/^\s*(?:async\s+)?def\s+(\w+)\s*\(/, /^\s*class\s+(\w+)/],
  js: [/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)/, /^\s*(?:export\s+)?class\s+(\w+)/, /^\s*(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>/],
  php: [/^\s*(?:public |private |protected |static )*function\s+(\w+)/, /^\s*class\s+(\w+)/],
  c: [/^[A-Za-z_][\w\s*]*\s+\**(\w+)\s*\([^;]*\)\s*\{?\s*$/],
  go: [/^func\s+(?:\([^)]*\)\s*)?(\w+)/],
  java: [/^\s*(?:public|private|protected)[\w\s<>\[\],]*\s(\w+)\s*\([^;]*\)\s*\{/, /^\s*(?:public\s+)?class\s+(\w+)/],
  sh: [/^\s*(?:function\s+)?(\w+)\s*\(\)\s*\{/],
};
const SYM_EXT = { py: "py", js: "js", mjs: "js", cjs: "js", ts: "js", jsx: "js", tsx: "js", php: "php", c: "c", h: "c", cpp: "c", cc: "c", go: "go", java: "java", kt: "java", sh: "sh" };
function outline(txt, ext = "js") {
  const rules = SYM[SYM_EXT[ext] || "js"] || SYM.js, out = [];
  txt.split("\n").forEach((line, i) => { for (const re of rules) { const m = line.match(re); if (m) { out.push(`${i + 1}: ${m[1]}`); break; } } });
  return out.slice(0, 80).join("\n") || "(tidak ada fungsi/class terdeteksi)";
}
function codeMapText(abs, maxChars = 5000) {
  const files = [];
  const walk = (p, depth) => { if (depth > 4 || files.length > 150) return; for (const e of fs.readdirSync(p, { withFileTypes: true })) { if (SKIP.has(e.name) || e.name.startsWith(".") || e.name === "__pycache__") continue; const f = path.join(p, e.name); if (e.isDirectory()) walk(f, depth + 1); else if (SYM_EXT[extOf(e.name)]) files.push(f); } };
  try { walk(abs, 0); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:3157)", { err: e }); }
  let out = "";
  for (const f of files) {
    let t;
    try { if (fs.statSync(f).size > 400000) { out += `• ${path.relative(abs, f)} (besar, dilewati)\n`; continue; } t = fs.readFileSync(f, "utf8"); } catch { continue; }
    const syms = outline(t, extOf(f)).split("\n").map((l) => l.split(": ")[1]).filter(Boolean).slice(0, 12);
    const imps = [...new Set([...t.matchAll(/^\s*(?:import|from)\s+([\w.@/-]+)|require\(['"]([^'"]+)['"]\)|^\s*#include\s*[<"]([^>"]+)/gm)].map((m) => m[1] || m[2] || m[3]))].slice(0, 6);
    out += `• ${path.relative(abs, f)} (${t.split("\n").length} baris): ${syms.join(", ") || "-"}${imps.length ? ` | impor: ${imps.join(", ")}` : ""}\n`;
    if (out.length > maxChars) { out += "…(dipotong)\n"; break; }
  }
  return out || "(tidak ada file kode yang dikenali)";
}

Object.assign(CMDS, {
  pengetahuan: (c) => {
    const who = nomor(c.sender), docs = kb.docs.filter((d) => !d.owner || d.owner === who);
    return kb.qa.length || docs.length
      ? `📚 *Pengetahuanku*\n${kb.qa.length} tanya-jawab diajarkan\n${docs.length} dokumen:\n` + docs.map((d, i) => `${i + 1}. ${d.title} (${d.chunks.length} bagian${d.vecs ? ", terindeks arti" : ""})`).join("\n") + `\n\nHapus: ${PREFIX}hapuspengetahuan <no|qa|semua>\nDokumen "bacaan:" = yang pernah kamu kirim untuk kubaca (hanya kamu yang bisa mencarinya).`
      : `Belum ada. Ajari aku dengan ${PREFIX}ajari atau ${PREFIX}simpan, atau kirim dokumen untuk kubaca.`;
  },
  hapuspengetahuan: (c) => {
    const who = nomor(c.sender), docs = kb.docs.filter((d) => !d.owner || d.owner === who);
    if (c.args === "semua") { if (canTeach(c)) { kb.docs = []; kb.qa = []; } else kb.docs = kb.docs.filter((d) => d.owner !== who); saveKb(); return "📚 Dihapus."; }
    if (c.args === "qa") { if (!canTeach(c)) return "Hanya owner 🙏"; kb.qa = []; saveKb(); return "📚 Semua tanya-jawab dihapus."; }
    const d = docs[parseInt(c.args) - 1];
    if (!d) return `Contoh: ${PREFIX}hapuspengetahuan 2  |  qa  |  semua`;
    if (!d.owner && !canTeach(c)) return "Hanya owner yang boleh menghapus pengetahuan umum 🙏";
    kb.docs.splice(kb.docs.indexOf(d), 1); saveKb();
    return "📚 Dokumen dihapus dari pengetahuanku.";
  },
  lupakanbacaan: (c) => { const who = nomor(c.sender), n = kb.docs.filter((d) => d.owner === who).length; kb.docs = kb.docs.filter((d) => d.owner !== who); saveKb(); return `🧹 ${n} bacaanmu dihapus dari ingatanku.`; },
  indeks: async (c) => {
    if (!canTeach(c)) return "Hanya owner 🙏";
    const todo = kb.docs.filter((d) => !d.vecs || d.vecs.length !== d.chunks.length);
    if (!todo.length) return "Semua dokumen sudah terindeks arti ✅";
    const sent = await progress(c, `🧠 Mengindeks ${todo.length} dokumen (pertama kali mengunduh model ±120 MB)...`);
    let n = 0;
    for (const d of todo) {
      try { d.vecs = (await enqueue(() => embed(d.chunks, "passage"))).map(b64); n++; await editMsg(c, sent, `🧠 Terindeks ${n}/${todo.length}`); }
      catch (e) { return "Gagal mengindeks: " + e.message; }
    }
    saveKb();
    return `✅ ${n} dokumen terindeks. Pencarian sekarang memahami arti, bukan hanya kata yang sama.`;
  },
  ringkasanchat: (c) => {
    if (/^(hapus|reset)/i.test(c.args)) { delete db.convSum[c.key]; saveDb(); return "🧹 Ringkasan percakapan dihapus."; }
    return db.convSum[c.key] ? `🧾 *Ringkasan percakapan kita*\n${db.convSum[c.key]}\n\nHapus: ${PREFIX}ringkasanchat hapus` : "Belum ada ringkasan (dibuat otomatis setelah beberapa pesan).";
  },
  petakode: gated((c) => {
    const dir = sbDir(c), rel = c.args.split(/\s+/)[0] || lastBerkas.get(c.jid)?.rel || ".";
    let abs;
    try { abs = safePath(dir, rel); } catch (e) { return "Path tidak valid."; }
    if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) return `Sebutkan folder proyek di folder kerja, contoh: ${PREFIX}petakode proyek_saya`;
    const map = codeMapText(abs, 6000);
    try { fs.writeFileSync(path.join(abs, "PETA_KODE.md"), `# Peta kode\n\n${map}`); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:3211)", { err: e }); }
    return `🗺️ *Peta kode ${rel}*\n${map}\n_(juga disimpan sebagai PETA_KODE.md di folder itu)_`;
  }),
});

// ---------- PENGGUNA: data sendiri per kontak, kuota/token, cache bersama, ketahanan ----------
// Penyimpanan JSON aman: tulis ke file sementara lalu rename, cadangan .bak, pemulihan otomatis bila rusak
function loadJson(file) {
  for (const f of [file, file + ".bak"]) {
    try { if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) {
      console.error(`File data rusak (${path.basename(f)}): ${e.message}`);
      try { fs.renameSync(f, f + ".corrupt-" + Date.now()); } catch (e2) { logger.warn("STORAGE", "Gagal memindahkan berkas database rusak", { err: e2, file: path.basename(f) }); }
    }
  }
  return {};
}
function writeJsonAtomic(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj));
  try { if (fs.existsSync(file) && (!fs.existsSync(file + ".bak") || Date.now() - fs.statSync(file + ".bak").mtimeMs > 300000)) fs.copyFileSync(file, file + ".bak"); } catch (e) { logger.warn("STORAGE", "Gagal membuat cadangan .bak database", { err: e, file: path.basename(file), action: "Cek ruang disk & izin folder data/." }); }
  fs.renameSync(tmp, file);
}
const ERRS = [];
const _ce = console.error;
console.error = (...a) => { try { ERRS.push(new Date().toISOString().slice(11, 19) + " " + redact(a.map((x) => x?.message || String(x)).join(" ")).slice(0, 300)); if (ERRS.length > 40) ERRS.shift(); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:3236)", { err: e }); } _ce(...a); };
process.on("uncaughtException", (e) => logger.fatal("PROCESS", "Exception tidak tertangani (proses tetap berjalan)", { err: e instanceof Error ? e : new Error(String(e)), code: "UNCAUGHT_EXCEPTION", action: "Perbaiki sumber error (lihat Location & Stack). Systemd/PM2 akan me-restart bila proses mati." }));
const withTimeout = (p, ms) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error("Perintah terlalu lama")), ms); })]).finally(() => clearTimeout(t)); };
const sha = (b) => nodeCrypto.createHash("sha1").update(b).digest("hex");

// ---- Cache bersama (isi publik / berbasis isi file, aman dibagi semua kontak) ----
const CACHE_FILE = path.resolve("data/cache.json"), CACHE_DIR = path.resolve("data/cache");
const CACHE = loadJson(CACHE_FILE);
let cacheDirty = false;
const cacheStats = { hit: 0, miss: 0 };
function cGet(ns, key) {
  const k = ns + ":" + key, e = CACHE[k];
  if (!e || e.f || (e.x && e.x < Date.now())) { if (e && !e.f) { delete CACHE[k]; cacheDirty = true; } cacheStats.miss++; return undefined; }
  cacheStats.hit++;
  return e.v;
}
function cTrim() {
  const ks = Object.keys(CACHE);
  if (ks.length <= (cfg.cacheMax || 2000)) return;
  ks.sort((a, b) => CACHE[a].t - CACHE[b].t).slice(0, Math.ceil(ks.length * 0.1)).forEach((k) => { if (CACHE[k].f) fs.rm(path.join(CACHE_DIR, CACHE[k].f), () => {}); delete CACHE[k]; });
}
function cSet(ns, key, v, ttlSec = 0) { CACHE[ns + ":" + key] = { v, x: ttlSec ? Date.now() + ttlSec * 1000 : 0, t: Date.now() }; cTrim(); cacheDirty = true; }
function cGetBuf(ns, key) {
  const k = ns + ":" + key, e = CACHE[k];
  if (!e?.f || (e.x && e.x < Date.now())) { cacheStats.miss++; return undefined; }
  try { const b = fs.readFileSync(path.join(CACHE_DIR, e.f)); cacheStats.hit++; return b; } catch { delete CACHE[k]; cacheDirty = true; return undefined; }
}
function cSetBuf(ns, key, buf, ttlSec = 0) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const f = `${ns}_${key}.bin`;
  fs.writeFileSync(path.join(CACHE_DIR, f), buf);
  CACHE[ns + ":" + key] = { f, x: ttlSec ? Date.now() + ttlSec * 1000 : 0, t: Date.now() };
  cTrim();
  cacheDirty = true;
}
setInterval(() => { if (cacheDirty) { cacheDirty = false; try { writeJsonAtomic(CACHE_FILE, CACHE); } catch (e) { console.error("simpan cache:", e.message); } } }, 60000).unref();

const JSON_TTL = [[/data\.bmkg\.go\.id/, 120], [/coingecko/, 60], [/er-api/, 600], [/aladhan/, 1800], [/wikipedia\.org/, 86400], [/dictionaryapi/, 86400], [/nominatim/, 86400]];
async function getJson(url, ms = 15000) {
  const ttl = (JSON_TTL.find(([re]) => re.test(url)) || [0, 0])[1], k = sha(Buffer.from(url));
  if (ttl) { const hit = cGet("json", k); if (hit !== undefined) return hit; }
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { "user-agent": "wa-ai-bot/1.0" } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json();
  if (ttl) cSet("json", k, j, ttl);
  return j;
}
// bungkus fungsi lambat dengan cache berbasis isi (hasil sama untuk siapa pun)
{
  const _tr = transcribe;
  transcribe = async (buf) => { const k = sha(buf), hit = cGet("stt", k); if (hit !== undefined) return hit; const t = await _tr(buf); if (t) cSet("stt", k, t, 30 * 86400); return t; };
  const _wc = webContext;
  webContext = async (q) => { const k = sha(Buffer.from(q.toLowerCase().trim())), hit = cGet("web", k); if (hit) { lastSrc = hit.s; return hit.t; } const t = await _wc(q); if (t) cSet("web", k, { t, s: lastSrc }, 1800); return t; };
  const _fp = fetchPage;
  fetchPage = async (url) => { const k = sha(Buffer.from(url)), hit = cGet("page", k); if (hit) return hit; const r = await _fp(url); cSet("page", k, r, 600); return r; };
  const _mv = makeVoice;
  makeVoice = async (text, efek, lang, voice) => { const k = sha(Buffer.from([text, efek, lang, voice, GEMINI_KEY ? "g" : "l", cfg.ttsModel].join("|"))), hit = cGetBuf("tts", k); if (hit) return hit; const out = await _mv(text, efek, lang, voice); cSetBuf("tts", k, out, 14 * 86400); return out; };
  const _em = embed;
  embed = async (texts, kind) => {
    if (kind !== "query" || texts.length !== 1) return _em(texts, kind);
    const k = sha(Buffer.from(texts[0])), hit = cGet("qemb", k);
    if (hit) { const b = Buffer.from(hit, "base64"); return [new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))]; }
    const r = await _em(texts, kind);
    cSet("qemb", k, b64(r[0]), 86400);
    return r;
  };
}
for (const [cmd, ttl] of [["cuaca", 600], ["kurs", 600], ["kripto", 60], ["berita", 600], ["sholat", 1800], ["kamus", 86400]]) {
  const orig = CMDS[cmd];
  CMDS[cmd] = async (c) => {
    const k = sha(Buffer.from(c.args.toLowerCase().trim())), hit = cGet("cmd:" + cmd, k);
    if (hit !== undefined) return hit;
    const r = await orig(c);
    if (typeof r === "string" && !/^(Contoh|Kode|Koin|Kata|Pilih|Tulis)/.test(r)) cSet("cmd:" + cmd, k, r, ttl);
    return r;
  };
}

// ---- Jawaban AI yang sama untuk pertanyaan umum dipakai bersama (hanya bila tanpa konteks pribadi) ----
const TIME_SENS = /\b(hari ini|sekarang|besok|kemarin|terbaru|terkini|barusan|tadi|saat ini|minggu ini|bulan ini|tahun ini|harga|skor|cuaca|kurs|jam berapa|tanggal)\b/i;
const PERSONAL = /\b(aku|saya|gue|gw|ku|kamu|anda|kita|namaku|punyaku|milikku)\b/i;
function pushHistory(c, q, a) {
  try { aiBrain.remember(c.key, q, a); } catch (e) { logger.warn("AI", "Gagal mencatat cache-hit ke memori AI", { err: e }); }
  if (providers().length) { const h = cloudHist.get(c.key) || []; cloudHist.set(c.key, [...h, { role: "user", content: q }, { role: "assistant", content: a }].slice(-cfg.cloudHistory)); }
  else { const h = sessions.get(c.key) || []; h.push({ type: "user", text: q }, { type: "model", response: [a] }); sessions.set(c.key, h.slice(-cfg.maxHistory)); }
}
async function cachedChat(c, q) {
  const fresh = !(sessions.get(c.key)?.length) && !(cloudHist.get(c.key)?.length) && !aiBrain.has(c.key), sys = sysCtx(c);
  const ok = cfg.chatCache && fresh && sys === plainSys(c.sender) && q.length >= 10 && !TIME_SENS.test(q) && !PERSONAL.test(q) && !/\d{4,}/.test(q);
  const k = sha(Buffer.from(q.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim() + "|" + cfg.model + "|" + (providers().length ? "C" : "L") + "|" + (styleBucket(c.sender) || "")));
  if (ok) { const hit = cGet("chat", k); if (hit !== undefined) { pushHistory(c, q, hit); return hit + "\n\n_⚡ jawaban cepat dari cache_"; } }
  const a = await askAI(c.key, q, { system: sys });
  if (ok && a && a.length > 20) cSet("chat", k, a, (cfg.chatCacheHours || 12) * 3600);
  return a;
}

// ---- Tingkat akun, kuota harian, token per kontak ----
db.usage ||= {};
db.vip ||= [];
db.limitOverride ||= {};
const LIMIT_DEFAULT = { umum: { ai: 60, tok: 60000, doc: 5, img: 10, media: 12, voice: 15, gh: 3 }, vip: { ai: 300, tok: 400000, doc: 30, img: 60, media: 80, voice: 100, gh: 20 } };
const LABEL = { ai: "pesan AI", tok: "token AI", doc: "pembuatan dokumen", img: "pembuatan gambar", media: "analisis media", voice: "voice note", gh: "upload GitHub" };
const wibDate = (d = new Date()) => new Date(d.getTime() + 7 * 3600e3);
const dayKey = (d) => wibDate(d).toISOString().slice(0, 10);
const userOfKey = (key) => { const k = String(key).replace(/#.*$/, ""); return nomor(k.includes("@g.us:") ? k.split("@g.us:")[1] : k); };
const isOwnerKey = (key) => !!OWNER && userOfKey(key) === OWNER;
function tierOf(n) { return OWNER && n === OWNER ? "owner" : db.vip.includes(n) ? "vip" : "umum"; }
const prioOf = (key) => { const t = tierOf(userOfKey(key)); return t === "owner" ? 10 : t === "vip" ? 5 : 0; };
function limitsOf(n) { const t = tierOf(n); return t === "owner" ? null : { ...(cfg.limits?.[t] || LIMIT_DEFAULT[t]), ...(db.limitOverride[n] || {}) }; }
function usageOf(n) {
  const u = (db.usage[n] ||= { day: dayKey() });
  if (u.day !== dayKey()) { for (const k of Object.keys(u)) delete u[k]; u.day = dayKey(); }
  return u;
}
function quotaCheck(n, kind) {
  const lim = limitsOf(n);
  if (!lim) return null;
  const u = usageOf(n);
  if (lim[kind] !== undefined && (u[kind] || 0) >= lim[kind]) return `Kuota harianmu untuk ${LABEL[kind]} sudah habis (${lim[kind]}/hari). Kuota di-reset tiap tengah malam WIB. Cek sisa: ${PREFIX}kuota`;
  if (kind === "ai" && (u.tok || 0) >= lim.tok) return `Kuota token AI harianmu sudah habis (${lim.tok.toLocaleString("id-ID")}/hari). Reset tengah malam WIB. Cek: ${PREFIX}kuota`;
  return null;
}
function quotaUse(n, kind, amt = 1) { const u = usageOf(n); u[kind] = (u[kind] || 0) + amt; u.total = (u.total || 0) + 1; saveDb(); }
function addTok(key, message, out) { const u = usageOf(userOfKey(key)); u.tok = (u.tok || 0) + Math.ceil((String(message).length + String(out || "").length) / 3.2); saveDb(); }
const KIND = {};
for (const [k, list] of Object.entries({
  ai: ["ai", "code", "cari", "pikir", "rangkum", "coding", "kodefile", "ringkaslink", "_link", ...Object.keys(TOOLS)],
  doc: ["buat", "buatpdf", "buatword", "buatexcel", "buatppt", "buatcsv", "buattxt", "buathtml", "revisi", "_revisi"],
  img: ["desain", "poster", "ucapan", "quote", "sertifikat", "kartunama", "banner", "logo", "wallpaper", "grafik", "meme", "qr", "ssweb", "img"],
  media: ["lihat", "baca", "ocr", "soal", "tgambar", "_media", "dengar", "edit", "stiker", "toimg", "mp3"],
  voice: ["vn", "efek", "ubahsuara", "vai", "_vc"],
})) list.forEach((n) => (KIND[n] = k));

// ---- Profil sendiri per kontak ----
const LANGNAME = { id: "Indonesia", en: "Inggris", jv: "Jawa", su: "Sunda", ar: "Arab", ja: "Jepang", ko: "Korea", zh: "Mandarin", ms: "Melayu" };
function userStats(n) {
  const of = (o) => Object.keys(o || {}).filter((k) => nomor(k) === n);
  const facts = of(db.users).reduce((a, k) => a + (db.users[k].facts?.length || 0), 0);
  const notes = of(db.notes).reduce((a, k) => a + db.notes[k].length, 0);
  return { facts, notes, reminders: db.reminders.filter((r) => nomor(r.who) === n).length, files: (db.files || []).filter((f) => nomor(f.owner) === n).length, docs: kb.docs.filter((d) => d.owner === n).length, qa: kb.qa.filter((p) => p.owner === n).length, summary: Object.keys(db.convSum || {}).filter((k) => k.includes(n)).length, ws: fs.existsSync(path.join(SB_ROOT, n)) ? Math.round(dirSize(path.join(SB_ROOT, n)) / 1048576) : 0 };
}
function profilText(n) {
  const t = tierOf(n), lim = limitsOf(n), u = usageOf(n), s = userStats(n);
  const key = Object.keys(db.users).find((k) => nomor(k) === n), pr = db.users[key] || {};
  const q = (k) => (lim ? `${u[k] || 0}/${lim[k]}` : `${u[k] || 0}/∞`);
  return `👤 *Profil ${n}*\nTingkat: ${t === "owner" ? "👑 owner (penuh, tanpa batas)" : t === "vip" ? "⭐ vip" : "umum"}\nNama: ${pr.name || "-"} | Bahasa: ${pr.lang || "id"} | Persona: ${pr.persona || "-"}\n\n*Pemakaian hari ini*\nPesan AI ${q("ai")} • Token ${lim ? (u.tok || 0).toLocaleString("id-ID") + "/" + lim.tok.toLocaleString("id-ID") : (u.tok || 0).toLocaleString("id-ID") + "/∞"}\nDokumen ${q("doc")} • Gambar ${q("img")} • Media ${q("media")} • Suara ${q("voice")}\n\n*Data tersimpan*\nFakta ${s.facts} • Catatan ${s.notes} • Pengingat ${s.reminders} • File ${s.files}\nDokumen pribadi ${s.docs} • Tanya-jawab pribadi ${s.qa} • Ringkasan chat ${s.summary} • Folder kerja ${s.ws} MB`;
}
function wipeUser(n) {
  for (const o of [db.users, db.notes]) for (const k of Object.keys(o)) if (nomor(k) === n) delete o[k];
  db.reminders = db.reminders.filter((r) => { if (nomor(r.who) !== n) return true; clearTimeout(timers.get(r.id)); timers.delete(r.id); return false; });
  for (const f of (db.files || []).filter((x) => nomor(x.owner) === n)) fs.rm(path.join(OUT_DIR, `${f.id}_${f.name}`), () => {});
  db.files = (db.files || []).filter((f) => nomor(f.owner) !== n);
  kb.docs = kb.docs.filter((d) => d.owner !== n);
  kb.qa = kb.qa.filter((p) => p.owner !== n);
  for (const m of [sessions, cloudHist, lastDoc, lastBerkas, mediaRefs]) for (const k of [...m.keys()]) if (String(k).includes(n)) m.delete(k);
  for (const k of Object.keys(db.convSum || {})) if (k.includes(n)) delete db.convSum[k];
  try { aiBrain.clearMatching(n); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:3392)", { err: e }); }
  try { fs.rmSync(path.join(SB_ROOT, n), { recursive: true, force: true }); } catch (e) { logger.error("PRIVACY", "Gagal menghapus data sandbox pengguna", { err: e, code: "USER_DATA_DELETE_FAILED", action: "Hapus manual folder sandbox pengguna tsb." }); }
  try { fs.rmSync(userDirOf(n), { recursive: true, force: true }); } catch (e) { logger.error("PRIVACY", "Gagal menghapus folder data pengguna", { err: e, code: "USER_DATA_DELETE_FAILED", action: "Hapus manual folder pengguna tsb." }); }
  userDirCache.delete(n); TOUCHED.delete(n);
  for (const k of [...LOGBUF.keys()]) if (k.startsWith(n + "|")) LOGBUF.delete(k);
  saveDb(); saveKb();
}
const numArg = (s) => String(s || "").replace(/\D/g, "");
// Perintah yang memeriksa c.isOwner sendiri (tanpa ownerOnly) dan sengaja diam untuk non-owner.
const OWNER_INTERNAL = new Set(["ban", "unban", "cabutkode", "izinkode", "sandbox"]);
// Non-owner memanggil perintah owner: sengaja diam (desain), tetapi dicatat agar tidak tampak seperti bug.
const ownerOnly = (fn) => (c) => { if (c.isOwner) return fn(c); { const st = als.getStore(); if (st) st.ownerDenied = true; } logger.info("WHATSAPP", "Perintah khusus owner diabaikan (pengirim bukan owner)", { code: "OWNER_ONLY_DENIED", perintah: c.cmdName, dari: nomor(c.sender) }); return null; };

// ---- .update (owner): cek -> rencana -> konfirmasi kode -> terapkan; rollback juga dengan konfirmasi. Tidak pernah otomatis. ----
let pendingUpdate = null; // { code, kind, info, pkg, exp }
const dropPending = () => { try { if (pendingUpdate?.pkg) fs.rmSync(pendingUpdate.pkg.tmp, { recursive: true, force: true }); } catch {} pendingUpdate = null; };
const newCode = () => nodeCrypto.randomBytes(3).toString("hex");
Object.assign(CMDS, {
  update: ownerOnly(async (c) => {
    const [sub = "cek", a1, a2] = String(c.args || "").trim().split(/\s+/);
    const src = cfg.update?.source, keep = cfg.update?.backupKeep || 5, app = process.cwd();
    const help = `*Update bot* (khusus owner)\n${PREFIX}update cek — versi terbaru + changelog\n${PREFIX}update rencana — unduh & tampilkan perubahan (belum diterapkan)\n${PREFIX}update ya <kode> — terapkan rencana\n${PREFIX}update backup — buat cadangan\n${PREFIX}update rollback — lalu ${PREFIX}update rollback ya <kode>\n${PREFIX}update restart — restart bot (dengan konfirmasi)`;
    try {
      if (sub === "cek" || sub === "check") {
        const i = await updater.checkUpdate({ source: src, appDir: app });
        return `Versi terpasang: *${i.current}*\nVersi terbaru: *${i.version}* ${i.newer ? "✨ ada update" : "✅ sudah terbaru"}${i.newer ? `\n\n${updater.changelogSince(i.changelog, i.current)}\n\nLihat perubahan file: ${PREFIX}update rencana` : ""}`;
      }
      if (sub === "rencana" || sub === "plan") {
        dropPending();
        const r = await updater.runUpdate({ source: src, appDir: app, dryRun: true, keep });
        if (r.status === "up-to-date") return `Sudah terbaru (${r.current}).`;
        const p = r.plan, code = newCode();
        pendingUpdate = { code, kind: "update", info: r.info, pkg: r.pkg, exp: Date.now() + 10 * 60 * 1000 };
        const list = [...p.added.map((x) => "+ " + x), ...p.modified.map((x) => "~ " + x)].slice(0, 12).join("\n");
        return `*Rencana update ${p.from} → ${p.to}*\nBaru: ${p.added.length} | Berubah: ${p.modified.length} | Sama: ${p.unchanged}\n${list}${p.changeCount > 12 ? "\n…" : ""}\n\nconfig.json, session/, data/, pengguna/ *tidak disentuh*. Backup dibuat otomatis, dan rollback otomatis bila gagal.${p.depsChanged ? "\n⚠️ Dependency berubah: jalankan npm install setelah update." : ""}\n\nTerapkan: *${PREFIX}update ya ${code}* (berlaku 10 menit)`;
      }
      if (sub === "ya" || sub === "apply") {
        if (!pendingUpdate || pendingUpdate.kind !== "update" || Date.now() > pendingUpdate.exp) { dropPending(); return `Tidak ada rencana yang menunggu / sudah kedaluwarsa. Mulai dengan ${PREFIX}update rencana`; }
        if (a1 !== pendingUpdate.code) return "Kode konfirmasi salah.";
        const pend = pendingUpdate; pendingUpdate = null;
        try {
          const r = await updater.runUpdate({ source: src, appDir: app, dryRun: false, keep, prepared: { info: pend.info, pkg: pend.pkg } });
          if (r.status === "failed-rolled-back") return `❌ Update gagal (${r.code}): ${r.error}\nRollback otomatis sudah dilakukan; versi lama dipulihkan.`;
          return `✅ Update ${r.plan.from} → ${r.plan.to} diterapkan (${r.plan.changeCount} berkas). Backup: ${path.basename(r.backup.code)}\n${r.needsInstall ? "⚠️ Jalankan npm install (dependency berubah).\n" : ""}Agar berlaku, restart: *${PREFIX}update restart* atau sudo systemctl restart wa-ai-bot`;
        } finally { try { fs.rmSync(pend.pkg.tmp, { recursive: true, force: true }); } catch {} }
      }
      if (sub === "backup") { const b = updater.createBackup(app, "manual", keep); return `Backup dibuat: ${path.basename(b.code)} (+ data: ${path.basename(b.data || "-")}). Tersimpan di folder backups/ (izin 600).`; }
      if (sub === "rollback") {
        if (a1 === "ya") {
          if (!pendingUpdate || pendingUpdate.kind !== "rollback" || Date.now() > pendingUpdate.exp || a2 !== pendingUpdate.code) return "Kode konfirmasi salah / kedaluwarsa. Ulangi " + PREFIX + "update rollback";
          dropPending(); const r = updater.rollback(app); return `↩️ Rollback dari ${r.restoredFrom} selesai (versi ${updater.readVersion(app)}). Restart bot agar berlaku: ${PREFIX}update restart`;
        }
        const list = updater.listBackups(app); if (!list.length) return "Belum ada backup kode untuk rollback.";
        dropPending(); const code = newCode(); pendingUpdate = { code, kind: "rollback", exp: Date.now() + 10 * 60 * 1000 };
        return `Rollback akan memulihkan kode dari: ${list[0]}\n(config/data/session tidak disentuh). Konfirmasi: *${PREFIX}update rollback ya ${code}*`;
      }
      if (sub === "restart") {
        if (a1 !== "ya") return `Bot akan keluar dan dinyalakan ulang oleh systemd/PM2 (Restart=always). Konfirmasi: *${PREFIX}update restart ya*`;
        setTimeout(() => { logger.info("UPDATE", "Restart diminta owner lewat .update restart", { code: "OWNER_RESTART" }); flushNow(); process.exit(0); }, 2500);
        return "♻️ Restart dalam beberapa detik… (butuh supervisor: systemd Restart=always / PM2).";
      }
      return help;
    } catch (e) {
      const cls = logger.fail("COMMAND", e, { fn: "update", message: "Perintah .update gagal", level: ["UPDATE_NOT_CONFIGURED", "UPDATE_BAD_SOURCE"].includes(e.code) ? "warn" : undefined });
      if (e.code === "UPDATE_NOT_CONFIGURED") return `Update belum dikonfigurasi. Isi "update.source" di config.json, mis. "github:pemilik/repo" atau path folder rilis.\n\n${help}`;
      return `❌ ${e.code || "ERROR"}: ${String(e.message).slice(0, 200)}`;
    }
  }),
});
Object.assign(CMDS, {
  aistatus: ownerOnly(async () => {
    const d = await aiBrain.dashboardLive();
    if (d.enabled === false) return "Mesin AI Ollama nonaktif (ai.enabled=false atau baseUrl tidak lokal).";
    const mb = (n) => (n >= 1024 ? (n / 1024).toFixed(1) + " GB" : n + " MB"), ms = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + " dtk" : Math.round(n) + " ms"), sys = d.system, k = d.counters;
    return [`*Status AI*`,
      `WhatsApp: ${d.whatsapp.state} | Ollama: ${d.ollama.up ? "aktif" : "MATI"}`,
      `Model aktif: ${d.active || "— (tidak ada di RAM)"} | inferensi: ${d.inference.state}`,
      `Antrean: ${d.queue.waiting} menunggu / batas ${d.queue.max}`,
      sys ? `RAM: ${sys.ramUsedPct}% (${mb(sys.ramAvailMB)} tersedia) | CPU: ${sys.cpuPct}% | bot: ${mb(sys.rssMB)}` : "Monitor sistem: nonaktif",
      `Respons: rata-rata ${ms(d.perf.avgMs)}, p95 ${ms(d.perf.p95Ms)} (${d.perf.n} permintaan)`,
      `Permintaan: ${k.requests} (ok ${k.ok}, gagal ${k.failed}, cadangan ${k.fallthrough}, penuh ${k.busy}, duplikat dicegah ${k.deduped})`,
      `Pergantian model: ${k.switches} (dihemat penjadwal: ${k.switchesAvoided}) | bongkar idle: ${k.idleUnloads}`,
      d.lastUse ? `Terakhir: ${d.lastUse.model} — ${d.lastUse.intent}: ${d.lastUse.reason}` : "Terakhir: -"].join("\n");
  }),
  profil: (c) => profilText(nomor(c.sender)),
  kuota: (c) => {
    const n = c.isOwner && numArg(c.args).length >= 8 ? numArg(c.args) : nomor(c.sender);
    return profilText(n);
  },
  namaku: (c) => {
    const nm = c.args.trim().slice(0, 40).replace(/[^\p{L}\p{N} .'-]/gu, "");
    if (!nm) return c.usage("namaku Budi");
    (db.users[c.sender] ||= {}).name = nm; saveDb();
    return `Salam kenal, ${nm}! 😊 Aku akan memanggilmu begitu.`;
  },
  bahasa: (c) => {
    const l = c.args.trim().toLowerCase();
    if (!LANGNAME[l]) return `Pilih bahasa jawaban: ${Object.entries(LANGNAME).map(([k, v]) => `${k} (${v})`).join(", ")}\nContoh: ${PREFIX}bahasa en`;
    (db.users[c.sender] ||= {}).lang = l; saveDb();
    return `🌐 Bahasa jawaban: ${LANGNAME[l]}`;
  },
  datasaya: (c) => `${profilText(nomor(c.sender))}\n\nSemua data ini hanya milikmu dan tidak terlihat kontak lain (kecuali owner bot).\nHapus semuanya: ${PREFIX}hapusdatasaya ya`,
  hapusdatasaya: (c) => {
    if (c.args.trim().toLowerCase() !== "ya") return `⚠️ Ini menghapus SEMUA data pribadimu (fakta, catatan, pengingat, file, dokumen & tanya-jawab pribadi, ringkasan chat, folder kerja).\nKetik: ${PREFIX}hapusdatasaya ya`;
    wipeUser(nomor(c.sender));
    return "🧹 Semua data pribadimu sudah dihapus.";
  },
  // ----- khusus owner -----
  vip: ownerOnly((c) => { const n = numArg(c.args); if (n.length < 8) return c.usage("vip 628123456789"); if (!db.vip.includes(n)) db.vip.push(n); saveDb(); return `⭐ ${n} sekarang vip (kuota lebih besar, antrean lebih cepat).`; }),
  unvip: ownerOnly((c) => { const n = numArg(c.args); db.vip = db.vip.filter((x) => x !== n); saveDb(); return `${n} kembali ke tingkat umum.`; }),
  setkuota: ownerOnly((c) => {
    const [num, jenis, val] = c.args.split(/\s+/), n = numArg(num), v = Number(val);
    if (n.length < 8 || !LABEL[jenis] || !Number.isFinite(v) || v < 0) return `Contoh: ${PREFIX}setkuota 628123456789 ai 200\nJenis: ${Object.keys(LABEL).join(", ")}`;
    (db.limitOverride[n] ||= {})[jenis] = v; saveDb();
    return `✅ Batas ${LABEL[jenis]} untuk ${n} = ${v}/hari`;
  }),
  resetkuota: ownerOnly((c) => { const n = numArg(c.args); if (n.length < 8) return c.usage("resetkuota 628123456789"); delete db.usage[n]; delete db.limitOverride[n]; saveDb(); return `🔄 Pemakaian hari ini & batas khusus ${n} direset.`; }),
  cekuser: ownerOnly((c) => { const n = numArg(c.args); return n.length < 8 ? c.usage("cekuser 628123456789") : profilText(n); }),
  daftaruser: ownerOnly(() => {
    const ns = new Set([...Object.keys(db.usage), ...Object.keys(db.users).map(nomor), ...db.vip]);
    const rows = [...ns].filter((n) => n.length >= 8).map((n) => ({ n, u: usageOf(n), t: tierOf(n) })).sort((a, b) => (b.u.total || 0) - (a.u.total || 0)).slice(0, 30);
    return rows.length ? `👥 *Pengguna* (${ns.size})\n` + rows.map((r, i) => `${i + 1}. ${r.n} [${r.t}] hari ini: ${r.u.ai || 0} AI, ${(r.u.tok || 0).toLocaleString("id-ID")} token`).join("\n") : "Belum ada pengguna tercatat.";
  }),
  hapususer: ownerOnly((c) => {
    const [num, ok] = c.args.split(/\s+/), n = numArg(num);
    if (n.length < 8) return c.usage("hapususer 628123456789 ya");
    if (n === OWNER) return "Data owner tidak bisa dihapus lewat perintah ini.";
    if (ok !== "ya") return `⚠️ Menghapus semua data ${n}. Ketik: ${PREFIX}hapususer ${n} ya`;
    wipeUser(n);
    return `🧹 Data ${n} dihapus.`;
  }),
  hapuscache: ownerOnly(() => { const n = Object.keys(CACHE).length; for (const k of Object.keys(CACHE)) { if (CACHE[k].f) fs.rm(path.join(CACHE_DIR, CACHE[k].f), () => {}); delete CACHE[k]; } sumCache = {}; try { writeJsonAtomic(SUMC_FILE, sumCache); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:3450)", { err: e }); } cacheDirty = true; return `🧹 ${n} entri cache dihapus.`; }),
  errorlog: ownerOnly(() => (ERRS.length ? "🪵 *Error terakhir*\n" + ERRS.slice(-15).join("\n") : "Tidak ada error tercatat 🎉")),
  cekdiri: ownerOnly(async () => {
    const chk = async (name, m) => { try { await import(m); return `✅ ${name}`; } catch (e) { return `⚠️ ${name}: tidak terpasang`; } };
    const L = [context ? "✅ Model AI lokal siap" : providers().length ? "ℹ️ Model lokal mati (cloud aktif)" : "⚠️ Tidak ada model AI aktif", FFMPEG ? "✅ ffmpeg" : "⚠️ ffmpeg tidak ada (suara/stiker/edit mati)"];
    for (const [n, m] of [["transformers (suara/gambar/arti)", "@huggingface/transformers"], ["tesseract.js (OCR)", "tesseract.js"], ["unpdf (PDF)", "unpdf"], ["docx", "docx"], ["pdfkit", "pdfkit"], ["exceljs", "exceljs"], ["pptxgenjs", "pptxgenjs"], ["resvg (desain gambar)", "@resvg/resvg-js"], ["fflate (zip)", "fflate"]]) L.push(await chk(n, m));
    L.push(findFonts().length ? "✅ font gambar" : "⚠️ font DejaVu tidak ditemukan (teks pada gambar tidak tampil)");
    let disk = "?"; try { const st = fs.statfsSync("."); disk = Math.round((st.bavail * st.bsize) / 1048576) + " MB bebas"; } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:3457)", { err: e }); }
    const tot = cacheStats.hit + cacheStats.miss;
    return `🩺 *Cek kesehatan bot*\n${L.join("\n")}\n\nRAM bot: ${Math.round(process.memoryUsage().rss / 1048576)} MB • Disk: ${disk}\nAntrean AI: ${pending} • Pengguna: ${new Set([...Object.keys(db.users).map(nomor), ...Object.keys(db.usage)]).size}\nCache: ${Object.keys(CACHE).length} entri, ${tot ? Math.round((cacheStats.hit / tot) * 100) : 0}% terpakai ulang\nUji mandiri saat start: ${SELFTEST.fail.length ? "⚠️ gagal: " + SELFTEST.fail.join(", ") : "✅ " + SELFTEST.ok + " lulus"}\nError terakhir: ${ERRS.length ? ERRS[ERRS.length - 1] : "tidak ada"}`;
  }),
  // ----- pengetahuan: pribadi per kontak, umum hanya dari owner -----
  ajari: (c) => {
    const who = nomor(c.sender), personal = !c.isOwner || /^pribadi\s*:/i.test(c.args);
    const [q, ...r] = c.args.replace(/^pribadi\s*:\s*/i, "").split("|"), a = r.join("|").trim();
    if (!q.trim() || !a) return c.usage("ajari siapa pembuatmu? | Aku dibuat oleh ...") + (c.isOwner ? '\n(owner: awali dengan "pribadi:" agar hanya berlaku untukmu)' : "\n(jawaban ini hanya berlaku untukmu)");
    kb.qa = kb.qa.filter((p) => !(p.q.toLowerCase() === q.trim().toLowerCase() && (p.owner || null) === (personal ? who : null)));
    kb.qa.push({ q: q.trim().slice(0, 200), a: a.slice(0, 1500), owner: personal ? who : undefined });
    const mine = kb.qa.filter((p) => p.owner === who);
    if (mine.length > 100) kb.qa.splice(kb.qa.indexOf(mine[0]), 1);
    if (kb.qa.length > 1500) kb.qa.shift();
    saveKb();
    return `📚 Siap, aku sudah belajar! ${personal ? "(khusus untukmu)" : "(berlaku untuk semua orang)"}`;
  },
  simpan: async (c) => {
    const who = nomor(c.sender), personal = !c.isOwner || /^pribadi\s*:/i.test(c.args);
    let title = c.args.replace(/^pribadi\s*:\s*/i, "").trim(), text = "";
    if (title.includes("|")) { const [t, ...r] = title.split("|"); title = t.trim(); text = r.join("|").trim(); }
    else if (c.quoted) text = c.quoted;
    else {
      const f = findMedia(c, ["documentMessage"]);
      if (f) {
        const buf = await dl(c, f.msg);
        text = (buf && (await docToText(buf, f.info).catch(() => ""))) || "";
        title = title || f.info.fileName || "dokumen";
      }
    }
    if (!text.trim()) return `Cara pakai:\n${PREFIX}simpan <judul> | <teks>\natau balas pesan/dokumen (PDF, DOCX, TXT, dll) dengan ${PREFIX}simpan <judul>\n${c.isOwner ? 'Owner: awali "pribadi:" agar hanya untukmu.' : "Disimpan khusus untukmu."}`;
    if (personal && kb.docs.filter((d) => d.owner === who && !d.hash).length >= 15) return "Batas dokumen pribadi tercapai (15). Hapus dulu lewat .hapuspengetahuan.";
    const doc = kbAdd((title || "catatan").slice(0, 60), text, personal ? who : null);
    return `📚 Tersimpan ${personal ? "(khusus untukmu)" : "(untuk semua orang)"}: "${doc.title}" (${doc.chunks.length} bagian). Sekarang aku bisa menjawab dari isinya.`;
  },
  pengetahuan: (c) => {
    const who = nomor(c.sender), docs = kb.docs.filter((d) => !d.owner || d.owner === who), qa = kb.qa.filter((p) => !p.owner || p.owner === who);
    return qa.length || docs.length
      ? `📚 *Pengetahuanku*\n${qa.length} tanya-jawab (${qa.filter((p) => p.owner).length} pribadi)\n${docs.length} dokumen:\n` + docs.map((d, i) => `${i + 1}. ${d.owner ? "🔒 " : ""}${d.title} (${d.chunks.length} bagian${d.vecs ? ", terindeks arti" : ""})`).join("\n") + `\n\n🔒 = hanya milikmu. Hapus: ${PREFIX}hapuspengetahuan <no|qa|semua>`
      : `Belum ada. Ajari aku dengan ${PREFIX}ajari atau ${PREFIX}simpan, atau kirim dokumen untuk kubaca.`;
  },
  hapuspengetahuan: (c) => {
    const who = nomor(c.sender), docs = kb.docs.filter((d) => !d.owner || d.owner === who);
    if (c.args === "semua") { if (c.isOwner) { kb.docs = []; kb.qa = []; } else { kb.docs = kb.docs.filter((d) => d.owner !== who); kb.qa = kb.qa.filter((p) => p.owner !== who); } saveKb(); return "📚 Dihapus."; }
    if (c.args === "qa") { kb.qa = c.isOwner ? [] : kb.qa.filter((p) => p.owner !== who); saveKb(); return "📚 Tanya-jawab dihapus."; }
    const d = docs[parseInt(c.args) - 1];
    if (!d) return `Contoh: ${PREFIX}hapuspengetahuan 2  |  qa  |  semua`;
    if (!d.owner && !c.isOwner) return "Hanya owner yang boleh menghapus pengetahuan umum 🙏";
    kb.docs.splice(kb.docs.indexOf(d), 1); saveKb();
    return "📚 Dokumen dihapus.";
  },
});

// ---- Cadangan otomatis & uji mandiri saat start ----
function backupNow() {
  try {
    const dir = path.resolve("data/backup", dayKey());
    fs.mkdirSync(dir, { recursive: true });
    for (const f of ["db.json", "kb.json", "sumcache.json"]) { const p = path.resolve("data", f); if (fs.existsSync(p)) fs.copyFileSync(p, path.join(dir, f)); }
    const all = fs.readdirSync(path.resolve("data/backup")).sort();
    for (const d of all.slice(0, Math.max(0, all.length - 7))) fs.rmSync(path.resolve("data/backup", d), { recursive: true, force: true });
  } catch (e) { console.error("cadangan:", e.message); }
}
setTimeout(backupNow, 60000).unref();
setInterval(backupNow, 6 * 3600 * 1000).unref();
const SELFTEST = { ok: 0, fail: [] };
for (const [name, fn] of Object.entries({
  terbilang: () => terbilang(2025) === "dua ribu dua puluh lima" && terbilang(11) === "sebelas" && terbilang(100) === "seratus",
  parseMd: () => { const b = parseMd("# A\n- x\n1. y\n| a | b |\n|---|---|\n| 1 | 2 |"); return b[0].t === "h1" && b[1].t === "li" && b[2].t === "ol" && b[3].t === "table" && b[3].rows.length === 2; },
  parseCsv: () => { const r = parseCsv('a,b\n1,"2,5"'); return r.length === 2 && r[1][1] === "2,5"; },
  parseNum: () => parseNum("1.500") === 1500 && parseNum("2,5") === 2.5 && isNum("1.500.000"),
  hitung: () => hitung("2+3*4") === 14 && hitung("2^3") === 8 && hitung("abc") === null,
  guard: () => !!guardCheck("rm -rf /") && guardCheck('print("halo")') === null,
  parseAct: () => { const a = parseAct("FILE a.py\n```\nprint(1)\n```\nRUN\n```bash\npython3 a.py\n```"); return a.files.length === 1 && a.run?.code === "python3 a.py"; },
  parseRun: () => { const j = parseRun("```python\nprint(2)\n```", ""); return j.lang === "python" && j.code === "print(2)"; },
  wrapText: () => wrapText("satu dua tiga empat lima enam", 40, 300).length >= 2,
  bm25: () => bm25(["kucing makan ikan", "mobil melaju cepat"], (x) => x, "kucing ikan", 1)[0]?.x === "kucing makan ikan",
  outline: () => outline("def foo():\n  pass\nclass Bar:\n  pass", "py").includes("1: foo"),
  fmtKode: () => fmt("# komentar\n```\n# tetap\n```").includes("# tetap"),
})) { try { if (fn()) SELFTEST.ok++; else SELFTEST.fail.push(name); } catch (e) { SELFTEST.fail.push(name + "(" + e.message + ")"); } }
console.log(SELFTEST.fail.length ? `Uji mandiri: GAGAL ${SELFTEST.fail.join(", ")}` : `Uji mandiri: ${SELFTEST.ok} lulus`);

// ---------- KONTROL OWNER: senyap otomatis (arsip/bisu/blokir), flood, jam istirahat, siaran, statistik ----------
const als = new AsyncLocalStorage();
db.chatState ||= {};
db.blocked ||= [];
db.groupOff ||= [];
db.optout ||= [];
db.seen ||= {};
db.settings = { quiet: null, away: null, maintenance: false, welcome: "", ...(db.settings || {}) };
db.stat.cmds ||= {};
const lastMsgs = new Map();
const noticeMap = new Map();
const LONG_CMDS = new Set(["coding", "jalankanfile", "ubahfile", "cekfile", "jalankan", "shell"]);

const isMuted = (m) => m === -1 || (!!m && (m < 1e12 ? m * 1000 : m) > Date.now());
// Chat yang diarsipkan / dibisukan / diblokir owner, atau dilarang lewat .ban => bot TIDAK membalas apa pun
function silencedBy(jid) {
  if (!jid) return null;
  const n = nomor(jid), grup = jid.endsWith("@g.us");
  if (!grup && OWNER && n === OWNER) return null;
  if (db.banned.includes(n)) return "dilarang owner";
  if (!grup && cfg.silentOnBlock !== false && db.blocked.includes(n)) return "diblokir";
  const s = db.chatState[jid];
  if (s) {
    if (s.a && cfg.silentOnArchive !== false) return "diarsipkan";
    if (isMuted(s.m) && cfg.silentOnMute !== false) return "dibisukan";
  }
  if (grup && db.groupOff.includes(jid)) return "dimatikan di grup ini";
  return null;
}
function applyChat(ch) {
  if (!ch?.id) return;
  const s = (db.chatState[ch.id] ||= {});
  if ("archived" in ch) s.a = !!ch.archived;
  if ("muteEndTime" in ch) { const v = ch.muteEndTime?.toNumber ? ch.muteEndTime.toNumber() : Number(ch.muteEndTime); s.m = v ? v : null; }
  if (!s.a && !isMuted(s.m)) delete db.chatState[ch.id];
  else console.log(`Status chat ${nomor(ch.id)}: ${silencedBy(ch.id) || "aktif"}`);
  saveDb();
}
function wrapSock(sock) {
  const send = sock.sendMessage.bind(sock), pres = sock.sendPresenceUpdate.bind(sock), read = sock.readMessages?.bind(sock);
  const blocked = (jid) => !als.getStore()?.bypass && silencedBy(jid);
  sock.sendMessage = async (jid, content, ...rest) => {
    if (blocked(jid)) { logger.debug("WHATSAPP", "Pesan ditahan: chat sedang disenyapkan (silent)", { ke: jid, code: "CHAT_SILENCED" }); return null; }
    const c2 = redactContent(content);
    const kind = c2 && typeof c2 === "object" ? Object.keys(c2).find((k) => !["mentions", "contextInfo", "caption", "mimetype", "fileName", "ptt"].includes(k)) || "?" : "?";
    const t0 = Date.now();
    let r;
    try { r = await send(jid, c2, ...rest); }
    catch (e) { logger.fail("WHATSAPP", e, { fn: "sendMessage", message: "Pesan GAGAL dikirim", code: "WA_SEND_FAILED", jenis: kind, ke: jid, action: "Cek koneksi WhatsApp (log 'Koneksi terputus') / apakah nomor tujuan valid." }); throw e; }
    if (kind !== "react") { const st = als.getStore(); if (st) st.sent = (st.sent || 0) + 1; logger.info("WHATSAPP", "Pesan terkirim", { jenis: kind, ke: jid, ms: Date.now() - t0 }); }
    try { logOut(jid, c2); } catch (e) { logger.debug("WHATSAPP", "logOut gagal", { err: e }); }
    return r;
  };
  sock.sendPresenceUpdate = async (type, jid) => (blocked(jid) ? undefined : pres(type, jid));
  if (read) sock.readMessages = async (keys) => read((keys || []).filter((k) => !blocked(k.remoteJid)));
}
function bindChatEvents(sock) {
  sock.ev.on("chats.upsert", (cs) => cs.forEach(applyChat));
  sock.ev.on("chats.update", (cs) => cs.forEach(applyChat));
  sock.ev.on("messaging-history.set", ({ chats }) => (chats || []).forEach(applyChat));
  sock.ev.on("blocklist.set", ({ blocklist }) => { db.blocked = (blocklist || []).map(nomor); saveDb(); });
  sock.ev.on("blocklist.update", ({ blocklist, type }) => {
    for (const j of blocklist || []) { const n = nomor(j); db.blocked = type === "add" ? [...new Set([...db.blocked, n])] : db.blocked.filter((x) => x !== n); }
    saveDb();
  });
}
async function syncBlocklist(sock) {
  try { const l = await sock.fetchBlocklist(); if (Array.isArray(l)) { db.blocked = l.map(nomor); saveDb(); } } catch (e) { console.error("blocklist:", e.message); }
}

// ---- Jam istirahat, flood, sambutan ----
function wibMinutes(d = new Date()) {
  const w = wibDate(d);
  return w.getUTCHours() * 60 + w.getUTCMinutes();
}
function inQuiet(range, d = new Date()) {
  const m = String(range).match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
  if (!m) return false;
  const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4], now = wibMinutes(d);
  return a === b ? false : a < b ? now >= a && now < b : now >= a || now < b;
}
const flood = new Map();
function floodCheck(n, now = Date.now()) {
  if (!cfg.floodMax) return false;
  const f = flood.get(n) || { t: [], until: 0, strikes: 0 };
  if (f.until > now) return true;
  f.t = f.t.filter((x) => now - x < cfg.floodWindowSec * 1000);
  f.t.push(now);
  flood.set(n, f);
  if (f.t.length <= cfg.floodMax) return false;
  f.until = now + cfg.floodMuteMin * 60000;
  f.t = [];
  f.strikes++;
  if (f.strikes >= cfg.floodBanStrikes && !db.banned.includes(n)) {
    db.banned.push(n); saveDb();
    sockRef?.sendMessage(OWNER + "@s.whatsapp.net", { text: `🚨 ${n} otomatis dilarang karena spam berulang (${f.strikes}x). Buka: ${PREFIX}unban ${n}` }).catch(logger.swallow("notifikasi owner: auto-ban", "warn"));
    return "ban";
  }
  return "baru";
}
async function entryGates({ jid, n, isOwner, isGroup, reply }) {
  if (isOwner) return false;
  const st = db.settings;
  const once = (k, hrs, txt) => { const kk = n + ":" + k; if ((noticeMap.get(kk) || 0) > Date.now()) return null; noticeMap.set(kk, Date.now() + hrs * 3600e3); return reply(txt); };
  if (st.maintenance) { await once("mt", 3, `🛠️ ${cfg.botName} sedang dalam pemeliharaan. Coba lagi nanti ya 🙏`); return true; }
  if (st.quiet && inQuiet(st.quiet)) { await once("qh", 6, `🌙 ${cfg.botName} sedang istirahat (jam ${st.quiet} WIB). Pesanmu belum diproses, coba lagi nanti ya.`); return true; }
  const f = floodCheck(n);
  if (f === "baru") { await reply(`🚦 Terlalu banyak pesan beruntun. Aku jeda ${cfg.floodMuteMin} menit untukmu ya.`); return true; }
  if (f) return true;
  if (!isGroup && !db.seen[n]) { db.seen[n] = Date.now(); saveDb(); { const st0 = als.getStore(); if (st0) st0.welcomed = true; } await reply((st.welcome || `Halo! Aku *${cfg.botName}* 👋\nKetik *${PREFIX}menu* untuk melihat yang bisa kulakukan, atau langsung kirim pesan.`) + (cfg.privacyNotice !== false ? "\n\nℹ️ Percakapan dengan bot ini disimpan di server pemilik bot sebagai riwayat. Ketik *.privasi* untuk detail atau *.hapusdatasaya ya* untuk menghapus." : "")); }
  if (st.away) await once("away", 12, `👋 Info: pemilik bot sedang ${st.away}. Aku tetap bisa membantu seperlunya.`);
  return false;
}
function countCmd(name) {
  db.stat.cmds[name] = (db.stat.cmds[name] || 0) + 1;
  db.stat.msgs = (db.stat.msgs || 0) + 1;
  const d = (db.stat.days ||= {});
  d[dayKey()] = (d[dayKey()] || 0) + 1;
  const ks = Object.keys(d).sort();
  for (const k of ks.slice(0, Math.max(0, ks.length - 30))) delete d[k];
  saveDb();
}

// ---- Siaran (pelan & hemat risiko) ----
const BC = { text: null, at: 0, running: false, stop: false };
const jidOfNum = (n) => n + "@s.whatsapp.net";
function broadcastTargets() {
  const ns = new Set([...Object.keys(db.users).map(nomor), ...Object.keys(db.usage), ...Object.keys(db.seen)]);
  return [...ns].filter((n) => /^\d{8,15}$/.test(n) && n !== OWNER && !db.optout.includes(n) && !silencedBy(jidOfNum(n)));
}
async function runBroadcast(c) {
  BC.running = true; BC.stop = false;
  const text = BC.text, targets = broadcastTargets();
  const sent = await progress(c, `📣 Siaran dimulai ke ${targets.length} kontak...`);
  let ok = 0, fail = 0;
  for (let i = 0; i < targets.length && !BC.stop; i++) {
    try { const r = await c.sock.sendMessage(jidOfNum(targets[i]), { text: `${text}\n\n_Balas ${PREFIX}berhenti untuk berhenti menerima siaran._` }); r ? ok++ : fail++; } catch { fail++; }
    if (i % 5 === 4) await editMsg(c, sent, `📣 Siaran: ${i + 1}/${targets.length} (berhasil ${ok}, gagal ${fail})`);
    await new Promise((r) => setTimeout(r, 5000 + Math.random() * 7000));
  }
  const stopped = BC.stop;
  BC.running = false; BC.text = null;
  await c.sock.sendMessage(c.jid, { text: `${stopped ? "⏹️ Siaran dihentikan" : "✅ Siaran selesai"}: berhasil ${ok}, gagal/dilewati ${fail}.` }).catch(logger.swallow("index.js:3681"));
}

const targetJid = (c) => {
  const a = c.args.trim().split(/\s+/)[0] || "";
  if (a.endsWith("@g.us") || a.endsWith("@s.whatsapp.net")) return a;
  const n = String(a).replace(/\D/g, "");
  if (n.length >= 8) return jidOfNum(n);
  return c.isGroup ? c.jid : null;
};
Object.assign(ALIAS, { senyap: "ban", bukasenyap: "unban" });
Object.assign(CMDS, {
  menu: (c) => (c.isOwner ? HELP + "\n\n" + OWNER_HELP : HELP),
  menuowner: ownerOnly(() => OWNER_HELP),
  berhenti: (c) => { const n = nomor(c.sender); if (!db.optout.includes(n)) db.optout.push(n); saveDb(); return `🔕 Oke, kamu tidak akan menerima siaran lagi. Aku tetap membalas saat kamu menghubungiku. Berlangganan lagi: ${PREFIX}langganan`; },
  langganan: (c) => { const n = nomor(c.sender); db.optout = db.optout.filter((x) => x !== n); saveDb(); return "🔔 Kamu akan menerima siaran lagi."; },
  blokir: ownerOnly(async (c) => {
    const j = targetJid(c);
    if (!j || j.endsWith("@g.us")) return c.usage("blokir 628123456789");
    if (nomor(j) === OWNER) return "Tidak bisa memblokir owner.";
    await c.sock.updateBlockStatus(j, "block");
    db.blocked = [...new Set([...db.blocked, nomor(j)])]; saveDb();
    return `⛔ ${nomor(j)} diblokir di WhatsApp. Bot tidak membalas apa pun padanya.`;
  }),
  bukablokir: ownerOnly(async (c) => {
    const j = targetJid(c);
    if (!j || j.endsWith("@g.us")) return c.usage("bukablokir 628123456789");
    await c.sock.updateBlockStatus(j, "unblock");
    db.blocked = db.blocked.filter((x) => x !== nomor(j)); saveDb();
    return `✅ ${nomor(j)} dibuka blokirnya.`;
  }),
  arsip: ownerOnly(async (c) => {
    const j = targetJid(c);
    if (!j) return c.usage("arsip 628123456789");
    const lm = lastMsgs.get(j);
    if (!lm) return "Belum ada pesan terakhir dari chat itu di memori bot. Minta dia mengirim satu pesan dulu, atau arsipkan manual di aplikasi WhatsApp (bot ikut mendeteksinya).";
    await c.sock.chatModify({ archive: true, lastMessages: [lm] }, j);
    applyChat({ id: j, archived: true });
    return `🗄️ ${nomor(j)} diarsipkan. Bot tidak akan membalasnya sampai dibuka lagi.`;
  }),
  bukaarsip: ownerOnly(async (c) => {
    const j = targetJid(c);
    if (!j) return c.usage("bukaarsip 628123456789");
    const lm = lastMsgs.get(j);
    if (lm) await c.sock.chatModify({ archive: false, lastMessages: [lm] }, j).catch(logger.swallow("index.js:3725"));
    applyChat({ id: j, archived: false });
    return `📂 ${nomor(j)} dikeluarkan dari arsip.`;
  }),
  bisukan: ownerOnly(async (c) => {
    const j = targetJid(c);
    if (!j) return c.usage("bisukan 628123456789 8   (jam, default 8)");
    const h = parseFloat(c.args.trim().split(/\s+/)[1]) || 8;
    await c.sock.chatModify({ mute: h * 3600000 }, j);
    applyChat({ id: j, muteEndTime: Date.now() + h * 3600000 });
    return `🔕 ${nomor(j)} dibisukan ${h} jam. Bot tidak membalasnya selama itu.`;
  }),
  bukabisu: ownerOnly(async (c) => {
    const j = targetJid(c);
    if (!j) return c.usage("bukabisu 628123456789");
    await c.sock.chatModify({ mute: null }, j).catch(logger.swallow("index.js:3740"));
    applyChat({ id: j, muteEndTime: null });
    return `🔔 Bisu ${nomor(j)} dibuka.`;
  }),
  statuschat: ownerOnly(() => {
    const L = (arr) => (arr.length ? arr.slice(0, 15).join(", ") + (arr.length > 15 ? `, … (+${arr.length - 15})` : "") : "-");
    const arch = [], mute = [];
    for (const [j, s] of Object.entries(db.chatState)) { const nm = j.endsWith("@g.us") ? "grup:" + j.split("@")[0].slice(-6) : nomor(j); if (s.a) arch.push(nm); if (isMuted(s.m)) mute.push(nm); }
    return `📴 *Tidak dibalas sama sekali*\nDiarsipkan (${arch.length}): ${L(arch)}\nDibisukan (${mute.length}): ${L(mute)}\nDiblokir (${db.blocked.length}): ${L(db.blocked)}\nDilarang .ban (${db.banned.length}): ${L(db.banned)}\nGrup dimatikan (${db.groupOff.length}): ${L(db.groupOff.map((g) => g.split("@")[0].slice(-6)))}\n\nPengaturan: arsip ${cfg.silentOnArchive !== false ? "✅" : "❌"} • bisu ${cfg.silentOnMute !== false ? "✅" : "❌"} • blokir ${cfg.silentOnBlock !== false ? "✅" : "❌"} (ubah di config.json)\nCatatan: status arsip/bisu terdeteksi dari sinkronisasi WhatsApp saat bot menyala dan setiap kamu mengubahnya.`;
  }),
  botgrup: ownerOnly((c) => {
    if (!c.isGroup) return "Perintah ini dipakai di dalam grup.";
    if (/^(off|mati)/i.test(c.args)) { if (!db.groupOff.includes(c.jid)) db.groupOff.push(c.jid); saveDb(); return "🔕 Bot dimatikan di grup ini (hanya owner yang masih bisa memakainya). Nyalakan: .botgrup on"; }
    if (/^(on|nyala)/i.test(c.args)) { db.groupOff = db.groupOff.filter((g) => g !== c.jid); saveDb(); return "🔔 Bot dinyalakan di grup ini."; }
    return `Status bot di grup ini: ${db.groupOff.includes(c.jid) ? "🔕 mati" : "🔔 nyala"}\n${PREFIX}botgrup on / off`;
  }),
  istirahat: ownerOnly((c) => {
    const a = c.args.trim();
    if (/^(off|mati|hapus)$/i.test(a)) { db.settings.quiet = null; saveDb(); return "☀️ Jam istirahat dimatikan."; }
    if (!/^\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}$/.test(a)) return `Contoh: ${PREFIX}istirahat 23:00-05:00 (WIB)  |  ${PREFIX}istirahat off\nSaat ini: ${db.settings.quiet || "tidak diatur"}`;
    db.settings.quiet = a.replace(/\s+/g, ""); saveDb();
    return `🌙 Di jam ${db.settings.quiet} WIB bot tidak memproses pesan orang lain (owner tetap dilayani).`;
  }),
  pemeliharaan: ownerOnly((c) => { db.settings.maintenance = /^(on|nyala)/i.test(c.args); saveDb(); return db.settings.maintenance ? "🛠️ Mode pemeliharaan NYALA: orang lain hanya menerima pemberitahuan." : "✅ Mode pemeliharaan mati."; }),
  pergi: ownerOnly((c) => { db.settings.away = c.args.trim().slice(0, 150) || "tidak di tempat"; saveDb(); return `👋 Pesan ketidakhadiran aktif: "pemilik bot sedang ${db.settings.away}"`; }),
  kembali: ownerOnly(() => { db.settings.away = null; saveDb(); return "👋 Selamat datang kembali! Pesan ketidakhadiran dimatikan."; }),
  sambutan: ownerOnly((c) => {
    if (/^(reset|hapus)$/i.test(c.args.trim())) { db.settings.welcome = ""; saveDb(); return "Sambutan dikembalikan ke bawaan."; }
    if (!c.args.trim()) return `Sambutan sekarang:\n${db.settings.welcome || "(bawaan)"}\n\nUbah: ${PREFIX}sambutan Halo! Selamat datang di ...`;
    db.settings.welcome = c.args.trim().slice(0, 600); saveDb();
    return "✅ Sambutan untuk kontak baru diperbarui.";
  }),
  siaran: ownerOnly(async (c) => {
    const a = c.args.trim();
    if (/^stop$/i.test(a)) { BC.stop = true; BC.text = null; return "⏹️ Siaran dihentikan/dibatalkan."; }
    if (/^kirim$/i.test(a)) {
      if (BC.running) return "Siaran sedang berjalan.";
      if (!BC.text || Date.now() - BC.at > 300000) return `Tidak ada siaran yang menunggu. Tulis dulu: ${PREFIX}siaran <teks>`;
      runBroadcast(c).catch((e) => console.error("siaran:", e.message));
      return null;
    }
    if (!a) return c.usage("siaran Besok bot istirahat jam 22.00, terima kasih ya!");
    BC.text = a.slice(0, 1000); BC.at = Date.now();
    return `📣 *Pratinjau siaran*\n${BC.text}\n\nPenerima: ${broadcastTargets().length} kontak (yang pernah memakai bot; tanpa yang diarsip/bisu/blokir/berhenti).\nKetik ${PREFIX}siaran kirim (dalam 5 menit) untuk mengirim, atau ${PREFIX}siaran stop untuk membatalkan.\n⚠️ Dikirim pelan, jeda acak 5–12 detik. Siaran massal bisa memicu pembatasan akun WhatsApp; pakai seperlunya.`;
  }),
  statistik: ownerOnly(() => {
    const top = Object.entries(db.stat.cmds).sort((a, b) => b[1] - a[1]).slice(0, 8), today = dayKey();
    const active = Object.values(db.usage).filter((u) => u.day === today), tot = cacheStats.hit + cacheStats.miss;
    const days = Object.entries(db.stat.days || {}).slice(-7);
    return `📊 *Statistik bot*\nTotal perintah: ${(db.stat.msgs || 0).toLocaleString("id-ID")} • Hari ini: ${db.stat.days?.[today] || 0}\nKontak aktif hari ini: ${active.length} • Token hari ini: ${active.reduce((a, u) => a + (u.tok || 0), 0).toLocaleString("id-ID")}\nTotal permintaan AI: ${(db.stat.ai || 0).toLocaleString("id-ID")}\nCache terpakai ulang: ${tot ? Math.round((cacheStats.hit / tot) * 100) : 0}%\n\n*Perintah terpopuler*\n${top.map(([k, v], i) => `${i + 1}. .${k} — ${v}`).join("\n") || "-"}\n\n*7 hari terakhir*\n${days.map(([d, v]) => `${d.slice(5)}: ${v}`).join(" • ") || "-"}`;
  }),
});
const OWNER_HELP =
  `*👑 Kontrol owner*\n` +
  `*Tidak dibalas sama sekali:* chat yang kamu arsipkan, bisukan, atau blokir (di WhatsApp) otomatis disenyapkan.\n` +
  `${PREFIX}statuschat, ${PREFIX}arsip / ${PREFIX}bukaarsip, ${PREFIX}bisukan / ${PREFIX}bukabisu, ${PREFIX}blokir / ${PREFIX}bukablokir, ${PREFIX}senyap / ${PREFIX}bukasenyap, ${PREFIX}botgrup\n\n` +
  `*Pengaturan:* ${PREFIX}istirahat, ${PREFIX}pemeliharaan, ${PREFIX}pergi / ${PREFIX}kembali, ${PREFIX}sambutan, ${PREFIX}siaran, ${PREFIX}aistatus, ${PREFIX}update\n` +
  `*Pengguna & kuota:* ${PREFIX}vip, ${PREFIX}unvip, ${PREFIX}setkuota, ${PREFIX}resetkuota, ${PREFIX}cekuser, ${PREFIX}daftaruser, ${PREFIX}hapususer\n` +
  `*Pantau:* ${PREFIX}statistik, ${PREFIX}cekdiri, ${PREFIX}errorlog, ${PREFIX}hapuscache, ${PREFIX}sandbox, ${PREFIX}izinkode\n` +
  `*Arsip pengguna:* ${PREFIX}riwayat, ${PREFIX}aktivitas, ${PREFIX}folder, ${PREFIX}ekspor, ${PREFIX}caririwayat <kata>\n` +
  `*Aksi WhatsApp tanpa command:* ketik biasa, mis. "ganti nama profil jadi ...", "pasang status: ...", "gabung ke grup <tautan>", "ganti deskripsi grup ..." — lihat ${PREFIX}aksiwa`;

// ---------- SISTEM, GITHUB, GAYA OTOMATIS, ARSIP PENGGUNA ----------
const START_AT = Date.now();
const readFirst = (...files) => { for (const f of files) { try { return fs.readFileSync(f, "utf8").trim(); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:3804)", { err: e }); } } return ""; };

// ---- Rahasia: tidak pernah tampil di chat, log, atau output ----
const GH_TOKEN = String(process.env.GITHUB_TOKEN || cfg.githubToken || "").trim();
const SECRETS = [...new Set([GH_TOKEN, cfg.geminiKey, cfg.groqKey, cfg.openrouterKey, process.env.GEMINI_API_KEY, process.env.GROQ_API_KEY, process.env.OPENROUTER_API_KEY].map((s) => String(s || "").trim()).filter((s) => s.length >= 8))];
const TOKEN_RE = /(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gh[ousr]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|gsk_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;
function redact(s) {
  let t = String(s ?? "");
  for (const k of SECRETS) t = t.split(k).join("[disembunyikan]");
  return t.replace(new RegExp(TOKEN_RE.source, "g"), "[disembunyikan]");
}
function redactContent(content) {
  if (!content || typeof content !== "object") return content;
  const c = { ...content };
  if (typeof c.text === "string") c.text = redact(c.text);
  if (typeof c.caption === "string") c.caption = redact(c.caption);
  return c;
}

// ---- Bot mengenali sistemnya sendiri ----
function cgroupLimits() {
  let mem = null, cpu = null;
  const m = Number(readFirst("/sys/fs/cgroup/memory.max") || readFirst("/sys/fs/cgroup/memory/memory.limit_in_bytes"));
  if (Number.isFinite(m) && m > 0 && m < 1e15) mem = Math.round(m / 1048576);
  const cm = readFirst("/sys/fs/cgroup/cpu.max");
  if (cm) { const [q, p] = cm.split(" "); if (q !== "max" && Number(p) > 0) cpu = Math.round((Number(q) / Number(p)) * 100) / 100; }
  return { mem, cpu };
}
function sysFacts() {
  const cg = cgroupLimits();
  let disk = null;
  try { const st = fs.statfsSync("."); disk = Math.round((st.bavail * st.bsize) / 1048576); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:3835)", { err: e }); }
  return { os: `${os.type()} ${os.release()}`, arch: os.arch(), cores: os.cpus().length || HOST.cores, cpuLimit: cg.cpu, memLimitMB: cg.mem || Math.round(os.totalmem() / 1048576), memUsedMB: Math.round(process.memoryUsage().rss / 1048576), node: process.version, uptimeMin: Math.round((Date.now() - START_AT) / 60000), diskFreeMB: disk };
}
const envLine = () => { const f = sysFacts(); return `${f.os} ${f.arch}, ${f.cpuLimit || f.cores} core CPU, RAM ${f.memLimitMB} MB, Node ${f.node}`; };
const CAPS = {};
(async () => {
  for (const [k, m] of [["transformers", "@huggingface/transformers"], ["tesseract", "tesseract.js"], ["unpdf", "unpdf"], ["docx", "docx"], ["pdfkit", "pdfkit"], ["exceljs", "exceljs"], ["pptxgenjs", "pptxgenjs"], ["resvg", "@resvg/resvg-js"], ["fflate", "fflate"]]) {
    try { await import(m); CAPS[k] = true; } catch { CAPS[k] = false; }
  }
  CAPS.font = findFonts().length > 0;
})();
function capsText() {
  const ok = (b) => (b ? "✅" : "⚪");
  return [
    `✅ Ngobrol & menjawab (${context ? `model lokal ${cfg.model}` : providers().length ? "AI cloud" : "tanpa model"})`,
    "✅ Cari info web (DuckDuckGo, Wikipedia), cuaca, kurs, gempa, jadwal sholat, berita",
    `${ok(CAPS.docx && CAPS.pdfkit && CAPS.exceljs && CAPS.pptxgenjs)} Membuat dokumen PDF/Word/Excel/PowerPoint & merevisinya`,
    `${ok(CAPS.resvg && CAPS.font)} Membuat desain gambar (poster, ucapan, sertifikat, grafik, meme, logo)`,
    `${ok(CAPS.transformers || CAPS.unpdf)} Membaca foto, video, voice note, PDF, dokumen, dan link`,
    `${ok(FFMPEG && CAPS.transformers)} Mendengar & membalas dengan voice note, mengedit foto/video, membuat stiker`,
    `${ok(cfg.sandbox && !!OWNER)} Sandbox coding (khusus owner/pengguna terpercaya)`,
    `${ok(!!GH_TOKEN)} Upload ke GitHub (${GH_TOKEN ? "butuh kode izin" : "belum diaktifkan oleh owner"})`,
    "✅ Mengikuti gaya & bahasa kamu, ingatan, catatan, pengingat",
    "⚪ Belum bisa: foto/lukisan realistis buatan AI, dan menerima telepon",
  ].join("\n");
}
const README_DOCS = (() => {
  const txt = readFirst(path.resolve("README.txt"));
  if (!txt) return [];
  const parts = txt.split(/\n={10,}\n([^\n]+)\n={10,}\n/), docs = [{ title: "Pemasangan", body: parts[0], ownerOnly: true }];
  for (let i = 1; i < parts.length; i += 2) docs.push({ title: parts[i].trim(), body: parts[i + 1] || "", ownerOnly: /SANDBOX|OWNER|TAG FILE|KEAMANAN|UPGRADE|KONTROL|SENYAP|GITHUB/i.test(parts[i]) });
  return docs.map((d) => ({ ...d, chunks: chunkText(d.body) }));
})();
const SELF_RE = [
  /^(?:halo |hai |hei )?(?:kamu|anda|kau|bot(?: ini)?|ai(?: ini)?)\s+(?:itu\s+)?(?:siapa|apa(?:an)?|bisa|dibuat|dibikin|pakai|menggunakan|punya|memiliki|jalan|berjalan)\b/i,
  /\b(?:fitur|kemampuan|spesifikasi|spek|sistem|model|versi|batas|kuota|limit)(?:mu|nya)?\s+(?:kamu|anda|bot(?:\s+ini)?|ai(?:\s+ini)?)\b/i,
  /\b(?:fitur|kemampuan|spesifikasi|spek|sistem|versi|batas|kuota)mu\b/i,
  /\bsiapa\s+(?:yang\s+)?(?:buat|membuat|membikin|pembuat|pengembang|developer|pencipta)\w*\s*(?:mu|kamu|bot|ai|ini)?/i,
  /\b(?:bisa|dapat)\s+(?:apa\s+saja|ngapain\s+aja|apa\s+aja)\b/i,
  /\bapa\s+(?:yang\s+)?bisa\s+(?:kamu|kau|bot|ai\s+ini)\b/i,
  /\b(?:cara\s+pakai|cara\s+menggunakan|gimana\s+cara\s+pakai)\s+(?:kamu|bot|ai\s+ini)\b/i,
  /\b(?:bisa|dapat|mampu)\b[^\n]{0,30}\bgithub\b/i,
];
function selfAnswer(c, q) {
  const t = q.toLowerCase();
  if (/spek|spesifikasi|server|\bram\b|\bcpu\b|sistem|model|versi|jalan di|berjalan/.test(t)) return CMDS.sistem({ ...c, args: c.isOwner && /detail|lengkap/.test(t) ? "detail" : "" });
  if (/batas|kuota|limit|token/.test(t)) return CMDS.kuota({ ...c, args: "" });
  if (/github/.test(t)) return `🐙 Ya, aku bisa mengunggah file ke GitHub. Syaratnya: owner sudah menyiapkan token GitHub di server (tidak pernah terlihat di chat), dan setiap upload butuh *kode izin* sekali pakai dari owner.\nCaranya: kirim/tag filenya lalu tulis "upload ke github", atau ${PREFIX}github upload.\nStatus sekarang: ${GH_TOKEN ? "✅ aktif" : "⚪ belum diaktifkan oleh owner"}.`;
  if (/pembuat|developer|pengembang|pencipta|dibuat|buat(?:mu|kamu)/.test(t)) return `Aku *${cfg.botName}*${cfg.creator ? `, dibuat oleh ${cfg.creator}` : ""}. Aku berjalan di server pemilikku sendiri, bukan di layanan AI luar.`;
  return `Aku *${cfg.botName}*, asisten AI di WhatsApp${cfg.creator ? ` buatan ${cfg.creator}` : ""} yang berjalan di server sendiri.\n\n*Yang bisa kulakukan sekarang*\n${capsText()}\n\nKetik ${PREFIX}menu untuk semua perintah atau ${PREFIX}bantuan <topik> untuk panduan.`;
}

// ---- GitHub: token milik bot sendiri, upload hanya dengan kode izin sekali pakai ----
const GHP = new Map(), GH_BY_USER = new Map(), GH_TRIES = new Map();
setInterval(() => { for (const [k, v] of GHP) if (v.exp < Date.now()) { GHP.delete(k); if (GH_BY_USER.get(v.n) === k) GH_BY_USER.delete(v.n); } }, 60000).unref();
const GH_BLOCK_NAME = /(^|\/)(\.env(\.[^/]*)?|id_rsa|id_ed25519|[^/]*\.(pem|key|p12)|config\.json|creds\.json|db\.json|kb\.json|session[^/]*|\.git)(\/|$)/i;
function ghPathOk(p, isOwner) {
  const parts = String(p).split("/");
  if (!p || p.startsWith("/") || parts.some((x) => x === ".." || x === "." || x === "")) return "path tidak valid";
  if (/[\\:*?"<>|]/.test(p) || p.length > 200) return "path mengandung karakter terlarang atau terlalu panjang";
  if (!isOwner && /^\.github(\/|$)/i.test(p)) return "folder .github hanya boleh untuk owner (mencegah workflow berbahaya)";
  if (GH_BLOCK_NAME.test(p)) return "nama file sensitif ditolak (.env, config, kunci, sesi)";
  return null;
}
function ghSecretScan(files) {
  for (const f of files) {
    if (f.buf.length > 3e6 || f.buf.slice(0, 2000).includes(0)) continue;
    const txt = f.buf.toString("utf8"), m = txt.match(TOKEN_RE);
    if (m) return `${f.path}: terdeteksi rahasia (${m[1].slice(0, 6)}…)`;
    if (SECRETS.some((k) => txt.includes(k))) return `${f.path}: berisi kunci milik bot`;
  }
  return null;
}
async function gh(method, url, body) {
  const r = await fetch("https://api.github.com" + url, { method, headers: { authorization: `Bearer ${GH_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "wa-ai-bot", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) });
  const t = await r.text();
  let j = null;
  try { j = t ? JSON.parse(t) : null; } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:3912)", { err: e }); }
  if (!r.ok) { const e = new Error(`GitHub ${r.status}: ${j?.message || t.slice(0, 120)}`); e.status = r.status; throw e; }
  return j;
}
const encPath = (p) => p.split("/").map(encodeURIComponent).join("/");
function ghParseArgs(args) {
  const flags = {};
  let rest = String(args);
  rest = rest.replace(/\b(repo|path|cabang|branch|pesan)\s*[=:]\s*("[^"]*"|\S+)/gi, (m, k, v) => { flags[k.toLowerCase() === "branch" ? "cabang" : k.toLowerCase()] = v.replace(/^"|"$/g, ""); return " "; });
  const nr = rest.match(/\b(?:repo|repositori)\s+([\w.-]+\/[\w.-]+)/i);
  if (nr && !flags.repo) { flags.repo = nr[1]; rest = rest.replace(nr[0], " "); }
  const nf = rest.match(/\bke\s+folder\s+(\S+)/i);
  if (nf && !flags.path) { flags.path = nf[1]; rest = rest.replace(nf[0], " "); }
  if (/\bekstrak\b/i.test(rest)) { flags.ekstrak = true; rest = rest.replace(/\bekstrak\b/i, " "); }
  rest = rest.replace(/^\s*upload\b/i, "").trim();
  return { flags, rest: rest.replace(/\s+/g, " ").trim() };
}
async function ghCollect(c, a) {
  const prefix = a.flags.path ? a.flags.path.replace(/^\/+|\/+$/g, "") + "/" : "";
  const inline = a.rest.match(/^([\w.\-/]+\.\w{1,8})\s*\|\s*([\s\S]+)$/);
  if (inline) return [{ path: prefix + inline[1], buf: Buffer.from(inline[2] + "\n") }];
  const fk = a.rest.match(/\bfileku\s+(\d+)/i);
  if (fk) {
    const f = (db.files || []).filter((x) => x.owner === c.sender).slice(-10)[+fk[1] - 1];
    if (!f) throw new Error("nomor .fileku tidak ada");
    return [{ path: prefix + f.name, buf: fs.readFileSync(path.join(OUT_DIR, `${f.id}_${f.name}`)) }];
  }
  const m = findMedia(c);
  if (m) {
    const buf = await dl(c, m.msg);
    if (!buf) throw new Error("gagal mengunduh file");
    const ext0 = ((m.info.mimetype || "").split("/")[1] || "bin").split(";")[0];
    const name = (m.info.fileName || `${m.kind.replace("Message", "")}_${Date.now().toString(36)}.${ext0}`).replace(/[^\w.\-]/g, "_");
    if (extOf(name) === "zip" && a.flags.ekstrak) {
      const { unzipSync } = await import("fflate");
      let total = 0;
      const z = unzipSync(new Uint8Array(buf), { filter: (e) => !e.name.endsWith("/") && e.originalSize <= 25e6 && (total += e.originalSize) <= 100e6 });
      return Object.entries(z).filter(([k]) => !/(^|\/)\.\.(\/|$)/.test(k) && !k.startsWith("/")).slice(0, 300).map(([k, v]) => ({ path: prefix + k.split("/").map((s) => s.replace(/[^\w.\- ]/g, "_")).join("/"), buf: Buffer.from(v) }));
    }
    return [{ path: prefix + name, buf }];
  }
  if (sbGate(c) === null) {
    const dir = sbDir(c);
    for (const t of a.rest.split(/\s+/)) {
      if (!t || SKIP.has(t) || t.length > 120) continue;
      let p;
      try { p = safePath(dir, t); } catch { continue; }
      if (!fs.existsSync(p)) continue;
      if (fs.statSync(p).isFile()) return [{ path: prefix + path.basename(t), buf: fs.readFileSync(p) }];
      const out = [], walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (SKIP.has(e.name) || out.length > 300) continue; const f = path.join(d, e.name); if (e.isDirectory()) walk(f, rel + e.name + "/"); else out.push({ path: prefix + rel + e.name, buf: fs.readFileSync(f) }); } };
      walk(p, path.basename(t).replace(/^\.$/, "") ? path.basename(t) + "/" : "");
      return out;
    }
  }
  return [];
}
async function ghUpload(p) {
  const { repo, branch } = p, msg = String(p.message || `Upload via ${cfg.botName}`).slice(0, 200);
  const info = await gh("GET", `/repos/${repo}`);
  if (info.permissions && info.permissions.push === false) throw new Error("token tidak punya izin menulis ke repo itu");
  if (p.files.length === 1) {
    const f = p.files[0];
    let sha;
    try { sha = (await gh("GET", `/repos/${repo}/contents/${encPath(f.path)}?ref=${encodeURIComponent(branch)}`)).sha; } catch (e) { if (e.status !== 404) throw e; }
    const r = await gh("PUT", `/repos/${repo}/contents/${encPath(f.path)}`, { message: msg, content: f.buf.toString("base64"), branch, ...(sha ? { sha } : {}) });
    return { url: r.content?.html_url, commit: r.commit?.html_url, count: 1, updated: !!sha };
  }
  let ref;
  try { ref = await gh("GET", `/repos/${repo}/git/ref/heads/${encPath(branch)}`); } catch (e) { if (e.status === 404 || e.status === 409) throw new Error(`cabang "${branch}" belum ada atau repo masih kosong (buat dulu satu commit/README di GitHub)`); throw e; }
  const base = await gh("GET", `/repos/${repo}/git/commits/${ref.object.sha}`), tree = [];
  for (const f of p.files) { const b = await gh("POST", `/repos/${repo}/git/blobs`, { content: f.buf.toString("base64"), encoding: "base64" }); tree.push({ path: f.path, mode: "100644", type: "blob", sha: b.sha }); }
  const t = await gh("POST", `/repos/${repo}/git/trees`, { base_tree: base.tree.sha, tree });
  const cm = await gh("POST", `/repos/${repo}/git/commits`, { message: msg, tree: t.sha, parents: [ref.object.sha] });
  await gh("PATCH", `/repos/${repo}/git/refs/heads/${encPath(branch)}`, { sha: cm.sha });
  return { commit: `https://github.com/${repo}/commit/${cm.sha}`, url: `https://github.com/${repo}/tree/${branch}`, count: p.files.length };
}
const ghRepoAllowed = (repo, isOwner) => /^[\w.-]+\/[\w.-]+$/.test(repo) && (isOwner || [cfg.githubDefaultRepo, ...(cfg.githubAllowedRepos || [])].filter(Boolean).map((x) => x.toLowerCase()).includes(repo.toLowerCase()));
async function ghRequest(c, args) {
  if (!GH_TOKEN) return "Fitur GitHub belum diaktifkan oleh owner (token GitHub belum dipasang di server).";
  const a = ghParseArgs(args), n = nomor(c.sender);
  const repo = a.flags.repo || cfg.githubDefaultRepo;
  if (!repo) return `Sebutkan repo tujuan, contoh: ${PREFIX}github upload repo=namamu/proyek (kirim/tag filenya dulu).`;
  if (!ghRepoAllowed(repo, c.isOwner)) return `Repo "${repo}" tidak diizinkan. ${c.isOwner ? "Formatnya harus pemilik/nama." : "Hanya repo yang ditentukan owner yang boleh dipakai."}`;
  let files;
  try { files = await ghCollect(c, a); } catch (e) { return "Gagal menyiapkan file: " + e.message; }
  if (!files.length) return `Kirim atau tag file yang mau diunggah dulu, lalu tulis "upload ke github".\nAtau: ${PREFIX}github upload nama.txt | isi file\nOpsi: repo=pemilik/nama path=folder/ cabang=main pesan="catatan commit" ekstrak (untuk zip)`;
  const total = files.reduce((s, f) => s + f.buf.length, 0);
  if (files.length > 200) return "Terlalu banyak file (maks 200 per upload).";
  if (total > (cfg.githubMaxMB || 20) * 1048576) return `Total ukuran melebihi ${cfg.githubMaxMB || 20} MB.`;
  for (const f of files) { const bad = ghPathOk(f.path, c.isOwner); if (bad) return `Ditolak (${f.path}): ${bad}.`; }
  const leak = ghSecretScan(files);
  if (leak) return `⛔ Upload dibatalkan: ${leak}. Hapus rahasia dari file dulu agar tidak bocor ke publik.`;
  const old = GH_BY_USER.get(n);
  if (old) GHP.delete(old);
  let code;
  do { code = String(nodeCrypto.randomInt(100000, 1000000)); } while (GHP.has(code));
  const req = { n, jid: c.jid, name: c.m?.pushName || "", repo, branch: a.flags.cabang || cfg.githubBranch || "main", message: a.flags.pesan, files, exp: Date.now() + 10 * 60000 };
  GHP.set(code, req);
  GH_BY_USER.set(n, code);
  const list = files.slice(0, 8).map((f) => `• ${f.path} (${Math.max(1, Math.round(f.buf.length / 1024))} KB)`).join("\n") + (files.length > 8 ? `\n… +${files.length - 8} file` : "");
  const detail = `Repo: ${repo} • Cabang: ${req.branch}\n${files.length} file, ${(total / 1048576).toFixed(2)} MB\n${list}`;
  logAct(n, req.name, `permintaan upload GitHub → ${repo} (${files.length} file)`);
  if (c.isOwner) return `🔐 *Konfirmasi upload GitHub*\n${detail}\n\nKode izin (sekali pakai, 10 menit): *${code}*\nKetik: ${PREFIX}kodegh ${code}\nBatal: ${PREFIX}github batal`;
  await sockRef?.sendMessage(OWNER + "@s.whatsapp.net", { text: `🔐 *Permintaan upload GitHub*\nDari: ${req.name || "-"} (${n})\n${detail}\n\nKode izin: *${code}* (sekali pakai, 10 menit)\nBerikan kode ini ke yang bersangkutan jika kamu setuju. Tolak: ${PREFIX}github tolak ${code}` }).catch((e) => logger.fail("COMMAND", e, { fn: "githubRequest", message: "Permintaan izin upload GitHub GAGAL dikirim ke owner", code: "OWNER_NOTIFY_FAILED", level: "warn" }));
  return `🔐 Untuk mengunggah ke GitHub aku butuh *kode izin* dari owner.\nPermintaanmu (${files.length} file → ${repo}) sudah kukirim ke owner. Setelah owner memberimu kode 6 digit, kirim:\n${PREFIX}kodegh <kode>\n(Kode berlaku 10 menit dan hanya sekali pakai.)`;
}

// ---- Gaya & bahasa pengguna diikuti otomatis ----
const STYLE_LANG = { en: /\b(the|and|you|is|are|what|how|please|thanks|can|do|my|this|that|with|for|i'm|it's)\b/gi, jv: /\b(ora|opo|piye|sampeyan|kowe|iki|iku|wis|mboten|nggih|panjenengan|monggo|matur nuwun|ndak|sing|nang)\b/gi, su: /\b(teu|naon|kumaha|abdi|anjeun|hatur nuhun|punten|geus|teuing|naha)\b/gi };
const SLANG_RE = /\b(gw|gue|gua|lu|lo|loe|elu|banget|bgt|nih|dong|sih|deh|kok|wkwk\w*|haha\w*|anjir|gaje|santuy|btw|yg|dgn|gk|ga|gak|nggak|udah|udh|aja|doang|kayak|gimana|bro|sis|kak)\b/gi;
const FORMAL_RE = /\b(saya|anda|bapak|ibu|mohon|terima kasih|selamat (?:pagi|siang|sore|malam)|apakah|bagaimana|berikut|silakan|harap|kiranya)\b/gi;
const EMOJI_RE = /\p{Extended_Pictographic}/gu;
function analyzeStyle(t) {
  const words = t.split(/\s+/).filter(Boolean), w = Math.max(words.length, 1), cnt = (re) => (t.match(re) || []).length;
  return { en: Math.min(1, (cnt(STYLE_LANG.en) / w) * 4), jv: Math.min(1, (cnt(STYLE_LANG.jv) / w) * 4), su: Math.min(1, (cnt(STYLE_LANG.su) / w) * 4), slang: Math.min(1, (cnt(SLANG_RE) / w) * 3), formal: Math.min(1, (cnt(FORMAL_RE) / w) * 3), emoji: Math.min(1, cnt(EMOJI_RE) / Math.max(w / 5, 1)), len: words.length, gaul: /\b(gw|gue|gua|lu|lo|loe|elu)\b/i.test(t) ? 1 : 0, saya: /\b(saya|anda)\b/i.test(t) ? 1 : 0, aku: /\b(aku|kamu)\b/i.test(t) ? 1 : 0 };
}
function updateStyle(sender, text) {
  if (!text || text.length < 4 || text.startsWith(PREFIX)) return;
  const u = (db.users[sender] ||= {});
  if (u.autoStyle === false) return;
  const s = analyzeStyle(String(text).slice(0, 400)), st = (u.style ||= { n: 0, en: 0, jv: 0, su: 0, slang: 0, formal: 0, emoji: 0, gaul: 0, saya: 0, aku: 0, len: 0 });
  const a = st.n < 5 ? 1 / (st.n + 1) : 0.25;
  for (const k of ["en", "jv", "su", "slang", "formal", "emoji", "gaul", "saya", "aku", "len"]) st[k] += (s[k] - st[k]) * a;
  st.n++;
  saveDb();
}
function styleBucket(sender) {
  const u = db.users[sender];
  if (!u || u.autoStyle === false || !u.style || u.style.n < 3) return null;
  const s = u.style, lang = s.en > 0.5 ? "en" : s.jv > 0.4 ? "jv" : s.su > 0.4 ? "su" : "id";
  const tone = s.gaul > 0.4 ? "gaul" : s.formal > 0.35 || s.saya > 0.5 ? "formal" : s.slang > 0.2 || s.aku > 0.4 ? "santai" : "netral";
  const emoji = s.emoji > 0.25 ? 1 : 0, short = s.len < 8 ? "s" : "m";
  return lang === "id" && tone === "netral" && !emoji && short === "m" ? null : `${lang}|${tone}|${emoji}|${short}`;
}
const TONE_TXT = { gaul: 'gaul dan akrab (boleh memakai "gue/lu" bila pengguna memakainya)', santai: 'santai dan ramah (pakai "aku/kamu")', formal: 'formal dan sopan (pakai "saya/Anda")', netral: "netral" };
function styleDirective(sender) {
  const b = styleBucket(sender);
  if (!b) return "";
  const [lang, tone, emoji, short] = b.split("|");
  const ln = lang === "en" ? "bahasa Inggris" : lang === "jv" ? "bahasa Jawa (sederhana; bila kurang yakin, campur dengan Indonesia santai)" : lang === "su" ? "bahasa Sunda (sederhana; bila kurang yakin, campur dengan Indonesia santai)" : "bahasa Indonesia";
  return `Ikuti gaya pengguna: balas dalam ${ln}, nada ${TONE_TXT[tone]}${emoji === "1" ? ", boleh pakai emoji secukupnya" : ", jangan banyak emoji"}${short === "s" ? ", jawaban singkat dan to the point" : ""}. Tetap sopan; jangan meniru kata kasar.`;
}
const sysFor = (sender) => {
  const u = db.users[sender] || {};
  const p = PERSONAS[u.persona], f = (u.facts || []).slice(-10), sd = !u.lang && !u.persona ? styleDirective(sender) : "";
  const extra = [u.name ? `Nama pengguna: ${u.name}.` : "", u.lang && u.lang !== "id" ? `Jawab dalam bahasa ${LANGNAME[u.lang] || u.lang} kecuali diminta lain.` : "", p || "", sd].filter(Boolean).join(" ");
  if (!extra && !f.length) return undefined;
  return `${SYSTEM_PROMPT}${extra ? " " + extra : ""}${f.length ? "\nYang kamu ketahui tentang pengguna ini (dari percakapan sebelumnya):\n- " + f.join("\n- ") : ""}`;
};
const plainSys = (sender) => { const u = db.users[sender] || {}, sd = !u.lang && !u.persona ? styleDirective(sender) : ""; return sd ? `${SYSTEM_PROMPT} ${sd}` : SYSTEM_PROMPT; };

// ---- Arsip tiap pengguna: pengguna/<Nama>_<nomor>/ (chat, aktivitas, file, profil) ----
const USERS_DIR = path.resolve("pengguna");
const userDirCache = new Map();
const safeName = (s) => String(s || "").normalize("NFKD").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().replace(/\s+/g, "_").replace(/^[._-]+/, "").slice(0, 30) || "pengguna";
function userDirOf(n, name) {
  const want = `${safeName(name)}_${n}`, namedOk = name && safeName(name) !== "pengguna";
  let d = userDirCache.get(n);
  if (!d || !fs.existsSync(d)) {
    fs.mkdirSync(USERS_DIR, { recursive: true });
    const found = fs.readdirSync(USERS_DIR).find((x) => x.endsWith("_" + n));
    d = path.join(USERS_DIR, found || want);
  }
  if (namedOk && path.basename(d) !== want && fs.existsSync(d)) { const nd = path.join(USERS_DIR, want); if (!fs.existsSync(nd)) { try { fs.renameSync(d, nd); d = nd; } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:4075)", { err: e }); } } }
  for (const sub of ["chat", "aktivitas", "file"]) fs.mkdirSync(path.join(d, sub), { recursive: true });
  userDirCache.set(n, d);
  return d;
}
const wibTime = () => wibDate().toISOString().slice(11, 19);
const LOGBUF = new Map(), TOUCHED = new Map();
db.noLog ||= [];
function logLine(n, name, kind, line) {
  if (!n || n.length < 8 || cfg.logChats === false || db.noLog.includes(n)) return;
  const k = `${n}|${kind}|${dayKey()}`, e = LOGBUF.get(k) || { name, lines: [] };
  e.name = name || e.name;
  e.lines.push(`[${wibTime()}] ${redact(String(line)).slice(0, 4000).replace(/\n/g, "\n    ")}`);
  LOGBUF.set(k, e);
  TOUCHED.set(n, name || TOUCHED.get(n) || "");
}
const logAct = (n, name, text) => logLine(n, name, "aktivitas", text);
function describeIncoming(m, text) {
  const g = m.message || {}, k = MEDIA_KINDS.find((x) => g[x]);
  if (k) { const i = g[k], kb = Math.round((Number(i.fileLength) || 0) / 1024); return `[${{ imageMessage: "gambar", videoMessage: "video", stickerMessage: "stiker", documentMessage: "dokumen " + (i.fileName || ""), audioMessage: i.ptt ? "voice note" : "audio" }[k]}${kb ? " " + kb + " KB" : ""}]${text ? " " + text : ""}`; }
  if (g.locationMessage) return `[lokasi ${g.locationMessage.degreesLatitude},${g.locationMessage.degreesLongitude}]`;
  return text;
}
function describeOut(c) {
  if (!c || typeof c !== "object" || c.react) return null;
  const t = c.text || c.caption || "";
  if (c.image) return `[gambar]${t ? " " + t : ""}`;
  if (c.video) return `[video]${t ? " " + t : ""}`;
  if (c.document) return `[dokumen ${c.fileName || ""}]${t ? " " + t : ""}`;
  if (c.audio) return c.ptt ? "[voice note]" : "[audio]";
  if (c.sticker) return "[stiker]";
  return c.edit ? `[edit] ${t}` : t;
}
function logOut(jid, content) {
  const st = als.getStore()?.user, n = st?.n || (String(jid).endsWith("@s.whatsapp.net") ? nomor(jid) : null), d = describeOut(content);
  if (n && d) logLine(n, st?.name, "chat", `▶ ${d}`);
}
function writeProfile(n, name) {
  const d = userDirOf(n, name), f = path.join(d, "profil.json");
  let old = {};
  try { old = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { if (e.code !== "ENOENT") logger.warn("STORAGE", "Berkas log lama tidak terbaca; dimulai dari kosong", { err: e, file: path.basename(f) }); }
  const key = Object.keys(db.users).find((k) => nomor(k) === n), u = db.users[key] || {};
  fs.writeFileSync(f, JSON.stringify({ nomor: n, nama: name || u.name || old.nama || "", tingkat: tierOf(n), pertama_terlihat: old.pertama_terlihat || new Date().toISOString(), terakhir_terlihat: new Date().toISOString(), bahasa: u.lang || "id", persona: u.persona || null, gaya_terdeteksi: key ? styleBucket(key) : null, gaya_otomatis: u.autoStyle !== false, simpan_riwayat: !db.noLog.includes(n) }, null, 2));
  fs.writeFileSync(path.join(d, "data.json"), JSON.stringify({ fakta: u.facts || [], catatan: key ? db.notes[key] || [] : [], pengingat: db.reminders.filter((r) => nomor(r.who) === n), kuota_hari_ini: db.usage[n] || {}, ringkasan_chat: Object.entries(db.convSum || {}).filter(([k]) => k.includes(n)).map(([k, v]) => ({ chat: k, ringkasan: v })), dokumen_pribadi: kb.docs.filter((x) => x.owner === n).map((x) => x.title), tanya_jawab_pribadi: kb.qa.filter((p) => p.owner === n) }, null, 2));
}
function flushLogs() {
  for (const [k, e] of LOGBUF) {
    const [n, kind, day] = k.split("|");
    try { fs.appendFileSync(path.join(userDirOf(n, e.name), kind, day + ".log"), e.lines.join("\n") + "\n"); } catch (err) { _ce("log:", err.message); }
  }
  LOGBUF.clear();
  for (const [n, name] of TOUCHED) { try { writeProfile(n, name); } catch (err) { _ce("profil:", err.message); } }
  TOUCHED.clear();
}
setInterval(flushLogs, 3000).unref();
process.on("exit", flushLogs);
function cleanupUserLogs() {
  try {
    if (!fs.existsSync(USERS_DIR)) return;
    const limit = (cfg.userLogMaxMB || 50) * 1048576, ret = (cfg.retentionDays || 0) * 864e5;
    for (const u of fs.readdirSync(USERS_DIR)) {
      const files = [];
      for (const sub of ["chat", "aktivitas"]) { const dd = path.join(USERS_DIR, u, sub); if (fs.existsSync(dd)) for (const f of fs.readdirSync(dd)) { const p = path.join(dd, f), st = fs.statSync(p); files.push({ p, t: st.mtimeMs, s: st.size }); } }
      files.sort((a, b) => a.t - b.t);
      let total = files.reduce((a, f) => a + f.s, 0);
      for (const f of files) { if ((ret && Date.now() - f.t > ret) || total > limit) { try { fs.rmSync(f.p); total -= f.s; } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:4140)", { err: e }); } } }
    }
  } catch (e) { console.error("bersihkan log:", e.message); }
}
setTimeout(cleanupUserLogs, 120000).unref();
setInterval(cleanupUserLogs, 12 * 3600e3).unref();
function userFileCopy(owner, name, buf) {
  const n = nomor(owner);
  if (!n || cfg.logChats === false || db.noLog.includes(n)) return;
  fs.writeFileSync(path.join(userDirOf(n), "file", `${Date.now().toString(36)}_${name}`), buf);
}
async function saveIncomingMedia(sock, m, n, name) {
  const k = MEDIA_KINDS.find((x) => m.message[x]);
  if (!k || cfg.saveMedia !== true || db.noLog.includes(n)) return;
  const info = m.message[k];
  if ((Number(info.fileLength) || 0) > 15e6) return;
  const buf = await downloadMediaMessage(m, "buffer", {}, { logger: pino({ level: "silent" }), reuploadRequest: sock.updateMediaMessage });
  const dir = path.join(userDirOf(n, name), "media");
  fs.mkdirSync(dir, { recursive: true });
  if (dirSize(dir) + buf.length > (cfg.userMediaMaxMB || 300) * 1048576) return;
  const ext0 = ((info.mimetype || "").split("/")[1] || "bin").split(";")[0];
  fs.writeFileSync(path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}_${(info.fileName || k.replace("Message", "") + "." + ext0).replace(/[^\w.\-]/g, "_")}`), buf);
}
function readLog(n, kind, day, maxLines = 40) {
  flushLogs();
  const d = userDirOf(n), dd = path.join(d, kind);
  const files = fs.existsSync(dd) ? fs.readdirSync(dd).filter((f) => f.endsWith(".log")).sort() : [];
  const f = day ? files.find((x) => x === day + ".log") : files.at(-1);
  if (!f) return null;
  const lines = fs.readFileSync(path.join(dd, f), "utf8").split("\n").filter(Boolean);
  return { day: f.replace(".log", ""), lines: lines.slice(-maxLines), total: lines.length, days: files.length };
}
async function zipUserDir(n) {
  flushLogs();
  const { zipSync } = await import("fflate");
  const d = userDirOf(n), files = {};
  let total = 0;
  const walk = (p) => { for (const e of fs.readdirSync(p, { withFileTypes: true })) { if (e.name === "workspace" || SKIP.has(e.name)) continue; const f = path.join(p, e.name); if (e.isDirectory()) walk(f); else { const sz = fs.statSync(f).size; if (sz < 25e6 && total + sz < 80e6) { total += sz; files[path.relative(d, f)] = new Uint8Array(fs.readFileSync(f)); } } } };
  walk(d);
  return Buffer.from(zipSync(files, { level: 6 }));
}
const dateArg = (s) => (String(s).match(/\d{4}-\d{2}-\d{2}/) || [null])[0];
const numOf = (s) => String(s || "").replace(/\D/g, "");
const showLog = (c, n, kind, label) => {
  const r = readLog(n, kind, dateArg(c.args));
  if (!r) return `Belum ada ${label} tercatat${dateArg(c.args) ? " pada tanggal itu" : ""}.`;
  let out = r.lines.join("\n");
  if (out.length > 3300) out = "…" + out.slice(-3300);
  return `🗂️ *${label}* (${r.day}, ${r.lines.length} dari ${r.total} baris terakhir; ${r.days} hari tersimpan)\n\`\`\`\n${out}\n\`\`\``;
};

Object.assign(CMDS, {
  sistem: (c) => {
    const f = sysFacts();
    const up = `${f.uptimeMin >= 60 ? Math.floor(f.uptimeMin / 60) + " jam " : ""}${f.uptimeMin % 60} menit`;
    let out = `🤖 *${cfg.botName}*${cfg.creator ? ` — dibuat oleh ${cfg.creator}` : ""}\nAktif ${up} • Mode: ${providers().some((p) => p.name !== "server-lokal") ? "AI cloud + lokal" : "mandiri (AI di server sendiri)"}\n\n*Kemampuan saat ini*\n${capsText()}\n\nKetik ${PREFIX}menu untuk daftar perintah, ${PREFIX}bantuan <topik> untuk panduan, ${PREFIX}privasi untuk info data.`;
    if (c.isOwner && /detail|lengkap/i.test(c.args)) out += `\n\n*Detail sistem (owner)*\nPlatform: ${PLATFORM}\nOS: ${f.os} ${f.arch}\nCPU: ${f.cpuLimit || f.cores} core${f.cpuLimit ? ` (batas panel; terlihat ${f.cores})` : ""}\nRAM: ${f.memUsedMB} / ${f.memLimitMB} MB • Disk bebas: ${f.diskFreeMB ?? "?"} MB\nNode: ${f.node}\nRuntime sandbox: ${Object.keys(RT).join(", ")}\nIsolasi sandbox: ${SB_ISO ? "ya (bubblewrap)" : "tidak"}\nModel: ${context ? cfg.model : "-"} • Konteks ${cfg.contextSize} token\nGitHub: ${GH_TOKEN ? "token terpasang (tidak ditampilkan)" : "belum"}\nPengguna terdata: ${fs.existsSync(USERS_DIR) ? fs.readdirSync(USERS_DIR).length : 0} folder`;
    return out;
  },
  bantuan: (c) => {
    const q = c.args.trim();
    if (!q) return `Contoh: ${PREFIX}bantuan cara membuat poster\n${PREFIX}bantuan kuota harian\n(Aku mencari jawabannya di panduan bawaan.)`;
    const items = README_DOCS.filter((d) => c.isOwner || !d.ownerOnly).flatMap((d) => d.chunks.map((ch) => ({ d, ch })));
    const hits = bm25(items, (x) => x.ch, q, 2).filter((r) => r.s >= 1.2);
    return hits.length ? hits.map((r) => `📖 *${r.x.d.title}*\n${r.x.ch.slice(0, 700)}`).join("\n\n") : `Belum ketemu panduan untuk itu. Coba ${PREFIX}menu atau tanyakan dengan kata lain.`;
  },
  github: async (c) => {
    const sub = c.args.trim().split(/\s+/)[0]?.toLowerCase() || "";
    if (!sub || sub === "status") return `🐙 *GitHub*\nStatus: ${GH_TOKEN ? "✅ aktif" : "⚪ belum diaktifkan owner"}\n${c.isOwner ? `Repo bawaan: ${cfg.githubDefaultRepo || "-"} • Diizinkan: ${(cfg.githubAllowedRepos || []).join(", ") || "-"} • Cabang: ${cfg.githubBranch || "main"}\n` : ""}Cara: kirim/tag file → tulis "upload ke github" → owner memberi kode izin → ${PREFIX}kodegh <kode>.\nToken GitHub hanya ada di server dan tidak pernah ditampilkan.`;
    if (sub === "tolak" || sub === "batal") {
      const code = numOf(c.args);
      const own = GH_BY_USER.get(nomor(c.sender));
      const k = c.isOwner && code ? code : own;
      if (!k || !GHP.has(k)) return "Tidak ada permintaan upload yang menunggu.";
      const p = GHP.get(k);
      if (!c.isOwner && p.n !== nomor(c.sender)) return "Itu bukan permintaanmu.";
      GHP.delete(k); GH_BY_USER.delete(p.n);
      logAct(p.n, p.name, "permintaan upload GitHub dibatalkan");
      return "🚫 Permintaan upload dibatalkan.";
    }
    return ghRequest(c, sub === "upload" ? c.args : "upload " + c.args);
  },
  kodegh: async (c) => {
    const n = nomor(c.sender), code = numOf(c.args), tr = GH_TRIES.get(n) || { c: 0, until: 0 };
    if (tr.until > Date.now()) return "Terlalu banyak kode salah. Coba lagi beberapa menit lagi.";
    const p = GHP.get(code);
    if (!p || p.exp < Date.now() || p.n !== n) {
      tr.c++;
      if (tr.c >= 5) { tr.until = Date.now() + 15 * 60000; tr.c = 0; }
      GH_TRIES.set(n, tr);
      logAct(n, "", "kode GitHub salah/kedaluwarsa");
      return `Kode tidak valid atau sudah kedaluwarsa. Ajukan lagi dengan ${PREFIX}github upload ...`;
    }
    const qe = c.isOwner ? null : quotaCheck(n, "gh");
    if (qe) return qe;
    GHP.delete(code); GH_BY_USER.delete(n); GH_TRIES.delete(n);
    await c.reply("⏳ Mengunggah ke GitHub...");
    try {
      const r = await ghUpload(p);
      quotaUse(n, "gh");
      logAct(n, p.name, `upload GitHub berhasil → ${p.repo} (${p.files.length} file)`);
      return `✅ *Berhasil diunggah ke GitHub*\nRepo: ${p.repo} (${p.branch})\n${r.count} file${r.updated ? " (memperbarui file yang sudah ada)" : ""}\n${r.url ? "File: " + r.url + "\n" : ""}${r.commit ? "Commit: " + r.commit : ""}`;
    } catch (e) {
      logAct(n, p.name, `upload GitHub GAGAL: ${redact(e.message)}`);
      const m = redact(e.message);
      return `⚠️ Upload gagal: ${/401|Bad credentials/.test(m) ? "token GitHub tidak valid/kedaluwarsa (hubungi owner)" : /403/.test(m) ? "token tidak punya izin menulis ke repo itu" : /404/.test(m) ? "repo/cabang tidak ditemukan atau token tidak punya akses" : m}`;
    }
  },
  gaya: (c) => {
    const a = c.args.trim().toLowerCase(), u = (db.users[c.sender] ||= {});
    if (/^(off|mati)$/.test(a)) { u.autoStyle = false; saveDb(); return "🎭 Gaya otomatis dimatikan. Aku akan memakai gaya bawaan."; }
    if (/^(on|nyala)$/.test(a)) { u.autoStyle = true; saveDb(); return "🎭 Gaya otomatis dinyalakan: aku akan menyesuaikan bahasa & nada dengan caramu menulis."; }
    if (a === "reset") { delete u.style; saveDb(); return "🎭 Pembelajaran gaya direset."; }
    const b = styleBucket(c.sender);
    return `🎭 *Gaya otomatis*: ${u.autoStyle === false ? "mati" : "nyala"}\n${b ? "Terdeteksi: " + b.replace(/\|/g, " • ") + `\n${styleDirective(c.sender)}` : "Belum cukup contoh pesan (butuh ±3 pesan) atau gayamu netral."}\n\n${PREFIX}gaya on / off / reset\n(Pengaturan ${PREFIX}bahasa dan ${PREFIX}persona mengalahkan gaya otomatis.)`;
  },
  privasi: () => `🔒 *Privasi*\nPercakapan, perintah, dan file yang kamu kirim/terima disimpan di server pemilik bot, di folder khusus milikmu (nama + nomor), supaya ada riwayat dan layanan bisa personal. Data tidak dikirim ke layanan AI luar (mode mandiri) dan kunci/token tidak pernah ditulis di riwayat.\nOwner bot dapat melihat folder itu.\n\n${PREFIX}riwayatku — lihat riwayat chat terakhirmu\n${PREFIX}eksporku — unduh semua datamu (zip)\n${PREFIX}hapusdatasaya ya — hapus semuanya\n${cfg.logOptOut === false ? "" : `${PREFIX}jangansimpan on — berhenti menyimpan riwayat baru`}`,
  jangansimpan: (c) => {
    if (cfg.logOptOut === false) return "Pengaturan ini dimatikan oleh owner.";
    const n = nomor(c.sender);
    if (/^(on|ya|nyala)/i.test(c.args)) { if (!db.noLog.includes(n)) db.noLog.push(n); saveDb(); return "🛑 Riwayat baru tidak akan disimpan lagi. (Riwayat lama dihapus dengan .hapusdatasaya ya)"; }
    if (/^(off|mati)/i.test(c.args)) { db.noLog = db.noLog.filter((x) => x !== n); saveDb(); return "✅ Riwayat disimpan lagi."; }
    return `Status: ${db.noLog.includes(n) ? "🛑 riwayat tidak disimpan" : "✅ riwayat disimpan"}\n${PREFIX}jangansimpan on / off`;
  },
  riwayatku: (c) => showLog(c, nomor(c.sender), "chat", "Riwayat chat"),
  eksporku: async (c) => {
    const buf = await zipUserDir(nomor(c.sender));
    return sendFile(c, `data_${nomor(c.sender)}.zip`, buf, "📦 Semua data tentangmu yang tersimpan (riwayat, aktivitas, file, profil).");
  },
  // ----- owner: semua terbuka -----
  riwayat: ownerOnly((c) => { const n = numOf(c.args.split(/\s+/)[0]); return n.length < 8 ? c.usage("riwayat 628123456789 [2026-11-30]") : showLog(c, n, "chat", `Riwayat chat ${n}`); }),
  aktivitas: ownerOnly((c) => { const n = numOf(c.args.split(/\s+/)[0]); return n.length < 8 ? c.usage("aktivitas 628123456789 [2026-11-30]") : showLog(c, n, "aktivitas", `Aktivitas ${n}`); }),
  folder: ownerOnly((c) => {
    const n = numOf(c.args);
    if (n.length < 8) return c.usage("folder 628123456789");
    flushLogs();
    const d = userDirOf(n);
    return `📁 *${path.basename(d)}*\n${treeText(d, 40)}\n\nUkuran riwayat: ${(dirSize(d) / 1048576).toFixed(2)} MB\nFolder kerja sandbox: data/sandbox/${n}`;
  }),
  ekspor: ownerOnly(async (c) => { const n = numOf(c.args); return n.length < 8 ? c.usage("ekspor 628123456789") : sendFile(c, `data_${n}.zip`, await zipUserDir(n), `📦 Folder pengguna ${n}`); }),
  caririwayat: ownerOnly((c) => {
    const q = c.args.trim().toLowerCase();
    if (q.length < 3) return c.usage("caririwayat kata kunci");
    flushLogs();
    const out = [];
    for (const u of fs.existsSync(USERS_DIR) ? fs.readdirSync(USERS_DIR) : []) {
      const dd = path.join(USERS_DIR, u, "chat");
      if (!fs.existsSync(dd)) continue;
      for (const f of fs.readdirSync(dd).sort().reverse().slice(0, 30)) for (const l of fs.readFileSync(path.join(dd, f), "utf8").split("\n")) if (l.toLowerCase().includes(q)) { out.push(`${u.split("_").pop()} ${f.replace(".log", "")} ${l.slice(0, 120)}`); if (out.length >= 15) break; }
      if (out.length >= 15) break;
    }
    return out.length ? `🔎 *Hasil "${q}"*\n${out.join("\n")}` : "Tidak ditemukan di riwayat.";
  }),
});
async function selfRoute(c, q) {
  if (c.isOwner) { const oa = await ownerActionRoute(c, q); if (oa !== undefined) return oa; }
  const vr = await voiceRoute(c, q);
  if (vr !== undefined) return vr;
  const call = async (cmd, args) => (await CMDS[cmd]({ ...c, args })) || "✅";
  const asks = /^(gimana|bagaimana|cara|apa|apakah|kenapa|mengapa|bisakah|dapatkah)\b/i.test(q) || /\?\s*$/.test(q);
  if (!asks && (/\b(upload|unggah|push)\b[^\n]{0,80}\bgithub\b|\bke\s+github\b|\bgithub\b[^\n]{0,40}\b(upload|unggah|push)\b/i.test(q))) return call("github", "upload " + q);
  if (SELF_RE.some((re) => re.test(q))) return selfAnswer(c, q);
}

// ---------- AKSI AKUN WHATSAPP lewat bahasa biasa (khusus owner, tanpa command) ----------
const WA_COLORS = { biru: "#1b6ca8", hijau: "#128c7e", merah: "#c0392b", ungu: "#6c3483", oranye: "#e67e22", pink: "#d81b60", hitam: "#111111", abu: "#5d6d7e", kuning: "#d4ac0d", tosca: "#17a589" };
const cl = (s) => String(s ?? "").replace(/^[\s:"'“”‘’\-–—]+|[\s"'“”‘’]+$/g, "").trim();
const PRIV_KEYS = [
  [/last\s*seen|terakhir\s+dilihat/i, "lastSeen", "last seen"],
  [/\bonline\b/i, "online", "status online"],
  [/foto\s+profil|\bpp\b/i, "photo", "foto profil"],
  [/\b(?:bio|info|about|tentang)\b/i, "about", "info/bio"],
  [/centang\s+biru|tanda\s+dibaca|read\s*receipts?/i, "receipts", "tanda dibaca"],
  [/(?:ditambahkan|menambahkan|memasukkan|masukin|mengundang)[^.]*grup|grup[^.]*(?:ditambahkan|diundang)/i, "groupsAdd", "yang boleh menambahkan ke grup"],
];
const PRIV_VALS = [[/\b(?:semua(?:nya)?|siapa\s*saja|siapapun|everyone|publik)\b/i, "all"], [/\b(?:kontak(?:ku)?|contacts?)\b/i, "contacts"], [/\b(?:tidak\s*ada|tak\s*seorang\w*|tidak\s*seorang\w*|nobody)\b/i, "none"]];

function parseWaAction(q, o = {}) {
  const t = String(q).trim().replace(/\s+/g, " ");
  let m, r = null;
  const link = t.match(/chat\.whatsapp\.com\/([A-Za-z0-9]{10,})/i);
  if (link && /\b(?:gabung|join|masuk|ikut|bergabung|ikutan)\b/i.test(t)) r = { type: "join", code: link[1] };
  else if (link && /\b(?:info|cek|lihat|periksa|intip)\b/i.test(t)) r = { type: "joininfo", code: link[1] };
  else if ((m = t.match(/\b(?:ganti|ubah|rubah|set|pasang|update)\s+(deskripsi|desc|description|nama|subjek|judul)\s+(?:grup|group)\s*(.*)$/i)) && (m[2].match(/^(.*?)\s*(?:\bjadi\b|\bmenjadi\b|\bke\b|:)\s*(.+)$/i))) {
    const d = m[2].match(/^(.*?)\s*(?:\bjadi\b|\bmenjadi\b|\bke\b|:)\s*(.+)$/i);
    r = { type: /nama|subjek|judul/i.test(m[1]) ? "group_name" : "group_desc", group: cl(d[1]).replace(/^ini$/i, ""), text: cl(d[2]) };
  }
  else if ((m = t.match(/\b(?:keluar|leave|tinggalkan)\s+(?:dari\s+)?(?:grup|group)\s*(.*)$/i))) r = { type: "leave", group: cl(m[1]).replace(/^ini$/i, "") };
  else if (/\b(?:hapus|delete|tarik|cabut)\s+(?:status|story|sw)\b/i.test(t)) r = { type: "status_rm" };
  else if ((m = t.match(/\b(?:pasang|buat|bikin|upload|unggah|posting|post|update|kirim|taruh|buatkan|bikinkan)\s+(?:sebuah\s+|satu\s+)?(?:status|story|sw)\s*(?:wa|whatsapp)?\s*(.*)$/i))) {
    let text = m[1], color = null;
    const cm = text.match(/\bwarna\s+(\w+)/i);
    if (cm) { color = cm[1].toLowerCase(); text = text.replace(cm[0], " "); }
    text = cl(text.replace(/^\s*[:\-–]?\s*(?:dengan\s+)?(?:teks|tulisan|isi(?:nya)?|yang\s+isinya|bertuliskan|berisi|kata(?:-kata)?)\s*/i, ""));
    if (/^(?:ini|itu|tadi|barusan|foto\s+ini|video\s+ini|gambar\s+ini)$/i.test(text)) text = "";
    r = { type: "status", text, color };
  }
  else if (/\b(?:hapus|buang|copot)\s+(?:foto|gambar|pp)\s*(?:profil|profile|wa|whatsapp)?\b/i.test(t)) r = { type: "photo_rm" };
  else if (/\b(?:ganti|ubah|rubah|pasang|set|update)\s+(?:foto|gambar|pp)\s*(?:profil|profile|wa|whatsapp|akun|bot)?\b/i.test(t)) r = { type: "photo" };
  else if ((m = t.match(/\b(?:ganti|ubah|rubah|set|pasang|update)\s+(?:nama\s+(?:profil|profile|wa|whatsapp|akun|bot|kamu)|namamu|namanya)\s*(?:jadi|menjadi|ke|:|-)?\s*(.+)$/i))) r = { type: "name", text: cl(m[1]) };
  else if ((m = t.match(/\b(?:ganti|ubah|rubah|set|pasang|update)\s+(?:bio|info|about|tentang|deskripsi(?:\s+(?:profil|profile|wa|whatsapp|akun|bot|kamu))?|status\s+(?:bio|info))\s*(?:profil|profile|wa|whatsapp|akun)?\s*(?:jadi|menjadi|ke|:|-)?\s+(?!grup\b|group\b)(.+)$/i))) r = { type: "about", text: cl(m[1]) };
  else if ((m = t.match(/\b(sembunyikan|tampilkan|munculkan|atur|ubah|ganti|setel|set|matikan|nyalakan|aktifkan|nonaktifkan)\s+(.+)$/i)) && PRIV_KEYS.some(([re]) => re.test(m[2]))) {
    const pk = PRIV_KEYS.find(([re]) => re.test(m[2])), verb = m[1].toLowerCase();
    let val = /^(?:sembunyikan|matikan|nonaktifkan)$/.test(verb) ? "none" : /^(?:tampilkan|munculkan|nyalakan|aktifkan)$/.test(verb) ? "all" : null;
    const pv = PRIV_VALS.find(([re]) => re.test(m[2]));
    if (pv && !/^(?:sembunyikan|matikan|nonaktifkan)$/.test(verb)) val = pv[1];
    r = { type: "privacy", key: pk[1], label: pk[2], value: val };
  }
  else if ((m = t.match(/\b(?:buat|bikin|create|buatkan|bikinkan)\s+(?:sebuah\s+)?(?:grup|group)\s+(?:baru\s+)?(?:dengan\s+nama\s+|bernama\s+|nama\s+)?(.+)$/i))) {
    const nums = [...m[1].matchAll(/\b\d{8,15}\b/g)].map((x) => x[0]);
    r = { type: "group_create", name: cl(m[1].replace(/\b(?:dengan\s+anggota|anggotanya|anggota|isi(?:nya)?|member|tambahkan|beserta|bersama)\b.*$/i, "").replace(/\b\d{8,15}\b/g, "")), numbers: nums };
  }
  else if (/\b(?:daftar|list|lihat|tampilkan|sebutkan)\s+(?:semua\s+)?(?:grup|group)\b/i.test(t)) r = { type: "groups" };
  else if ((m = t.match(/\b(?:link|tautan|url)\s+(?:undangan\s+)?(?:grup|group)\s*(.*)$/i))) r = { type: "invite", group: cl(m[1]).replace(/^ini$/i, "") };
  else if ((m = t.match(/\b(?:jadikan|angkat)\s+@?(\d{8,15})\s+(?:jadi\s+|sebagai\s+)?admin\b\s*(?:di\s+grup\s*(.*))?/i))) r = { type: "promote", number: m[1], group: cl(m[2] || "") };
  else if ((m = t.match(/\b(?:turunkan|copot|cabut)\s+(?:admin\s+)?@?(\d{8,15})\b\s*(?:dari\s+admin)?\s*(?:di\s+grup\s*(.*))?/i))) r = { type: "demote", number: m[1], group: cl(m[2] || "") };
  else if ((m = t.match(/\b(?:kick|keluarkan|tendang|hapus)\s+@?(\d{8,15})\b\s*(?:dari\s+grup\s*(.*))?/i))) r = { type: "kick", number: m[1], group: cl(m[2] || "") };
  else if ((m = t.match(/\b(?:tambahkan|add|masukkan|undang)\s+@?(\d{8,15})\b\s*(?:ke\s+grup\s*(.*))?/i))) r = { type: "add", number: m[1], group: cl(m[2] || "") };
  else if ((m = t.match(/\b(?:kirim(?:kan)?|chat|pesan(?:kan)?|bilang(?:in)?|sampaikan)\s+(?:pesan\s+)?(?:ke|kepada)\s+@?(\d{8,15})\s*(?:[:,\-–]|bahwa|yang\s+isinya|isinya)?\s*(.+)$/i))) r = { type: "send", number: m[1], text: cl(m[2]) };
  else if (/\b(?:info|profil|cek)\s+(?:akun|wa|whatsapp|bot)\s*(?:kamu|mu|ini)?\b/i.test(t)) r = { type: "me" };
  if (r) r.raw = t;
  return r;
}
const needConfirm = (a) => ["leave", "status_rm", "photo_rm", "kick"].includes(a.type);
const PRIV_NAME = { all: "semua orang", contacts: "kontak saya", none: "tidak ada" };
function describeWaAction(a) {
  const g = a.group ? ` "${a.group}"` : " ini";
  switch (a.type) {
    case "name": return `mengganti nama profil menjadi "${a.text}"`;
    case "about": return `mengganti info/bio menjadi "${a.text}"`;
    case "photo": return "mengganti foto profil";
    case "photo_rm": return "menghapus foto profil";
    case "join": return "bergabung ke grup lewat tautan itu";
    case "leave": return `keluar dari grup${g}`;
    case "group_desc": return `mengganti deskripsi grup${g} menjadi "${a.text}"`;
    case "group_name": return `mengganti nama grup${g} menjadi "${a.text}"`;
    case "status": return `memasang status WhatsApp${a.text ? ` "${a.text}"` : ""}`;
    case "status_rm": return "menghapus status WhatsApp terakhir";
    case "privacy": return `mengatur privasi ${a.label} ke ${PRIV_NAME[a.value] || "?"}`;
    case "group_create": return `membuat grup "${a.name}"${a.numbers?.length ? ` dengan ${a.numbers.length} anggota` : ""}`;
    case "kick": return `mengeluarkan ${a.number} dari grup${g}`;
    case "promote": return `menjadikan ${a.number} admin grup${g}`;
    case "demote": return `menurunkan ${a.number} dari admin grup${g}`;
    case "add": return `menambahkan ${a.number} ke grup${g}`;
    case "send": return `mengirim pesan ke ${a.number}: "${String(a.text).slice(0, 80)}"`;
    default: return a.type;
  }
}
const WA_PENDING = new Map();
const LLM_HINT = /\b(?:profil|profile|bio|status\s*wa|story|grup|group|whatsapp|foto\s+profil|last\s*seen|centang)\b/i;
const ACTION_VERB = /\b(?:ganti|ubah|rubah|pasang|gabung|join|keluar|buat|bikin|hapus|sembunyikan|tampilkan|tambahkan|kirim|atur|setel|update)\b/i;
async function llmWaAction(c, q) {
  const sys = 'Kamu penerjemah perintah untuk akun WhatsApp. Ubah permintaan pemilik menjadi JSON saja: {"aksi":"name|about|status|group_desc|group_name|leave|groups|invite|send|none","teks":"","grup":"","nomor":""}. name=ganti nama profil, about=ganti info/bio, status=pasang status WhatsApp, group_desc=ganti deskripsi grup, group_name=ganti nama grup, leave=keluar grup, groups=daftar grup, invite=link undangan grup, send=kirim pesan ke nomor. Jika bukan perintah untuk akun WhatsApp, isi "none".';
  try {
    const out = await askAI(c.key, q.slice(0, 400), { stateless: true, raw: true, noWeb: true, system: sys, maxTokens: 140, timeoutSec: 120 });
    const j = JSON.parse(out.match(/\{[\s\S]*\}/)[0]);
    if (!["name", "about", "status", "group_desc", "group_name", "leave", "groups", "invite", "send"].includes(j.aksi)) return null;
    return { type: j.aksi, text: cl(j.teks), group: cl(j.grup).replace(/^ini$/i, ""), number: String(j.nomor || "").replace(/\D/g, ""), color: null, raw: q };
  } catch { return null; }
}
async function waResolveGroup(c, name) {
  const n = String(name || "").trim();
  if (!n && c.isGroup) { const md = await c.sock.groupMetadata(c.jid); return { id: c.jid, subject: md.subject }; }
  if (!n) return 'Sebutkan nama grupnya (mis. "... grup Keluarga ...") atau ketik perintah ini di dalam grup.';
  const all = Object.values(await c.sock.groupFetchAllParticipating());
  const ex = all.filter((g) => g.subject.toLowerCase() === n.toLowerCase());
  const part = ex.length ? ex : all.filter((g) => g.subject.toLowerCase().includes(n.toLowerCase()));
  if (!part.length) return `Grup "${n}" tidak ditemukan. Ketik "daftar grup" untuk melihat semua.`;
  if (part.length > 1) return `Ada ${part.length} grup mirip:\n${part.slice(0, 8).map((g) => "• " + g.subject).join("\n")}\nSebutkan nama yang lebih lengkap.`;
  return { id: part[0].id, subject: part[0].subject };
}
function findDirectMedia(c, kinds) {
  const own = kinds.find((k) => c.m.message[k]);
  if (own) return { msg: c.m, kind: own, info: c.m.message[own] };
  const ci = c.m.message.extendedTextMessage?.contextInfo, q = ci?.quotedMessage, qk = q && kinds.find((k) => q[k]);
  return qk ? { msg: { key: { remoteJid: c.jid, id: ci.stanzaId, participant: ci.participant }, message: q }, kind: qk, info: q[qk] } : null;
}
function waErr(e) {
  const m = redact(String(e?.message || e));
  if (/not-authorized|forbidden|403/i.test(m)) return "⚠️ Ditolak WhatsApp: akun bot tidak punya izin (untuk grup, bot harus jadi admin).";
  if (/item-not-found|not-found|404/i.test(m)) return "⚠️ Tidak ditemukan (grup/kontak/tautan tidak valid atau sudah kedaluwarsa).";
  if (/rate-overlimit|429/i.test(m)) return "⚠️ Terlalu sering, WhatsApp membatasi sementara. Coba beberapa menit lagi.";
  if (/image processing|sharp|jimp/i.test(m)) return "⚠️ Ganti foto butuh pustaka gambar (jimp atau sharp). Jalankan: npm i jimp lalu restart bot.";
  return "⚠️ Gagal: " + m.slice(0, 160);
}
async function waStatusAudience(c) {
  const me = jidOfNum(nomor(c.sock.user?.id));
  return cfg.statusAudience === "owner" ? [me] : [...new Set([me, ...broadcastTargets().map(jidOfNum)])].slice(0, 1000);
}
async function waPostStatus(c, a) {
  const aud = await waStatusAudience(c), opts = { statusJidList: aud };
  let f = findDirectMedia(c, ["imageMessage", "videoMessage"]);
  if (!f && /\b(?:ini|itu|tadi|barusan|foto|gambar|video)\b/i.test(a.raw || "")) f = findMedia(c, ["imageMessage", "videoMessage"]);
  let content;
  if (f) {
    const buf = await dl(c, f.msg);
    if (!buf) return "Gagal mengambil medianya 🙏";
    if (f.kind === "videoMessage" && buf.length > 15e6) return "Video terlalu besar untuk status (maks ±15 MB).";
    content = f.kind === "imageMessage" ? { image: buf, caption: a.text || undefined } : { video: buf, caption: a.text || undefined };
  } else {
    if (!a.text) return 'Tulis isi statusnya, contoh: "pasang status: Selamat pagi semua ☀️". Atau kirim foto/video lalu bilang "pasang status ini".';
    content = { text: a.text };
    opts.backgroundColor = WA_COLORS[a.color] || WA_COLORS.hijau;
    opts.font = 2;
  }
  const res = await c.sock.sendMessage("status@broadcast", content, opts);
  if (res?.key) { db.lastStatus = { key: res.key, at: Date.now() }; saveDb(); }
  return `✅ Status WhatsApp terpasang${f ? ` (dengan ${f.kind === "imageMessage" ? "foto" : "video"})` : ""}, terlihat oleh ${aud.length} kontak.`;
}
const PARTICIPANT_OK = { 200: "berhasil", 403: "ditolak (bot bukan admin / dia tidak mengizinkan)", 408: "dia tidak ada di grup", 409: "sudah ada di grup", 401: "diblokir olehnya" };
async function execWaAction(c, a) {
  const sock = c.sock, me = jidOfNum(nomor(sock.user?.id));
  const note = (t) => logAct(nomor(c.sender), c.m?.pushName, `aksi WhatsApp: ${t}`);
  try {
    switch (a.type) {
      case "name": if (!a.text) return "Tulis nama barunya, mis. \"ganti nama profil jadi Nova AI\"."; await sock.updateProfileName(a.text.slice(0, 25)); note(`nama → ${a.text}`); return `✅ Nama profil sekarang: *${a.text.slice(0, 25)}*${a.text.length > 25 ? " (dipotong 25 karakter, batas WhatsApp)" : ""}`;
      case "about": if (!a.text) return "Tulis info/bio barunya."; await sock.updateProfileStatus(a.text.slice(0, 139)); note("info/bio diganti"); return "✅ Info/bio profil diperbarui.";
      case "photo": {
        const f = findMedia(c, ["imageMessage"]);
        if (!f) return 'Kirim atau balas foto yang mau dipakai, lalu bilang "ganti foto profil".';
        let buf = await dl(c, f.msg);
        if (FFMPEG) buf = await ffRun(buf, ["-vf", "crop=min(iw\\,ih):min(iw\\,ih),scale=640:640", "-frames:v", "1", "-q:v", "3", "-f", "image2pipe", "-c:v", "mjpeg"]);
        await sock.updateProfilePicture(me, buf); note("foto profil diganti"); return "✅ Foto profil diganti.";
      }
      case "photo_rm": await sock.removeProfilePicture(me); note("foto profil dihapus"); return "✅ Foto profil dihapus.";
      case "join": { const info = await sock.groupGetInviteInfo(a.code).catch(() => null), jid = await sock.groupAcceptInvite(a.code); note(`gabung grup ${info?.subject || jid}`); return `✅ Berhasil bergabung ke grup *${info?.subject || jid}*${info?.size ? ` (${info.size} anggota)` : ""}.`; }
      case "joininfo": { const i = await sock.groupGetInviteInfo(a.code); return `👥 *${i.subject}*\nAnggota: ${i.size}\n${i.desc ? "Deskripsi: " + String(i.desc).slice(0, 300) : ""}\nUntuk bergabung, katakan: "gabung grup ini" + tautannya.`; }
      case "leave": { const g = await waResolveGroup(c, a.group); if (typeof g === "string") return g; await sock.groupLeave(g.id); note(`keluar grup ${g.subject}`); return `👋 Keluar dari grup *${g.subject}*.`; }
      case "group_desc": { const g = await waResolveGroup(c, a.group); if (typeof g === "string") return g; await sock.groupUpdateDescription(g.id, a.text.slice(0, 2048)); note(`deskripsi grup ${g.subject}`); return `✅ Deskripsi grup *${g.subject}* diperbarui.`; }
      case "group_name": { const g = await waResolveGroup(c, a.group); if (typeof g === "string") return g; await sock.groupUpdateSubject(g.id, a.text.slice(0, 100)); note(`nama grup ${g.subject} → ${a.text}`); return `✅ Nama grup diganti menjadi *${a.text.slice(0, 100)}*.`; }
      case "status": { const r = await waPostStatus(c, a); note("pasang status"); return r; }
      case "status_rm": {
        if (!db.lastStatus?.key) return "Aku tidak punya catatan status terakhir yang kupasang.";
        await sock.sendMessage("status@broadcast", { delete: db.lastStatus.key }, { statusJidList: await waStatusAudience(c) });
        db.lastStatus = null; saveDb(); note("status dihapus"); return "✅ Status terakhir dihapus.";
      }
      case "privacy": {
        if (!a.value) return `Mau diatur ke siapa untuk ${a.label}? Katakan: "semua orang", "kontak saya", atau "tidak ada".`;
        const v = a.value, map = {
          lastSeen: () => sock.updateLastSeenPrivacy(v),
          online: () => sock.updateOnlinePrivacy(v === "all" ? "all" : "match_last_seen"),
          photo: () => sock.updateProfilePicturePrivacy(v),
          about: () => sock.updateStatusPrivacy(v),
          receipts: () => sock.updateReadReceiptsPrivacy(v === "none" ? "none" : "all"),
          groupsAdd: () => sock.updateGroupsAddPrivacy(v === "all" ? "all" : "contacts"),
        };
        await map[a.key](); note(`privasi ${a.label} → ${v}`);
        return `✅ Privasi ${a.label}: ${PRIV_NAME[v]}${a.key === "groupsAdd" && v === "none" ? " (WhatsApp tidak menyediakan 'tidak ada', dipakai 'kontak saya')" : ""}.`;
      }
      case "group_create": {
        if (!a.name) return 'Sebutkan nama grupnya, mis. "buat grup Belajar Bareng dengan anggota 628123..., 628456..."';
        const md = await sock.groupCreate(a.name.slice(0, 100), a.numbers.map(jidOfNum));
        let link = ""; try { link = "\nTautan: https://chat.whatsapp.com/" + (await sock.groupInviteCode(md.id)); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:4492)", { err: e }); }
        note(`buat grup ${a.name}`); return `✅ Grup *${a.name}* dibuat (${a.numbers.length} anggota diundang).${link}`;
      }
      case "groups": {
        const all = Object.values(await sock.groupFetchAllParticipating()).sort((x, y) => x.subject.localeCompare(y.subject));
        return all.length ? `👥 *Grup bot* (${all.length})\n` + all.slice(0, 40).map((g, i) => `${i + 1}. ${g.subject} (${g.participants?.length || g.size || "?"})`).join("\n") + (all.length > 40 ? `\n… +${all.length - 40}` : "") : "Bot belum ada di grup mana pun.";
      }
      case "invite": { const g = await waResolveGroup(c, a.group); if (typeof g === "string") return g; return `🔗 ${g.subject}\nhttps://chat.whatsapp.com/${await sock.groupInviteCode(g.id)}`; }
      case "promote": case "demote": case "kick": case "add": {
        const g = await waResolveGroup(c, a.group); if (typeof g === "string") return g;
        const act = { promote: "promote", demote: "demote", kick: "remove", add: "add" }[a.type];
        const res = await sock.groupParticipantsUpdate(g.id, [jidOfNum(a.number)], act);
        const st = String(res?.[0]?.status || "200");
        note(`${a.type} ${a.number} di ${g.subject}`);
        return `${st === "200" ? "✅" : "⚠️"} ${a.number} di grup *${g.subject}*: ${PARTICIPANT_OK[st] || "kode " + st}`;
      }
      case "send": { if (!a.text) return "Tulis isi pesannya."; const r = await sock.sendMessage(jidOfNum(a.number), { text: a.text }); note(`kirim pesan ke ${a.number}`); return r ? `✅ Pesan terkirim ke ${a.number}.` : "⚠️ Tidak terkirim."; }
      case "me": {
        const u = sock.user || {};
        let about = "";
        try { const st = await sock.fetchStatus(me); const x = Array.isArray(st) ? st[0] : st; about = x?.status?.status || x?.status || ""; } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:4512)", { err: e }); }
        const groups = Object.keys(await sock.groupFetchAllParticipating().catch(() => ({}))).length;
        return `📱 *Akun WhatsApp bot*\nNama: ${u.name || "-"}\nNomor: ${nomor(u.id)}\nInfo: ${about || "-"}\nGrup: ${groups}${db.lastStatus ? "\nStatus terakhir: " + new Date(db.lastStatus.at).toISOString().replace("T", " ").slice(0, 16) + " UTC" : ""}`;
      }
      default: return undefined;
    }
  } catch (e) { return waErr(e); }
}
async function ownerActionRoute(c, q) {
  const key = c.sender, pend = WA_PENDING.get(key), t = q.trim();
  if (pend && pend.exp > Date.now()) {
    if (/^(?:ya|y|iya|yup|yes|oke|ok|lanjut|gas|setuju)\b/i.test(t)) { WA_PENDING.delete(key); return execWaAction(c, pend.a); }
    if (/^(?:tidak|ga|gak|nggak|batal|jangan|no|cancel)\b/i.test(t)) { WA_PENDING.delete(key); return "👌 Dibatalkan."; }
  }
  let a = parseWaAction(q, { inGroup: c.isGroup }), viaLLM = false;
  if (!a && LLM_HINT.test(q) && ACTION_VERB.test(q) && q.length < 300) { a = await llmWaAction(c, q); viaLLM = !!a; }
  if (!a) return undefined;
  if (needConfirm(a) || viaLLM) { WA_PENDING.set(key, { a, exp: Date.now() + 120000 }); return `⚠️ Aku akan ${describeWaAction(a)}.\nLanjutkan? Balas *ya* atau *batal*.`; }
  return execWaAction(c, a);
}
Object.assign(CMDS, {
  aksiwa: ownerOnly(() => `📱 *Aksi WhatsApp tanpa command* (cukup ketik biasa di chat pribadi denganku; di grup awali .ai)\n\n• "ganti nama profil jadi Nova AI"\n• "ganti bio jadi Asisten AI siap membantu"\n• kirim foto lalu "ganti foto profil" / "hapus foto profil"\n• "gabung ke grup https://chat.whatsapp.com/XXXX"\n• "ganti deskripsi grup Keluarga jadi Dilarang spam" / "ganti nama grup ini jadi ..."\n• "keluar dari grup Promosi" · "daftar grup" · "link grup Keluarga"\n• "pasang status: Selamat pagi semua ☀️ warna biru" · kirim foto/video lalu "pasang status ini" · "hapus status"\n• "sembunyikan last seen" · "tampilkan foto profil ke kontak saya" · "matikan centang biru"\n• "buat grup Belajar Bareng dengan anggota 628123456789"\n• "jadikan 628123456789 admin" · "keluarkan 628123456789" (di grup, bot harus admin)\n• "kirim pesan ke 628123456789: halo!" · "info akun"\nAksi yang berisiko (keluar grup, hapus foto/status, kick) meminta konfirmasi "ya". Kalimat yang tidak kupahami dicoba ditafsirkan AI, selalu dengan konfirmasi.`),
});

// ---------- SUARA TANPA COMMAND: voice note lembut & manis, bisa diubah per pengguna lewat kalimat biasa ----------
const VOICE_PRESETS = {
  lembut: { label: "lembut & manis", efek: "lembut", gem: "Achernar", style: "dengan suara lembut, manis, hangat, dan pelan", sample: "Halo, begini suaraku sekarang ya. Semoga kamu suka." },
  manis: { label: "manis & imut", efek: "manis", gem: "Leda", style: "dengan suara manis, imut, dan ceria", sample: "Halo, begini suaraku sekarang ya. Semoga kamu suka!" },
  ceria: { label: "ceria & semangat", efek: "ceria", gem: "Puck", style: "dengan suara ceria dan penuh semangat", sample: "Halo! Begini suaraku sekarang ya. Semangat terus!" },
  tegas: { label: "tegas & jelas", efek: "tegas", gem: "Kore", style: "dengan suara tegas, jelas, dan percaya diri", sample: "Halo. Beginilah suaraku sekarang." },
  cowok: { label: "suara cowok", efek: "cowok", gem: "Charon", style: "dengan suara pria yang tenang dan ramah", sample: "Halo, begini suaraku sekarang ya." },
  berat: { label: "berat & dalam", efek: "raksasa", gem: "Fenrir", style: "dengan suara berat dan dalam", sample: "Halo, begini suaraku sekarang." },
  anak: { label: "suara anak-anak", efek: "anak", gem: "Leda", style: "dengan suara anak kecil yang riang", sample: "Halo! Begini suaraku sekarang ya!" },
  robot: { label: "robot", efek: "robot", gem: "Kore", style: "", sample: "Halo. Ini suara robot." },
  normal: { label: "normal/asli", efek: "normal", gem: "Kore", style: "", sample: "Halo, ini suara asliku." },
};
const VOICE_WORDS = [
  [/\b(?:lembut|halus|kalem|merdu|adem|menenangkan|soft|sweet)\b/i, "lembut"],
  [/\b(?:manis|imut|kawaii|gemes|gemas|lucu)\b/i, "manis"],
  [/\b(?:ceria|semangat|riang|happy|bersemangat)\b/i, "ceria"],
  [/\b(?:tegas|berwibawa|serius|formal)\b/i, "tegas"],
  [/\b(?:cowok|cowo|laki-laki|lelaki|pria)\b/i, "cowok"],
  [/\b(?:berat|dalam|bass|serak)\b/i, "berat"],
  [/\b(?:anak|bocil|kecil)\b/i, "anak"],
  [/\b(?:robot|mesin|digital)\b/i, "robot"],
  [/\b(?:cewek|cewe|perempuan|wanita)\b/i, "lembut"],
  [/\b(?:normal|biasa|asli|default|polos|standar)\b/i, "normal"],
];
const PRESET_ALL_RE = new RegExp(VOICE_WORDS.map(([re]) => re.source.replace(/^\\b\(\?:|\)\\b$/g, "")).join("|"), "ig");
const LANG_WORDS = [[/\b(?:inggris|english)\b/i, "en"], [/\b(?:jepang|japan)\b/i, "ja"], [/\barab\b/i, "ar"], [/\bkorea\b/i, "ko"], [/\b(?:mandarin|cina|china)\b/i, "zh-CN"], [/\bjawa\b/i, "jw"], [/\bsunda\b/i, "su"], [/\b(?:indonesia|indo)\b/i, "id"]];
const INSTR_RE = /\b(?:sapa|sapaan|ceritakan|cerita|bacakan|jelaskan|buat|nyanyi|puisi|pantun|motivasi|semangat(?:in)?|doa|ucapan|selamat|salam|kabar|rangkum|kenalkan|perkenalan|rayuan|gombal|dongeng)\w*/i;
const VOICE_SCRIPT_SYS = "Tulis teks pendek (maksimal 60 kata) yang akan DIUCAPKAN lewat voice note sesuai permintaan. Gunakan bahasa Indonesia yang natural, hangat, dan mengalir seperti orang berbicara. Jangan pakai emoji, markdown, daftar, atau tanda kutip. Keluarkan hanya teks yang diucapkan.";
const presetIn = (s) => { for (const [re, k] of VOICE_WORDS) if (re.test(s)) return k; return null; };
Object.assign(EFEK, {
  lembut: pitch(1.07) + ",lowpass=f=6800,atempo=0.94,volume=0.95",
  manis: pitch(1.16) + ",lowpass=f=7500,atempo=0.97",
  ceria: pitch(1.08) + ",atempo=1.07,treble=g=2",
  tegas: pitch(0.93) + ",acompressor=threshold=-18dB:ratio=3",
});
for (const n of ["Achernar", "Vindemiatrix", "Sulafat", "Callirrhoe", "Algieba"]) if (!VOICES.includes(n)) VOICES.push(n);

function voiceProfile(sender, override) {
  const v = db.users[sender]?.voice || {};
  const preset = VOICE_PRESETS[override] ? override : VOICE_PRESETS[v.preset] ? v.preset : VOICE_PRESETS[cfg.voiceDefault] ? cfg.voiceDefault : "lembut";
  const P = VOICE_PRESETS[preset];
  return { on: !!v.on, preset, label: P.label, efek: !override && !v.preset && v.efek && v.efek !== "normal" ? v.efek : P.efek, nama: v.nama || P.gem, speed: Number(v.speed) || 1, lang: v.lang || cfg.voiceLang };
}
const voiceArg = (sender, ov) => { const p = voiceProfile(sender, ov); return `${p.nama}|${p.preset}`; };
function effKey(sender, efek) {
  const sp = Number(db.users[sender]?.voice?.speed) || 1;
  if (Math.abs(sp - 1) < 0.03 || !(efek in EFEK)) return efek;
  const r = Math.round(clamp(sp, 0.7, 1.4) * 20) / 20, key = `${efek}@${r}`;
  if (!(key in EFEK)) EFEK[key] = [EFEK[efek], `atempo=${r}`].filter(Boolean).join(",");
  return key;
}
const cleanSpeech = (t) => String(t).replace(/https?:\/\/\S+/g, " tautan ").replace(/[*_~`#>|]/g, " ").replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, " ").replace(/\s+/g, " ").trim();

function parseVoiceSettings(t) {
  const out = {}, p = presetIn(t);
  if (p) out.preset = p;
  const strong = /\b(?:banget|sekali|jauh)\b/i.test(t) ? 2 : 1;
  if (/\b(?:kecepatan|speed|tempo)\s+(?:normal|biasa|standar)\b/i.test(t)) out.speedAbs = 1;
  else if (/\b(?:lebih\s+)?(?:pelan|lambat)\b/i.test(t)) out.speedDelta = -0.1 * strong;
  else if (/\b(?:lebih\s+)?(?:cepat|ngebut|kencang)\b/i.test(t)) out.speedDelta = 0.1 * strong;
  if (/\bbahasa\b/i.test(t)) for (const [re, k] of LANG_WORDS) if (re.test(t)) { out.lang = k; break; }
  return out;
}
function parseVoiceRequest(rest) {
  const s = String(rest).trim();
  if (!s) return { type: "need_text" };
  const mk = s.match(/(:|\bisinya\b|\bisi\b|\bberisi\b|\bbunyinya\b|\bbilang\b|\bbilangin\b|\bucapkan\b|\bucapin\b|\bkatakan\b)/i), qt = s.match(/["“]([^"”]{2,})["”]/);
  let head = mk ? s.slice(0, mk.index) : s, content = null, literal = false;
  if (qt) { content = qt[1]; literal = true; head = s.replace(qt[0], " "); }
  else if (mk) { content = cl(s.slice(mk.index + mk[0].length)); literal = true; }
  const preset = presetIn(head);
  if (!literal) content = head.replace(/\b(?:dengan|pakai|pake|memakai|menggunakan)\s+suara\s+(?:yang\s+)?\w+(?:\s+\w+)?/ig, " ").replace(PRESET_ALL_RE, " ").replace(/\b(?:dong|donk|ya|deh|aja|saja|please|tolong|untukku|buatku)\b/ig, " ");
  content = cl(String(content || "").replace(/\s+/g, " "));
  if (!content) return { type: "need_text", preset };
  return { type: !literal && INSTR_RE.test(content) ? "compose" : "speak", text: content, preset };
}
function parseVoiceIntent(q, hasQuoted) {
  const t = String(q).trim().replace(/\s+/g, " ");
  if (!t || t.length > 400) return null;
  if (t.split(" ").length <= 8 && !/\b(?:suara|voice|vn)/i.test(t) && /\b(?:balas|bales|jawab)\w*\s+(?:pakai\s+|pake\s+|dengan\s+)?(?:teks|tulisan|chat|huruf)\b/i.test(t)) return { type: "mode_off" };
  const hasV = /\b(?:suara(?:ku|mu|nya)?|voice\s*note|voicenote|vn|pesan\s+suara)\b/i.test(t);
  if (!hasV && !(hasQuoted && /\b(?:bacakan|bacain|ucapkan|ucapin|suarakan)\b/i.test(t))) return null;
  let m;
  if (/\b(?:balas|bales|jawab)\w*\s+(?:pakai\s+|pake\s+|dengan\s+)?(?:teks|tulisan|chat|huruf)\b/i.test(t) || /\b(?:berhenti|stop|jangan|matikan|tidak\s+usah|gak\s+usah|ga\s+usah|nggak\s+usah)\b[^.]{0,40}\b(?:balas|jawab|kirim)\w*\b[^.]{0,30}\b(?:voice\s*note|vn|suara)\b/i.test(t)) return { type: "mode_off" };
  if ((m = t.match(/^(.*?)\b(?:balas|bales|jawab)\w*\s+(?:semua\s+)?(?:pesanku\s+|chatku\s+)?(?:pakai|pake|dengan|via|lewat|menggunakan)\s+(?:voice\s*note|voicenote|vn|suara|pesan\s+suara)\b[\s.,!]*(?:aja|saja|dong|ya|mulai\s+sekarang|seterusnya|terus)?[\s.,!:]*(.*)$/i))) {
    const rest = cl(m[2]);
    return rest.length >= 10 ? { type: "answer", question: rest, preset: presetIn(t.slice(0, m.index)) } : { type: "mode_on" };
  }
  if ((m = t.match(/^(?:tolong\s+|coba\s+|bisa\s+|boleh\s+)?(?:kirim(?:kan)?|buat(?:kan)?|bikin(?:kan)?|kasih(?:kan)?|sampaikan)\s+(?:aku\s+|saya\s+|gue\s+|gw\s+)?(?:sebuah\s+|satu\s+)?(?:voice\s*note|voicenote|vn|pesan\s+suara)\b\s*(.*)$/i))) return parseVoiceRequest(m[1]);
  if (hasQuoted && (/\b(?:bacakan|bacain|ucapkan|ucapin|suarakan)\b/i.test(t) || /\b(?:jadikan|jadiin|ubah|ubahin|konversi)\b.*\b(?:voice\s*note|vn|suara|audio)\b/i.test(t))) return { type: "quoted", preset: presetIn(t) };
  if (/\b(?:suara(?:ku|mu|nya)?\s+(?:sekarang|saat\s+ini|yang\s+dipakai)|pengaturan\s+suara|cek\s+suara)\b/i.test(t) && !/\b(?:ubah|ganti)\b/i.test(t)) return { type: "show" };
  if (/\b(?:ubah|ganti|rubah|setel|set|ubahin|gantiin)\s+(?:(?:jenis|gaya|nada)\s+)?suara(?:nya|mu|ku)?(?=\s+(?:jadi|menjadi|ke|yang|lebih|dong|aja|saja|ya|deh|biar|supaya|pakai|bahasa)\b|\s*[.,!?]*$)|\bsuara(?:nya|mu|ku)\b|\b(?:pakai|pake|gunakan|pilih)\s+suara\b/i.test(t) && /\b(?:ubah|ganti|rubah|setel|set|pakai|pake|gunakan|pilih|jadi(?:kan)?|lebih|ubahin|gantiin)\b/i.test(t) || /\bsuara(?:nya|mu|ku)\s+yang\b/i.test(t) && presetIn(t)) {
    const st = parseVoiceSettings(t);
    return st.preset || st.speedDelta || st.speedAbs || st.lang ? { type: "set", ...st } : { type: "options" };
  }
  return null;
}
const voiceShowText = (sender) => {
  const p = voiceProfile(sender);
  return `🎙️ *Suaraku untukmu*\nGaya: ${p.label} • kecepatan ${p.speed.toFixed(2)}x • bahasa ${p.lang}\nBalas otomatis pakai suara: ${p.on ? "ON" : "OFF"}${GEMINI_KEY ? `\nSuara AI: ${p.nama}` : ""}`;
};
const voiceOptionsText = () => `🎙️ Pilihan suara: ${Object.entries(VOICE_PRESETS).map(([k, v]) => `*${k}* (${v.label})`).join(", ")}.\nKatakan misalnya: "ubah suaramu jadi manis", "suaranya yang lembut aja", "suara cowok", "lebih pelan", "lebih cepat", "suara bahasa Inggris". Pengaturan ini hanya berlaku untukmu.`;

async function speakNow(c, text, preset) {
  if (!FFMPEG) return NOFF;
  const n = nomor(c.sender), qe = c.isOwner ? null : quotaCheck(n, "voice");
  if (qe) return qe;
  const clean = cleanSpeech(text).slice(0, cfg.voiceMaxChars);
  if (!clean) return "Teksnya kosong 🙏";
  c.voiceOverride = preset || undefined;
  try { await sendVoice(c, clean); } finally { c.voiceOverride = undefined; }
  quotaUse(n, "voice");
  return "";
}
async function voiceRoute(c, q) {
  const v = parseVoiceIntent(q, !!c.quoted);
  if (!v) return undefined;
  const u = (db.users[c.sender] ||= {}), vo = (u.voice ||= { on: false });
  switch (v.type) {
    case "show": return voiceShowText(c.sender);
    case "options": return voiceOptionsText();
    case "set": {
      if (v.preset) { vo.preset = v.preset; delete vo.efek; }
      if (v.speedAbs) vo.speed = 1;
      if (v.speedDelta) vo.speed = Math.round(clamp((Number(vo.speed) || 1) + v.speedDelta, 0.7, 1.4) * 20) / 20;
      if (v.lang) vo.lang = v.lang;
      saveDb();
      const p = voiceProfile(c.sender), head = `✅ Suaraku sekarang: *${p.label}* • kecepatan ${p.speed.toFixed(2)}x${v.lang ? ` • bahasa ${v.lang}` : ""}`;
      if (!FFMPEG) return head + `\n(${NOFF})`;
      const r = await speakNow(c, VOICE_PRESETS[p.preset].sample);
      return r ? `${head}\n${r}` : head;
    }
    case "mode_on": if (!FFMPEG) return NOFF; vo.on = true; saveDb(); return `🎙️ Siap! Mulai sekarang aku menjawab pakai voice note dengan suara *${voiceProfile(c.sender).label}*. Kembali ke teks: "balas pakai teks aja".`;
    case "mode_off": vo.on = false; saveDb(); return "💬 Oke, aku balas pakai teks lagi.";
    case "need_text": return 'Mau isi voice note-nya apa? Contoh: "kirim vn: halo, selamat pagi ya" atau "buatkan vn sapa aku dong".';
    case "speak": return speakNow(c, v.text, v.preset);
    case "compose": {
      if (!FFMPEG) return NOFF;
      const script = await askAI(c.key, v.text, { stateless: true, raw: true, noWeb: true, system: VOICE_SCRIPT_SYS, maxTokens: 160, timeoutSec: 180 });
      return speakNow(c, script, v.preset);
    }
    case "answer": {
      if (!FFMPEG) return NOFF;
      const a = await chatAI(c, v.question);
      if (a) await c.reply(a);
      return speakNow(c, cleanAns(String(a || "")), v.preset);
    }
    case "quoted": return c.quoted ? speakNow(c, c.quoted, v.preset) : 'Balas (tag) pesan yang mau dibacakan, lalu bilang "bacain pakai suara".';
    default: return undefined;
  }
}
Object.assign(CMDS, { suaraku: (c) => voiceShowText(c.sender) + "\n\n" + voiceOptionsText() });

// ---------- STABILITAS LINTAS PLATFORM (VPS, Pterodactyl, Termux, Docker) ----------
let connState = "init", lastStateAt = Date.now(), reconnectN = 0, reconnectT = null;
function backoffMs(n, code) {
  if (code === DisconnectReason.restartRequired) return 500 + Math.floor(Math.random() * 500);
  if (code === DisconnectReason.connectionReplaced) return 30000 + Math.floor(Math.random() * 5000);
  return Math.min(60000, 2000 * 2 ** Math.min(n, 5)) + Math.floor(Math.random() * 1000);
}
function scheduleReconnect(code) {
  clearTimeout(reconnectT);
  const wait = backoffMs(reconnectN, code);
  reconnectN++;
  console.log(`Koneksi WhatsApp terputus (kode ${code ?? "?"}). Mencoba lagi dalam ${Math.round(wait / 1000)} dtk (percobaan ke-${reconnectN})...`);
  if (code === DisconnectReason.badSession) console.error("Sesi rusak: bila terus gagal, hapus folder 'session' lalu pasangkan ulang.");
  if (code === DisconnectReason.connectionReplaced) console.error("Sesi digantikan perangkat/bot lain dengan nomor yang sama. Pastikan hanya satu bot yang berjalan.");
  reconnectT = setTimeout(() => { reconnectT = null; start().catch((e) => { console.error("start gagal:", e.message); scheduleReconnect(); }); }, wait);
}
setInterval(() => { if (connState !== "open" && connState !== "init" && Date.now() - lastStateAt > 5 * 60000 && !reconnectT) scheduleReconnect(); }, 60000).unref();

let lastMemWarn = 0;
setInterval(async () => {
  const lim = HOST.memMB, rss = process.memoryUsage().rss / 1048576;
  if (!lim || rss < lim * 0.9) return;
  for (const p of pipes.values()) { try { await p.dispose?.(); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:4711)", { err: e }); } }
  pipes.clear();
  VC.clear();
  if (Date.now() - lastMemWarn > 3600e3) {
    lastMemWarn = Date.now();
    console.error(`Memori tinggi (${Math.round(rss)}/${lim} MB): model media dibuang dari RAM.`);
    sockRef?.sendMessage(OWNER + "@s.whatsapp.net", { text: `⚠️ Memori bot tinggi (${Math.round(rss)} dari ${lim} MB). Model media dibuang dari RAM; pertimbangkan model lebih kecil.` }).catch(logger.swallow("index.js:4717"));
  }
}, 30000).unref();

function flushNow() {
  try { flushLogs(); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:4722)", { err: e }); }
  try { aiBrain.flush(); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:4723)", { err: e }); }
  for (const [f, o] of [[DB_FILE, db], [KB_FILE, kb], [CACHE_FILE, CACHE], [SUMC_FILE, sumCache]]) { try { writeJsonAtomic(f, o); } catch (e) { _ce("simpan:", e.message); } }
}
let shuttingDown = false;
function shutdown(sig) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Menerima ${sig}: menyimpan data lalu keluar...`);
  flushNow();
  setTimeout(() => process.exit(0), 300);
}
for (const sg of ["SIGTERM", "SIGINT", "SIGHUP"]) { try { process.on(sg, () => shutdown(sg)); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:4734)", { err: e }); } }

function preflight() {
  const warn = [];
  if (!FFMPEG) warn.push(PLATFORM === "termux" ? "ffmpeg tidak ada → jalankan: pkg install ffmpeg (suara/stiker/edit mati sebelum itu)" : "ffmpeg tidak ada → fitur suara/stiker/edit mati (mis. apt install ffmpeg)");
  if (!RT.python) warn.push(PLATFORM === "termux" ? "python tidak ada → pkg install python (untuk sandbox Python)" : "python3 tidak ada → sandbox Python mati");
  if (!getLlama && cfg.model !== "off" && !cfg.localServerUrl) warn.push(`model lokal (node-llama-cpp) tidak tersedia di ${PLATFORM}/${process.platform}-${process.arch}. Pakai Ollama/llama.cpp server lewat "localServerUrl", AI cloud, atau lanjut tanpa AI bahasa.`);
  console.log(`Platform: ${PLATFORM} (${process.platform}-${process.arch}) | CPU ${HOST.cpuLimit || HOST.cores} core, RAM ${HOST.memMB} MB | Node ${process.version} | model lokal: ${context ? cfg.model : "mati"}${cfg.localServerUrl ? " | server AI lokal: " + cfg.localServerUrl : ""}`);
  for (const w of warn) console.log("⚠️ " + w);
}
preflight();

const HELP =
  `*🤖 Bot AI*\n\n` +
  `*AI*\n${PREFIX}ai, ${PREFIX}code, ${PREFIX}cari, ${PREFIX}persona, ${PREFIX}reset\n\n` +
  `*Tulis & bahasa* (bisa balas pesan)\n${PREFIX}terjemah, ${PREFIX}ringkas, ${PREFIX}perbaiki, ${PREFIX}jelaskan, ${PREFIX}pantun, ${PREFIX}puisi, ${PREFIX}caption, ${PREFIX}ide, ${PREFIX}email\n\n` +
  `*Gambar*\n${PREFIX}img, ${PREFIX}qr, ${PREFIX}ssweb\n\n` +
  `*Info*\n${PREFIX}cuaca, ${PREFIX}gempa, ${PREFIX}sholat, ${PREFIX}kurs, ${PREFIX}kripto, ${PREFIX}jam\n\n` +
  `*Alat*\n${PREFIX}hitung, ${PREFIX}pendekin, ${PREFIX}base64, ${PREFIX}password, ${PREFIX}acak, ${PREFIX}pilih, ${PREFIX}dadu, ${PREFIX}koin\n\n` +
  `*Catatan & pengingat*\n${PREFIX}catat, ${PREFIX}catatan, ${PREFIX}hapuscatatan, ${PREFIX}ingatkan, ${PREFIX}pengingat, ${PREFIX}batalingat\n\n` +
  `*Suara* 🎙️\n${PREFIX}vn, ${PREFIX}vai, ${PREFIX}efek, ${PREFIX}ubahsuara (balas VN), ${PREFIX}efeklist, ${PREFIX}suara\n\n` +
  `*Sandbox coding* 💻 (khusus owner/terpercaya, chat pribadi)\nTag/balas file kode atau .zip lalu tulis "jalankan", "cek", atau "tambahkan fitur ..." (atau ${PREFIX}jalankanfile, ${PREFIX}cekfile, ${PREFIX}ubahfile, ${PREFIX}diff, ${PREFIX}balikkan)\n${PREFIX}coding <tugas> (agen otonom), ${PREFIX}jalankan <kode>, ${PREFIX}shell <perintah>, ${PREFIX}ws, ${PREFIX}ambil, ${PREFIX}lihatws, ${PREFIX}simpanws, ${PREFIX}zipws, ${PREFIX}hapusws, ${PREFIX}cekruntime, ${PREFIX}izinkode, ${PREFIX}sandbox, ${PREFIX}idku\n\n` +
  `*Studio: buat file & gambar sendiri* 🗂️ (bisa juga tulis biasa: "buatkan surat izin dalam bentuk pdf")\n${PREFIX}buat, ${PREFIX}buatpdf, ${PREFIX}buatword, ${PREFIX}buatexcel, ${PREFIX}buatppt, ${PREFIX}revisi, ${PREFIX}kodefile, ${PREFIX}buatfile, ${PREFIX}topdf, ${PREFIX}fileku, ${PREFIX}kirimfile <url>\n${PREFIX}desain, ${PREFIX}poster, ${PREFIX}ucapan, ${PREFIX}quote, ${PREFIX}sertifikat, ${PREFIX}kartunama, ${PREFIX}banner, ${PREFIX}logo, ${PREFIX}wallpaper, ${PREFIX}grafik, ${PREFIX}meme\n\n` +
  `${PREFIX}berhenti / ${PREFIX}langganan — atur penerimaan siaran\n\n` +
  `*Suara tanpa command* 🎙️ (cukup bilang)\n"kirim vn: halo semuanya", "buatkan vn sapa aku dong", "bacain ini pakai suara" (balas pesan), "ubah suaramu jadi manis / lembut / cowok", "lebih pelan", "balas pakai suara aja" / "balas pakai teks aja". Suara bawaan: lembut & manis. Pengaturan tiap pengguna berbeda (${PREFIX}suaraku).\n\n` +
  `*Sistem, GitHub & privasi* 🐙\n${PREFIX}sistem, ${PREFIX}bantuan <topik>, ${PREFIX}github (upload dengan kode izin), ${PREFIX}kodegh, ${PREFIX}gaya, ${PREFIX}privasi, ${PREFIX}riwayatku, ${PREFIX}eksporku\n\n` +
  `*Akunmu* 👤 (data & kuota harian milikmu sendiri)\n${PREFIX}profil, ${PREFIX}kuota, ${PREFIX}namaku, ${PREFIX}bahasa, ${PREFIX}datasaya, ${PREFIX}hapusdatasaya\n\n` +
  `*Pemahaman dalam* 🧠 (dokumen panjang dibaca bertahap & diingat; pencarian paham arti)\n${PREFIX}petakode, ${PREFIX}indeks, ${PREFIX}ringkasanchat, ${PREFIX}lupakanbacaan\n\n` +
  `*Ilmu sendiri* 📚 (bot belajar dari kamu)\n${PREFIX}ajari <tanya> | <jawab>, ${PREFIX}simpan (teks/dokumen), ${PREFIX}pengetahuan, ${PREFIX}hapuspengetahuan\n\n` +
  `*Media* 📎 (kirim foto/video/voice note/dokumen/link/lokasi di chat pribadi = otomatis dibaca, lalu bilang mau diedit apa)\n${PREFIX}lihat, ${PREFIX}baca, ${PREFIX}ocr, ${PREFIX}soal, ${PREFIX}tgambar, ${PREFIX}edit, ${PREFIX}stiker, ${PREFIX}toimg, ${PREFIX}mp3, ${PREFIX}ringkaslink\n\n` +
  `*Otak pintar* 🧠\n${PREFIX}pikir, ${PREFIX}rangkum (grup), ${PREFIX}baca (PDF), ${PREFIX}ingat, ${PREFIX}ingatan, ${PREFIX}lupa\n\n` +
  `*AI cloud* 🌐\n${PREFIX}lihat (kirim/balas gambar), ${PREFIX}dengar (balas VN), ${PREFIX}gantisuara\nKirim voice note di chat pribadi = ngobrol lewat suara\n\n` +
  `*Lainnya*\n${PREFIX}berita, ${PREFIX}kamus, ${PREFIX}konversi, ${PREFIX}bmi, ${PREFIX}tebakangka, ${PREFIX}infogrup, ${PREFIX}tagall\n\n` +
  `${PREFIX}status, ${PREFIX}ping\n` +
  `Di chat pribadi, langsung kirim pesan saja.`;

// ---------- Bot WhatsApp ----------
const busy = new Set();
const msgGuard = createMessageGuard({ ttlMs: 10 * 60 * 1000, max: 5000 });
const userQueue = createUserQueue({ maxPending: cfg.maxPendingPerUser ?? 3, ttlMs: 10 * 60 * 1000 });
const lastUse = new Map();

async function start() {
  if (sockRef) { try { sockRef.ev.removeAllListeners(); sockRef.end?.(undefined); } catch (e) { logger.debug("SWALLOWED", "error diabaikan (index.js:4775)", { err: e }); } }
  const { state, saveCreds } = await useMultiFileAuthState("session");
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: "silent" }),
    browser: Browsers.ubuntu("Chrome"),
    printQRInTerminal: false,
  });
  sockRef = sock;
  wrapSock(sock);
  bindChatEvents(sock);

  if (!sock.authState.creds.registered) {
    if (BOT_NUMBER.length < 8) {
      console.error('Isi "botNumber" di config.json (contoh 628123456789) lalu restart.');
      process.exit(1);
    }
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(BOT_NUMBER);
        console.log("KODE PAIRING:", code?.match(/.{1,4}/g)?.join("-") || code);
        console.log("WhatsApp > Perangkat tertaut > Tautkan dengan nomor telepon");
      } catch (e) {
        console.error("Gagal minta kode pairing:", e.message);
      }
    }, 3000);
  }

  sock.ev.on("creds.update", saveCreds);
  sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
    if (connection) { connState = connection; lastStateAt = Date.now(); }
    if (connection === "open") {
      logger.info("WHATSAPP", "Bot WhatsApp terhubung.", { aiOllama: aiBrain.enabled });
      reconnectN = 0;
      syncBlocklist(sock);
      if (!armed) { armed = true; db.reminders.forEach(schedule); }
    }
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) logger.fatal("WHATSAPP", "Sesi keluar. Hapus folder 'session' lalu restart server.", { code: "WA_LOGGED_OUT", statusCode: code, reason: "Perangkat tertaut dihapus dari ponsel / sesi tidak valid.", action: "Hapus folder session/ lalu jalankan ulang untuk pairing baru." });
      else { logger.warn("WHATSAPP", "Koneksi WhatsApp terputus; akan menyambung ulang", { fn: "connection.update", code: "WA_DISCONNECTED", statusCode: code, reason: lastDisconnect?.error?.message, action: "Otomatis reconnect; bila berulang cek internet VPS." }); scheduleReconnect(code); }
    }
  });
  sock.ev.on("call", async (calls) => {
    if (!cfg.rejectCalls) return;
    for (const cl of calls) {
      if (cl.status !== "offer") continue;
      await sock.rejectCall(cl.id, cl.from).catch(logger.swallow("index.js:4824"));
      await sock.sendMessage(cl.from, { text: `📵 Maaf, bot belum bisa menerima telepon. Kirim pesan, atau pakai ${PREFIX}vai <pertanyaan> untuk jawaban berbentuk voice note 🎙️` }).catch(logger.swallow("index.js:4825"));
    }
  });
  sock.ev.on("messages.upsert", (ev) => onUpsert(sock, ev));
}

// Proses pesan berikutnya dari antrean pengguna (setelah permintaan sebelumnya selesai / cooldown berakhir).
function drainUserQueue(sender) {
  if (busy.has(sender)) return; // yang berjalan akan memanggil ini lagi saat selesai
  const left = cfg.cooldownSec * 1000 - (Date.now() - (lastUse.get(sender) || 0));
  if (left > 0 && userQueue.size(sender)) { setTimeout(() => drainUserQueue(sender), left + 25).unref?.(); return; }
  const nx = userQueue.shift(sender);
  if (!nx) return;
  nx.m.__queued = true;
  setImmediate(() => als.run({ bypass: false }, () => handle(nx.sock, nx.m).catch((e) => logger.fail("WHATSAPP", e, { fn: "handle", message: "Pesan antrean gagal diproses", code: "HANDLER_CRASH" }))));
}

// Pintu masuk pesan: hanya "notify"; setiap ID pesan diproses SATU kali (Baileys bisa mengirim ulang setelah reconnect / sinkronisasi).
function onUpsert(sock, { messages, type }) {
  if (type !== "notify") return;
  for (const m of messages) {
    if (msgGuard.isDuplicate(m)) { logger.info("WHATSAPP", "Pesan duplikat diabaikan (ID sudah diproses)", { code: "DUPLICATE_MESSAGE", id: String(m.key?.id || "").slice(0, 12), total: msgGuard.stats.duplicates }); continue; }
    als.run({ bypass: false }, () => handle(sock, m).catch((e) => logger.fail("WHATSAPP", e, { fn: "handle", message: "Handler pesan gagal di luar try/catch utama", code: "HANDLER_CRASH" })));
  }
}

async function handle(sock, m) {
  if (!m.message || m.key.fromMe) return;
  const jid = m.key.remoteJid;
  if (!jid || jid === "status@broadcast") return;

  const isGroup = jid.endsWith("@g.us");
  const sender = isGroup ? m.key.participant : jid;
  const audio = m.message.audioMessage;
  const text = (m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage?.caption || m.message.documentMessage?.caption || m.message.videoMessage?.caption || "").trim();
  const hasMedia = MEDIA_KINDS.some((k) => m.message[k]);
  if ((!text && !hasMedia && !m.message.locationMessage) || !sender) return;
  if (hasMedia) rememberMedia(jid, m);
  if (isGroup && text && !text.startsWith(PREFIX)) pushRecent(jid, m.pushName || nomor(sender), text);

  const n = nomor(sender);
  lastMsgs.set(jid, { key: m.key, messageTimestamp: m.messageTimestamp });
  if (lastMsgs.size > 500) lastMsgs.delete(lastMsgs.keys().next().value);
  const isOwner = !!OWNER && n === OWNER;
  { const st = als.getStore(); if (st) { st.user = { n, name: m.pushName || "" }; if (isOwner) st.bypass = true; } }
  if (!isOwner && (silencedBy(jid) || (isGroup && silencedBy(sender)))) return;

  let name, args;
  if (!text) {
    if (isGroup) return;
    if (audio?.ptt && cfg.voiceChat) { name = "_vc"; args = ""; }
    else if (m.message.locationMessage) { name = "_lokasi"; args = ""; }
    else if (hasMedia) { name = "_media"; args = ""; }
    else return;
  } else if (text.startsWith(PREFIX)) {
    const [cmd, ...rest] = text.slice(PREFIX.length).split(/\s+/);
    name = cmd.toLowerCase();
    name = ALIAS[name] || name;
    args = rest.join(" ").trim();
  } else if (!isGroup && cfg.autoPrivate) {
    const r = routeFollowUp(m, jid, text, { sender, isOwner, isGroup });
    name = r ? r.name : "ai";
    args = r ? r.args : text;
  } else return;

  const fn = CMDS[name];
  if (!fn) { logger.info("WHATSAPP", "Pesan diabaikan: perintah tidak dikenal", { code: "UNKNOWN_COMMAND", dari: n, perintah: String(name).slice(0, 30), tipe: isGroup ? "grup" : "privat" }); return; }
  logger.info("WHATSAPP", "Pesan masuk", { dari: n, tipe: isGroup ? "grup" : "privat", perintah: name, media: hasMedia || undefined, panjang: text.length });
  logLine(n, m.pushName, "chat", `◀ ${describeIncoming(m, text)}${isGroup ? " (grup)" : ""}`);
  if (name === "ai" && args) updateStyle(sender, args);
  if (hasMedia && cfg.saveMedia === true) saveIncomingMedia(sock, m, n, m.pushName).catch((e) => console.error("simpan media:", e.message));

  if (!isOwner) {
    const cdLeft = cfg.cooldownSec * 1000 - (Date.now() - (lastUse.get(sender) || 0));
    if (!m.__queued && cdLeft > 0) {
      // Cooldown anti-spam: pesan beruntun TIDAK dibuang diam-diam, melainkan diantrekan (maks cfg.maxPendingPerUser) lalu diproses setelah jeda.
      const pos = userQueue.push(sender, { sock, m });
      if (pos) { logger.info("WHATSAPP", "Pesan diantrekan: masih dalam cooldown", { code: "COOLDOWN_QUEUED", dari: n, perintah: name, tungguMs: cdLeft, posisi: pos }); setTimeout(() => drainUserQueue(sender), cdLeft + 25).unref?.(); }
      else logger.info("WHATSAPP", "Pesan dibuang: cooldown & antrean pengguna penuh (perlindungan spam)", { code: "COOLDOWN", dari: n, perintah: name, cooldownDtk: cfg.cooldownSec });
      return;
    }
    lastUse.set(sender, Date.now());
  }

  const reply = (t) => sock.sendMessage(jid, { text: t }, { quoted: m });
  if (await entryGates({ jid, n, isOwner, isGroup, reply })) { logger.info("WHATSAPP", "Pesan dihentikan oleh gerbang masuk (ban/jam istirahat/flood/dll.)", { code: "ENTRY_GATE", dari: n, perintah: name }); return; }
  if (als.getStore()?.welcomed && name === "ai" && !hasMedia && isPureGreeting(text)) { logger.info("WHATSAPP", "Sapaan murni setelah pesan sambutan: tidak dijawab lagi oleh AI", { code: "GREETING_AFTER_WELCOME", dari: n }); return; }
  if (busy.has(sender) && name !== "reset") { // .reset langsung dijalankan agar bisa membatalkan permintaan yang sedang berjalan
    const pos = userQueue.push(sender, { sock, m });
    logger.info("WHATSAPP", pos ? "Pesan diantrekan: permintaan sebelumnya dari pengguna ini masih berjalan" : "Pesan ditolak: antrean pengguna penuh", { code: pos ? "USER_QUEUED" : "USER_BUSY", dari: n, perintah: name, posisi: pos || undefined });
    if (pos > 1) return; // pemberitahuan cukup sekali
    return reply(pos ? "Sabar ya, permintaan sebelumnya masih diproses ⏳ Pesanmu kuantrikan dan akan dijawab setelahnya." : "Sabar ya, permintaan sebelumnya masih diproses ⏳");
  }
  const kind = KIND[name];
  if (kind && !isOwner) { const qe = quotaCheck(n, kind); if (qe) { logger.info("WHATSAPP", "Pesan ditolak: kuota habis", { code: "QUOTA_EXCEEDED", dari: n, perintah: name, jenisKuota: kind }); return reply(qe); } }

  const qm = m.message.extendedTextMessage?.contextInfo?.quotedMessage;
  const ctx = {
    sock, m, jid, sender, isGroup, isOwner, args, reply, cmdName: name,
    key: isGroup ? `${jid}:${sender}` : jid,
    quoted: qm?.conversation || qm?.extendedTextMessage?.text || qm?.imageMessage?.caption || "",
    usage: (ex) => `Contoh: ${PREFIX}${ex}`,
  };

  busy.add(sender);
  try {
    if (cfg.markRead) sock.readMessages([m.key]).catch(logger.swallow("markRead"));
    if (!isOwner && cfg.humanDelayMs) await new Promise((r) => setTimeout(r, 300 + Math.random() * cfg.humanDelayMs));
    const t0 = Date.now(), sent0 = als.getStore()?.sent || 0;
    logger.info("WHATSAPP", "Mulai memproses perintah", { perintah: name, dari: n, antreanAI: aiBrain.busy() || undefined });
    const longJob = !!kind || LONG_CMDS.has(name);
    if (cfg.reactions && longJob) sock.sendMessage(jid, { react: { text: "⏳", key: m.key } }).catch(logger.swallow("reaksi ⏳"));
    await sock.sendPresenceUpdate("composing", jid);
    const out = await withTimeout(fn(ctx), 30 * 60 * 1000);
    if (kind) quotaUse(n, kind);
    countCmd(name);
    logAct(n, m.pushName, `.${name} ${String(args).slice(0, 120)} ✓ ${Date.now() - t0}ms`);
    if (!out || !String(out).trim()) {
      if (!isOwner && OWNER_INTERNAL.has(name)) logger.info("WHATSAPP", "Perintah khusus owner diabaikan (pengirim bukan owner)", { code: "OWNER_ONLY_DENIED", perintah: name, dari: n });
      else if ((als.getStore()?.sent || 0) === sent0 && !als.getStore()?.ownerDenied) logger.warn("WHATSAPP", "Perintah selesai tetapi tidak ada balasan yang dikirim ke pengguna", { fn: name, code: "EMPTY_RESPONSE", dari: n, reason: "Handler perintah mengembalikan respons kosong dan tidak mengirim pesan sendiri.", action: `Periksa CMDS.${name} di index.js (apakah semua jalur mengembalikan teks).` });
    } else if (typeof out !== "string") logger.warn("WHATSAPP", "Perintah mengembalikan nilai bukan teks", { fn: name, code: "NON_TEXT_RESPONSE", tipe: typeof out });
    logger.info("WHATSAPP", "Perintah selesai", { perintah: name, ms: Date.now() - t0 });
    if (out) await reply(out);
    if (cfg.reactions && longJob) { // ✅ hanya bila ada balasan yang benar-benar terkirim; kalau tidak, hapus ⏳
      const delivered = !!(out && String(out).trim()) || (als.getStore()?.sent || 0) > sent0;
      sock.sendMessage(jid, { react: { text: delivered ? "✅" : "", key: m.key } }).catch(logger.swallow("reaksi akhir"));
    }
    const v = db.users[sender]?.voice;
    if (out && name === "ai" && FFMPEG && v?.on) {
      await sendVoice(ctx, cleanAns(out), v.efek, v.lang).catch((e) => logger.fail("COMMAND", e, { fn: "sendVoice", message: "Gagal membuat/mengirim voice note", level: "warn" }));
    }
  } catch (e) {
    logAct(n, m.pushName, `.${name} ✗ ${redact(e.message)}`);
    if (cfg.reactions) sock.sendMessage(jid, { react: { text: "❌", key: m.key } }).catch(logger.swallow("reaksi ❌"));
    const cls = logger.fail("COMMAND", e, { fn: name, message: `Perintah .${name} gagal`, perintah: name, dari: n, tipe: isGroup ? "grup" : "privat" });
    if (cls.code === "REQUEST_CANCELLED") { sock.sendMessage(jid, { react: { text: "", key: m.key } }).catch(logger.swallow("hapus reaksi")); return; } // dibatalkan (mis. .reset): jangan balas
    let note;
    if (e.message === "KUOTA") note = quotaCheck(n, "ai") || `Kuota token AI harianmu habis. Cek: ${PREFIX}kuota`;
    else if (e.message === "BUSY") note = "AI lagi ramai, coba lagi sebentar ya 🙏";
    else if (cls.code === "AI_UNAVAILABLE") note = "Fitur AI sedang tidak tersedia (mesin AI belum aktif). Coba lagi beberapa saat lagi ya 🙏";
    else if (cls.code === "AI_TIMEOUT") note = "AI butuh waktu terlalu lama untuk menjawab. Coba lagi, atau pecah pertanyaannya jadi lebih singkat 🙏";
    else note = "Lagi bermasalah, coba lagi sebentar ya 🙏";
    await reply(note).catch((e2) => logger.fail("WHATSAPP", e2, { fn: "handle", message: "Gagal mengirim pesan error ke pengguna", code: "WA_SEND_FAILED" }));
  } finally {
    busy.delete(sender);
    drainUserQueue(sender);
    sock.sendPresenceUpdate("paused", jid).catch(logger.swallow("presence paused"));
  }
}

start().catch((e) => { console.error("start gagal:", e.message); scheduleReconnect(); });
