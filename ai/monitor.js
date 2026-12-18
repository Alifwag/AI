// Monitor sistem ringan: RAM (MemAvailable), CPU, beban, RSS proses bot. Menyimpan deret waktu pendek untuk dashboard
// dan memberi peringatan bila RAM menipis. Timer di-unref agar tidak menahan proses.
import fs from "node:fs";
import os from "node:os";
import { logger } from "../logger.js";

const L = logger.child("SYSTEM");

export function readMemInfo() {
  try {
    const t = fs.readFileSync("/proc/meminfo", "utf8");
    const g = (k) => Number((new RegExp(`^${k}:\\s+(\\d+)`, "m").exec(t) || [])[1]) / 1024;
    const total = g("MemTotal"), avail = g("MemAvailable");
    if (total && avail >= 0) return { totalMB: total, availMB: avail, swapTotalMB: g("SwapTotal") || 0, swapFreeMB: g("SwapFree") || 0 };
  } catch {}
  return { totalMB: os.totalmem() / 1048576, availMB: os.freemem() / 1048576, swapTotalMB: 0, swapFreeMB: 0 };
}
const cpuTimes = () => os.cpus().reduce((a, c) => { const t = c.times; a.idle += t.idle; a.total += t.user + t.nice + t.sys + t.idle + t.irq; return a; }, { idle: 0, total: 0 });

export class SystemMonitor {
  constructor({ intervalMs = 5000, history = 120, warnAvailMB = 800, critAvailMB = 400, readMem = readMemInfo, warnEveryMs = 300000 } = {}) {
    Object.assign(this, { intervalMs, history, warnAvailMB, critAvailMB, readMem, warnEveryMs });
    this.series = []; this.timer = null; this.lastWarn = 0; this.lastLevel = "ok"; this.prevCpu = cpuTimes(); this.last = null;
  }
  start() { if (this.timer) return this; this.sample(); this.timer = setInterval(() => this.sample(), this.intervalMs); this.timer.unref?.(); return this; }
  stop() { clearInterval(this.timer); this.timer = null; }

  sample() {
    const m = this.readMem(), c = cpuTimes();
    const dt = c.total - this.prevCpu.total, di = c.idle - this.prevCpu.idle; this.prevCpu = c;
    const cpuPct = dt > 0 ? Math.max(0, Math.min(100, Math.round((1 - di / dt) * 100))) : 0;
    const level = m.availMB < this.critAvailMB ? "critical" : m.availMB < this.warnAvailMB ? "warn" : "ok";
    const s = { t: Date.now(), ramTotalMB: Math.round(m.totalMB), ramAvailMB: Math.round(m.availMB), ramUsedPct: Math.round((1 - m.availMB / m.totalMB) * 100), swapUsedMB: Math.round((m.swapTotalMB || 0) - (m.swapFreeMB || 0)), cpuPct, load1: Number(os.loadavg()[0].toFixed(2)), cores: os.cpus().length, rssMB: Math.round(process.memoryUsage().rss / 1048576), level };
    this.last = s; this.series.push(s); if (this.series.length > this.history) this.series.shift();
    const rank = { ok: 0, warn: 1, critical: 2 };
    if (level !== "ok" && (Date.now() - this.lastWarn >= this.warnEveryMs || rank[level] > rank[this.lastLevel])) { // peringatan baru bila sudah lewat jeda ATAU kondisi memburuk
      this.lastWarn = Date.now();
      (level === "critical" ? L.error : L.warn)(`RAM tersisa ${level === "critical" ? "KRITIS" : "rendah"}: ${s.ramAvailMB} MB tersedia dari ${s.ramTotalMB} MB`, { fn: "sample", code: level === "critical" ? "RAM_CRITICAL" : "RAM_LOW", reason: "Memori tersedia di bawah ambang.", action: "Router akan menghindari model besar; cek `ps aux --sort=-rss | head` dan pertimbangkan swap." });
    }
    this.lastLevel = level;
    return s;
  }
  /** RAM tersedia saat ini (MB); sampel ulang bila data lebih tua dari 2 detik. */
  availableMB() { if (!this.last || Date.now() - this.last.t > 2000) this.sample(); return this.last.ramAvailMB; }
  snapshot() { const s = this.last || this.sample(); return { ...s, series: { ram: this.series.map((x) => x.ramUsedPct), cpu: this.series.map((x) => x.cpuPct) } }; }
}
