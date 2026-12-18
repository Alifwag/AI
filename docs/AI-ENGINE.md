# Mesin AI: router, antrean, dan manajemen model

Dokumen ini menjelaskan **yang benar-benar diimplementasikan** di `ai/`. Titik masuk tunggal dari bot adalah `askAI0()` di `index.js` → `createBrain().ask()` (`ai/index.js`).

## 1. Alur satu permintaan

1. **`plan()`** (sinkron, tanpa inferensi): memotong input chat > `ai.maxInputChars`, koreksi typo lewat kamus (`ai/correct.js`), lalu `routeIntent()`.
2. **Penggabungan permintaan identik** (`ai.coalesce`): permintaan sama persis yang sedang berjalan tidak diinferensi dua kali.
3. **Antrean** (`ai/queue.js`): satu tugas berjalan; yang lain menunggu menurut prioritas.
4. **`work()`**: menyusun prompt (sistem + riwayat + pesan) dalam anggaran konteks, memanggil `generate()`.
5. **`generate()`**: mengambil rantai model dari `ModelManager`, memastikan hanya satu model termuat, memanggil Ollama (`/api/chat`, `think:false` untuk Qwen3.x), dengan timeout, retry, fallback.
6. Hasil disimpan ke memori (pesan asli + versi terkoreksi) dan dikembalikan; jika semua gagal `ask()` mengembalikan `null` sehingga `askAI0` memakai jalur lama (cloud / model lokal).

## 2. Router (`ai/router.js`)

Memutuskan `light`, `main`, atau `coder` dari **maksud**, bukan panjang:

| Sinyal | Hasil |
|---|---|
| blok ```` ``` ````, stack trace, kata error/bug/crash, "buat/perbaiki … kode/fungsi/script", "bikin bot/aplikasi …", "jelaskan kode …" | `coder` |
| pesan pendek setelah topik kode (konteks) | `coder` (lanjutan topik) |
| sapaan/ucapan terima kasih, pesan ≤ 4 kata tanpa pertanyaan, koreksi kalimat | `light` |
| pertanyaan lanjutan ("terus?", "lanjut") dengan riwayat | `main` (tidak pernah `light`) |
| lebih dari satu pertanyaan, analisis/perbandingan, > 700 karakter | `main` (+ anggaran token lebih besar, instruksi "jawab semua") |
| selain itu | `main` |

Tugas *stateless* (ringkasan, terjemahan, dokumen) tidak pernah ke `light`. Pemanggil dapat memaksa peran (`tag: "code"`, `role`).

## 3. Antrean (`ai/queue.js`)

- Konkurensi **1** (kunci inferensi global).
- **Prioritas**: owner > pengguna > latar belakang (`background`, mis. ringkasan otomatis).
- **Afinitas model**: dalam prioritas yang sama, tugas bermodel sama dengan yang aktif didahulukan agar tidak bolak-balik memuat model — dibatasi `maxSkips` dan 15 detik supaya tidak ada yang kelaparan.
- **Pembatalan**: `brain.cancel(key)` (dipanggil `.reset`) membatalkan yang menunggu dan menghentikan yang berjalan (koneksi ke Ollama ditutup).
- **Kedaluwarsa**: menunggu > `ai.queueWaitSec` dibuang (`QUEUE_TIMEOUT` → pesan "AI lagi ramai").
- **Penuh**: > `ai.queueMax` ditolak segera (`QUEUE_FULL`); owner tidak ditolak.

## 4. Manajemen model (`ai/models.js`)

- **Satu model termuat**: sebelum memakai model X, `ensureSingleActive()` membaca `/api/ps`, membongkar model lain (`/api/generate` dengan `keep_alive:0`) dan **memverifikasi** lewat `/api/ps`. Bila masih termuat, dicatat `MODEL_UNLOAD_UNVERIFIED`. `keep_alive:0` tidak dianggap menyelesaikan semua masalah; karena itu ada verifikasi dan `OLLAMA_MAX_LOADED_MODELS=1` di service Ollama.
- **Rantai fallback** per peran: `light: light→main→coder`, `main: main→coder→light`, `coder: coder→main→light`, `deep: deep→main→coder→light`.
- **Sadar RAM**: model yang tidak muat (`ukuran × 1,1 + ai.ram.reserveMB` > RAM tersedia + model yang akan dibongkar) diturunkan ke belakang (`LOW_MEMORY_DOWNGRADE`).
- **Backoff**: kegagalan beruntun menunda model 45 dtk → 90 dtk → … maks 10 mnt; sukses mereset. 404 (belum di-pull) ditunda lebih lama.
- **Kegagalan memuat** (HTTP 5xx): model dibongkar dan dialihkan.
- **Idle-unload**: tanpa inferensi selama `ai.idleUnloadSec`, model dibongkar (dijalankan di dalam antrean agar tidak berebut dengan inferensi).
- **Riwayat** pergantian dan permintaan terakhir disimpan di memori (untuk dashboard).

## 5. Monitor (`ai/monitor.js`)

Sampling tiap `ai.ram.intervalSec`: RAM tersedia (`MemAvailable`), CPU, beban, RSS bot, swap. Peringatan `RAM_LOW` (< `warnAvailMB`) dan `RAM_CRITICAL` (< `critAvailMB`), diulang paling cepat tiap 5 menit kecuali kondisi memburuk. Mati dengan `NOVA_RAM_MONITOR=off` atau `ai.ram.monitor:false`.

## 6. Memori (`ai/memory.js`)

Kunci = chat (pribadi) atau `grup:pengirim`; `#code`/`#agen` untuk mode khusus. Pesan **asli** disimpan; kunci API, token, kata sandi, dan nomor kartu disamarkan. Dibatasi jumlah chat, pesan, panjang, ukuran berkas (2 MB), dan TTL; ditulis atomik, izin 600. Riwayat dipakai bersama semua model, sehingga konteks utuh saat model berganti.

## 7. Batasan yang jujur

- Kualitas bahasa Indonesia model 0.8B belum diuji dengan model asli; itu sebabnya hanya dipakai untuk sapaan/koreksi sederhana.
- Perkiraan RAM/disk adalah perkiraan; ukur di server Anda (`bash healthcheck.sh`).
- Ringkasan percakapan otomatis memakai antrean yang sama (prioritas rendah) dan dapat menunda balasan sesaat.
