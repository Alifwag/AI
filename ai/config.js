// Konfigurasi modul AI (Ollama multi-model). Nilai dibaca dari config.json -> "ai".
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export const DEFAULTS = {
  enabled: true,
  baseUrl: "http://127.0.0.1:11434/v1",
  // Tag model Ollama. "deep" (mis. Qwen3 8B) sengaja kosong: dilewati karena RAM/disk VPS.
  models: { light: "qwen3.5:0.8b", main: "qwen3.5:4b", coder: "qwen2.5-coder:3b", deep: "" },
  numCtx: 4096, // konstan agar Ollama tidak memuat ulang model tiap permintaan
  maxTokens: 320,
  complexMaxTokens: 480,
  codeMaxTokens: 700,
  lightMaxTokens: 160,
  timeoutSec: 240,
  retries: 1,
  keepAlive: "10m",
  queueMax: 6,
  maxInputChars: 4000, // batas pesan chat pengguna (bukan prompt internal stateless)
  historyMessages: 8,
  historyChars: 3000,
  downSec: 45, // jeda awal sebelum model/Ollama yang gagal dicoba lagi (backoff eksponensial, maks 10 menit)
  queueWaitSec: 120, // permintaan yang menunggu di antrean lebih lama dari ini dibuang (tidak lagi relevan)
  idleUnloadSec: 600, // bongkar model dari RAM bila tak ada inferensi selama ini (0 = nonaktif)
  coalesce: true, // permintaan identik yang sedang berjalan tidak diinferensi dua kali
  ram: { monitor: true, reserveMB: 400, warnAvailMB: 800, critAvailMB: 400, intervalSec: 5 },
  memory: { file: "ai-memory.json", maxChats: 300, maxMessages: 24, maxMessageChars: 1200, maxBytes: 2097152, ttlDays: 30 },
  correct: { enabled: true, useModel: false },
  api: { enabled: true, host: "127.0.0.1", port: 8788, token: "", ratePerMin: 30, maxBodyBytes: 16384 },
};

export function isLoopbackUrl(u) {
  try { return LOOPBACK.has(new URL(u).hostname); } catch { return false; }
}

const num = (v, d, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };

export function resolveConfig(user = {}) {
  const u = user && typeof user === "object" ? user : {};
  const c = {
    ...DEFAULTS, ...u,
    models: { ...DEFAULTS.models, ...(u.models || {}) },
    memory: { ...DEFAULTS.memory, ...(u.memory || {}) },
    correct: { ...DEFAULTS.correct, ...(u.correct || {}) },
    ram: { ...DEFAULTS.ram, monitor: process.env.NOVA_RAM_MONITOR === "off" ? false : DEFAULTS.ram.monitor, ...(u.ram || {}) }, // env NOVA_RAM_MONITOR=off mematikan monitor bila tidak ditulis di config (CI/uji)
    api: { ...DEFAULTS.api, ...(u.api || {}) },
  };
  c.numCtx = num(c.numCtx, 4096, 1024, 8192);
  c.maxTokens = num(c.maxTokens, 320, 32, 1500);
  c.complexMaxTokens = num(c.complexMaxTokens, 480, 32, 1500);
  c.codeMaxTokens = num(c.codeMaxTokens, 700, 32, 1500);
  c.lightMaxTokens = num(c.lightMaxTokens, 160, 16, 600);
  c.timeoutSec = num(c.timeoutSec, 240, 5, 900);
  c.retries = num(c.retries, 1, 0, 3);
  c.queueMax = num(c.queueMax, 6, 1, 50);
  c.maxInputChars = num(c.maxInputChars, 4000, 100, 8000);
  c.historyMessages = num(c.historyMessages, 8, 0, 40);
  c.historyChars = num(c.historyChars, 3000, 0, 12000);
  c.downSec = num(c.downSec, 45, 5, 600);
  c.queueWaitSec = num(c.queueWaitSec, 120, 5, 900);
  c.idleUnloadSec = num(c.idleUnloadSec, 600, 0, 86400);
  c.ram.reserveMB = num(c.ram.reserveMB, 400, 0, 4000);
  c.ram.warnAvailMB = num(c.ram.warnAvailMB, 800, 100, 8000);
  c.ram.critAvailMB = num(c.ram.critAvailMB, 400, 50, 8000);
  c.ram.intervalSec = num(c.ram.intervalSec, 5, 1, 600);
  // Ollama & API internal hanya boleh lokal.
  c.ollamaLocal = isLoopbackUrl(c.baseUrl);
  if (!c.ollamaLocal) c.enabled = false;
  if (!LOOPBACK.has(String(c.api.host))) c.api.host = "127.0.0.1";
  c.api.port = num(c.api.port, 8788, 1024, 65535);
  c.api.ratePerMin = num(c.api.ratePerMin, 30, 1, 600);
  c.api.maxBodyBytes = num(c.api.maxBodyBytes, 16384, 1024, 262144);
  return c;
}
