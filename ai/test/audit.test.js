import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import net from "node:net";
import path from "node:path";
import http from "node:http";
import { createBrain } from "../index.js";
import { ChatMemory } from "../memory.js";
import { startFake } from "./fake-ollama.js";
import { logger } from "../../logger.js";

// tangkap log terstruktur untuk diperiksa (tetap senyap di terminal)
const capture = () => { const rec = []; logger.configure({ level: "debug", dedupeMs: 0, color: false, sink: (t, r) => rec.push({ t, r }) }); return rec; };
const unsilence = () => logger.configure({ level: "silent" });

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "audit-"));
const quiet = { error() {}, log() {} };
const mk = (fake, ai = {}, dir = tmp()) => createBrain({ cfg: { ai: { baseUrl: fake.url, api: { enabled: false }, ...ai } }, defaultSystem: "SYS", dataDir: dir, log: quiet });

test("clear(): hapus chat + #code saja (seperti .reset lama), #agen terpisah", () => {
  const m = new ChatMemory({ file: null });
  for (const k of ["g@g.us:111", "g@g.us:111#code", "g@g.us:111#agen", "g@g.us:222"]) m.add(k, "user", "x");
  m.clear("g@g.us:111");
  assert.deepEqual([...m.chats.keys()].sort(), ["g@g.us:111#agen", "g@g.us:222"]);
  m.clear("g@g.us:111#agen"); assert.equal(m.has("g@g.us:111#agen"), false);
  assert.equal(m.has("g@g.us:222"), true); // pengguna lain di grup yang sama tidak terhapus
});

test("prompt terstruktur terlalu besar TIDAK dipotong: fallthrough null tanpa memanggil model", async () => {
  const fake = await startFake(); const b = mk(fake);
  assert.equal(await b.ask("k", "x".repeat(20000), { stateless: true, raw: true, system: "FORMAT KETAT" }), null);
  assert.equal(await b.ask("k", "ok", { stateless: true, system: "S".repeat(9000) }), null);
  assert.equal(fake.st.calls.length, 0);
  assert.equal(b.stats().tooLarge, 2);
  // prompt yang muat tetap utuh (system tidak disentuh)
  const r = await b.ask("k", "ringkas ini", { stateless: true, system: "FORMAT KETAT: jawab JSON" });
  assert.equal(fake.st.calls[0].body.messages[0].content, "FORMAT KETAT: jawab JSON");
  assert.ok(r.text);
  fake.close();
});

test("tugas stateless tidak pernah ke 0.8B; chat sederhana tetap ke 0.8B", async () => {
  const fake = await startFake(); const b = mk(fake);
  assert.equal((await b.ask("k", "halo", { stateless: true, system: "Terjemahkan ke Inggris" })).model, "qwen3.5:4b");
  assert.equal((await b.ask("k", "halo")).model, "qwen3.5:0.8b");
  fake.close();
});

test("timeout tidak mengunci antrean: permintaan berikutnya tetap diproses", async () => {
  const fake = await startFake({ delayMs: 9000 }); const b = mk(fake, { timeoutSec: 5, retries: 0 });
  const t0 = Date.now();
  const [a, c] = await Promise.all([b.ask("u1", "apa ibu kota Prancis"), b.ask("u2", "halo")]);
  assert.equal(a, null); // timeout -> jalur lama
  fake.st.delayMs = 0; // Ollama pulih
  const later = await b.ask("u3", "apa ibu kota Jepang", { timeoutSec: 5 });
  assert.ok(Date.now() - t0 < 25000);
  assert.ok(later === null || later.text, "tidak menggantung");
  assert.equal(b.stats().queue, 0, "antrean kosong lagi");
  fake.close();
});

test("unload yang menggantung dibatasi timeout, lalu lanjut", async () => {
  const fake = await startFake(); const b = mk(fake, { retries: 0 });
  await b.ask("u", "apa ibu kota Prancis"); // muat 4B
  fake.st.hangUnloadMs = 12000;
  const t0 = Date.now();
  const r = await b.ask("u", "knp error trus"); // butuh pindah ke coder -> unload menggantung (batas 8 dtk)
  assert.ok(Date.now() - t0 < 14000);
  assert.ok(r === null || r.text);
  assert.equal(b.stats().queue, 0);
  fake.close();
});

test("urutan: model lama di-unload SEBELUM model baru dimuat", async () => {
  const fake = await startFake(); const b = mk(fake);
  await b.ask("u", "apa ibu kota Prancis"); await b.ask("u", "knp error trus"); await b.ask("v", "halo"); await b.ask("v", "apa ibu kota Jepang");
  const ev = fake.st.events.filter((e, i, a) => !(e.startsWith("load:") && a[i - 1] === e)); // abaikan load berulang model sama
  assert.deepEqual(ev, ["load:qwen3.5:4b", "unload:qwen3.5:4b", "load:qwen2.5-coder:3b", "unload:qwen2.5-coder:3b", "load:qwen3.5:0.8b", "unload:qwen3.5:0.8b", "load:qwen3.5:4b"]);
  assert.equal(fake.st.maxLoaded, 1);
  fake.close();
});

test("saat start: model lain yang sudah termuat di Ollama dibongkar dulu", async () => {
  const fake = await startFake(); fake.st.loaded.add("llama3:8b");
  const b = mk(fake); await b.ask("u", "apa ibu kota Prancis");
  assert.ok(fake.st.unloads.includes("llama3:8b")); 
  fake.close();
});

test("API: tidak terjangkau lewat IP non-loopback; Host palsu ditolak; tebak token dibatasi", async () => {
  const fake = await startFake(); const dir = tmp();
  const b = createBrain({ cfg: { ai: { baseUrl: fake.url, api: { port: 18790, ratePerMin: 100 } } }, dataDir: dir, log: quiet });
  const api = b.startApi(); await new Promise((r) => setTimeout(r, 100));
  const addr = api.server.address(); assert.equal(addr.address, "127.0.0.1");
  const ext = Object.values(os.networkInterfaces()).flat().find((i) => i && !i.internal && i.family === "IPv4");
  if (ext) {
    const refused = await new Promise((res) => { const s = net.connect({ host: ext.address, port: 18790, timeout: 2000 }); s.on("connect", () => { s.destroy(); res(false); }); s.on("error", () => res(true)); s.on("timeout", () => { s.destroy(); res(true); }); });
    assert.equal(refused, true, "port tidak boleh terbuka di " + ext.address);
  }
  const raw = (headers) => new Promise((res, rej) => { const rq = http.request({ host: "127.0.0.1", port: 18790, path: "/health", headers }, (r) => { r.resume(); r.on("end", () => res(r.statusCode)); }); rq.on("error", rej); rq.end(); });
  assert.equal(await raw({ host: "evil.example.com", authorization: "Bearer " + api.token }), 403);
  for (let i = 0; i < 10; i++) assert.equal(await raw({ authorization: "Bearer salah" + i }), 401);
  assert.equal(await raw({ authorization: "Bearer salah" }), 429);
  b.stopApi(); fake.close();
});

test("file data: token & memori mode 600, token tidak ada di memori/log", async () => {
  const fake = await startFake(); const dir = tmp(); const rec = capture();
  const b = createBrain({ cfg: { ai: { baseUrl: fake.url, api: { port: 18791 } } }, dataDir: dir, log: quiet });
  const api = b.startApi(); await new Promise((r) => setTimeout(r, 100));
  await b.ask("u", "apa ibu kota Prancis"); await b.ask("u", "apa lagi"); b.flush(); b.flush();
  const mode = (f) => fs.statSync(path.join(dir, f)).mode & 0o777;
  assert.equal(mode("ai-api-token"), 0o600); assert.equal(mode("ai-memory.json"), 0o600);
  assert.ok(rec.length > 0, "ada log yang ditangkap"); assert.ok(!rec.map((x) => x.t).join("\n").includes(api.token), "token tidak dicetak ke log"); unsilence();
  assert.ok(!fs.readFileSync(path.join(dir, "ai-memory.json"), "utf8").includes(api.token));
  b.stopApi(); fake.close();
});

test("memori: tidak bocor — 3000 permintaan, kunci berbeda, ukuran & heap terbatas", async () => {
  const fake = await startFake(); const dir = tmp(); const b = mk(fake, { memory: { maxChats: 100, maxMessages: 6, maxBytes: 200000 } }, dir);
  global.gc?.(); const h0 = process.memoryUsage().heapUsed;
  for (let i = 0; i < 3000; i++) await b.ask("user" + i, "apa ibu kota Prancis " + "kata ".repeat(i % 50));
  b.flush(); global.gc?.();
  const s = b.stats();
  assert.ok(s.memory.chats <= 100, "chat dibatasi: " + s.memory.chats);
  assert.ok(fs.statSync(path.join(dir, "ai-memory.json")).size <= 200000 + 1000);
  assert.equal(s.queue, 0);
  const grow = (process.memoryUsage().heapUsed - h0) / 1048576;
  assert.ok(grow < 40, "pertumbuhan heap MB: " + grow.toFixed(1));
  fake.close();
});

test("kompatibilitas config lama: tanpa blok ai / nilai aneh tidak crash", async () => {
  const fake = await startFake();
  for (const ai of [undefined, null, "x", 5, { models: null }, { memory: null, api: null, correct: null }]) {
    const b = createBrain({ cfg: { model: "3b", ai: ai === undefined ? undefined : ai }, dataDir: tmp(), log: quiet });
    assert.equal(typeof b.ask, "function");
  }
  // Ollama tidak jalan + tanpa konfigurasi -> null cepat, bukan error ke pengguna
  const b = createBrain({
  cfg: { ai: { baseUrl: "http://127.0.0.1:1/v1", retries: 0 } },
  dataDir: tmp(),
  log: quiet
});
  assert.equal(await b.ask("u", "halo"), null);
  fake.close();
});

test("history()/remember(): sinkron dua arah untuk jalur lama", async () => {
  const fake = await startFake(); const b = mk(fake);
  b.remember("u", "pesan lama", "jawaban cloud");
  assert.deepEqual(b.history("u"), [{ role: "user", content: "pesan lama" }, { role: "assistant", content: "jawaban cloud" }]);
  await b.ask("u", "lanjutkan");
  assert.ok(fake.st.calls.at(-1).body.messages.some((m) => m.content === "jawaban cloud"));
  fake.close();
});

test("thinking: blok lengkap, tak tertutup, dan field thinking native tidak bocor; kosong -> fallback", async () => {
  const fake = await startFake(); const b = mk(fake, { retries: 0 });
  fake.st.reply = () => ({ role: "assistant", thinking: "RAHASIA-PIKIRAN", content: "<think>pikir dulu</think>Jawaban akhir" });
  let r = await b.ask("u", "apa ibu kota Prancis"); assert.equal(r.text, "Jawaban akhir");
  fake.st.reply = () => ({ role: "assistant", content: "Jawaban awal <think>terpotong tanpa penutup" });
  r = await b.ask("u2", "apa ibu kota Jepang"); assert.ok(!r.text.includes("think") && !r.text.includes("terpotong"), "think tak tertutup tidak boleh bocor: " + r.text);
  fake.st.reply = (j) => (j.model === "qwen3.5:4b" ? { role: "assistant", content: "<think>hanya pikiran</think>" } : { role: "assistant", content: "dari model cadangan" });
  r = await b.ask("u3", "apa ibu kota Mesir"); assert.equal(r.text, "dari model cadangan"); // isi kosong setelah strip = gagal -> fallback
  const sent = JSON.stringify(fake.st.calls); assert.ok(!sent.includes("RAHASIA-PIKIRAN"));
  fake.close();
});

test("think:false dikirim untuk qwen3.5 (native /api/chat), tidak untuk qwen2.5-coder", async () => {
  const fake = await startFake(); const b = mk(fake);
  await b.ask("u", "halo"); await b.ask("u", "apa ibu kota Prancis"); await b.ask("u", "knp error trus");
  for (const c of fake.st.calls) {
    if (c.model.startsWith("qwen3.5")) assert.equal(c.body.think, false, c.model);
    else assert.equal("think" in c.body, false, c.model);
  }
  fake.close();
});

test("port default API = 8788 (8787 milik VPSCC) dan hanya loopback", async () => {
  const { resolveConfig } = await import("../config.js");
  const c = resolveConfig({}); assert.equal(c.api.port, 8788); assert.equal(c.api.host, "127.0.0.1");
  const cfgFile = JSON.parse(fs.readFileSync(new URL("../../config.json", import.meta.url), "utf8"));
  assert.equal(cfgFile.ai.api.port, 8788);
});

test("port dipakai proses lain (mis. VPSCC): API gagal start dengan log, bot tidak crash dan port lain utuh", async () => {
  const squatter = http.createServer((q, r) => r.end("vpscc")); await new Promise((r) => squatter.listen(18795, "127.0.0.1", r));
  const rec = capture(); const fake = await startFake();
  const b = createBrain({ cfg: { ai: { baseUrl: fake.url, api: { port: 18795 } } }, dataDir: tmp(), log: quiet });
  b.startApi(); await new Promise((r) => setTimeout(r, 200));
  const ev = rec.find((x) => x.r.code === "API_PORT_IN_USE");
  assert.ok(ev, "kegagalan dilog dengan kode API_PORT_IN_USE"); assert.match(ev.t, /Port 18795 sudah dipakai proses lain/); assert.match(ev.t, /Action   : Ubah ai\.api\.port/); unsilence();
  const body = await new Promise((res) => http.get({ host: "127.0.0.1", port: 18795, path: "/" }, (r) => { let s = ""; r.on("data", (d) => (s += d)); r.on("end", () => res(s)); }));
  assert.equal(body, "vpscc", "pemilik asli port tidak terganggu");
  assert.ok(await b.ask("u", "halo")); // AI tetap jalan tanpa API
  squatter.close(); fake.close();
});

test("AI dinonaktifkan (ai.enabled=false): semua metode aman, ask() null, tidak ada listener", async () => {
  const b = createBrain({ cfg: { ai: { enabled: false } }, dataDir: tmp(), log: quiet });
  assert.equal(b.enabled, false); assert.equal(await b.ask("u", "halo"), null);
  assert.equal(b.startApi(), null); b.remember("k", "a", "b"); assert.equal(b.has("k"), false); assert.deepEqual(b.history("k"), []);
  assert.equal(b.clear("k"), false); assert.equal(b.clearMatching("12345"), 0); assert.equal(b.busy(), false); b.flush(); b.stopApi();
  await assert.rejects(b.chat("x"), /UNAVAILABLE/);
  const nonLocal = createBrain({ cfg: { ai: { baseUrl: "http://10.1.2.3:11434/v1" } }, dataDir: tmp(), log: quiet });
  assert.equal(nonLocal.enabled, false); // Ollama non-lokal ditolak
});

test("/health konsisten: Ollama mati -> ok:false & status:degraded (bukan 'ok'), tetap 200 & butuh token", async () => {
  const fake = await startFake(); const url = fake.url; fake.close(); await new Promise((r) => setTimeout(r, 50));
  const b = createBrain({ cfg: { ai: { baseUrl: url, retries: 0, api: { port: 18797 } } }, dataDir: tmp(), log: quiet });
  const api = b.startApi(); await new Promise((r) => setTimeout(r, 100));
  const j = await new Promise((res) => http.get({ host: "127.0.0.1", port: 18797, path: "/health", headers: { authorization: "Bearer " + api.token } }, (r) => { let s = ""; r.on("data", (d) => (s += d)); r.on("end", () => res({ c: r.statusCode, j: JSON.parse(s) })); }));
  assert.equal(j.c, 200); assert.equal(j.j.ok, false); assert.equal(j.j.status, "degraded"); assert.equal(j.j.ollama, "down");
  b.stopApi();
});
