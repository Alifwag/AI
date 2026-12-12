import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { logger, classify, sanitize, maskPhone, parseStack, appFrames } from "../../logger.js";

const cap = () => { const out = []; logger.configure({ level: "debug", color: false, dedupeMs: 0, sink: (t, r) => out.push({ t, r }) }); return out; };
function thrower() { throw new TypeError("x is undefined"); }
function catchIt() { try { thrower(); } catch (e) { return e; } }

test("ERROR: blok terstruktur memuat modul, fungsi, lokasi file:baris:kolom, kode, penyebab, saran, stack", () => {
  const out = cap(); const e = catchIt();
  function myFeature() { logger.error("AI", "Gagal memproses", { fn: "ask", err: e, user: "628123456789" }); }
  myFeature();
  const t = out[0].t;
  assert.match(t, /^\[\d\d:\d\d:\d\d\] \[ERROR\] \[AI\]/);
  assert.match(t, /Module   : ai\/test\/logger\.test\.js/);
  assert.match(t, /Function : ask\(\)/);
  assert.match(t, /Location : ai\/test\/logger\.test\.js:\d+:\d+/, "lokasi = tempat error dilempar, bukan tempat log");
  assert.match(t, /Code     : BUG_TYPEERROR/);
  assert.match(t, /Message  : Gagal memproses/); assert.match(t, /Reason   : /); assert.match(t, /Action   : /);
  assert.match(t, /Stack    :\n    at thrower \(ai\/test\/logger\.test\.js:\d+:\d+\)/);
  assert.ok(t.includes("628***789") && !t.includes("628123456789"), "nomor telepon disamarkan");
  const line = Number(/logger\.test\.js:(\d+):/.exec(t)[1]);
  const expected = fs.readFileSync(new URL(import.meta.url), "utf8").split("\n").findIndex((l) => l.includes("function thrower")) + 1;
  assert.equal(line, expected, "baris persis tempat `throw`");
});

test("INFO satu baris + field; level disaring", () => {
  const out = cap(); logger.info("WHATSAPP", "Pesan masuk", { type: "private", len: 12 });
  assert.match(out[0].t, /\[INFO\] \[WHATSAPP\] Pesan masuk  type=private len=12/);
  logger.configure({ level: "warn" }); logger.info("X", "senyap"); logger.debug("X", "senyap"); assert.equal(out.length, 1);
  logger.warn("X", "tampil"); assert.equal(out.length, 2);
});

test("penyamaran: token, bearer, kunci API, hex panjang, nomor telepon/JID", () => {
  const s = sanitize("Authorization: Bearer abcDEF1234567890xyz token=SECRET123 key AIzaSyA1234567890123456789012 sk-abcdefghijklmnop api_key: abc123 id 628123456789@s.whatsapp.net hex 69c8bc0123456789abcdef0123456789abcdef0123456789");
  for (const bad of ["abcDEF1234567890xyz", "SECRET123", "AIzaSyA12345", "sk-abcdefghijklmnop", "abc123", "628123456789", "69c8bc0123456789abcdef"]) assert.ok(!s.includes(bad), bad + " bocor: " + s);
  assert.equal(maskPhone("628123456789"), "628***789"); assert.equal(maskPhone("port 8788 pid 55398 127.0.0.1"), "port 8788 pid 55398 127.0.0.1");
});

test("klasifikasi: tiap jenis kegagalan dibedakan", () => {
  const O = (kind, status) => Object.assign(new Error("x"), { name: "OllamaError", kind, status });
  const c = (e) => classify(e).code + ":" + classify(e).kind;
  assert.equal(c(O("down")), "OLLAMA_DOWN:temporary"); assert.equal(c(O("timeout")), "MODEL_TIMEOUT:timeout");
  assert.equal(c(O("http", 404)), "MODEL_NOT_FOUND:model_unavailable"); assert.equal(c(O("empty")), "MODEL_EMPTY_RESPONSE:temporary");
  assert.equal(c(new Error("BUSY")), "QUEUE_FULL:queue_full"); assert.equal(c(Object.assign(new Error("TOO_LARGE"), { code: "TOO_LARGE" })), "REQUEST_TOO_LARGE:too_large");
  assert.equal(c(new Error("KUOTA")), "QUOTA_EXCEEDED:user"); assert.equal(c(new Error("AI_TIMEOUT")), "AI_TIMEOUT:timeout");
  assert.equal(c(new Error("AI_UNAVAILABLE")), "AI_UNAVAILABLE:temporary"); assert.equal(c(Object.assign(new Error("e"), { code: "ECONNREFUSED" })), "NETWORK_ERROR:temporary");
  assert.equal(c(Object.assign(new Error("e"), { code: "ENOSPC" })), "DISK_FULL:fatal"); assert.equal(c(Object.assign(new Error("e"), { code: "ENOENT" })), "FILE_ERROR_ENOENT:config");
  assert.equal(c(new SyntaxError("Unexpected token } in JSON")), "JSON_PARSE_ERROR:config"); assert.equal(c(new RangeError("r")), "BUG_RANGEERROR:fatal");
  assert.equal(c(new Error("modul sharp belum terpasang")), "DEPENDENCY_MISSING:config"); assert.equal(c(new Error("aneh")), "UNEXPECTED_ERROR:fatal");
});

test("fail(): level otomatis dari jenis error (user=info, sementara=warn, bug=error)", () => {
  const out = cap(); logger.fail("CMD", new Error("KUOTA")); logger.fail("AI", new Error("BUSY")); logger.fail("CMD", new TypeError("t"));
  assert.deepEqual(out.map((o) => o.r.level), ["info", "warn", "error"]);
});

test("peredam duplikat & swallow() tidak menelan error diam-diam", async () => {
  const out = []; logger.configure({ level: "debug", dedupeMs: 60000, sink: (t, r) => out.push({ t, r }) }); logger._resetDedupe();
  for (let i = 0; i < 5; i++) logger.warn("AI", "Ollama mati", { code: "OLLAMA_DOWN" });
  assert.equal(out.length, 1, "5 kejadian identik -> 1 baris");
  logger.configure({ dedupeMs: 0 });
  await Promise.reject(new Error("react gagal")).catch(logger.swallow("react"));
  assert.match(out.at(-1).t, /\[DEBUG\] \[SWALLOWED\] react: react gagal/);
});

test("parseStack mengabaikan frame node: dan node_modules", () => {
  const f = appFrames("Error: x\n    at a (node:internal/x:1:1)\n    at b (/proj/node_modules/p/i.js:2:2)\n    at async c (file:///proj/index.js:10:5)");
  assert.equal(f.length, 1); assert.equal(f[0].line, 10);
});
