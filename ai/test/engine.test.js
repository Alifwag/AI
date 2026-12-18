import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createBrain } from "../index.js";
import { TaskQueue } from "../queue.js";
import { ModelManager } from "../models.js";
import { SystemMonitor } from "../monitor.js";
import { startFake } from "./fake-ollama.js";
import { logger } from "../../logger.js";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "eng-"));
const S = (ms) => new Promise((r) => setTimeout(r, ms));
const mk = (fake, ai = {}) => createBrain({ cfg: { ai: { baseUrl: fake.url, api: { enabled: false }, ram: { monitor: false }, idleUnloadSec: 0, ...ai } }, defaultSystem: "SYS", dataDir: tmp() });
const capture = () => { const rec = []; logger.configure({ level: "debug", dedupeMs: 0, color: false, sink: (t, r) => rec.push({ t, r }) }); return rec; };
const silent = () => logger.configure({ level: "silent" });

// ---------- antrean ----------
test("antrean: satu tugas berjalan; prioritas; afinitas model menghemat pergantian tanpa kelaparan", async () => {
  const q = new TaskQueue({ max: 20, fairnessMs: 60000, maxSkips: 1 }); const order = []; let run = 0, peak = 0;
  const job = (n) => async () => { run++; peak = Math.max(peak, run); await S(15); order.push(n); run--; };
  const ps = [q.run(job("A1"), { affinity: "A" }), q.run(job("B1"), { affinity: "B" }), q.run(job("A2"), { affinity: "A" }), q.run(job("B2"), { affinity: "B" }), q.run(job("A3"), { affinity: "A" })];
  await Promise.all(ps);
  assert.equal(peak, 1, "tidak pernah dua tugas bersamaan");
  assert.deepEqual(order.slice(0, 2), ["A1", "A2"], "model yang sama didahulukan (hemat pergantian)");
  assert.ok(order.indexOf("B1") < order.indexOf("A3"), "B1 tidak kelaparan: setelah maxSkips dilompati ia dijalankan");
  assert.ok(q.stats.reordered >= 1);
  const q2 = new TaskQueue({ max: 9 }); const o2 = [];
  await Promise.all([q2.run(async () => { await S(20); o2.push("x"); }), q2.run(async () => o2.push("rendah"), { priority: -5 }), q2.run(async () => o2.push("tinggi"), { priority: 10 })]);
  assert.deepEqual(o2, ["x", "tinggi", "rendah"]);
});

test("antrean: pembatalan (menunggu & berjalan), batas waktu tunggu, AbortSignal", async () => {
  const q = new TaskQueue({ max: 9 }); let sawAbort = false;
  const running = q.run(({ signal }) => new Promise((res) => { signal.addEventListener("abort", () => { sawAbort = true; res("x"); }); }), { key: "k1" });
  const waiting = q.run(async () => "tak boleh jalan", { key: "k1" });
  const other = q.run(async () => "lain", { key: "k2" });
  await S(10); // tugas pertama sudah mulai berjalan
  const rRun = assert.rejects(running, { code: "CANCELLED" }), rWait = assert.rejects(waiting, { code: "CANCELLED" });
  assert.equal(q.cancelKey("k1"), 2);
  await rRun; await rWait;
  assert.equal(await other, "lain"); assert.ok(sawAbort);
  const q2 = new TaskQueue({ max: 9, maxWaitMs: 40 });
  const long = q2.run(() => S(150)); const expired = q2.run(async () => "x");
  await assert.rejects(expired, { code: "QUEUE_TIMEOUT" }); await long; assert.equal(q2.stats.expired, 1);
  const ac = new AbortController(); const q3 = new TaskQueue(); const blocker = q3.run(() => S(40)); const w = q3.run(async () => 1, { signal: ac.signal }); ac.abort();
  await assert.rejects(w, { code: "CANCELLED" }); await blocker;
});

// ---------- model manager ----------
test("ModelManager: unload diverifikasi lewat /api/ps; unload yang tidak mempan dilaporkan", async () => {
  const fake = await startFake({ stubbornUnload: ["qwen3.5:4b"] }); const rec = capture();
  const b = mk(fake, { retries: 0 });
  await b.ask("u", "apa ibu kota Prancis"); // memuat 4B
  await b.ask("u", "knp error trus"); // pindah ke coder: 4B menolak di-unload
  assert.ok(rec.some((x) => x.r.code === "MODEL_UNLOAD_UNVERIFIED"), "tercatat ERROR MODEL_UNLOAD_UNVERIFIED");
  assert.equal(b._internals.mm.stats.unverifiedUnloads, 1);
  silent(); fake.close();
});

test("ModelManager: backoff eksponensial pada kegagalan beruntun & reset saat sukses", () => {
  const mm = new ModelManager({ client: {}, models: { main: "m:1" }, downSec: 10 }); mm.installed.set("m:1", { name: "m:1", sizeMB: 100 });
  silent(); mm.fail("m:1", { kind: "timeout" }); const t1 = mm.down.get("m:1").until - Date.now();
  mm.fail("m:1", { kind: "timeout" }); const t2 = mm.down.get("m:1").until - Date.now();
  mm.fail("m:1", { kind: "timeout" }); const t3 = mm.down.get("m:1").until - Date.now();
  assert.ok(t2 > t1 * 1.8 && t3 > t2 * 1.8, `${t1} < ${t2} < ${t3}`); assert.ok(mm.isDown("m:1"));
  mm.succeed("m:1"); assert.equal(mm.isDown("m:1"), false);
});

test("RAM rendah: router menurunkan ke model yang muat + peringatan LOW_MEMORY_DOWNGRADE", async () => {
  const fake = await startFake(); const rec = capture(); const b = mk(fake);
  const { mm } = b._internals; mm.monitor = { availableMB: () => 2600 }; // 4B butuh ±4,1 GB
  const r = await b.ask("u", "ceritakan sejarah singkat Majapahit");
  assert.notEqual(r.model, "qwen3.5:4b"); assert.equal(r.model, "qwen2.5-coder:3b", "coder 3B (1,9 GB) muat, 4B tidak");
  assert.ok(rec.some((x) => x.r.code === "LOW_MEMORY_DOWNGRADE"));
  mm.monitor = { availableMB: () => 6000 }; mm.active = ""; // RAM longgar -> kembali ke 4B
  const r2 = await b.ask("u2", "ceritakan sejarah singkat Sriwijaya"); assert.equal(r2.model, "qwen3.5:4b");
  silent(); fake.close();
});

// ---------- kunci inferensi tunggal ----------
test("simulasi: 8 pengguna serentak, beberapa model -> TIDAK PERNAH dua inferensi / dua model bersamaan", async () => {
  const fake = await startFake({ delayMs: 40 }); const b = mk(fake, { queueMax: 20 });
  const msgs = ["halo", "ceritakan sejarah singkat Majapahit", "buatkan fungsi javascript balik string", "makasih", "knp error trus", "bandingkan kelebihan dan kekurangan kuliah di luar negeri vs dalam negeri", "oke", "apa itu python"];
  const rs = await Promise.all(msgs.map((m, i) => b.ask("user" + i, m)));
  assert.ok(rs.every((r) => r && r.text));
  assert.equal(fake.st.maxInflight, 1, "maksimal satu inferensi pada satu waktu");
  assert.equal(fake.st.maxLoaded, 1, "maksimal satu model termuat");
  assert.deepEqual([...new Set(rs.map((r) => r.model))].sort(), ["qwen2.5-coder:3b", "qwen3.5:0.8b", "qwen3.5:4b"]);
  assert.ok(b._internals.queue.stats.reordered >= 1, "penjadwal mengelompokkan model yang sama");
  assert.ok(b.stats().modelSwitches <= 6, "pergantian model lebih sedikit daripada urutan kedatangan: " + b.stats().modelSwitches);
  fake.close();
});

test("dua pengguna bersamaan: riwayat tidak tercampur & tiap pengguna satu jawaban", async () => {
  const fake = await startFake({ delayMs: 30 }); const b = mk(fake);
  await Promise.all([b.ask("A", "rahasia A: kucingku Mochi"), b.ask("B", "rahasia B: anjingku Rex")]);
  await Promise.all([b.ask("A", "siapa namanya tadi"), b.ask("B", "siapa namanya tadi")]);
  const lastA = fake.st.calls.filter((c) => JSON.stringify(c.body.messages).includes("Mochi")).map((c) => JSON.stringify(c.body.messages));
  assert.ok(lastA.every((m) => !m.includes("Rex")), "riwayat A tidak memuat B");
  fake.close();
});

test("riwayat dipertahankan saat model berganti (0.8B -> 4B -> coder -> coder)", async () => {
  const fake = await startFake(); const b = mk(fake);
  const a = await b.ask("u", "Hai"), c = await b.ask("u", "Jelaskan apa itu JavaScript"), d = await b.ask("u", "Buatkan script Node.js untuk membaca API"), e = await b.ask("u", "Oke, sekarang jelaskan script tadi");
  assert.deepEqual([a.model, c.model, d.model, e.model], ["qwen3.5:0.8b", "qwen3.5:4b", "qwen2.5-coder:3b", "qwen2.5-coder:3b"]);
  const ctx = JSON.stringify(fake.st.calls.at(-1).body.messages);
  for (const k of ["Hai", "apa itu JavaScript", "script Node.js"]) assert.ok(ctx.includes(k), "konteks hilang: " + k);
  assert.equal(b._internals.mm.switches.length, 2, "dua pergantian (0.8B→4B, 4B→coder) tercatat; coder→coder tidak");
  fake.close();
});

// ---------- duplikat, pembatalan, kedaluwarsa ----------
test("permintaan identik serentak hanya diinferensi sekali", async () => {
  const fake = await startFake({ delayMs: 60 }); const rec = capture(); const b = mk(fake);
  const [x, y] = await Promise.all([b.ask("u", "apa ibu kota Prancis"), b.ask("u", "apa ibu kota Prancis")]);
  assert.equal(fake.st.calls.length, 1); assert.equal(x.text, y.text); assert.equal(b.stats().deduped, 1);
  assert.ok(rec.some((r) => r.r.code === "DUPLICATE_INFERENCE_PREVENTED")); silent(); fake.close();
});

test("cancel(): permintaan yang menunggu dibatalkan, yang berjalan dihentikan (koneksi Ollama ditutup), memori tidak terisi", async () => {
  const fake = await startFake({ delayMs: 400 }); const b = mk(fake);
  const run = b.ask("A", "ceritakan sejarah singkat Majapahit"); await S(120);
  const wait = b.ask("A", "pertanyaan kedua yang menunggu di antrean");
  await S(30); assert.equal(b.cancel("A"), 2);
  await assert.rejects(run, { code: "CANCELLED" }); await assert.rejects(wait, { code: "CANCELLED" });
  await S(150); assert.equal(fake.st.aborted, 1, "Ollama menerima pembatalan koneksi"); assert.equal(b.has("A"), false, "tak ada riwayat dari permintaan yang dibatalkan");
  assert.equal(b.stats().cancelled, 2); fake.close();
});

test("menunggu terlalu lama di antrean -> dibuang sebagai BUSY (QUEUE_TIMEOUT)", async () => {
  const fake = await startFake({ delayMs: 400 }); const rec = capture(); const b = mk(fake, { queueWaitSec: 5 });
  b.config.queueWaitSec = 0.1; // percepat uji (nilai dibaca saat permintaan masuk)
  const first = b.ask("u1", "halo"); await S(20);
  await assert.rejects(b.ask("u2", "apa itu API"), { code: "BUSY" });
  assert.ok(rec.some((r) => r.r.code === "QUEUE_TIMEOUT")); assert.equal(b.stats().queueTimeouts, 1);
  await first; silent(); fake.close();
});

test("model gagal dimuat (RAM) -> dibongkar, di-backoff, dialihkan ke model lain", async () => {
  const fake = await startFake(); const rec = capture(); const b = mk(fake, { retries: 0 });
  fake.st.failLoad = ["qwen3.5:4b"];
  const origReply = fake.st.replyFull; fake.st.replyFull = null;
  // 4B 'gagal memuat': server membalas 500 dengan pesan memori
  const { mm } = b._internals; const realChat = (await import("../ollama.js")).OllamaClient.prototype.chat;
  b._internals.mm.client.chat = async function (o) { if (o.model === "qwen3.5:4b") throw Object.assign(new Error("HTTP 500"), { name: "OllamaError", kind: "http", status: 500, detail: "model requires more system memory (4.1 GiB) than is available" }); return realChat.call(this, o); };
  const r = await b.ask("u", "ceritakan sejarah singkat Majapahit");
  assert.equal(r.model, "qwen2.5-coder:3b"); assert.ok(mm.isDown("qwen3.5:4b"));
  const ev = rec.find((x) => x.r.code === "MODEL_LOAD_FAILED"); assert.ok(ev, "tercatat MODEL_LOAD_FAILED"); assert.match(ev.t, /RAM tidak cukup/);
  fake.st.replyFull = origReply; silent(); fake.close();
});

test("bongkar saat idle membebaskan RAM (diverifikasi lewat /api/ps)", async () => {
  const fake = await startFake(); const b = mk(fake, { idleUnloadSec: 1 });
  await b.ask("u", "apa ibu kota Prancis"); assert.equal(fake.st.loaded.size, 1);
  b._internals.mm.lastUseAt = Date.now() - 5000; await S(1300);
  assert.equal(fake.st.loaded.size, 0, "model dibongkar karena idle"); assert.ok(b.dashboard().counters.idleUnloads >= 1);
  b.close(); fake.close();
});

// ---------- monitor ----------
test("SystemMonitor: level ok/warn/critical, deret terbatas, peringatan RAM_LOW / RAM_CRITICAL", () => {
  let avail = 4000; const rec = capture();
  const m = new SystemMonitor({ history: 3, readMem: () => ({ totalMB: 8000, availMB: avail, swapTotalMB: 4000, swapFreeMB: 3900 }), warnEveryMs: 0 });
  assert.equal(m.sample().level, "ok"); avail = 700; assert.equal(m.sample().level, "warn"); avail = 300; const s = m.sample();
  assert.equal(s.level, "critical"); assert.equal(s.ramUsedPct, 96); assert.equal(s.swapUsedMB, 100);
  m.sample(); m.sample(); assert.equal(m.series.length, 3, "deret dibatasi");
  assert.ok(rec.some((x) => x.r.code === "RAM_LOW") && rec.some((x) => x.r.code === "RAM_CRITICAL")); assert.equal(m.availableMB(), 300); silent();
});

// ---------- dashboard ----------
test("dashboard: data lengkap, halaman publik aman (CSP nonce), data wajib token", async () => {
  const fake = await startFake(); const b = createBrain({ cfg: { ai: { baseUrl: fake.url, api: { port: 18799 }, ram: { monitor: true }, idleUnloadSec: 0 } }, dataDir: tmp() });
  b.setStatusProvider(() => ({ whatsapp: { state: "open", reconnects: 0 } }));
  const api = b.startApi(); await S(100);
  await b.ask("u", "halo"); await b.ask("u", "knp error trus");
  const get = (p, tok) => new Promise((res, rej) => { const rq = http.get({ host: "127.0.0.1", port: 18799, path: p, headers: tok ? { authorization: "Bearer " + tok } : {} }, (r) => { let s = ""; r.on("data", (d) => (s += d)); r.on("end", () => res({ c: r.statusCode, h: r.headers, s })); }); rq.on("error", rej); });
  const page = await get("/dashboard"); assert.equal(page.c, 200); assert.match(page.h["content-type"], /text\/html/);
  const nonce = /nonce="([^"]+)"/.exec(page.s)[1]; assert.ok(page.h["content-security-policy"].includes(`'nonce-${nonce}'`)); assert.match(page.h["content-security-policy"], /default-src 'none'/);
  assert.ok(!/innerHTML\s*=\s*[^"'`]/.test(page.s) && !page.s.includes("eval(") && !/src="http/.test(page.s), "tanpa innerHTML dinamis/eval/sumber eksternal");
  assert.equal((await get("/dashboard/data")).c, 401);
  const d = JSON.parse((await get("/dashboard/data", api.token)).s);
  assert.equal(d.whatsapp.state, "open"); assert.equal(d.ollama.up, true); assert.equal(d.models.length, 3); assert.ok(d.system.ramTotalMB > 0);
  assert.equal(d.counters.requests, 2); assert.ok(d.switches.length >= 1 && d.recent.length === 2); assert.ok(d.lastUse.reason);
  assert.ok(!JSON.stringify(d).includes("@s.whatsapp.net"), "tidak ada JID/nomor di data dashboard");
  b.stopApi(); b.close(); fake.close();
});

test("dashboardLive(): status Ollama akurat SEBELUM permintaan pertama (tidak menampilkan 'mati' palsu)", async () => {
  const fake = await startFake(); const b = mk(fake);
  assert.equal(b.dashboard().ollama.up, false, "data mentah belum tahu apa-apa");
  const d = await b.dashboardLive(); assert.equal(d.ollama.up, true); assert.equal(d.models.every((m) => m.installed), true);
  fake.close(); b.close();
});
