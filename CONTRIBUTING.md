# Berkontribusi

Terima kasih! Panduan singkat agar perubahan aman dan mudah ditinjau.

## Persiapan
```bash
npm install --no-audit --no-fund || npm install --no-audit --no-fund --legacy-peer-deps
cp config.example.json config.json     # jangan di-commit
npm test
```
Node.js 22+. Test tidak membutuhkan Ollama atau WhatsApp (memakai server Ollama palsu `ai/test/fake-ollama.js`).

## Aturan
- **Jangan** commit `config.json`, `session/`, `data/`, `pengguna/`, token, atau kunci.
- Jangan membuat koneksi WhatsApp kedua atau menjalankan dua instance bot.
- Port: 8787 milik VPS Control Center (jangan dipakai), 8788 API/dashboard Nova, 11434 Ollama.
- Perubahan sekecil mungkin; jangan menghapus fitur lama tanpa alasan. Jangan mengubah pesan bot yang tidak berkaitan.
- Jangan menelan error: pakai `logger` (`logger.fail`, `logger.swallow("tag")`) agar lokasi sumber tercatat.
- Jangan menaikkan batas/timeout test hanya agar lulus; perbaiki penyebabnya.

## Alur
1. Buat cabang, ubah kode **dan** tambahkan test untuk bug/fitur.
2. Jalankan:
   ```bash
   npm test                  # semua test unit/integrasi
   npm run audit:flow        # 19 skenario percakapan (index.js asli, sock & Ollama palsu)
   npm run audit:cmds        # semua command (opsional, lama)
   ```
3. Bila memengaruhi dokumentasi: `npm run docs:assets` (gambar) dan `npm run docs:commands` (daftar perintah), lalu pastikan `npm test` (termasuk pemeriksaan dokumentasi) lulus.
4. Perbarui `CHANGELOG.md`.

## Gaya
- ESM, tanpa dependency baru kecuali benar-benar perlu.
- Modul kecil dan bisa diuji; fungsi murni dipisah dari I/O.
- Komentar menjelaskan *mengapa*, bukan *apa*.

## Melaporkan bug
Sertakan blok log (lokasi `file:baris:kolom`, `Code`), versi (`package.json`), dan langkah mengulang. **Hapus** token, nomor telepon, dan isi percakapan dari log.
