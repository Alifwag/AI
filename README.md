AI LOCAL + WHATSAPP BOT

An Intelligent WhatsApp Assistant Powered by Local AI

"NODE.JS" · "BAILEYS" · "LOCAL LLM" · "WHISPER" · "PTERODACTYL"

«Satu proses. Satu server. Banyak kemampuan.»

Asisten WhatsApp berbasis Node.js yang menggabungkan AI lokal, AI cloud opsional, pemrosesan media, pengelolaan dokumen, coding workspace, knowledge base, manajemen pengguna, dan integrasi GitHub.

Dirancang untuk dijalankan secara mandiri pada server Pterodactyl dengan konfigurasi resource yang dapat disesuaikan.

---

Daftar Isi

- [1. Gambaran Project](#1-gambaran-project)
- [2. Fitur Utama](#2-fitur-utama)
- [3. Arsitektur Sistem](#3-arsitektur-sistem)
- [4. Persyaratan Server](#4-persyaratan-server)
- [5. Instalasi Pterodactyl](#5-instalasi-pterodactyl)
- [6. Konfigurasi](#6-konfigurasi)
- [7. Perintah WhatsApp](#7-perintah-whatsapp)
- [8. Sistem AI](#8-sistem-ai)
- [9. AI Cloud](#9-ai-cloud)
- [10. AI Lokal](#10-ai-lokal)
- [11. Pemrosesan Media](#11-pemrosesan-media)
- [12. Sistem Suara](#12-sistem-suara)
- [13. Studio Dokumen dan Desain](#13-studio-dokumen-dan-desain)
- [14. Coding Workspace dan Sandbox](#14-coding-workspace-dan-sandbox)
- [15. Pemrosesan File dan Project](#15-pemrosesan-file-dan-project)
- [16. Dokumen, Memori, dan Knowledge Base](#16-dokumen-memori-dan-knowledge-base)
- [17. Data Pengguna dan Kuota](#17-data-pengguna-dan-kuota)
- [18. Cache Bersama](#18-cache-bersama)
- [19. Integrasi GitHub](#19-integrasi-github)
- [20. Manajemen Owner](#20-manajemen-owner)
- [21. Sistem Senyap](#21-sistem-senyap)
- [22. Adaptasi Bahasa dan Gaya](#22-adaptasi-bahasa-dan-gaya)
- [23. Keamanan dan Privasi](#23-keamanan-dan-privasi)
- [24. Ketahanan Sistem](#24-ketahanan-sistem)
- [25. Sistem Informasi Runtime](#25-sistem-informasi-runtime)
- [26. Layanan Eksternal](#26-layanan-eksternal)
- [27. Pemecahan Masalah](#27-pemecahan-masalah)
- [28. Batasan Sistem](#28-batasan-sistem)
- [29. Informasi Project](#29-informasi-project)

---

## 1. Gambaran Project

AI Local + WhatsApp Bot adalah aplikasi asisten WhatsApp yang menggabungkan berbagai layanan otomatisasi dalam satu proses Node.js.

Project ini menggunakan pendekatan Local First, yaitu mengutamakan pemrosesan AI pada server sendiri. Integrasi AI cloud tersedia sebagai pilihan tambahan, bukan satu-satunya cara kerja sistem.

Prinsip pengembangan

Prinsip| Penjelasan
Local First| Mengutamakan pemrosesan AI lokal
Self-hosted| Dapat dijalankan pada server sendiri
Modular| Fitur disesuaikan dengan kebutuhan
Resource Aware| Penggunaan resource mempertimbangkan kapasitas server
Automated| Pengelolaan dilakukan melalui WhatsApp
Flexible| Mendukung model lokal dan provider cloud

Teknologi utama

- Node.js sebagai runtime.
- Baileys sebagai koneksi WhatsApp.
- Qwen sebagai model AI lokal.
- Transformers.js untuk beberapa pemrosesan AI.
- Whisper untuk speech-to-text.
- Tesseract untuk OCR.
- FFmpeg untuk pemrosesan media.
- JSON dan penyimpanan lokal untuk data aplikasi.
- Pterodactyl untuk deployment.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 2. Fitur Utama

Kategori| Kemampuan
AI Assistant| Chat, coding, penjelasan, dan penalaran
Local AI| Model Qwen 0.5B, 1.5B, dan 3B
Cloud AI| Gemini, Groq, dan OpenRouter
Voice| TTS, STT, dan efek suara
Vision| OCR dan deskripsi gambar
Media| Pemrosesan gambar, video, dan audio
Documents| PDF, DOCX, XLSX, PPTX, TXT, CSV
Studio| Pembuatan dokumen dan desain
Coding| Workspace, eksekusi kode, dan debugging
Knowledge| Memori dan penyimpanan pengetahuan
GitHub| Upload file dan integrasi repository
Utilities| Cuaca, kurs, gempa, kalkulator, dan waktu
Management| Owner, VIP, kuota, dan moderasi
Privacy| Data pengguna dan pengelolaan riwayat

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 3. Arsitektur Sistem

Sistem menggunakan satu proses utama yang menangani koneksi WhatsApp, perintah, AI, media, dan penyimpanan data.

                  WHATSAPP USER
                        |
                        v
                 BAILEYS CLIENT
                        |
                        v
                 MESSAGE HANDLER
                        |
             +----------+----------+
             |          |          |
             v          v          v
          AI ENGINE  MEDIA ENGINE  COMMANDS
             |          |          |
       +-----+-----+    |          |
       |           |    |          |
       v           v    v          v
    LOCAL AI    CLOUD AI OCR/TTS  UTILITIES
       |           |    |          |
       +-----------+----+----------+
                        |
                        v
                  DATA STORAGE
                        |
          +-------------+-------------+
          |             |             |
          v             v             v
       USER DATA     DOCUMENTS     WORKSPACE
          |             |             |
          +-------------+-------------+
                        |
                        v
                  WHATSAPP REPLY

Komponen sistem

- Message Handler: menerima dan mengelola pesan.
- AI Engine: memilih model lokal atau provider cloud.
- Media Engine: memproses gambar, video, dan audio.
- Command Handler: menjalankan perintah bot.
- Data Storage: menyimpan data pengguna dan aplikasi.
- Workspace: menyediakan ruang kerja untuk file dan coding.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 4. Persyaratan Server

Persyaratan dasar

Komponen| Rekomendasi
Runtime| Node.js 20 atau 22
Platform| Linux
Panel| Pterodactyl
Image| Debian atau Ubuntu
Arsitektur| Single Process
Koneksi| Internet aktif
Penyimpanan| Sesuaikan ukuran model dan file

Alpine Linux tidak disarankan karena beberapa dependency native dapat mengalami masalah kompatibilitas.

Profil resource

Profil| CPU| RAM| Model
Hemat| 90%| 2 GB| 0.5B
Menengah| 180%| 7 GB| 3B

Angka tersebut merupakan profil penggunaan yang ditargetkan, bukan jaminan performa. Penggunaan RAM dan CPU juga dipengaruhi jumlah pengguna, panjang konteks, dan fitur yang aktif.

Rekomendasi konfigurasi

Server 2 GB RAM:

{
  "model": "0.5b",
  "threads": 1,
  "contextSize": 768
}

Server 7 GB RAM:

{
  "model": "3b",
  "threads": 2,
  "contextSize": 3072,
  "maxTokens": 320,
  "idleSec": 180
}

Model lokal yang aktif hanya satu dalam satu waktu.

Model coding yang tersedia antara lain "coder-1.5b" dan "coder-3b", sesuai implementasi project.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 5. Instalasi Pterodactyl

5.1 Upload project

Upload file project ke direktori server.

File utama:

index.js
package.json
config.json
.npmrc

Pastikan file tersembunyi ".npmrc" ikut ter-upload.

5.2 Atur konfigurasi bot

Buka "config.json" dan sesuaikan nomor WhatsApp bot.

Contoh format:

{
  "botNumber": "628123456789"
}

Gunakan format nomor internasional tanpa tanda "+".

Contoh tersebut hanya ilustrasi. Jangan mengganti seluruh isi konfigurasi project dengan contoh minimal ini jika file aslinya memiliki pengaturan lain.

5.3 Pengaturan Egg

Pengaturan| Nilai
Egg| Node.js
Runtime| Node.js 20 atau 22
Image| Debian / Ubuntu
JS_FILE| index.js
Alpine| Tidak disarankan

Startup alternatif:

npm install && node index.js

Jika Egg sudah menjalankan instalasi dependency secara otomatis, jangan menjalankan instalasi dua kali.

5.4 Jalankan server

Klik Start pada panel Pterodactyl.

Saat pertama kali dijalankan:

1. Dependency akan dimuat.
2. Model AI dapat diunduh secara otomatis.
3. Folder dan data aplikasi akan disiapkan.
4. Bot akan menampilkan kode pairing jika belum memiliki sesi.

Perkiraan ukuran model:

Model| Ukuran Unduhan
0.5B| Sekitar 0.4 GB
1.5B| Sekitar 1.1 GB

Ukuran sebenarnya dapat berbeda berdasarkan file model yang digunakan.

5.5 Hubungkan WhatsApp

Jika muncul kode pairing:

KODE PAIRING: XXXX-XXXX

Buka WhatsApp:

Perangkat tertaut
    |
    v
Tautkan perangkat
    |
    v
Tautkan dengan nomor telepon
    |
    v
Masukkan kode pairing

5.6 Pengujian

Setelah bot terhubung, coba perintah:

.menu
.ping
.ai Halo, siapa kamu?

Pada chat pribadi, pesan biasa juga dapat diproses sesuai konfigurasi.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 6. Konfigurasi

Konfigurasi utama berada di:

config.json

Beberapa pengaturan yang digunakan sistem:

Pengaturan| Fungsi
"botNumber"| Nomor WhatsApp bot
"ownerNumber"| Nomor pemilik bot
"model"| Model AI lokal
"threads"| Jumlah thread pemrosesan
"contextSize"| Ukuran konteks AI
"maxTokens"| Batas token keluaran
"useCloud"| Mengatur penggunaan AI cloud
"cooldownSec"| Jeda penggunaan perintah
"autoSearch"| Pengaturan pencarian otomatis
"rejectCalls"| Pengaturan penolakan panggilan
"saveMedia"| Pengaturan penyimpanan media

Nama dan nilai konfigurasi harus mengikuti struktur "config.json" aktual dari project.

Environment Variables

Beberapa kredensial dapat menggunakan environment variables:

GEMINI_API_KEY=
GROQ_API_KEY=
OPENROUTER_API_KEY=
GITHUB_TOKEN=

Jangan memasukkan nilai rahasia ke repository publik.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 7. Perintah WhatsApp

Ketik ".menu" untuk melihat daftar perintah yang tersedia pada versi bot yang sedang berjalan.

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

Fitur penulisan tertentu dapat digunakan dengan membalas pesan yang ingin diproses.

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

Catatan

Tidak semua perintah memiliki kebutuhan provider yang sama. Sebagian fitur menggunakan model lokal, sebagian memerlukan API key, dan sebagian bergantung pada layanan eksternal.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 8. Sistem AI

Project mendukung dua jalur pemrosesan AI:

1. Local AI: model dijalankan pada server sendiri.
2. Cloud AI: permintaan diproses melalui provider eksternal.

Keduanya memiliki kebutuhan resource, kemampuan, dan batasan berbeda.

Aspek| Local AI| Cloud AI
API key| Tidak wajib| Wajib
Pemrosesan| Server sendiri| Provider eksternal
Kebutuhan RAM| Lebih tinggi| Lebih rendah di server bot
Koneksi internet| Untuk layanan tertentu| Wajib
Kualitas model| Bergantung ukuran model| Bergantung provider
Privasi| Data diproses lokal sesuai fitur| Data dikirim ke provider

Pilihan mode mengikuti konfigurasi "useCloud".

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 9. AI Cloud

AI cloud merupakan fitur opsional untuk menggunakan model eksternal.

Provider yang didukung:

- Google Gemini.
- Groq.
- OpenRouter.

Urutan fallback yang dirancang:

       GEMINI
          |
          v
         GROQ
          |
          v
      OPENROUTER
          |
          v
       LOCAL AI

Fallback bergantung pada konfigurasi dan ketersediaan provider. Error tertentu, seperti rate limit, dapat membuat sistem mencoba provider berikutnya.

9.1 Google Gemini

Website: https://aistudio.google.com/apikey

Contoh konfigurasi:

{
  "geminiKey": "YOUR_GEMINI_API_KEY"
}

Kemampuan yang tersedia sesuai implementasi:

- AI chat.
- Google Search.
- Analisis gambar.
- Voice generation.
- Integrasi agen AI.

9.2 Groq

Website: https://console.groq.com/keys

{
  "groqKey": "YOUR_GROQ_API_KEY"
}

Digunakan untuk:

- AI chat cadangan.
- Speech-to-text melalui Whisper.

9.3 OpenRouter

Website: https://openrouter.ai/keys

{
  "openrouterKey": "YOUR_OPENROUTER_API_KEY",
  "openrouterModel": "MODEL_NAME:free"
}

Model dengan akhiran ":free" dapat dipilih jika tersedia. Ketersediaan dan batas penggunaan mengikuti kebijakan OpenRouter.

9.4 Environment Variables

Alternatif penyimpanan API key:

GEMINI_API_KEY=
GROQ_API_KEY=
OPENROUTER_API_KEY=

9.5 Fitur cloud

Fitur yang dapat menggunakan provider cloud:

- Chat dan coding.
- Pencarian informasi.
- Analisis gambar melalui ".lihat".
- Transkripsi audio melalui ".dengar".
- Voice chat.
- Gemini TTS.
- Agen AI dengan tools.

Kebutuhan provider setiap fitur mengikuti implementasi aktual.

9.6 Menonaktifkan model lokal

{
  "model": "off"
}

Pengaturan ini mengurangi penggunaan resource model lokal. Namun, jika semua provider cloud gagal, bot tidak memiliki fallback lokal.

Catatan privasi

Penggunaan provider eksternal berarti data yang diperlukan untuk pemrosesan dapat dikirim ke layanan tersebut. Periksa kebijakan privasi provider dan jangan mengirim password, token, atau informasi sensitif.

Jika muncul error "404", periksa nama model pada "geminiModel" atau "groqModel". Nama model dapat berubah sewaktu-waktu.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 10. AI Lokal

Default Mode: Local AI

Mode ini mengutamakan pemrosesan AI langsung pada server.

Contoh pengaturan:

{
  "useCloud": false
}

Dalam mode ini, Gemini, Groq, dan OpenRouter diabaikan sesuai mekanisme konfigurasi project.

10.1 Komponen utama

Komponen| Teknologi
Language Model| Qwen Local LLM
Speech-to-Text| Whisper Transformers.js
OCR| Tesseract
Image Description| ViT-GPT2
Text-to-Speech| MMS-TTS
Dokumen| Library JavaScript
Pencarian| DuckDuckGo dan Wikipedia
Penyimpanan| File dan database lokal

10.2 Kemampuan lokal

- Menjawab pertanyaan.
- Membuat dan menjelaskan kode.
- Menerjemahkan teks.
- Membaca dokumen.
- Mengambil teks dari gambar.
- Mentranskripsikan audio.
- Menghasilkan suara.
- Melakukan pencarian internet.
- Menyimpan pengetahuan.
- Mengelola catatan dan pengingat.

Ketersediaan setiap kemampuan bergantung pada dependency, model tambahan, dan resource server.

10.3 Knowledge Base

Menyimpan informasi untuk digunakan kembali.

Contoh:

.ajari siapa pembuatmu? | Aku dibuat oleh Budi

Menyimpan pengetahuan berbentuk pertanyaan dan jawaban.

.simpan Panduan | teks panduan...

Perintah pengelolaan:

.pengetahuan
.hapuspengetahuan <no|qa|semua>

Pengetahuan umum hanya dapat dibuat oleh owner. Pengguna biasa mengelola pengetahuan pribadinya sendiri.

10.4 Keterbatasan model lokal

- Model 0.5B dan 1.5B memiliki kemampuan terbatas dibandingkan model cloud besar.
- Model lokal tidak otomatis mengetahui informasi terbaru.
- Deskripsi gambar dapat kurang akurat.
- TTS lokal dapat terdengar robotik.
- Pembuatan gambar generatif tidak tersedia pada konfigurasi lokal ini.
- Proses berat dapat berjalan melalui antrean.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 11. Pemrosesan Media

Sistem mendukung pemrosesan berbagai jenis media melalui WhatsApp.

11.1 Gambar dan Stiker

Pada chat pribadi, pengguna dapat mengirim gambar atau stiker untuk diproses.

Kemampuan:

- Membaca teks pada gambar.
- Menjelaskan isi gambar.
- Mengenali objek secara terbatas.
- Mengedit gambar.
- Mengubah gambar menjadi stiker.

Contoh instruksi:

Jadikan hitam putih
Blur 10
Putar 90
Potong persegi
Bikin stiker

11.2 Video

Fitur pemrosesan video meliputi:

- Analisis video.
- Filter hitam putih.
- Blur.
- Mempercepat video.
- Memperlambat video.
- Menghilangkan audio.

Batasan:

Batas| Nilai
Ukuran video| Sekitar 14 MB
Durasi edit| Sekitar 30 detik

Pemrosesan dapat memerlukan waktu lebih lama pada server dengan CPU terbatas.

11.3 Audio

Audio dapat diproses menjadi teks menggunakan model atau provider STT yang tersedia.

Kemampuan:

- Transkripsi voice note.
- Transkripsi audio.
- Jawaban AI berdasarkan hasil transkripsi.
- Balasan suara.

11.4 Dokumen

Format yang didukung sesuai implementasi:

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

11.5 Link dan Lokasi

- URL dapat diproses untuk merangkum halaman.
- Lokasi dapat digunakan untuk memperoleh informasi alamat.

11.6 Perintah grup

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

11.7 Catatan teknis

- Edit media menggunakan FFmpeg dan filter tetap.
- Edit sederhana bukan proses AI generatif.
- Penghapusan objek dan penggantian background berbasis AI belum tersedia.
- Referensi media berada di memori sekitar 10 menit.
- Video diproses melalui folder "tmp/" dan dihapus setelah proses selesai.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 12. Sistem Suara

Sistem suara menggunakan kombinasi TTS, STT, dan FFmpeg.

12.1 Perintah suara

.vn <teks>
.vai <pertanyaan>
.efek <nama> <teks>
.ubahsuara <efek>
.suara on
.suara off
.suara efek <nama>
.suara bahasa <kode>
.gantisuara <nama>

12.2 Efek suara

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

12.3 Gemini TTS

Nama suara yang didukung implementasi:

Kore
Puck
Charon
Fenrir
Aoede
Zephyr
Leda
Orus

12.4 Teknologi dan fallback

- MMS-TTS untuk suara lokal.
- Google Translate TTS sebagai alternatif tanpa API key.
- Gemini TTS untuk suara cloud.
- FFmpeg untuk pemrosesan audio.
- Whisper untuk speech-to-text.

FFmpeg dapat dipasang melalui "@ffmpeg-installer/ffmpeg" jika tersedia. Jika instalasi gagal, fitur suara tertentu dapat dinonaktifkan tanpa mematikan seluruh bot.

12.5 Keterbatasan

- Google Translate TTS merupakan layanan tidak resmi dan dapat berubah.
- Gemini TTS membutuhkan API key.
- STT membutuhkan model lokal atau provider yang sesuai.
- Baileys tidak dapat menjawab panggilan WhatsApp.
- Panggilan masuk dapat ditolak otomatis jika "rejectCalls" aktif.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 13. Studio Dokumen dan Desain

Studio memungkinkan pengguna membuat dokumen, tabel, presentasi, dan desain sederhana melalui percakapan WhatsApp.

13.1 Pembuatan dokumen

Contoh instruksi:

Buat surat izin sakit dalam bentuk PDF.

Buat makalah tentang perubahan iklim dalam Word.

Buat tabel anggaran acara 17 Agustus.

Buat presentasi tentang daur ulang sampah.

13.2 Format output

Format| Hasil
PDF| Dokumen PDF
DOCX| Dokumen Word
XLSX| Spreadsheet Excel
PPTX| Presentasi PowerPoint
CSV| Data tabel
TXT| Teks biasa
HTML| Halaman HTML
PNG| Desain gambar

13.3 Perintah Studio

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

13.4 Revisi dokumen

Dokumen yang baru dibuat dapat direvisi dalam waktu sekitar 30 menit.

Contoh:

Tambahkan bagian kesimpulan.
Ubah judulnya.
Hapus bagian kedua.
Jadikan Word.
Ubah menjadi PDF.

Atau gunakan:

.revisi <instruksi>

13.5 Desain grafis

Desain menggunakan template, bentuk, teks, dan warna.

.desain <deskripsi>
.poster Judul | Subjudul | Info
.ucapan Selamat Ulang Tahun | Sinta | Semoga sehat selalu
.quote Teks | Penulis
.sertifikat Nama | Judul | Keterangan | Tanggal | Penerbit
.kartunama Nama | Jabatan | Telp | Email | Alamat
.banner Judul | Subjudul
.logo Nama | Slogan
.wallpaper senja

13.6 Grafik dan Meme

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

13.7 Keterbatasan Studio

- Desain gambar menggunakan template, bukan model gambar generatif.
- Gambar realistis membutuhkan model generatif dan resource tambahan.
- Teks gambar menggunakan DejaVu Sans.
- PDF menggunakan Helvetica sehingga karakter tertentu di luar Latin dasar dapat tidak tampil.
- Emoji belum tentu didukung seluruh format.
- Hasil tulisan AI lokal perlu diperiksa ulang.

Perkiraan waktu pembuatan:

Jenis| Waktu
Surat dan tabel| 1–3 menit
Makalah dan laporan| 3–6 menit

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 14. Coding Workspace dan Sandbox

Fitur coding menyediakan workspace untuk membuat, menjalankan, membaca, dan memperbaiki kode.

14.1 Persyaratan

Isi "ownerNumber" pada konfigurasi:

{
  "ownerNumber": "628123456789"
}

Tanpa nomor owner yang dikenali, akses fitur tertentu dapat ditolak.

Untuk memeriksa identitas nomor:

.idku

14.2 Perintah utama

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

14.3 Contoh penggunaan

.coding buat program Python untuk mengambil harga Bitcoin
dari internet lalu menyimpan grafik ke PNG.

Alur kerja AI:

1. Menganalisis tugas.
2. Membuat file.
3. Menjalankan program.
4. Membaca error.
5. Mencoba memperbaiki kesalahan.
6. Mengirim hasil.

Jumlah langkah mengikuti pengaturan "agentSteps".

14.4 Melanjutkan project

.coding tambahkan fitur login.

Untuk memulai konteks baru:

.coding baru buat aplikasi kalkulator.

14.5 Workspace pengguna

Setiap pengguna mempunyai direktori tersendiri:

data/sandbox/<nomor>/

Kemampuan workspace:

- Membuat dan mengubah file.
- Menjalankan kode.
- Menginstal paket npm dan pip.
- Mengelola direktori.
- Mengunduh dan mengirim hasil.
- Membuat ZIP project.

14.6 Keamanan Sandbox

«Peringatan: Sandbox tidak otomatis berarti lingkungan eksekusi yang aman.»

Kode berjalan pada server yang sama dengan bot.

Jika "bubblewrap (bwrap)" tidak tersedia atau tidak aktif, kode tidak memperoleh isolasi OS yang memadai.

Dalam kondisi tersebut, proses kode secara teknis dapat mengakses file yang dapat dibaca oleh akun proses bot, termasuk:

- File project.
- Sesi WhatsApp.
- "config.json".
- API key.
- Kredensial lain yang dapat diakses proses.

"sandboxGuard" hanya merupakan pemeriksaan pola berbahaya sederhana. Fitur tersebut bukan pengganti isolasi sistem operasi.

Ketentuan penggunaan:

- Batasi akses kepada owner dan pengguna tepercaya.
- Jangan menjalankan kode asing dengan akses owner.
- Nonaktifkan fitur jika tidak dibutuhkan.
- Perhatikan penggunaan CPU, RAM, disk, dan jaringan.
- Jangan gunakan server untuk mining, DDoS, port scanning, atau spam.

Pengaturan resource:

sandboxTimeoutSec
sandboxMemMB
sandboxDiskMB
agentSteps

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 15. Pemrosesan File dan Project

Fitur ini memungkinkan pengguna mengirim file atau project untuk diperiksa dan dimodifikasi.

15.1 Menjalankan file

Tag atau reply file "app.py", lalu kirim:

jalankan

Dengan argumen:

jalankan dengan argumen 5 10 input: budi

15.2 Memeriksa kode

cek kode ini

15.3 Memodifikasi kode

tambahkan validasi input

15.4 Memproses ZIP

Tag project ZIP dan berikan instruksi:

[tag proyek.zip] tambahkan fitur login

15.5 Perintah file

.jalankanfile
.cekfile
.ubahfile <instruksi>
.diff <file>
.balikkan <file>

File cadangan dapat dibuat dengan ekstensi ".bak".

15.6 Batas pemrosesan

Batas| Nilai
Waktu eksekusi| 60–180 detik
ZIP terkompresi| Maksimal 60 MB
Isi ZIP| Maksimal 150 MB
Konteks file aktif| Sekitar 15 menit

Instalasi dependency menggunakan koneksi internet dan ruang penyimpanan workspace.

Penting: Perubahan yang dibuat AI tidak selalu benar. Periksa ".diff", jalankan pengujian, dan tinjau kode sebelum digunakan.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 16. Dokumen, Memori, dan Knowledge Base

Sistem menyediakan pemrosesan dokumen bertahap agar dokumen panjang dapat dipahami tanpa memasukkan seluruh isi ke dalam satu prompt.

16.1 Map-Reduce

Alur pemrosesan:

         DOKUMEN
             |
             v
       PEMBAGIAN TEKS
             |
             v
      RINGKASAN BAGIAN
             |
             v
     PENGGABUNGAN HASIL
             |
             v
      RINGKASAN AKHIR

Konfigurasi:

mrMaxChunks

Cache ringkasan:

data/sumcache.json

Jika dokumen terlalu panjang, sebagian isi dapat dipilih atau diringkas berdasarkan batas pemrosesan.

16.2 Auto Index

Dokumen dan halaman yang pernah dibaca dapat diindeks untuk pencarian berikutnya.

Perintah:

.indeks

16.3 Hybrid Search

Menggabungkan dua metode pencarian:

- BM25 untuk kecocokan kata kunci.
- Multilingual E5 Small untuk pencarian berdasarkan makna.

Model embedding berukuran sekitar 120 MB dan dapat diunduh saat pertama kali digunakan.

16.4 Ringkasan percakapan

"autoSummary" membuat ringkasan percakapan secara berkala.

Konfigurasi:

summaryEvery

Perintah:

.ringkasanchat

Ringkasan grup hanya mencakup pesan yang berhasil ditangkap sejak bot berjalan dan dapat hilang ketika proses dimulai ulang jika hanya disimpan di memori.

16.5 Peta kode

.petakode <folder>

Informasi yang dapat dibuat:

- Daftar file.
- Fungsi dan class.
- Import.
- Struktur project.

Hasil:

PETA_KODE.md

16.6 Pengaturan konteks

Contoh:

{
  "contextSize": 6144
}

Context 6144 token kira-kira setara dengan 18.000 karakter, bergantung pada bahasa dan isi teks.

Konteks yang lebih besar membutuhkan resource dan waktu pemrosesan tambahan. Pada CPU terbatas, pemrosesan dokumen panjang dapat memerlukan beberapa menit.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 17. Data Pengguna dan Kuota

Setiap nomor WhatsApp memiliki data tersendiri.

Jenis data yang dapat dipisahkan:

- Riwayat percakapan.
- Catatan dan pengingat.
- File yang dibuat.
- Dokumen pribadi.
- Profil dan bahasa.
- Ringkasan percakapan.
- Pengaturan suara.
- Workspace sandbox.
- Kuota penggunaan.

17.1 Perintah pengguna

.profil
.kuota
.namaku <nama>
.bahasa <kode>
.datasaya
.hapusdatasaya ya

Bahasa yang tersedia dalam implementasi:

id en jv su ar ja ko zh ms

17.2 Kuota harian

Contoh kuota:

Jenis| Pengguna Umum| VIP
AI Messages| 60| 300
Tokens| 60.000| 400.000
Documents| 5| 30
Images| 10| 60
Media Analysis| 12| 80
Voice Notes| 15| 100

Owner memiliki kuota tanpa batas sesuai aturan aplikasi.

Ketentuan:

- Kuota diatur melalui bagian "limits".
- Reset dilakukan pada tengah malam WIB.
- Token dihitung berdasarkan perkiraan penggunaan.
- VIP mendapatkan prioritas antrean lebih tinggi.

17.3 Perintah owner

.vip <nomor>
.unvip
.setkuota <nomor> <ai|tok|doc|img|media|voice> <angka>
.resetkuota <nomor>
.cekuser <nomor>
.daftaruser
.hapususer <nomor> ya

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 18. Cache Bersama

Cache digunakan untuk menyimpan hasil yang aman digunakan kembali.

Contoh data:

- Cuaca.
- Kurs.
- Harga kripto.
- Gempa.
- Berita.
- Jadwal sholat.
- Wikipedia.
- Halaman publik.
- Jawaban umum yang tidak bersifat pribadi.

Hasil cache dapat ditandai:

⚡ Dari cache

Data percakapan pribadi dan jawaban yang bergantung pada ingatan pengguna tidak boleh dimasukkan ke cache bersama.

Perintah owner:

.hapuscache

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 19. Integrasi GitHub

Bot mendukung upload file ke GitHub menggunakan Personal Access Token.

19.1 Membuat token

1. Buka GitHub.
2. Masuk ke Settings.
3. Pilih Developer settings.
4. Buka Personal access tokens.
5. Pilih Fine-grained tokens.
6. Buat token baru.

Rekomendasi:

Pengaturan| Nilai
Repository access| Only select repositories
Contents| Read and write

Berikan akses hanya ke repository yang memang diperlukan.

19.2 Konfigurasi

Contoh:

{
  "githubToken": "github_pat_...",
  "githubDefaultRepo": "pemilik/nama",
  "githubAllowedRepos": [
    "pemilik/repo2"
  ],
  "githubBranch": "main"
}

Alternatif environment variable:

GITHUB_TOKEN=

Repository tujuan harus sudah memiliki minimal satu commit.

19.3 Upload file

Kirim file atau tag file, lalu tulis:

upload ke github

Atau:

.github upload

Opsi upload:

repo=pemilik/nama
path=folder/
cabang=dev
pesan="Update project"

Upload isi teks:

.github upload nama.txt | isi file

Upload file dari penyimpanan bot:

.github upload fileku 2

19.4 Sistem persetujuan

Untuk pengguna biasa, upload memerlukan kode persetujuan owner.

Alur:

PENGGUNA MEMINTA UPLOAD
          |
          v
OWNER MENERIMA PERMINTAAN
          |
          v
OWNER MENYETUJUI
          |
          v
KODE DIBERIKAN
          |
          v
PENGGUNA MEMASUKKAN KODE
          |
          v
UPLOAD DIPROSES

Ketentuan kode:

- Berlaku selama 10 menit.
- Hanya berlaku untuk pengguna yang meminta.
- Maksimal 5 kali kesalahan.
- Lima kesalahan menyebabkan penguncian selama 15 menit.

Perintah owner:

.github tolak <kode>

Perintah pengguna:

.github batal
.kodegh <kode>

19.5 Perlindungan upload

File sensitif yang diblokir meliputi:

.env
config.json
.pem
.key
session files
.git

Perlindungan lainnya:

- Folder ".github" dibatasi untuk owner.
- Pemindaian pola token dan API key.
- Maksimal 20 MB.
- Maksimal 200 file.
- Kuota upload harian.
- Token disamarkan pada log.

19.6 Kuota upload

Pengguna| Batas harian
Umum| 3
VIP| 20
Owner| Tanpa batas

Satu file menggunakan Contents API. Upload banyak file menggunakan Git Data API.

«Jangan pernah mengunggah token GitHub ke repository publik. Jika token bocor, segera revoke dan buat token baru.»

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 20. Manajemen Owner

Owner memiliki kontrol untuk mengatur operasional bot.

20.1 Manajemen chat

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

20.2 Pengaturan operasional

.istirahat 23:00-05:00
.pemeliharaan on|off
.pergi <alasan>
.kembali
.sambutan <teks>

20.3 Siaran pesan

.siaran <teks>
.siaran kirim
.siaran stop

Siaran ditujukan kepada kontak yang pernah menggunakan bot, dengan jeda pengiriman sekitar 5–12 detik.

Gunakan fitur siaran secara bertanggung jawab. Jangan mengirim pesan yang tidak diminta atau melakukan spam.

20.4 Statistik

.statistik
.menuowner

20.5 Anti-spam

Pengaturan bawaan:

- Lebih dari 8 perintah dalam 10 detik memicu jeda 5 menit.
- Pelanggaran berulang dapat menyebabkan larangan otomatis.
- Owner menerima pemberitahuan.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 21. Sistem Senyap

Bot dapat mengikuti status arsip, bisu, dan blokir WhatsApp sesuai informasi yang diterima dari koneksi.

Saat status dikenali, bot dapat menonaktifkan:

- Balasan pesan.
- Indikator mengetik.
- Tanda dibaca.
- Pengingat.
- Siaran dan notifikasi.

Pengaturan

silentOnArchive
silentOnMute
silentOnBlock

Perintah

.statuschat
.senyap <nomor>
.bukasenyap <nomor>
.arsip <nomor>
.bukaarsip <nomor>
.bisukan <nomor>
.bukabisu <nomor>

Keterbatasan

- Status sebelum bot pertama kali aktif belum tentu tersinkronisasi.
- WhatsApp dapat mengubah status arsip secara otomatis.
- Kontak yang diblokir tidak dapat mengirim pesan.
- Sinkronisasi bergantung pada informasi yang diterima bot dari WhatsApp.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 22. Adaptasi Bahasa dan Gaya

Bot dapat menyesuaikan gaya komunikasi berdasarkan pola pesan pengguna.

Aspek yang diamati:

- Bahasa.
- Nada bicara.
- Penggunaan emoji.
- Panjang pesan.
- Gaya formal atau santai.

Contoh gaya:

Gaya| Contoh
Formal| Saya / Anda
Santai| Aku / Kamu
Gaul| Gue / Lu

Adaptasi biasanya mulai diterapkan setelah sekitar tiga pesan.

Perintah

.gaya
.gaya on
.gaya off
.gaya reset

Pengaturan ".bahasa" dan ".persona" memiliki prioritas lebih tinggi.

Model lokal memiliki keterbatasan dalam memahami bahasa Jawa dan Sunda. Hasilnya dapat bercampur dengan bahasa Indonesia.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 23. Keamanan dan Privasi

Setiap pengguna memiliki data yang dipisahkan berdasarkan nomor WhatsApp.

Contoh struktur penyimpanan:

pengguna/
  Nama_628123456789/
    chat/
    aktivitas/
    file/
    media/
    profil.json
    data.json

23.1 Data yang dapat disimpan

- Riwayat percakapan.
- Aktivitas perintah.
- File buatan.
- Profil pengguna.
- Bahasa dan gaya komunikasi.
- Catatan dan pengingat.
- Kuota.
- Ringkasan.
- Dokumen pribadi.

23.2 Perintah owner

.riwayat <nomor> [tanggal]
.aktivitas <nomor> [tanggal]
.folder <nomor>
.ekspor <nomor>
.caririwayat <kata>

23.3 Perintah pengguna

.riwayatku
.eksporku
.privasi
.jangansimpan on|off
.hapusdatasaya ya

23.4 Pengaturan privasi

logChats
retentionDays
userLogMaxMB
logOptOut
privacyNotice
saveMedia

Keterangan:

Pengaturan| Fungsi
"logChats"| Mengatur pencatatan percakapan
"retentionDays"| Masa penyimpanan log
"userLogMaxMB"| Batas ukuran log pengguna
"logOptOut"| Pengaturan pengecualian pencatatan
"privacyNotice"| Pemberitahuan privasi
"saveMedia"| Pengaturan penyimpanan media

"retentionDays: 0" berarti log tidak dihapus berdasarkan batas waktu tersebut.

23.5 Transparansi

Kontak baru mendapatkan pemberitahuan bahwa percakapan dapat disimpan di server pemilik bot.

Pemilik server bertanggung jawab atas:

- Keamanan panel.
- Perlindungan kredensial.
- Pembatasan akses.
- Pengelolaan data.
- Penghapusan data sesuai permintaan.

Jangan menyimpan data pribadi pengguna tanpa memperhatikan persetujuan dan kebijakan privasi yang berlaku.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 24. Ketahanan Sistem

Beberapa mekanisme digunakan untuk mengurangi risiko kerusakan data dan kegagalan proses.

24.1 Perlindungan penyimpanan

- Penulisan data atomik.
- File sementara sebelum rename.
- Backup ".bak".
- Pemulihan otomatis ketika file rusak.
- Backup harian.
- Penyimpanan backup selama 7 hari.
- Backup berkala setiap 6 jam.

24.2 Pemeriksaan sistem

Perintah:

.cekdiri
.errorlog

".cekdiri" memeriksa komponen yang tersedia, seperti:

- Model.
- FFmpeg.
- Modul.
- Font.
- RAM.
- Disk.
- Cache.

".errorlog" menampilkan hingga 15 error terakhir sesuai implementasi.

Mekanisme backup dan pemulihan mengurangi risiko kerusakan, tetapi tidak menjamin sistem bebas dari seluruh kegagalan.

Tetap lakukan backup manual secara berkala.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 25. Sistem Informasi Runtime

Bot dapat membaca kondisi runtime untuk menjawab pertanyaan mengenai sistem yang sedang berjalan.

Contoh:

Kamu bisa apa?
Kamu menggunakan model apa?
Siapa yang membuatmu?
Berapa RAM servermu?
Bisa upload ke GitHub?

Perintah

.sistem
.sistem detail
.bantuan <topik>

Informasi yang dapat diperiksa:

- Sistem operasi.
- CPU.
- RAM.
- Disk.
- Model AI.
- FFmpeg.
- Modul.
- Font.
- GitHub.
- Kuota.

Informasi yang ditampilkan bergantung pada data runtime yang benar-benar dapat dibaca oleh aplikasi.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 26. Layanan Eksternal

Beberapa fitur menggunakan layanan eksternal.

Layanan| Kegunaan
Pollinations.ai| Layanan gambar
wttr.in| Informasi cuaca
Wikipedia| Informasi ensiklopedia
BMKG| Informasi gempa
Aladhan| Jadwal sholat
ER API| Kurs mata uang
CoinGecko| Informasi kripto
QRServer| Pembuatan QR Code
thum.io| Screenshot website
is.gd| URL shortener
DuckDuckGo| Pencarian informasi

Layanan eksternal dapat berubah, membatasi penggunaan, mengalami gangguan, atau berhenti tersedia.

Ketersediaan layanan bukan sesuatu yang dapat dijamin oleh aplikasi.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 27. Pemecahan Masalah

27.1 Error "EALLOWGIT"

Contoh pesan:

git have been disabled

Penyebab:

npm pada beberapa versi Node.js dapat memblokir dependency yang menggunakan Git.

Solusi:

Pastikan file ".npmrc" ikut di-upload.

Isi file:

allow-git=all

27.2 Error "EINVALIDTAGNAME"

Contoh:

EINVALIDTAGNAME ... &&

Penyebab:

Kolom "Additional Node Packages" pada konfigurasi Startup Pterodactyl terisi perintah yang tidak sesuai.

Solusi:

1. Buka Startup Configuration.
2. Periksa "Additional Node Packages".
3. Kosongkan kolom jika berisi "&&".
4. Periksa kembali startup command.

27.3 Bot sering mati atau OOM

Kemungkinan penyebab:

- RAM tidak mencukupi.
- Model terlalu besar.
- Context terlalu tinggi.
- Pemrosesan media terlalu berat.
- Terlalu banyak proses berjalan bersamaan.

Solusi:

{
  "model": "0.5b",
  "threads": 1,
  "contextSize": 768
}

Kurangi fitur berat yang aktif dan periksa log server.

27.4 Pairing gagal

Periksa:

- Nomor bot.
- Kode pairing.
- Koneksi internet.
- Status sesi WhatsApp.
- Console Pterodactyl.

27.5 Model gagal diunduh

Periksa:

- Koneksi internet server.
- Ruang disk.
- Izin direktori.
- Ketersediaan sumber model.

27.6 Fitur suara tidak berfungsi

Periksa:

- FFmpeg.
- Dependency TTS.
- Model STT.
- API key jika memakai provider cloud.
- Log error.

27.7 GitHub upload gagal

Periksa:

- Token masih aktif.
- Permission Contents sudah Read and write.
- Repository tujuan benar.
- Branch tersedia.
- Ukuran file sesuai batas.
- Repository termasuk allowlist jika diwajibkan.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 28. Batasan Sistem

Project ini dirancang agar dapat berjalan pada server dengan resource terbatas. Ada beberapa hal yang perlu dipahami sebelum menggunakannya.

1. Model lokal 0.5B dan 1.5B tidak setara dengan model cloud besar.
2. Model 3B lebih kuat, tetapi tetap memiliki keterbatasan.
3. Pemrosesan media membutuhkan CPU dan RAM tambahan.
4. TTS lokal dapat terdengar robotik.
5. Desain gambar bukan gambar generatif.
6. Sandbox tanpa isolasi OS bukan lingkungan eksekusi yang benar-benar aman.
7. Layanan gratis dapat berubah atau tidak tersedia.
8. Model lokal tidak otomatis memiliki informasi terbaru.
9. Hasil AI dapat salah dan perlu diperiksa.
10. Kinerja bot bergantung pada spesifikasi server dan jumlah pengguna.

Catatan penggunaan

Project ini bukan pengganti sistem keamanan server profesional. Fitur eksekusi kode, penyimpanan data, dan integrasi API harus dikonfigurasi secara hati-hati.

"⬆ Kembali ke Daftar Isi" (#daftar-isi)

---

## 29. Informasi Project

AI LOCAL + WHATSAPP BOT

Komponen| Teknologi
Runtime| Node.js
WhatsApp| Baileys
Deployment| Pterodactyl
Architecture| Single Process
AI| Local LLM + Optional Cloud
Storage| Local Files / JSON
Automation| WhatsApp Commands

Prinsip utama

«Build locally. Process independently. Automate responsibly.»

Project ini dikembangkan untuk menghadirkan asisten WhatsApp yang fleksibel, mandiri, dan dapat disesuaikan dengan kebutuhan server.

AI LOCAL + WHATSAPP BOT

"SELF-HOSTED" · "LOCAL FIRST" · "MODULAR" · "OPEN TO DEVELOPMENT"

Powered by Node.js and Local AI.
