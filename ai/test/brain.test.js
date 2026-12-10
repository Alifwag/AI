import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createBrain } from "../index.js";
import { startFake } from "./fake-ollama.js";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "brain-"));
const mk = (fake, extra = {}) => createBrain({ cfg: { ai: { baseUrl: fake.url, api: { enabled: false }, ...extra } }, defaultSystem: "SYS", dataDir: tmp(), log: { error() {}, log() {} } });

test("routing ke model yang tepat + satu model termuat + koreksi tidak jadi pesan terpisah", async () => {
  const fake = await startFake(); const b = mk(fake);
  const hi = await b.ask("u1", "halo");
  const chat = await b.ask("u1", "gw mau bkin bot wa, gmn cra install");
  const code = await b.ask("u1", "knp error trus");
  assert.equal(hi.model, "qwen3.5:0.8b"); assert.equal(chat.model, "qwen2.5-coder:3b"); assert.equal(code.model, "qwen2.5-coder:3b");
  const gen = await b.ask("u2", "apa ibu kota Prancis");
  assert.equal(gen.model, "qwen3.5:4b");
  assert.equal(fake.st.maxLoaded, 1, "maksimal satu model termuat");
  assert.ok(fake.st.unloads.length >= 2);
  // model menerima teks terkoreksi; jawaban untuk pengguna tidak memuat teks koreksi terpisah
  const sent = fake.st.calls.find((c) => c.body.messages.at(-1).content.includes("bikin bot WhatsApp"));
  assert.ok(sent, "teks terkoreksi dikirim ke model");
  assert.ok(sent.body.think === undefined || sent.model !== "qwen2.5-coder:3b");
  assert.equal(fake.st.calls.find((c) => c.model === "qwen3.5:4b").body.think, false);
  assert.equal(fake.st.calls.find((c) => c.model === "qwen3.5:4b").body.options.num_ctx, 4096);
  fake.close();
});
test("memori per kunci tidak tercampur & riwayat dipakai", async () => {
  const fake = await startFake(); const dir = tmp();
  const b = createBrain({ cfg: { ai: { baseUrl: fake.url, api: { enabled: false } } }, dataDir: dir, log: { error() {}, log() {} } });
  await b.ask("A", "apa ibu kota Prancis"); await b.ask("B", "apa ibu kota Jepang");
  await b.ask("A", "dan negara tetangganya");
  const last = fake.st.calls.at(-1).body.messages.map((m) => m.content).join("|");
  assert.ok(last.includes("Prancis") && !last.includes("Jepang"));
  b.clear("A"); assert.equal(b.has("A"), false); assert.equal(b.has("B"), true);
  b.flush(); assert.ok(fs.existsSync(path.join(dir, "ai-memory.json")), "memori tersimpan di dataDir");
  fake.close();
});
test("fallback: model hilang -> model lain; semua mati -> null", async () => {
  const f1 = await startFake({ installed: ["qwen3.5:4b"] }); const b1 = mk(f1);
  assert.equal((await b1.ask("u", "halo")).model, "qwen3.5:4b"); // 0.8b tidak ada
  assert.equal((await b1.ask("u", "knp error trus")).model, "qwen3.5:4b"); // coder tidak ada
  f1.close();
  const f2 = await startFake({ failModels: ["qwen3.5:4b"] }); const b2 = mk(f2, { retries: 0 });
  const r = await b2.ask("u", "apa ibu kota Prancis");
  assert.equal(r.model, "qwen2.5-coder:3b"); // 4B gagal -> fallback
  f2.close();
  const f3 = await startFake(); const url = f3.url; f3.close(); await new Promise((r) => setTimeout(r, 50));
  const b3 = createBrain({ cfg: { ai: { baseUrl: url, retries: 0, api: { enabled: false } } }, dataDir: tmp(), log: { error() {} } });
  assert.equal(await b3.ask("u", "halo"), null); // Ollama mati -> jalur lama
  assert.equal(await b3.ask("u", "halo"), null); // dilewati cepat (circuit breaker)
});
test("parameter think ditolak -> diulang tanpa think", async () => {
  const fake = await startFake({ rejectThink: ["qwen3.5:4b"] }); const b = mk(fake);
  const r = await b.ask("u", "apa ibu kota Prancis");
  assert.equal(r.model, "qwen3.5:4b");
  fake.close();
});
test("antrean penuh -> BUSY; owner tidak ditolak; konkurensi satu", async () => {
  const fake = await startFake({ delayMs: 80 }); const b = mk(fake, { queueMax: 2 });
  const p = [b.ask("u1", "apa a"), b.ask("u2", "apa b")];
  await assert.rejects(b.ask("u3", "apa c"), { code: "BUSY" });
  const own = b.ask("own", "apa d", { isOwner: true, priority: 10 });
  const all = await Promise.all([...p, own]);
  assert.equal(all.length, 3); assert.equal(fake.st.maxLoaded, 1);
  fake.close();
});
test("timeout -> fallback / null, tidak menggantung", async () => {
  const fake = await startFake({ delayMs: 8000 }); const b = mk(fake, { timeoutSec: 5, retries: 0 });
  const t0 = Date.now(); const r = await b.ask("u", "apa ibu kota Prancis");
  assert.ok(Date.now() - t0 < 9000); assert.equal(r, null);
  fake.close();
});
test("API: token wajib, loopback, validasi, /chat /health /models /stats", async () => {
  const fake = await startFake(); const dir = tmp();
  const b = createBrain({ cfg: { ai: { baseUrl: fake.url, api: { port: 18787, ratePerMin: 8 } } }, defaultSystem: "SYS", dataDir: dir, log: { error() {}, log() {} } });
  const api = b.startApi(); await new Promise((r) => setTimeout(r, 100));
  assert.equal(api.server.address().address, "127.0.0.1");
  assert.equal((fs.statSync(path.join(dir, "ai-api-token")).mode & 0o777), 0o600);
  const call = (method, p, body, tok = api.token) => new Promise((res, rej) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const rq = http.request({ host: "127.0.0.1", port: 18787, path: p, method, headers: { ...(tok ? { authorization: "Bearer " + tok } : {}), ...(data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {}) } }, (r) => { let s = ""; r.on("data", (d) => (s += d)); r.on("end", () => res({ code: r.statusCode, j: JSON.parse(s) })); });
    rq.on("error", rej); if (data) rq.write(data); rq.end();
  });
  assert.equal((await call("GET", "/health", undefined, null)).code, 401);
  assert.equal((await call("GET", "/health", undefined, "salah")).code, 401);
  const h = await call("GET", "/health"); assert.equal(h.code, 200); assert.equal(h.j.ollama, "up");
  const c = await call("POST", "/chat", { message: "apa ibu kota Prancis", user: "t1" });
  assert.equal(c.code, 200); assert.ok(c.j.answer && c.j.model && typeof c.j.durationMs === "number" && c.j.status === "ok");
  assert.equal((await call("POST", "/chat", { message: "" })).code, 400);
  assert.equal((await call("POST", "/chat", { message: "x".repeat(5000) })).code, 413);
  assert.equal((await call("POST", "/chat", { message: "hi", user: "../etc" })).code, 400);
  const m = await call("GET", "/models"); assert.equal(m.j.models.deep.status, "dilewati"); assert.equal(m.j.models.main.available, true);
  assert.ok((await call("GET", "/stats")).j.requests >= 1);
  assert.equal((await call("GET", "/nope")).code, 404);
  let limited = false; for (let i = 0; i < 10; i++) if ((await call("GET", "/stats")).code === 429) limited = true;
  assert.ok(limited, "rate limit aktif");
  b.stopApi(); fake.close();
});
test("injeksi: respons error tidak membocorkan detail internal", async () => {
  const fake = await startFake({ failModels: ["qwen3.5:4b", "qwen3.5:0.8b", "qwen2.5-coder:3b"] });
  const b = createBrain({ cfg: { ai: { baseUrl: fake.url, retries: 0, api: { port: 18788 } } }, dataDir: tmp(), log: { error() {}, log() {} } });
  const api = b.startApi(); await new Promise((r) => setTimeout(r, 100));
  const out = await new Promise((res) => { const d = JSON.stringify({ message: "halo" }); const rq = http.request({ host: "127.0.0.1", port: 18788, path: "/chat", method: "POST", headers: { authorization: "Bearer " + api.token, "content-type": "application/json", "content-length": d.length } }, (r) => { let s = ""; r.on("data", (x) => (s += x)); r.on("end", () => res({ code: r.statusCode, s })); }); rq.write(d); rq.end(); });
  assert.equal(out.code, 503); assert.ok(!/boom|HTTP|500|ECONN/.test(out.s));
  b.stopApi(); fake.close();
});
