# Daftar perintah

> Dibuat otomatis dari kode (`npm run docs:commands`) — menu di bawah adalah teks yang sama dengan `.menu`. Awalan perintah: `.`.
> Total **183** perintah terdaftar dan **24** alias.

## Menu pengguna

```text
🤖 Bot AI

AI
.ai, .code, .cari, .persona, .reset

Tulis & bahasa (bisa balas pesan)
.terjemah, .ringkas, .perbaiki, .jelaskan, .pantun, .puisi, .caption, .ide, .email

Gambar
.img, .qr, .ssweb

Info
.cuaca, .gempa, .sholat, .kurs, .kripto, .jam

Alat
.hitung, .pendekin, .base64, .password, .acak, .pilih, .dadu, .koin

Catatan & pengingat
.catat, .catatan, .hapuscatatan, .ingatkan, .pengingat, .batalingat

Suara 🎙️
.vn, .vai, .efek, .ubahsuara (balas VN), .efeklist, .suara

Sandbox coding 💻 (khusus owner/terpercaya, chat pribadi)
Tag/balas file kode atau .zip lalu tulis "jalankan", "cek", atau "tambahkan fitur ..." (atau .jalankanfile, .cekfile, .ubahfile, .diff, .balikkan)
.coding <tugas> (agen otonom), .jalankan <kode>, .shell <perintah>, .ws, .ambil, .lihatws, .simpanws, .zipws, .hapusws, .cekruntime, .izinkode, .sandbox, .idku

Studio: buat file & gambar sendiri 🗂️ (bisa juga tulis biasa: "buatkan surat izin dalam bentuk pdf")
.buat, .buatpdf, .buatword, .buatexcel, .buatppt, .revisi, .kodefile, .buatfile, .topdf, .fileku, .kirimfile <url>
.desain, .poster, .ucapan, .quote, .sertifikat, .kartunama, .banner, .logo, .wallpaper, .grafik, .meme

.berhenti / .langganan — atur penerimaan siaran

Suara tanpa command 🎙️ (cukup bilang)
"kirim vn: halo semuanya", "buatkan vn sapa aku dong", "bacain ini pakai suara" (balas pesan), "ubah suaramu jadi manis / lembut / cowok", "lebih pelan", "balas pakai suara aja" / "balas pakai teks aja". Suara bawaan: lembut & manis. Pengaturan tiap pengguna berbeda (.suaraku).

Sistem, GitHub & privasi 🐙
.sistem, .bantuan <topik>, .github (upload dengan kode izin), .kodegh, .gaya, .privasi, .riwayatku, .eksporku

Akunmu 👤 (data & kuota harian milikmu sendiri)
.profil, .kuota, .namaku, .bahasa, .datasaya, .hapusdatasaya

Pemahaman dalam 🧠 (dokumen panjang dibaca bertahap & diingat; pencarian paham arti)
.petakode, .indeks, .ringkasanchat, .lupakanbacaan

Ilmu sendiri 📚 (bot belajar dari kamu)
.ajari <tanya> | <jawab>, .simpan (teks/dokumen), .pengetahuan, .hapuspengetahuan

Media 📎 (kirim foto/video/voice note/dokumen/link/lokasi di chat pribadi = otomatis dibaca, lalu bilang mau diedit apa)
.lihat, .baca, .ocr, .soal, .tgambar, .edit, .stiker, .toimg, .mp3, .ringkaslink

Otak pintar 🧠
.pikir, .rangkum (grup), .baca (PDF), .ingat, .ingatan, .lupa

AI cloud 🌐
.lihat (kirim/balas gambar), .dengar (balas VN), .gantisuara
Kirim voice note di chat pribadi = ngobrol lewat suara

Lainnya
.berita, .kamus, .konversi, .bmi, .tebakangka, .infogrup, .tagall

.status, .ping
Di chat pribadi, langsung kirim pesan saja.
```

## Menu owner

```text
👑 Kontrol owner
Tidak dibalas sama sekali: chat yang kamu arsipkan, bisukan, atau blokir (di WhatsApp) otomatis disenyapkan.
.statuschat, .arsip / .bukaarsip, .bisukan / .bukabisu, .blokir / .bukablokir, .senyap / .bukasenyap, .botgrup

Pengaturan: .istirahat, .pemeliharaan, .pergi / .kembali, .sambutan, .siaran, .aistatus, .update
Pengguna & kuota: .vip, .unvip, .setkuota, .resetkuota, .cekuser, .daftaruser, .hapususer
Pantau: .statistik, .cekdiri, .errorlog, .hapuscache, .sandbox, .izinkode
Arsip pengguna: .riwayat, .aktivitas, .folder, .ekspor, .caririwayat <kata>
Aksi WhatsApp tanpa command: ketik biasa, mis. "ganti nama profil jadi ...", "pasang status: ...", "gabung ke grup <tautan>", "ganti deskripsi grup ..." — lihat .aksiwa
```

## Perintah baru di rilis 2.0

| Perintah | Siapa | Fungsi |
|---|---|---|
| `.aistatus` | owner | ringkasan status AI: Ollama, model aktif, antrean, RAM/CPU, waktu respons, pergantian model |
| `.update` | owner | `cek` · `rencana` · `ya <kode>` · `backup` · `rollback` · `restart` — update aman dengan konfirmasi ([tutorial](tutorial/16-update-project.md)) |
| `.reset` | semua | menghapus ingatan percakapan **dan membatalkan** permintaan AI yang sedang berjalan/menunggu |

## Alias

| Alias | Menjadi |
|---|---|
| `.agen` | `.coding` |
| `.bukasenyap` | `.unban` |
| `.crypto` | `.kripto` |
| `.dokumen` | `.buat` |
| `.editfile` | `.ubahfile` |
| `.eksekusi` | `.jalankan` |
| `.excel` | `.buatexcel` |
| `.gambar` | `.img` |
| `.help` | `.menu` |
| `.kode` | `.code` |
| `.pdf` | `.buatpdf` |
| `.periksafile` | `.cekfile` |
| `.ppt` | `.buatppt` |
| `.run` | `.jalankan` |
| `.runfile` | `.jalankanfile` |
| `.search` | `.cari` |
| `.senyap` | `.ban` |
| `.sh` | `.shell` |
| `.ss` | `.ssweb` |
| `.tanya` | `.ai` |
| `.translate` | `.terjemah` |
| `.tulisdok` | `.buat` |
| `.waktu` | `.jam` |
| `.word` | `.buatword` |

## Semua nama perintah terdaftar

`_link` · `_lokasi` · `_media` · `_revisi` · `_vc` · `acak` · `ai` · `aistatus` · `ajari` · `aksiwa` · `aktivitas` · `ambil` · `arsip` · `baca` · `bahasa` · `balikkan` · `ban` · `banner` · `bantuan` · `base64` · `batalingat` · `berhenti` · `berita` · `bisukan` · `blokir` · `bmi` · `botgrup` · `buat` · `buatcsv` · `buatexcel` · `buatfile` · `buathtml` · `buatpdf` · `buatppt` · `buattxt` · `buatword` · `bukaarsip` · `bukabisu` · `bukablokir` · `cabutkode` · `caption` · `cari` · `caririwayat` · `catat` · `catatan` · `cekdiri` · `cekfile` · `cekruntime` · `cekuser` · `code` · `coding` · `cuaca` · `dadu` · `daftaruser` · `datasaya` · `dengar` · `desain` · `diff` · `edit` · `efek` · `efeklist` · `ekspor` · `eksporku` · `email` · `errorlog` · `fileku` · `folder` · `gantisuara` · `gaya` · `gempa` · `github` · `grafik` · `hapuscache` · `hapuscatatan` · `hapusdatasaya` · `hapusfile` · `hapuspengetahuan` · `hapususer` · `hapusws` · `hitung` · `ide` · `idku` · `img` · `indeks` · `infogrup` · `ingat` · `ingatan` · `ingatkan` · `istirahat` · `izinkode` · `jalankan` · `jalankanfile` · `jam` · `jangansimpan` · `jelaskan` · `kamus` · `kartunama` · `kembali` · `kirimfile` · `kodefile` · `kodegh` · `koin` · `konversi` · `kripto` · `kuota` · `kurs` · `langganan` · `lihat` · `lihatws` · `logo` · `lupa` · `lupakanbacaan` · `meme` · `menu` · `menuowner` · `mp3` · `namaku` · `ocr` · `pantun` · `password` · `pemeliharaan` · `pendekin` · `pengetahuan` · `pengingat` · `perbaiki` · `pergi` · `persona` · `petakode` · `pikir` · `pilih` · `ping` · `poster` · `privasi` · `profil` · `puisi` · `qr` · `quote` · `rangkum` · `reset` · `resetkuota` · `revisi` · `ringkas` · `ringkasanchat` · `ringkaslink` · `riwayat` · `riwayatku` · `sambutan` · `sandbox` · `sertifikat` · `setkuota` · `shell` · `sholat` · `siaran` · `simpan` · `simpanws` · `sistem` · `soal` · `ssweb` · `statistik` · `status` · `statuschat` · `stiker` · `suara` · `suaraku` · `tagall` · `tebak` · `tebakangka` · `terjemah` · `tgambar` · `toimg` · `topdf` · `ubahfile` · `ubahsuara` · `ucapan` · `unban` · `unvip` · `update` · `vai` · `vip` · `vn` · `wallpaper` · `ws` · `zipws`

> Perintah khusus owner tidak dibalas apa pun untuk non-owner (disengaja); kejadiannya tercatat di log sebagai `OWNER_ONLY_DENIED`.
