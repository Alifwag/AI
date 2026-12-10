import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { correctText } from "../correct.js";
import { routeIntent } from "../router.js";
import { ChatMemory, redact } from "../memory.js";
import { resolveConfig } from "../config.js";
import { TaskQueue } from "../queue.js";

test("koreksi: contoh dari spesifikasi", () => {
  assert.equal(correctText("gw mau bkin bot wa").text.toLowerCase(), "saya mau bikin bot whatsapp");
  assert.equal(correctText("knp error trus").text.toLowerCase(), "kenapa error terus");
  assert.equal(correctText("gmn cra install").text.toLowerCase(), "bagaimana cara install");
});
test("koreksi: kode, URL, identifier, singkatan huruf besar tidak diubah", () => {
  const s = "gw pake `ga ada` di index.js http://a.com/ga WA API_KEY v2.0";
  const r = correctText(s).text;
  assert.ok(r.includes("`ga ada`") && r.includes("index.js") && r.includes("http://a.com/ga") && r.includes("API_KEY") && r.includes(" WA "));
  assert.ok(r.startsWith("saya pakai"));
});
test("koreksi: teks bersih tidak berubah, istilah teknis fuzzy", () => {
  const clean = "Tolong jelaskan cara kerja server ini.";
  assert.deepEqual([correctText(clean).text, correctText(clean).changed], [clean, 0]);
  assert.match(correctText("javascrpt error").text, /javascript/);
  assert.equal(correctText("tokoh terkenal").text, "tokoh terkenal"); // jangan jadi "token"
});
test("router: kode / debug / lanjutan", () => {
  assert.equal(routeIntent("kenapa error terus").role, "coder");
  assert.equal(routeIntent("buatkan fungsi javascript untuk balik string").role, "coder");
  assert.equal(routeIntent("```js\nconsole.log(1)\n```").role, "coder");
  assert.equal(routeIntent("bagaimana cara install", { lastRole: "coder" }).role, "coder");
  assert.equal(routeIntent("bagaimana cara install?").role, "main");
});
test("router: sederhana, koreksi, umum, kompleks (bukan sekadar panjang)", () => {
  assert.equal(routeIntent("halo").role, "light");
  assert.equal(routeIntent("oke makasih ya").role, "light");
  assert.equal(routeIntent("perbaiki kalimat ini: aku mau pergi kepasar").role, "light");
  assert.equal(routeIntent("apa ibu kota Prancis").role, "main");
  assert.equal(routeIntent("bandingkan kelebihan dan kekurangan kuliah di luar negeri vs dalam negeri").intent, "complex");
  assert.equal(routeIntent("a ".repeat(200) + "cerita lucu tentang kucing").intent, "general"); // panjang saja bukan alasan
});
test("memori: isolasi, batas, redaksi, persist, hapus", () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mem-")), "m.json");
  const m = new ChatMemory({ file: f, maxChats: 3, maxMessages: 4, maxMessageChars: 50 });
  m.add("a", "user", "halo dari A password: rahasia123"); m.add("a", "assistant", "hai A");
  m.add("b", "user", "halo dari B"); 
  assert.ok(!m.window("a").some((x) => x.content.includes("B")));
  assert.ok(!JSON.stringify([...m.chats]).includes("rahasia123"));
  for (let i = 0; i < 10; i++) m.add("a", i % 2 ? "assistant" : "user", "x".repeat(200));
  assert.ok(m.chats.get("a").m.length <= 4 && m.chats.get("a").m[0].t.length <= 50);
  for (const k of ["c", "d", "e"]) m.add(k, "user", "z");
  assert.ok(m.chats.size <= 3 && !m.chats.has("a"));
  m.add("p", "user", "asli: gw bkin", "saya bikin"); m.flush();
  const m2 = new ChatMemory({ file: f });
  assert.equal(m2.chats.get("p").m[0].t, "asli: gw bkin"); // pesan asli tersimpan
  assert.equal(m2.window("p")[0].content, "saya bikin");
  assert.ok(m2.clear("p") && !m2.has("p"));
  assert.equal(redact("kartu 4111 1111 1111 1111 key sk-abcdefghijklmnop1234"), "kartu [nomor] key [kunci]");
});
test("config: Ollama & API dipaksa lokal", () => {
  assert.equal(resolveConfig({ baseUrl: "http://10.0.0.5:11434/v1" }).enabled, false);
  assert.equal(resolveConfig({ api: { host: "0.0.0.0" } }).api.host, "127.0.0.1");
  assert.equal(resolveConfig({}).enabled, true);
});
test("antrean: konkurensi 1, prioritas, BUSY", async () => {
  const q = new TaskQueue({ max: 3 }); const order = []; let running = 0, peak = 0;
  const job = (n) => async () => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 20)); order.push(n); running--; };
  const ps = [q.run(job(1)), q.run(job(2)), q.run(job(3), { priority: 10 })];
  await assert.rejects(q.run(job(4)), { code: "BUSY" });
  await Promise.all(ps);
  assert.equal(peak, 1); assert.deepEqual(order, [1, 3, 2]);
});
