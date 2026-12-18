// Antrean inferensi: konkurensi 1 (satu model aktif), prioritas, penjadwalan sadar-model (afinitas),
// pembatalan (AbortSignal / per kunci chat), batas waktu tunggu, dan batas panjang antrean.
const E = (code, msg) => Object.assign(new Error(msg || code), { code });

export class TaskQueue {
  /**
   * @param {{max?:number, maxWaitMs?:number, fairnessMs?:number, maxSkips?:number}} o
   * maxWaitMs  : permintaan menunggu lebih lama dari ini dibuang (QUEUE_TIMEOUT); 0 = tanpa batas
   * fairnessMs : tugas yang menunggu lebih lama dari ini tidak boleh lagi dilompati oleh penjadwal afinitas
   * maxSkips   : jumlah maksimum sebuah tugas boleh dilompati
   */
  constructor({ max = 6, maxWaitMs = 0, fairnessMs = 15000, maxSkips = 3 } = {}) {
    Object.assign(this, { max, maxWaitMs, fairnessMs, maxSkips });
    this.waiting = []; this.current = null; this.lastAffinity = "";
    this.stats = { done: 0, reordered: 0, cancelled: 0, expired: 0, rejected: 0 };
  }
  get size() { return this.waiting.length + (this.current ? 1 : 0); }
  get running() { return !!this.current; }
  snapshot() { return { waiting: this.waiting.length, running: !!this.current, max: this.max, runningKey: this.current?.key, waitingKeys: this.waiting.map((w) => ({ key: w.key, priority: w.priority, affinity: w.affinity, waitedMs: Date.now() - w.at })) }; }

  run(task, { priority = 0, rejectIfFull = true, affinity = "", signal, key = "", maxWaitMs = this.maxWaitMs } = {}) {
    if (signal?.aborted) return Promise.reject(E("CANCELLED", "dibatalkan sebelum masuk antrean"));
    if (rejectIfFull && this.size >= this.max) { this.stats.rejected++; return Promise.reject(E("BUSY")); }
    return new Promise((resolve, reject) => {
      const ctl = new AbortController();
      const entry = { task, priority, affinity, key, at: Date.now(), skips: 0, resolve, reject, ctl, timer: null, off: null };
      if (signal) { const f = () => this.#abort(entry, "CANCELLED", "dibatalkan"); signal.addEventListener("abort", f, { once: true }); entry.off = () => signal.removeEventListener("abort", f); }
      if (maxWaitMs > 0) { entry.timer = setTimeout(() => { if (this.waiting.includes(entry)) { this.stats.expired++; this.#abort(entry, "QUEUE_TIMEOUT", `menunggu > ${Math.round(maxWaitMs / 1000)} dtk`); } }, maxWaitMs); entry.timer.unref?.(); }
      this.waiting.push(entry);
      this.#pump();
    });
  }

  /** Batalkan semua permintaan (menunggu & berjalan) milik kunci tertentu. Mengembalikan jumlah yang dibatalkan. */
  cancelKey(match, reason = "dibatalkan") {
    const ok = (k) => (typeof match === "function" ? match(k) : k === match);
    let n = 0;
    for (const e of [...this.waiting]) if (ok(e.key)) { this.#abort(e, "CANCELLED", reason); n++; }
    if (this.current && ok(this.current.key)) { this.current.cancelled = true; this.current.ctl.abort(E("CANCELLED", reason)); n++; }
    this.stats.cancelled += n;
    return n;
  }

  #abort(entry, code, msg) {
    const i = this.waiting.indexOf(entry);
    if (i >= 0) { this.waiting.splice(i, 1); this.#cleanup(entry); entry.reject(E(code, msg)); this.#pump(); }
    else if (this.current === entry) { entry.cancelled = true; entry.ctl.abort(E(code, msg)); }
  }
  #cleanup(e) { clearTimeout(e.timer); e.off?.(); }

  // Pilih tugas berikutnya: prioritas tertinggi dulu; di dalam prioritas yang sama, utamakan model yang sedang aktif
  // (hemat pergantian model) selama tidak ada tugas yang sudah menunggu terlalu lama / terlalu sering dilompati.
  #pick() {
    const top = Math.max(...this.waiting.map((w) => w.priority));
    const group = this.waiting.filter((w) => w.priority === top);
    const now = Date.now();
    const starved = group.find((w) => now - w.at > this.fairnessMs || w.skips >= this.maxSkips);
    let chosen = starved || group.find((w) => this.lastAffinity && w.affinity === this.lastAffinity) || group[0];
    if (chosen !== group[0]) { this.stats.reordered++; for (const w of group) if (w !== chosen && this.waiting.indexOf(w) < this.waiting.indexOf(chosen)) w.skips++; }
    return chosen;
  }

  #pump() {
    if (this.current || !this.waiting.length) return;
    const e = this.#pick();
    this.waiting.splice(this.waiting.indexOf(e), 1);
    this.#cleanup(e);
    this.current = e; this.lastAffinity = e.affinity || this.lastAffinity;
    Promise.resolve().then(() => { if (e.ctl.signal.aborted) throw E("CANCELLED", "dibatalkan sebelum mulai"); return e.task({ signal: e.ctl.signal }); }).then(
      (v) => (e.cancelled ? e.reject(E("CANCELLED", "dibatalkan")) : e.resolve(v)),
      (err) => e.reject(e.cancelled && err?.code !== "CANCELLED" ? E("CANCELLED", "dibatalkan") : err),
    ).finally(() => { this.stats.done++; this.current = null; this.#pump(); });
  }
}
