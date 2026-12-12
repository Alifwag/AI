import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createBrain } from "../index.js";
import { routeIntent, countQuestions } from "../router.js";
import { startFake } from "./fake-ollama.js";
import { logger } from "../../logger.js";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "beh-"));
const mk = (fake, ai = {}) => createBrain({ cfg: { ai: { baseUrl: fake.url, api: { enabled: false }, ...ai } }, defaultSystem: "SYS", dataDir: tmp() });
const capture = () => { const rec = []; logger.configure({ level: "debug", dedupeMs: 0, color: false, sink: (t, r) => rec.push({ t, r }) }); return rec; };
const silent = () => logger.configure({ level: "silent" });

test("router: matriks pesan -> role (tidak salah pilih model)", () => {
  const cases = [
    ["halo", {}, "light"], ["oke makasih ya", {}, "light"], ["perbaiki kalimat ini: aku mau pergi kepasar", {}, "light"],
    ["apa ibu kota Prancis", {}, "main"], ["ceritakan sejarah Indonesia singkat", {}, "main"],
    ["buatkan puisi tentang bot", {}, "main"], ["apa itu python", {}, "main"], ["python vs java mana yang lebih baik untuk pemula", {}, "main"],
    ["bandingkan kelebihan dan kekurangan kuliah di luar negeri vs dalam negeri", {}, "main"],
    ["knp error trus", {}, "coder"], ["buatkan fungsi javascript untuk balik string", {}, "coder"], ["cara membuat loop di python", {}, "coder"],
    ["gw mau bikin bot WhatsApp pakai node", {}, "coder"], ["jelaskan kode ini: const a = 1;", {}, "coder"], ["```js\nfoo(\n```\nkenapa salah", {}, "coder"],
    ["TypeError: Cannot read properties of undefined (reading 'x')\n    at foo (/app/a.js:3:5)", {}, "coder"],
    ["bagaimana cara install?", {}, "main"], ["bagaimana cara install?", { lastRole: "coder" }, "coder"],
    ["terus?", { hasHistory: true, lastRole: "main" }, "main"], ["lanjut", { hasHistory: true, lastRole: "coder" }, "coder"], ["lanjut", {}, "main"],
    ["kenapa gitu", { hasHistory: true }, "main"], ["ok", { hasHistory: true }, "light"],
  ];
  for (const [msg, ctx, role] of cases) assert.equal(routeIntent(msg, ctx).role, role, `"${msg}" ${JSON.stringify(ctx)} -> ${routeIntent(msg, ctx).role}`);
});

test("beberapa pertanyaan dalam satu pesan terdeteksi", () => {
  assert.equal(countQuestions("apa ibu kota Prancis? siapa presiden Amerika? berapa 12 x 12?"), 3);
  assert.equal(countQuestions("1. apa itu API\n2. apa itu REST\n3. apa itu GraphQL"), 3);
  assert.equal(countQuestions("Apa ibu kota Jepang. Siapa penemu telepon. Kapan perang dunia 2 mulai"), 3);
  assert.ok(countQuestions("halo apa kabar") < 2);
  const r = routeIntent("apa ibu kota Prancis? siapa presiden Amerika?"); assert.equal(r.intent, "multi"); assert.equal(r.role, "main");
});

test("multi-pertanyaan: instruksi 'jawab semua' + anggaran token lebih besar", async () => {
  const fake = await startFake(); const b = mk(fake);
  await b.ask("u1", "apa ibu kota Prancis?"); const single = fake.st.calls.at(-1).body;
  await b.ask("u2", "apa ibu kota Prancis? siapa presiden Amerika? berapa 12 x 12?"); const multi = fake.st.calls.at(-1).body;
  assert.match(multi.messages[0].content, /beberapa pertanyaan/); assert.ok(!/beberapa pertanyaan/.test(single.messages[0].content));
  assert.ok(multi.options.num_predict > single.options.num_predict, `${multi.options.num_predict} > ${single.options.num_predict}`);
  fake.close();
});

test("jawaban kode terpotong: blok ``` ditutup + petunjuk 'lanjut'; keluaran terstruktur (raw/stateless) tidak diubah", async () => {
  const fake = await startFake(); const b = mk(fake); const rec = capture();
  fake.st.replyFull = () => ({ message: { role: "assistant", content: "Ini kodenya:\n```js\nfunction a() {\n  return 1" }, done_reason: "length", eval_count: 700 });
  const r = await b.ask("u", "buatkan fungsi javascript panjang");
  assert.match(r.text, /```\s*\n\n_\(Jawaban terpotong/); assert.equal((r.text.match(/```/g) || []).length % 2, 0);
  assert.ok(rec.some((x) => x.r.code === "OUTPUT_TRUNCATED"));
  const j = await b.ask("u", "kembalikan json", { stateless: true, raw: true, system: "JSON" });
  assert.ok(!/terpotong/.test(j.text), "keluaran terstruktur tidak ditempeli catatan");
  silent(); fake.close();
});

test("pesan sangat panjang: batas 4000 -> dipotong + WARN; di bawah batas utuh", async () => {
  const fake = await startFake(); const b = mk(fake); const rec = capture();
  await b.ask("u", "apa ini " + "x".repeat(3500)); assert.ok(!rec.some((x) => x.r.code === "INPUT_TRUNCATED"));
  await b.ask("u2", "apa ini " + "y".repeat(5000));
  const ev = rec.find((x) => x.r.code === "INPUT_TRUNCATED"); assert.ok(ev); assert.match(ev.t, /Action   : Naikkan ai\.maxInputChars/);
  assert.match(fake.st.calls.at(-1).body.messages.at(-1).content, /bagian akhir dipotong/);
  silent(); fake.close();
});

test("kegagalan tercatat dengan kode & penyebab jelas, dan bisa ditanyakan (recentFail)", async () => {
  const fake = await startFake({ installed: ["qwen3.5:4b"] }); const rec = capture();
  const b = mk(fake, { retries: 0 });
  await b.ask("u", "halo"); // 0.8b tidak terpasang -> dialihkan ke 4b
  const miss = rec.find((x) => x.r.code === "MODEL_NOT_INSTALLED"); assert.ok(miss, "peringatan model belum terpasang"); assert.match(miss.t, /Action   : ollama pull/);
  const sel = rec.find((x) => x.r.message === "Model dipilih"); assert.ok(sel); assert.equal(sel.r.fields.model, "qwen3.5:4b"); assert.ok(sel.r.fields.alasan);
  fake.close();
  const down = await startFake(); const url = down.url; down.close(); await new Promise((r) => setTimeout(r, 50));
  const b2 = createBrain({ cfg: { ai: { baseUrl: url, retries: 0, api: { enabled: false } } }, dataDir: tmp() });
  assert.equal(await b2.ask("u", "halo"), null);
  assert.equal(b2.recentFail().code, "OLLAMA_DOWN"); assert.equal(b2.recentFail().kind, "temporary");
  const ev = rec.find((x) => x.r.code === "OLLAMA_DOWN"); assert.ok(ev, "OLLAMA_DOWN tercatat"); assert.match(ev.t, /Location : ai\/ollama\.js:\d+:\d+/, "lokasi sumber error jelas");
  silent();
});

test("timeout: dicatat MODEL_TIMEOUT (kind=timeout) dan recentFail menandakan timeout", async () => {
  const fake = await startFake({ delayMs: 8000 }); const rec = capture(); const b = mk(fake, { timeoutSec: 5, retries: 0 });
  assert.equal(await b.ask("u", "apa ibu kota Prancis"), null);
  assert.equal(b.recentFail().kind, "timeout"); assert.ok(rec.some((x) => x.r.code === "MODEL_TIMEOUT"));
  silent(); fake.close();
});

test("antrean penuh: WARN QUEUE_FULL; fallback antar-model tercatat", async () => {
  const fake = await startFake({ delayMs: 60, failModels: ["qwen3.5:4b"] }); const rec = capture(); const b = mk(fake, { queueMax: 1, retries: 0 });
  const p = b.ask("u1", "apa a");
  await assert.rejects(b.ask("u2", "apa b"), { code: "BUSY" });
  const r = await p; assert.equal(r.model, "qwen2.5-coder:3b");
  assert.ok(rec.some((x) => x.r.code === "QUEUE_FULL")); assert.ok(rec.some((x) => x.r.code === "MODEL_FALLBACK"));
  silent(); fake.close();
});
