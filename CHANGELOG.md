# Changelog

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/); versi mengikuti SemVer.

## [2.0.0] — 2026-12

### Ditambahkan
- **Smart Model Router** berbasis maksud, riwayat, dan RAM (`ai/router.js`), termasuk deteksi beberapa pertanyaan dan pertanyaan lanjutan.
- **Single Active Inference**: antrean 1 inferensi dengan prioritas, penjadwalan afinitas model, pembatalan, kedaluwarsa (`ai/queue.js`); pencegah inferensi ganda.
- **ModelManager** (`ai/models.js`): unload + verifikasi lewat `/api/ps`, rantai fallback sadar RAM, backoff eksponensial, bongkar saat idle, riwayat pergantian.
- **Monitor RAM/CPU** (`ai/monitor.js`) dengan peringatan `RAM_LOW`/`RAM_CRITICAL`.
- **Dashboard** (`/dashboard`) dan endpoint `/dashboard/data`; perintah owner `.aistatus`.
- **Logger terstruktur** (`logger.js`): lokasi `file:baris:kolom`, kode, penyebab, saran, penyamaran data sensitif; dokumentasi `LOGGING.md`.
- **Penjaga pesan** (`msgguard.js`): deduplikasi ID pesan (TTL + batas ukuran) dan antrean per pengguna.
- **Sistem update aman** (`updater.js`, `tools/update.mjs`, `.update`): cek versi, rencana, backup, rollback otomatis/manual.
- Dokumentasi baru: `README.md`, `docs/` (tutorial 18 langkah, API, konfigurasi, mesin AI, perintah), aset visual (`docs/assets/`).
- Alat audit aman (`tools/audit/`): skenario percakapan dan semua command dengan sock & Ollama palsu di folder sementara.

### Diubah
- API internal pindah ke port **8788** (8787 milik VPS Control Center).
- Pesan beruntun dalam cooldown atau saat permintaan sebelumnya berjalan kini **diantrekan** (sebelumnya dibuang diam-diam).
- Reaksi ✅ dikirim **setelah** balasan terkirim; sapaan murni setelah pesan sambutan tidak dijawab dua kali.
- `.reset` juga **membatalkan** permintaan AI yang berjalan/menunggu dan tidak diantre di belakangnya.
- Pesan error ke pengguna membedakan AI tidak tersedia, timeout, dan antrean penuh.
- `ai.maxInputChars` 2000 → 4000; jawaban kode yang terpotong ditutup rapi.
- Unit systemd: `StartLimitIntervalSec` dipindah ke `[Unit]` (sebelumnya diabaikan), `UMask=0077`, `After=ollama.service`.
- `config.json` kembali di `.gitignore`; tersedia `config.example.json`.

### Diperbaiki
- `<think>` yang tak tertutup (terpotong batas token) bocor ke pengguna.
- Prompt terstruktur dipotong diam-diam; sekarang diserahkan ke jalur lama bila terlalu besar.
- Perintah yang selesai tanpa balasan, perintah tak dikenal, dan perintah owner untuk non-owner kini tercatat.
- Ratusan `catch` kosong kini dicatat (penting: WARN/ERROR; kosmetik: DEBUG).
- Validasi `node --check` pada pohon rilis diperketat (Node 22 dapat meloloskan ESM rusak tanpa `"type":"module"`).
- Ukuran/izin memori AI dan token API (600); jalur `ai-memory.json` tidak lagi tertimpa konfigurasi.

### Keamanan
- API hanya loopback + token + batas laju + batas tebakan token + CSP ketat pada dashboard.
- Pembaruan menolak arsip dengan symlink/`../`, memeriksa SHA-256, dan tidak menyentuh `config.json`/`session/`/`data/`.

### Pengujian
- Test otomatis (`npm test`) dengan Ollama simulasi; audit alur 19 skenario dan audit 176 command (`npm run audit:flow`, `npm run audit:cmds`).
- **Belum diuji**: Ollama dan model asli, koneksi WhatsApp/Baileys nyata, Docker build, VPS Debian 13 sungguhan.

## [1.0.0]
- Rilis awal bot WhatsApp AI (Baileys, model lokal GGUF, cloud, 180+ perintah).
