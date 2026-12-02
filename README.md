◈ AI LOCAL + WHATSAPP BOT

<p align="center">
  **An Intelligent WhatsApp Assistant Powered by Local AI**"NODE.JS" · "BAILEYS" · "LOCAL LLM" · "WHISPER" · "PTERODACTYL"

</p><p align="center">
  <img src="https://img.shields.io/badge/Platform-Pterodactyl-blue?style=flat-square" />
  <img src="https://img.shields.io/badge/Runtime-Node.js-green?style=flat-square" />
  <img src="https://img.shields.io/badge/AI-Local%20First-purple?style=flat-square" />
  <img src="https://img.shields.io/badge/WhatsApp-Baileys-25D366?style=flat-square" />
</p>«Satu proses. Satu server. Banyak kemampuan.

Asisten WhatsApp dengan dukungan AI lokal, pemrosesan media, suara, dokumen, coding sandbox, penyimpanan pengetahuan, manajemen pengguna, hingga integrasi GitHub. Dirancang untuk berjalan langsung di server Pterodactyl tanpa harus bergantung pada layanan AI berbayar.»

---

◇ DAFTAR ISI

- "Tentang Project" (#-tentang-project)
- "Fitur Utama" (#-fitur-utama)
- "Instalasi Pterodactyl" (#-instalasi-pterodactyl)
- "Konfigurasi" (#-konfigurasi)
- "Perintah WhatsApp" (#-perintah-whatsapp)
- "Fitur AI Cloud" (#-ai-cloud-opsional)
- "Mode Mandiri" (#-mode-mandiri-local-ai)
- "Pemrosesan Media" (#-media-pintar)
- "Studio Dokumen dan Gambar" (#-studio-dokumen--gambar)
- "Sandbox Coding" (#-sandbox-coding)
- "Pemahaman Dokumen dan Pengetahuan" (#-pemahaman-dokumen--memori)
- "Sistem Pengguna dan Kuota" (#-sistem-pengguna--kuota)
- "Privasi dan Keamanan" (#-privasi--keamanan)
- "Integrasi GitHub" (#-integrasi-github)
- "Sistem Suara" (#-sistem-suara)
- "Kontrol Owner" (#-kontrol-owner)
- "Pemecahan Masalah" (#-pemecahan-masalah)
- "Keterbatasan Sistem" (#-keterbatasan-sistem)

---

◇ TENTANG PROJECT

AI Local + WhatsApp Bot adalah asisten berbasis WhatsApp yang menggabungkan berbagai kemampuan dalam satu aplikasi Node.js.

Project ini menggunakan pendekatan Local First, yaitu mengutamakan pemrosesan AI langsung di server sendiri tanpa API eksternal sebagai ketergantungan utama.

Prinsip pengembangan

- ◈ Private: Data dan pemrosesan dapat dikelola sendiri.
- ◈ Local First: Model AI berjalan di server sendiri.
- ◈ Modular: Fitur tambahan dapat diaktifkan sesuai kebutuhan.
- ◈ Efficient: Penggunaan resource disesuaikan dengan spesifikasi server.
- ◈ Automated: Banyak tugas dapat dilakukan hanya melalui chat WhatsApp.
- ◈ Flexible: Mendukung AI lokal maupun AI cloud.

Arsitektur sederhana

             WHATSAPP USER
                   |
                   v
             BAILEYS CLIENT
                   |
                   v
             MESSAGE HANDLER
                   |
          +--------+--------+
          |        |        |
          v        v        v
        LOCAL    MEDIA    COMMAND
         AI     ENGINE    HANDLER
          |        |        |
          +--------+--------+
                   |
                   v
             DATA STORAGE
                   |
          +--------+--------+
          |        |        |
          v        v        v
         AI DB   DOCUMENTS  SANDBOX
                   |
                   v
             WHATSAPP REPLY

---

◇ FITUR UTAMA

Kategori| Kemampuan
AI| Chat, coding, pencarian, penalaran
Local LLM| Qwen 0.5B, 1.5B, 3B
Voice| TTS, Whisper, voice changer
Vision| OCR, deskripsi gambar, video
Documents| PDF, DOCX, XLSX, PPTX, TXT
Studio| Membuat dokumen, tabel, presentasi, poster
Coding| Sandbox, eksekusi kode, debugging
Memory| Ingatan jangka panjang dan knowledge base
GitHub| Upload file dan integrasi repository
Utilities| Cuaca, kurs, gempa, kalkulator, waktu
Management| Owner, VIP, kuota, moderasi
Privacy| Data per pengguna dan pengelolaan riwayat

---

◇ INSTALASI PTERODACTYL

1. Upload project

Upload seluruh file berikut ke server:

index.js
package.json
config.json
.npmrc

Pastikan file ".npmrc" ikut ter-upload.

2. Konfigurasi bot

Buka "config.json", lalu isi nomor WhatsApp bot:

{
  "botNumber": "628123456789"
}

Gunakan format nomor internasional tanpa tanda "+".

3. Pengaturan Egg

Gunakan konfigurasi berikut:

Pengaturan| Nilai
Egg| Node.js
Runtime| Node 20 atau 22
Image| Debian / Ubuntu
Alpine| Tidak disarankan
JS_FILE| index.js

Startup command alternatif:

npm install && node index.js

Jika Egg sudah melakukan instalasi otomatis, tidak perlu menjalankan "npm install" dua kali.

4. Jalankan server

Klik Start pada panel Pterodactyl.

Pada proses pertama:

- Model AI akan diunduh otomatis.
- Ukuran model sekitar 0.4 GB untuk 0.5B dan 1.1 GB untuk 1.5B.
- Bot akan menampilkan kode pairing.

Contoh:

KODE PAIRING: XXXX-XXXX

Masukkan kode melalui:

WhatsApp
  > Perangkat tertaut
  > Tautkan perangkat
  > Tautkan dengan nomor telepon

5. Mulai menggunakan bot

Setelah terhubung, kirim pesan ke nomor bot.

.ai Halo, siapa kamu?
.menu
.ping

Untuk chat pribadi, pesan biasa juga dapat langsung diproses.

---

◇ KONFIGURASI SERVER

Rekomendasi berdasarkan resource

Resource| Pengaturan
CPU 90%, RAM 2 GB| Model 0.5B
CPU 90%, RAM 2 GB| Context 768
CPU 180%, RAM 7 GB| Model 3B
CPU 180%, RAM 7 GB| Threads 2
CPU 180%, RAM 7 GB| Context 3072–6144

Pengaturan model

Untuk server kecil:

{
  "model": "0.5b",
  "threads": 1,
  "contextSize": 768
}

Untuk server yang sudah di-upgrade:

{
  "model": "3b",
  "threads": 2,
  "contextSize": 3072,
  "maxTokens": 320,
  "idleSec": 180
}

Model lokal hanya satu yang aktif dalam satu waktu.

Untuk coding, tersedia model "coder-1.5b" dan "coder-3b".

---

◇ PERINTAH WHATSAPP

Ketik ".menu" untuk menampilkan daftar perintah lengkap.

AI Assistant

.ai
.code
.cari
.persona
.pikir
.rangkum
.lihat
.dengar
.baca

Writing Assistant

.terjemah
.ringkas
.perbaiki
.jelaskan
.pantun
.puisi
.caption
.ide
.email

Fitur penulisan juga bisa digunakan dengan membalas (reply) pesan.

Media

.img
.qr
.ssweb
.ocr
.edit
.stiker
.toimg
.mp3

Informasi dan Utilities

.cuaca
.gempa
.sholat
.kurs
.kripto
.jam
.hitung
.pendekin
.base64
.password
.acak
.pilih
.dadu
.koin

Catatan dan Pengingat

.catat
.catatan
.hapuscatatan
.ingatkan
.pengingat
.batalingat

Informasi Bot

.menu
.status
.ping
.sistem
.bantuan

---

◇ AI CLOUD (OPSIONAL)

Jika ingin menggunakan model yang lebih pintar, tersedia integrasi AI cloud gratis.

Urutan pemilihan provider:

Gemini
   |
   v
 Groq
   |
   v
OpenRouter
   |
   v
Local AI (Fallback)

Jika salah satu provider mengalami rate limit (429), sistem akan mencoba provider berikutnya.

1. Google Gemini

Website: https://aistudio.google.com/apikey

Tambahkan ke "config.json":

{
  "geminiKey": "YOUR_GEMINI_API_KEY"
}

Kemampuan:

- AI chat.
- Google Search.
- Analisis gambar.
- Voice generation.

Privasi: Pada paket gratis, Google dapat menggunakan data sesuai kebijakan layanannya untuk peningkatan produk. Hindari mengirim informasi rahasia.

2. Groq

Website: https://console.groq.com/keys

{
  "groqKey": "YOUR_GROQ_API_KEY"
}

Digunakan untuk:

- AI chat cadangan.
- Speech-to-text menggunakan Whisper.

3. OpenRouter

Website: https://openrouter.ai/keys

{
  "openrouterKey": "YOUR_OPENROUTER_API_KEY",
  "openrouterModel": "MODEL_NAME:free"
}

Pilih model dengan akhiran ":free" jika ingin menggunakan model gratis.

Environment Variables

API key juga dapat dimasukkan melalui environment variables:

GEMINI_API_KEY=
GROQ_API_KEY=
OPENROUTER_API_KEY=

Penting: Jangan pernah membagikan API key atau memasukkannya ke repository publik.

Jika muncul error 404, periksa dan sesuaikan "geminiModel" atau "groqModel" dengan model yang masih tersedia.

Fitur yang membutuhkan API key

- AI chat dan coding menggunakan cloud.
- Pencarian informasi terbaru.
- Analisis gambar melalui ".lihat".
- Speech-to-text melalui ".dengar".
- Voice chat.
- Gemini TTS.
- Agen AI yang menggunakan tools.

Untuk menghemat RAM, gunakan:

{
  "model": "off"
}

Konsekuensinya, tidak ada fallback AI lokal jika semua API gagal.

---

◇ MODE MANDIRI (LOCAL AI)

<badge>DEFAULT MODE</badge>

Mode ini dirancang agar seluruh sistem AI berjalan di server sendiri tanpa menggunakan API AI eksternal.

Jika:

{
  "useCloud": false
}

Maka Gemini, Groq, dan OpenRouter akan diabaikan.

Komponen utama

Komponen| Teknologi
Otak| Qwen Local LLM
Telinga| Whisper Transformers.js
Mata| Tesseract OCR + ViT-GPT2
Mulut| MMS-TTS
Dokumen| unpdf dan library JS
Pencarian| DuckDuckGo + Wikipedia
Penyimpanan| JSON dan database lokal

Kemampuan lokal

- Menjawab pertanyaan.
- Menulis dan menjelaskan kode.
- Menerjemahkan teks.
- Membaca dokumen.
- Membaca gambar menggunakan OCR.
- Mentranskripsikan suara.
- Menghasilkan suara.
- Mencari informasi internet.
- Menyimpan pengetahuan.
- Mengelola catatan dan pengingat.

Belajar dan Knowledge Base

.ajari siapa pembuatmu? | Aku dibuat oleh Budi

Menyimpan pengetahuan tetap.

.simpan Panduan | teks panduan...

Menyimpan materi untuk digunakan saat menjawab pertanyaan.

.pengetahuan
.hapuspengetahuan <no|qa|semua>

Hanya owner yang dapat membuat pengetahuan umum. Pengguna biasa hanya dapat mengelola pengetahuan miliknya sendiri.

Keterbatasan

- Model 0.5B dan 1.5B jauh lebih lemah dibanding AI cloud.
- Model lokal tidak mengetahui semua informasi terbaru.
- Deskripsi gambar masih terbatas.
- Suara TTS lokal dapat terdengar robotik.
- Pembuatan gambar AI generatif tidak tersedia.
- Proses berat berjalan secara antrean.

---

◇ MEDIA PINTAR

Mendukung pemrosesan berbagai jenis media langsung melalui WhatsApp.

Gambar dan Stiker

Di chat pribadi, kirim foto atau stiker. Bot akan mencoba:

- Menjelaskan isi gambar.
- Membaca tulisan pada gambar.
- Mengenali objek secara terbatas.
- Melakukan edit sederhana.

Contoh:

Jadikan hitam putih
Blur 10
Putar 90
Potong persegi
Bikin stiker

Video

Mendukung:

- Analisis isi video.
- Hitam putih.
- Blur.
- Mempercepat video.
- Memperlambat video.
- Menghilangkan audio.

Batasan:

- Ukuran maksimal sekitar 14 MB.
- Durasi edit maksimal sekitar 30 detik.
- Pemrosesan dapat berlangsung lama pada CPU terbatas.

Voice Note

Dengan dukungan API atau model lokal yang sesuai:

- Voice note menjadi teks.
- AI menjawab melalui teks dan suara.
- Audio non-VN dapat ditranskripsikan.

Dokumen

Format yang didukung:

PDF
DOCX
XLSX
PPTX
ZIP
TXT
CSV
JSON
SOURCE CODE

Bot dapat membaca dan merangkum isi dokumen.

Link dan Lokasi

- Kirim URL untuk merangkum halaman.
- Kirim lokasi untuk mendapatkan informasi alamat.

Perintah grup

.lihat
.baca
.ocr
.soal
.tgambar
.edit
.stiker
.toimg
.mp3
.ringkaslink

Catatan teknis

- Edit media menggunakan FFmpeg dan filter tetap, bukan AI generatif.
- Penggantian background dan penghapusan objek berbasis AI belum tersedia.
- Media mentah tidak disimpan permanen.
- Referensi media berada di memori sekitar 10 menit.
- Video diproses melalui folder "tmp/", lalu dihapus.

---

◇ STUDIO DOKUMEN & GAMBAR

Bot dapat membuat dokumen, file, tabel, presentasi, dan desain sederhana langsung dari percakapan.

Membuat dokumen melalui chat

Contoh:

Buatkan surat izin sakit untuk kantor dalam bentuk PDF.

Bikin makalah tentang perubahan iklim jadi Word.

Buatkan tabel anggaran acara 17 Agustus.

Buatkan presentasi tentang daur ulang sampah.

Format keluaran

Format| Hasil
PDF| Dokumen PDF
Word| DOCX
Excel| XLSX
PowerPoint| PPTX
CSV| Data tabel
TXT| Teks biasa
HTML| Halaman HTML
PNG| Gambar desain

Perintah Studio

.buat
.buatpdf
.buatword
.buatexcel
.buatppt
.buatcsv
.buattxt
.buathtml
.kodefile
.buatfile
.topdf
.kirimfile
.fileku
.hapusfile

Revisi dokumen

Dalam 30 menit setelah dokumen dibuat, revisi dapat dilakukan melalui chat biasa.

Contoh:

Tambahkan bagian kesimpulan.
Ubah judulnya.
Hapus bagian kedua.
Jadikan Word.
Ubah menjadi PDF.

Alternatif:

.revisi <instruksi>

Desain grafis

Fitur desain menggunakan template, bentuk, teks, dan warna.

.desain <deskripsi>
.poster Judul | Subjudul | Info
.ucapan Selamat Ulang Tahun | Sinta | Semoga sehat selalu
.quote Teks | Penulis
.sertifikat Nama | Judul | Keterangan | Tanggal | Penerbit
.kartunama Nama | Jabatan | Telp | Email | Alamat
.banner Judul | Subjudul
.logo Nama | Slogan
.wallpaper senja

Grafik dan Meme

.grafik batang Penjualan | Jan=10, Feb=20, Mar=15
.grafik garis Penjualan | Jan=10, Feb=20
.grafik pie Data | A=30, B=70
.meme teks atas | teks bawah

Tema warna:

laut
senja
hutan
royal
mawar
emas
malam
terang

Keterbatasan Studio

- Gambar merupakan desain berbasis template, bukan gambar generatif.
- Foto realistis membutuhkan GPU dan model generatif.
- Teks pada gambar menggunakan DejaVu Sans.
- Emoji tidak selalu tampil dalam gambar atau PDF.
- PDF menggunakan Helvetica sehingga karakter di luar Latin dasar dapat hilang.
- Kualitas tulisan model lokal masih perlu diperiksa.

Waktu pembuatan perkiraan:

- Surat dan tabel: 1–3 menit.
- Makalah dan laporan: 3–6 menit.

---

◇ SANDBOX CODING

AI memiliki ruang kerja sendiri untuk menulis, menjalankan, membaca, dan memperbaiki kode.

Sandbox memungkinkan AI melakukan proses coding bertahap, termasuk membaca error dan mencoba memperbaikinya.

Persyaratan

Isi "ownerNumber" pada "config.json".

{
  "ownerNumber": "628123456789"
}

Tanpa konfigurasi tersebut, akses sandbox akan ditolak.

Jika bot tidak mengenali nomor owner:

.idku

Perintah utama

.coding <tugas>
.jalankan <kode>
.shell <perintah>
.ws
.lihatws
.ambil
.simpanws
.hapusws
.zipws
.cekruntime
.sandbox on|off
.izinkode
.cabutkode

Contoh penggunaan

.coding buat program python untuk mengambil harga bitcoin
dari internet lalu simpan grafiknya ke PNG.

AI akan mencoba:

1. Menganalisis tugas.
2. Membuat file.
3. Menjalankan program.
4. Membaca error.
5. Memperbaiki kesalahan.
6. Mengirim hasil.

Batas proses mengikuti "agentSteps".

Melanjutkan project

.coding tambahkan fitur login.

Untuk memulai konteks baru:

.coding baru buat aplikasi kalkulator.

Eksekusi kode

.jalankan <kode>

Bahasa yang didukung:

JavaScript
Python
Bash
PHP
C
C++

Workspace

Setiap pengguna memiliki workspace:

data/sandbox/<nomor>/

Fitur:

- Menulis file.
- Menjalankan kode.
- Menginstal npm dan pip.
- Mengelola folder.
- Mengunduh dan mengirim hasil.
- Membuat ZIP project.

Keamanan Sandbox

BACA BAGIAN INI SEBELUM MENGAKTIFKAN FITUR.

Kode berjalan di server yang sama dengan bot.

Jika "bubblewrap (bwrap)" tidak tersedia atau tidak aktif, tidak ada isolasi OS yang memadai.

Artinya kode yang dijalankan secara teknis dapat membaca:

- File project bot.
- Sesi WhatsApp.
- "config.json".
- API key dan kredensial yang tersimpan di server.
- Informasi lain yang dapat diakses oleh proses bot.

"sandboxGuard" hanya pengaman pola berbahaya sederhana, bukan pengganti isolasi sistem operasi.

Ketentuan:

- Sandbox hanya untuk owner dan pengguna tepercaya.
- Sandbox dinonaktifkan di grup.
- Jangan menjalankan kode asing sebagai owner.
- Perhatikan penggunaan CPU, RAM, disk, dan jaringan.
- Hindari mining, DDoS, port scanning, dan spam.

Konfigurasi batas resource:

sandboxTimeoutSec
sandboxMemMB
sandboxDiskMB
agentSteps

---

◇ TAG FILE: JALANKAN / CEK / UBAH

Fitur ini memungkinkan pengguna mengirim file atau kode melalui WhatsApp untuk dianalisis dan dikerjakan.

Contoh penggunaan

Tag atau reply file "app.py", kemudian kirim:

jalankan

Untuk memberikan argumen:

jalankan dengan argumen 5 10 input: budi
20

Untuk pemeriksaan kode:

cek kode ini

Untuk mengubah kode:

tambahkan validasi input

Untuk project ZIP:

[tag proyek.zip] tambahkan fitur login

Perintah terkait

.jalankanfile
.cekfile
.ubahfile <instruksi>
.diff <file>
.balikkan <file>

File cadangan dibuat dengan ekstensi ".bak".

Setelah file selesai dikerjakan, selama 15 menit pengguna dapat melanjutkan instruksi tanpa melakukan tag ulang.

Batasan

- Proses server yang berjalan terus akan dihentikan ketika mencapai batas waktu.
- Batas waktu umumnya 60–180 detik.
- ZIP maksimal 60 MB.
- Isi ZIP maksimal 150 MB.
- Instalasi paket menggunakan internet dan disk workspace.
- Hasil perubahan AI tetap harus diperiksa dan diuji.

---

◇ PEMAHAMAN DOKUMEN & MEMORI

Sistem menggunakan beberapa metode agar AI dapat memahami dokumen panjang tanpa memasukkan seluruh isi ke dalam satu prompt.

1. Pemrosesan bertahap

Dokumen panjang dipotong menjadi beberapa bagian.

Dokumen
   |
   v
Pemotongan
   |
   v
Ringkasan tiap bagian
   |
   v
Penggabungan
   |
   v
Ringkasan akhir

Menggunakan metode map-reduce.

Konfigurasi:

mrMaxChunks

Hasil disimpan di:

data/sumcache.json

2. Auto Index

Dokumen dan halaman yang pernah dibaca dapat diindeks secara otomatis.

Dengan begitu, pengguna dapat menanyakan isi dokumen sebelumnya tanpa harus mengirim ulang.

.lupakanbacaan

3. Hybrid Search

Menggunakan kombinasi:

- BM25 untuk pencarian kata kunci.
- Multilingual E5 Small untuk pencarian berdasarkan arti.

Model embedding sekitar 120 MB dan diunduh sekali.

.indeks

4. Ringkasan Percakapan

Fitur "autoSummary" menyimpan ringkasan percakapan secara berkala.

Konfigurasi:

summaryEvery

Perintah:

.ringkasanchat

5. Peta Kode

.petakode <folder>

Membuat peta project berisi:

- Daftar file.
- Fungsi dan class.
- Import.
- Struktur project.

Hasil juga disimpan dalam:

PETA_KODE.md

Keterbatasan konteks

Contoh konfigurasi:

{
  "contextSize": 6144
}

Context 6144 token kira-kira setara dengan 18.000 karakter, tergantung isi teks.

Semakin besar konteks, semakin besar penggunaan resource dan waktu pemrosesan.

Pada CPU terbatas, prompt panjang dapat membutuhkan beberapa menit.

---

◇ DATA PENGGUNA & KUOTA

Setiap nomor WhatsApp mempunyai ruang data sendiri.

Data yang dipisahkan meliputi:

- Fakta dan ingatan.
- Catatan.
- Pengingat.
- File buatan.
- Dokumen pribadi.
- Riwayat percakapan.
- Ringkasan chat.
- Workspace sandbox.
- Pengaturan suara.
- Profil dan bahasa.

Perintah pengguna

.profil
.kuota
.namaku <nama>
.bahasa <kode>
.datasaya
.hapusdatasaya ya

Bahasa yang didukung:

id en jv su ar ja ko zh ms

Kuota harian

Kuota diatur melalui "config.json" bagian "limits".

Jenis| Umum| VIP
AI Messages| 60| 300
Tokens| 60.000| 400.000
Documents| 5| 30
Images| 10| 60
Media Analysis| 12| 80
Voice Notes| 15| 100

Owner memiliki akses tanpa batas kuota.

Kuota:

- Reset tengah malam WIB.
- Dihitung berdasarkan perkiraan penggunaan token.
- Mengikuti sistem antrean.
- VIP mendapat prioritas antrean lebih tinggi.

Perintah owner

.vip <nomor>
.unvip
.setkuota <nomor> <ai|tok|doc|img|media|voice> <angka>
.resetkuota <nomor>
.cekuser <nomor>
.daftaruser
.hapususer <nomor> ya

---

◇ CACHE BERSAMA

Cache digunakan bersama untuk data yang aman dibagikan.

Contohnya:

- Cuaca.
- Kurs.
- Kripto.
- Gempa.
- Berita.
- Jadwal sholat.
- Wikipedia.
- Halaman publik.
- Ringkasan dokumen.
- Jawaban pertanyaan umum yang tidak bersifat pribadi.

Jawaban cache dapat ditandai:

⚡ Dari cache

Data percakapan pribadi dan jawaban yang menggunakan ingatan seseorang tidak dimasukkan ke cache bersama.

Perintah owner:

.hapuscache

---

◇ SISTEM SUARA

Fitur suara membutuhkan FFmpeg dan komponen TTS/STT yang sesuai.

Perintah suara

.vn <teks>
.vai <pertanyaan>
.efek <nama> <teks>
.ubahsuara <efek>
.suara on
.suara off
.suara efek <nama>
.suara bahasa <kode>
.gantisuara <nama>

Efek suara

robot
cowok
cewek
anak
raksasa
alien
gema
hantu
radio
cepat
lambat

Gemini TTS

Suara yang tersedia:

Kore
Puck
Charon
Fenrir
Aoede
Zephyr
Leda
Orus

Catatan teknis

- Google Translate TTS digunakan sebagai alternatif tanpa API key.
- Gemini TTS menghasilkan suara yang lebih natural.
- FFmpeg dipasang melalui "@ffmpeg-installer/ffmpeg" jika tersedia.
- Jika instalasi gagal, fitur suara tertentu dapat dinonaktifkan tanpa mematikan seluruh bot.
- WhatsApp call tidak dapat dijawab oleh bot melalui Baileys.
- Panggilan masuk ditolak otomatis jika "rejectCalls" aktif.
- Speech-to-text membutuhkan model atau provider yang sesuai.

---

◇ KETAHANAN SISTEM

Beberapa mekanisme digunakan untuk mengurangi risiko kerusakan data dan error yang tidak terduga.

Penyimpanan

- Penulisan data atomik.
- File sementara sebelum rename.
- Backup ".bak".
- Pemulihan otomatis ketika file rusak.
- Backup harian.
- Penyimpanan backup selama 7 hari terakhir.
- Backup berkala setiap 6 jam.

Pemeriksaan sistem

.cekdiri
.errorlog

".cekdiri" memeriksa:

- Model.
- FFmpeg.
- Modul.
- Font.
- RAM.
- Disk.
- Cache.

".errorlog" menampilkan 15 error terakhir.

Catatan

Ketahanan sistem mengurangi kemungkinan kerusakan, tetapi tidak menjamin sistem bebas dari semua error.

---

◇ KONTROL OWNER

Owner memiliki sejumlah perintah untuk mengatur operasional bot.

Manajemen chat

.statuschat
.arsip <nomor>
.bukaarsip <nomor>
.bisukan <nomor> [jam]
.bukabisu <nomor>
.blokir <nomor>
.bukablokir <nomor>
.senyap <nomor>
.bukasenyap <nomor>
.botgrup on|off

Pengaturan operasional

.istirahat 23:00-05:00
.pemeliharaan on|off
.pergi <alasan>
.kembali
.sambutan <teks>

Siaran pesan

.siaran <teks>
.siaran kirim
.siaran stop

Siaran hanya dikirim kepada kontak yang pernah menggunakan bot, dengan jeda acak sekitar 5–12 detik.

Pengguna dapat berhenti menerima siaran melalui perintah yang tersedia.

Statistik

.statistik
.menuowner

Anti-spam

Pengaturan bawaan:

- Lebih dari 8 perintah dalam 10 detik akan memicu jeda 5 menit.
- Pelanggaran berulang dapat menyebabkan larangan otomatis.
- Owner mendapatkan pemberitahuan.

---

◇ SENYAP TOTAL

Bot dapat mengikuti status arsip, bisu, dan blokir WhatsApp untuk menghindari balasan ke chat tertentu.

Ketika status dikenali, bot dapat menonaktifkan:

- Balasan pesan.
- Indikator mengetik.
- Tanda dibaca.
- Pengingat.
- Siaran dan notifikasi.

Pengaturan:

silentOnArchive
silentOnMute
silentOnBlock

Perintah:

.statuschat
.senyap <nomor>
.bukasenyap <nomor>

Batasan

- Status sebelum bot pertama kali aktif belum tentu tersinkronisasi.
- WhatsApp dapat mengubah status arsip secara otomatis.
- Kontak yang diblokir tidak dapat mengirim pesan.
- Sinkronisasi mengikuti informasi yang diterima bot dari WhatsApp.

---

◇ BOT MENGENAL SISTEMNYA SENDIRI

Bot dapat membaca kondisi runtime dan menjawab pertanyaan berdasarkan informasi sistem yang tersedia.

Contoh pertanyaan:

Kamu bisa apa?
Kamu pakai model apa?
Siapa yang membuatmu?
Berapa RAM servermu?
Bisa upload ke GitHub?

Perintah:

.sistem
.sistem detail
.bantuan <topik>

Informasi yang dapat diperiksa:

- OS.
- CPU.
- RAM.
- Disk.
- Model AI.
- FFmpeg.
- Modul.
- Font.
- GitHub.
- Batas kuota.

Jawaban bergantung pada informasi runtime yang benar-benar dapat dibaca.

---

◇ INTEGRASI GITHUB

Bot mendukung upload file ke GitHub menggunakan token milik bot sendiri.

Persiapan

1. Buka GitHub.
2. Masuk ke Settings.
3. Pilih Developer settings.
4. Buka Personal access tokens.
5. Pilih Fine-grained tokens.
6. Buat token baru.

Rekomendasi permission:

Pengaturan| Nilai
Repository access| Only select repositories
Contents| Read and write

Konfigurasi

Tambahkan ke "config.json":

{
  "githubToken": "github_pat_...",
  "githubDefaultRepo": "pemilik/nama",
  "githubAllowedRepos": [
    "pemilik/repo2"
  ],
  "githubBranch": "main"
}

Token juga dapat menggunakan environment variable:

GITHUB_TOKEN=

Repository tujuan harus sudah memiliki minimal satu commit.

Penggunaan

Kirim atau tag file, kemudian tulis:

upload ke github

Atau:

.github upload

Dengan opsi:

repo=pemilik/nama
path=folder/
cabang=dev
pesan="Update project"

Sumber file lainnya:

.github upload nama.txt | isi file
.github upload fileku 2

Sistem kode izin

Untuk pengguna biasa, bot meminta kode izin 6 digit sekali pakai.

Alurnya:

Pengguna meminta upload
          |
          v
Owner menerima permintaan
          |
          v
Owner menyetujui
          |
          v
Kode dikirim ke pengguna
          |
          v
Pengguna mengetik .kodegh
          |
          v
Upload diproses

Kode:

- Berlaku 10 menit.
- Hanya untuk pengguna yang meminta.
- Maksimal 5 kali kesalahan.
- Salah 5 kali menyebabkan penguncian 15 menit.

Perintah owner:

.github tolak <kode>

Pengguna:

.github batal
.kodegh <kode>

Perlindungan upload

- File ".env" ditolak.
- "config.json" ditolak.
- File ".pem" dan ".key" ditolak.
- File sesi ditolak.
- Folder ".git" ditolak.
- Folder ".github" hanya untuk owner.
- Pola token dan API key dipindai.
- Maksimal 20 MB.
- Maksimal 200 file.
- Kuota upload harian diberlakukan.
- Token disamarkan dalam log.

Kuota:

Jenis| Upload per hari
Umum| 3
VIP| 20
Owner| Tanpa batas

Satu file menggunakan satu commit melalui Contents API. Banyak file menggunakan Git Data API.

Keamanan: Jangan pernah memasukkan token GitHub ke repository publik. Jika token bocor, segera revoke dan buat token baru.

---

◇ GAYA & BAHASA OTOMATIS

Bot dapat mempelajari pola komunikasi setiap pengguna.

Yang diamati:

- Bahasa.
- Nada bicara.
- Penggunaan emoji.
- Panjang pesan.
- Gaya formal atau santai.

Contoh gaya:

- Formal: saya / Anda.
- Santai: aku / kamu.
- Gaul: gue / lu.

Adaptasi biasanya mulai berlaku setelah sekitar 3 pesan.

Perintah:

.gaya
.gaya on
.gaya off
.gaya reset

Pengaturan ".bahasa" dan ".persona" tetap memiliki prioritas lebih tinggi.

Model lokal memiliki keterbatasan dalam memahami bahasa Jawa dan Sunda. Jika kurang yakin, bot dapat mencampurnya dengan bahasa Indonesia.

---

◇ ARSIP PENGGUNA & PRIVASI

Data setiap pengguna disimpan dalam folder terpisah.

Contoh struktur:

pengguna/
  Nama_628123456789/
    chat/
      2026-12-02.log
    aktivitas/
      2026-12-02.log
    file/
    media/
    profil.json
    data.json

Isi penyimpanan

- Riwayat percakapan.
- Aktivitas perintah.
- File yang dibuat.
- Profil.
- Bahasa.
- Gaya komunikasi.
- Catatan.
- Pengingat.
- Kuota.
- Ringkasan.
- Dokumen pribadi.

Perintah owner

.riwayat <nomor> [tanggal]
.aktivitas <nomor> [tanggal]
.folder <nomor>
.ekspor <nomor>
.caririwayat <kata>

Perintah pengguna

.riwayatku
.eksporku
.privasi
.jangansimpan on|off
.hapusdatasaya ya

Pengaturan

logChats
retentionDays
userLogMaxMB
logOptOut
privacyNotice
saveMedia

Pengaturan:

- "retentionDays: 0" berarti log disimpan tanpa batas waktu.
- "logChats" mengatur pencatatan percakapan.
- "saveMedia" mengatur penyimpanan media.
- "logOptOut" mengatur opsi pengguna untuk tidak disimpan.

Transparansi

Kontak baru mendapatkan pemberitahuan bahwa percakapan dapat disimpan di server pemilik bot.

Pemilik server bertanggung jawab menjaga keamanan data, akses panel, file, dan kredensial.

Jangan mengaktifkan penyimpanan data pribadi tanpa memperhatikan persetujuan dan privasi pengguna.

---

◇ PEMECAHAN MASALAH

Error: "EALLOWGIT"

Pesan:

git have been disabled

Penyebab: npm pada Node 24 dapat memblokir paket yang menggunakan Git.

Solusi: pastikan file ".npmrc" ikut di-upload.

Isinya:

allow-git=all

Error: "EINVALIDTAGNAME"

Pesan:

EINVALIDTAGNAME ... &&

Penyebab: kolom "Additional Node Packages" di Startup Pterodactyl terisi "&&".

Solusi:

- Buka Startup Configuration.
- Kosongkan "Additional Node Packages".
- Gunakan startup command yang benar.

Bot sering mati / OOM

Solusi:

- Turunkan model menjadi "0.5b".
- Kurangi "contextSize" menjadi 768.
- Kurangi jumlah fitur media aktif.
- Periksa penggunaan RAM.
- Periksa log server.

Pairing gagal

Periksa:

- Nomor bot.
- Kode pairing.
- Koneksi internet.
- Status sesi WhatsApp.
- Console Pterodactyl.

Model gagal diunduh

Periksa:

- Koneksi internet server.
- Kapasitas disk.
- Izin folder.
- Ketersediaan sumber model.

---

◇ KETERBATASAN SISTEM

Project ini dirancang untuk berjalan pada server dengan resource terbatas. Karena itu, beberapa hal perlu dipahami:

1. Model lokal 0.5B dan 1.5B tidak setara dengan model AI cloud besar.
2. Model 3B lebih baik, tetapi tetap memiliki keterbatasan.
3. Pemrosesan media membutuhkan RAM dan CPU tambahan.
4. TTS lokal dapat terdengar robotik.
5. Desain gambar bukan gambar AI generatif.
6. Sandbox tanpa isolasi OS bukan lingkungan yang benar-benar aman.
7. Layanan eksternal gratis dapat mengalami perubahan, pembatasan, atau penghentian.
8. AI dapat memberikan jawaban yang keliru. Periksa hasil penting secara manual.

Layanan eksternal yang digunakan

Layanan| Kegunaan
Pollinations.ai| Layanan gambar
wttr.in| Cuaca
Wikipedia| Informasi
BMKG| Gempa
Aladhan| Jadwal sholat
ER API| Kurs
CoinGecko| Kripto
QRServer| QR Code
thum.io| Screenshot website
is.gd| URL shortener
DuckDuckGo| Pencarian

Layanan tersebut dapat berubah atau tidak tersedia sewaktu-waktu.

---

◇ PROJECT INFORMATION

AI LOCAL + WHATSAPP BOT

Runtime       : Node.js
WhatsApp      : Baileys
Deployment    : Pterodactyl
Architecture  : Single Process
AI            : Local LLM + Optional Cloud
Storage       : Local Files / JSON
Automation    : WhatsApp Commands

Prinsip utama

«Build locally. Process independently. Automate everything.»

Project ini dibuat untuk menghadirkan asisten WhatsApp yang fleksibel, mandiri, dan dapat dikembangkan sesuai kebutuhan server.

Terima kasih telah menggunakan dan mengembangkan project ini.

---

<p align="center">
  **AI LOCAL + WHATSAPP BOT**Powered by Node.js & Local AI

"SELF-HOSTED" · "OPEN TO DEVELOPMENT" · "LOCAL FIRST"

</p>
