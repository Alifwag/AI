import test from "node:test";
import assert from "node:assert/strict";
import { createMessageGuard, createUserQueue, isPureGreeting } from "../../msgguard.js";

const msg = (id, jid = "628@s.whatsapp.net", p = "") => ({ key: { id, remoteJid: jid, participant: p } });

test("dedup: ID yang sama dalam TTL = duplikat; beda chat/peserta bukan duplikat", () => {
  const g = createMessageGuard({ ttlMs: 1000, max: 100 }); const t = 1_000_000;
  assert.equal(g.isDuplicate(msg("A"), t), false); assert.equal(g.isDuplicate(msg("A"), t + 10), true);
  assert.equal(g.isDuplicate(msg("A", "other@g.us"), t), false, "chat berbeda"); assert.equal(g.isDuplicate(msg("A", "628@s.whatsapp.net", "p1"), t), false, "peserta berbeda");
  assert.equal(g.isDuplicate({ key: {} }, t), false, "tanpa ID tidak diblokir"); assert.equal(g.stats.duplicates, 1);
});
test("dedup: kedaluwarsa setelah TTL & ukuran cache dibatasi (tanpa kebocoran memori)", () => {
  const g = createMessageGuard({ ttlMs: 1000, max: 50 }); let t = 5_000_000;
  g.isDuplicate(msg("X"), t); assert.equal(g.isDuplicate(msg("X"), t + 1500), false, "lewat TTL -> boleh diproses lagi");
  for (let i = 0; i < 5000; i++) g.isDuplicate(msg("id" + i), t + 2000);
  assert.ok(g.size <= 51, "ukuran tetap <= max: " + g.size);
  for (let i = 0; i < 100; i++) g.isDuplicate(msg("old" + i), t); // sudah lewat TTL saat diperiksa
  g.isDuplicate(msg("trigger"), t + 99999); assert.ok(g.size <= 2, "entri kedaluwarsa dibersihkan: " + g.size);
});
test("antrean per pengguna: urutan FIFO, batas, TTL, terpisah antar pengguna", () => {
  const q = createUserQueue({ maxPending: 2, ttlMs: 1000 }); const t = 9_000_000;
  assert.equal(q.push("a", 1, t), 1); assert.equal(q.push("a", 2, t), 2); assert.equal(q.push("a", 3, t), 0, "penuh");
  assert.equal(q.push("b", 9, t), 1, "pengguna lain tidak terpengaruh");
  assert.equal(q.shift("a", t + 10), 1); assert.equal(q.shift("a", t + 10), 2); assert.equal(q.shift("a", t + 10), null);
  q.push("c", "lama", t); assert.equal(q.shift("c", t + 5000), null, "kedaluwarsa dibuang"); assert.equal(q.total, 1);
  assert.equal(createUserQueue({ maxPending: 0 }).push("z", 1), 0, "dinonaktifkan");
});
test("sapaan murni vs sapaan + pertanyaan", () => {
  for (const g of ["Hai", "halo", "Halo Nova", "hai nova!", "Selamat pagi", "p", "Assalamualaikum"]) assert.equal(isPureGreeting(g), true, g);
  for (const g of ["Hai, jelaskan apa itu API", "halo bisa bantu?", "hai nova tolong buatkan kode", ".menu", "apa kabar hari ini ya teman"]) assert.equal(isPureGreeting(g), false, g);
});
