// Penjaga pesan masuk: (1) deduplikasi berdasarkan ID pesan (TTL + batas ukuran), (2) antrean per pengguna
// agar pesan yang datang saat permintaan sebelumnya masih diproses tidak hilang.
export function createMessageGuard({ ttlMs = 10 * 60 * 1000, max = 5000 } = {}) {
  const seen = new Map(); // kunci -> waktu pertama terlihat (urutan penyisipan = urutan waktu)
  const stats = { duplicates: 0 };
  const keyOf = (m) => (m?.key?.id ? `${m.key.remoteJid || ""}|${m.key.participant || ""}|${m.key.id}` : null);
  return {
    stats,
    /** true bila pesan ini sudah pernah diproses dalam TTL (mis. dikirim ulang Baileys setelah reconnect). */
    isDuplicate(m, now = Date.now()) {
      const k = keyOf(m);
      if (!k) return false;
      const t = seen.get(k);
      if (t !== undefined && now - t < ttlMs) { stats.duplicates++; return true; }
      seen.delete(k); seen.set(k, now);
      for (const [kk, tt] of seen) { if (seen.size > max || now - tt > ttlMs) seen.delete(kk); else break; }
      return false;
    },
    get size() { return seen.size; },
  };
}

export function createUserQueue({ maxPending = 3, ttlMs = 10 * 60 * 1000 } = {}) {
  const q = new Map(); // sender -> [{ item, at, notified }]
  return {
    /** Masukkan item; mengembalikan posisi (1..maxPending) atau 0 bila penuh/dinonaktifkan. */
    push(sender, item, now = Date.now()) {
      if (maxPending <= 0) return 0;
      const a = (q.get(sender) || []).filter((e) => now - e.at < ttlMs);
      if (a.length >= maxPending) { q.set(sender, a); return 0; }
      a.push({ item, at: now }); q.set(sender, a);
      return a.length;
    },
    /** Ambil item berikutnya yang belum kedaluwarsa. */
    shift(sender, now = Date.now()) {
      const a = q.get(sender) || [];
      while (a.length) { const e = a.shift(); if (now - e.at < ttlMs) { if (!a.length) q.delete(sender); return e.item; } }
      q.delete(sender); return null;
    },
    size: (sender) => (q.get(sender) || []).length,
    get total() { let n = 0; for (const a of q.values()) n += a.length; return n; },
  };
}

const GREETING = /^\s*(h+a+i+|h+a+l+o+|hi+|hey+|hello|p|ping|assalamualaikum|selamat (pagi|siang|sore|malam)|hai nova|halo nova)(\s+\w+)?\s*[!.?]*\s*$/i;
/** Sapaan murni tanpa pertanyaan (dipakai agar sapaan setelah pesan sambutan tidak dijawab dua kali). */
export const isPureGreeting = (t) => String(t || "").length <= 40 && GREETING.test(String(t || ""));
