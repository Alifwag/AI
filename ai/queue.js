// Antrean berprioritas dengan konkurensi 1 (satu model aktif pada satu waktu).
export class TaskQueue {
  constructor({ max = 6 } = {}) { this.max = max; this.waiting = []; this.running = 0; }
  get size() { return this.waiting.length + this.running; }
  run(task, { priority = 0, rejectIfFull = true } = {}) {
    if (rejectIfFull && this.size >= this.max) return Promise.reject(Object.assign(new Error("BUSY"), { code: "BUSY" }));
    return new Promise((resolve, reject) => {
      let i = this.waiting.length;
      while (i > 0 && this.waiting[i - 1].priority < priority) i--;
      this.waiting.splice(i, 0, { task, priority, resolve, reject });
      this.#pump();
    });
  }
  #pump() {
    if (this.running >= 1) return;
    const j = this.waiting.shift();
    if (!j) return;
    this.running++;
    Promise.resolve().then(j.task).then(j.resolve, j.reject).finally(() => { this.running--; this.#pump(); });
  }
}
