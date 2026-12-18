<<<<<<< HEAD
AI LOKAL + BOT WHATSAPP (1 proses, untuk Pterodactyl)

1. Upload semua file ke server (index.js, package.json, config.json).
2. Edit config.json -> isi "botNumber" (contoh 628123456789).
3. Egg: Node.js (pilih Node 20 atau 22, image Debian/Ubuntu, BUKAN Alpine).
   Startup: JS_FILE = index.js  (egg Node biasanya jalankan npm install otomatis).
   Kalau tidak, pakai startup command: npm install && node index.js
4. Start server. Lihat console:
   - pertama kali model diunduh otomatis (0.4 GB untuk 0.5b, 1.1 GB untuk 1.5b)
   - muncul "KODE PAIRING: XXXX-XXXX" -> masukkan di WhatsApp > Perangkat tertaut
5. Chat ke nomor bot. Perintah: .ai <tanya>, .reset, .menu (chat pribadi: langsung kirim pesan).

Catatan:
- CPU 90% = kurang dari 1 core, jadi threads dibuat 1 dan balasan butuh ~10-60 detik.
- Mau lebih pintar: ubah "model" jadi "1.5b" (lebih lambat, RAM ~1,6 GB).
- Kalau server sering mati/OOM: pakai "0.5b" dan turunkan "contextSize" ke 768.

CATATAN ERROR npm:
- "EALLOWGIT ... git have been disabled": npm di Node 24 memblokir paket dari git. Sudah diatasi dengan file .npmrc (allow-git=all). Pastikan file .npmrc ikut ter-upload.
- "EINVALIDTAGNAME ... &&": kolom "Additional Node Packages" di Startup terisi "&&". Kosongkan kolom itu.

PERINTAH: ketik .menu di WhatsApp untuk daftar lengkap.
Ada: AI (.ai .code .cari .persona), alat tulis (.terjemah .ringkas .perbaiki .jelaskan .pantun .puisi .caption .ide .email),
gambar (.img .qr .ssweb), info (.cuaca .gempa .sholat .kurs .kripto .jam), alat (.hitung .pendekin .base64 .password .acak .pilih .dadu .koin),
catatan & pengingat (.catat .catatan .hapuscatatan .ingatkan .pengingat .batalingat), .status, .ping.
Alat tulis bisa dipakai dengan membalas (reply) pesan.

config.json tambahan:
- ownerNumber : nomor kamu (628xxx) untuk perintah .ban / .unban (jika gagal di grup, pakai chat pribadi)
- cooldownSec : jeda antar perintah per orang (default 3 detik)
- autoSearch  : pertanyaan "siapa/apa itu/..." otomatis dicarikan info di Wikipedia dulu
Data catatan/pengingat/ban tersimpan di folder data/ (jangan dihapus kalau mau tetap ada).
Model hanya satu yang aktif sekaligus (RAM 2 GB). Ganti "model" di config.json lalu restart.
Layanan luar (tanpa key, bisa sewaktu-waktu lambat/mati): pollinations.ai, wttr.in, wikipedia, BMKG, aladhan, er-api, coingecko, qrserver, thum.io, is.gd.

FITUR SUARA (butuh ffmpeg):
- ffmpeg dipasang otomatis lewat paket @ffmpeg-installer/ffmpeg (optional). Kalau gagal terpasang, fitur suara mati tapi bot tetap jalan.
- .vn <teks>                 teks jadi voice note
- .vai <pertanyaan>          AI menjawab (teks + voice note)
- .efek <nama> <teks>        voice note dengan efek (robot, cowok, cewek, anak, raksasa, alien, gema, hantu, radio, cepat, lambat)
- .ubahsuara <efek>          balas (reply) sebuah voice note -> suaranya diubah (voice changer)
- .suara on/off              jawaban AI otomatis juga jadi voice note; .suara efek <nama>; .suara bahasa <id/en/ja/...>
- Suara AI memakai Google Translate TTS (tanpa key, tidak resmi): suaranya standar, bukan suara kloning, dan bisa sewaktu-waktu berubah/diblokir.
- Telepon WhatsApp tidak bisa dijawab oleh bot (Baileys tidak mendukung audio panggilan). Panggilan masuk ditolak otomatis + balasan teks (matikan dengan "rejectCalls": false).
- Bot belum bisa MENDENGAR voice note (speech-to-text) karena terlalu berat untuk RAM 2 GB / CPU 90%.

AI CLOUD GRATIS (opsional, jauh lebih pintar dari model lokal)
Urutan: Gemini -> Groq -> OpenRouter -> model lokal (cadangan). Kalau satu kena batas (429), otomatis pindah ke berikutnya.
1. Gemini  : https://aistudio.google.com/apikey  -> isi "geminiKey". Gratis tanpa kartu. Bisa cari info terbaru (Google Search), baca gambar (.lihat), dan suara AI.
             CATATAN: di paket gratis, Google boleh memakai data percakapan untuk meningkatkan produknya. Jangan kirim data rahasia.
2. Groq    : https://console.groq.com/keys     -> isi "groqKey". Gratis. Dipakai untuk cadangan chat DAN mendengar voice note (Whisper).
3. OpenRouter (opsional): https://openrouter.ai/keys -> isi "openrouterKey" + "openrouterModel" (pilih model yang berakhiran :free).
Key juga bisa lewat variabel: GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY. Jangan bagikan key ke siapa pun.
Nama model bisa berubah dari waktu ke waktu; kalau error 404 di console, ganti "geminiModel" / "groqModel" ke model yang tersedia.
Hemat RAM: set "model": "off" untuk mematikan model lokal (tapi tidak ada cadangan kalau semua API gagal).

Fitur yang aktif dengan key:
- .ai / .code / .cari / alat tulis memakai AI cloud (ingatan percakapan, info terbaru via Google Search)
- .lihat   kirim gambar dengan caption .lihat <tanya> (atau balas gambar) -> AI membaca gambar
- .dengar  balas voice note -> jadi teks
- Chat pribadi: kirim voice note -> bot mendengar lalu menjawab teks + voice note (seperti ngobrol suara)
- .gantisuara <Kore/Puck/Charon/Fenrir/Aoede/Zephyr/Leda/Orus>  suara AI lebih natural (Gemini TTS); efek .efek/.suara tetap bisa dipakai

OTAK PINTAR (butuh minimal satu API key gratis)
- Agen alat: di .ai / chat pribadi, AI memutuskan sendiri memakai alat (cuaca, kurs, kripto, gempa, hitung, waktu, berita, buat gambar, catat, ingatkan, ingat).
  Contoh: "besok hujan nggak di Bandung?", "ingatkan aku 30 menit lagi cek oven", "bikinin gambar kucing pakai topi". Matikan dengan "agent": false.
  Tiap pemakaian alat = 1 permintaan API tambahan (maks 3 langkah), jadi kuota gratis terpakai lebih cepat.
- Ingatan jangka panjang: .ingat <fakta>, .ingatan, .lupa <no|semua>. Disimpan di data/db.json dan ikut dipakai AI saat menjawab. Tersimpan hanya yang kamu minta.
- .pikir <soal>  penalaran bertahap untuk soal sulit
- .rangkum       ringkas obrolan grup (hanya pesan yang dicatat sejak bot menyala, disimpan di memori, hilang saat restart)
- .baca          kirim/balas PDF atau .txt dengan caption .baca <pertanyaan>

MEDIA PINTAR (butuh Gemini API key; suara juga bisa lewat Groq)
Di CHAT PRIBADI cukup kirim, bot otomatis membaca:
- Foto / stiker : dijelaskan isinya (juga membaca teks di gambar). Setelah itu tinggal bilang: "jadikan hitam putih", "blur 10", "putar 90", "potong persegi", "bikin stiker" -> bot mengeditnya.
- Video         : dijelaskan isinya (maks ±14 MB). Bisa diedit: hitam putih, blur, cepat, lambat, bisu, dll. (maks 30 detik; CPU 90% jadi agak lama)
- Voice note    : didengar lalu dijawab teks + voice note. Audio non-VN: ditranskrip.
- Dokumen       : PDF (via Gemini), DOCX, XLSX, PPTX, ZIP (daftar isi), TXT/CSV/JSON/kode -> diringkas. Tambah caption/pertanyaan untuk tanya khusus.
- Link          : kirim link saja -> halamannya diringkas.
- Lokasi        : dikirim -> alamatnya disebutkan.
Balas (reply) media dengan pertanyaan juga bisa, dan di grup pakai perintah: .lihat .baca .ocr .soal .tgambar .edit .stiker .toimg .mp3 .ringkaslink
Keterbatasan: edit memakai ffmpeg (filter tetap), BUKAN AI generatif. Ganti background / hapus objek / tambah objek belum bisa
karena API pengedit gambar AI tidak ada yang gratis. Daftar kemampuan edit ditampilkan saat instruksi tidak bisa dijalankan.
Fitur stiker & edit butuh ffmpeg. Media mentah tidak disimpan di disk (hanya referensi di memori 10 menit; video diproses lewat folder tmp/ lalu dihapus).

=======================================================
MODE MANDIRI (default): TANPA API AI LAIN
=======================================================
Semua "otak" jalan di server sendiri. Key Gemini/Groq/OpenRouter DIABAIKAN selama "useCloud": false.
(Set "useCloud": true hanya kalau suatu hari mau memakai AI cloud lagi.)

Yang dipakai (semua lokal):
- Otak bahasa : model Qwen lokal (config "model": 0.5b / 1.5b / coder-1.5b). Beri identitas lewat "botName" dan "creator".
- Telinga     : Whisper lokal (transformers.js) untuk voice note & audio video. Model diunduh sekali (~80 MB) ke folder models/hf.
- Mata        : OCR Tesseract (Indonesia+Inggris) + deskripsi gambar lokal (ViT-GPT2, bahasa Inggris lalu diterangkan ulang oleh model bahasa).
- Mulut       : MMS-TTS Indonesia lokal; kalau gagal, cadangan Google TTS (matikan dengan "ttsWebFallback": false).
- Dokumen     : PDF (unpdf), DOCX/XLSX/PPTX, TXT/CSV/JSON/kode, ZIP dibaca langsung di server.
- Cari info   : DuckDuckGo (tanpa key) + Wikipedia, lalu dirangkum model lokal.
- Alat cerdas : "cuaca bandung", "kurs dolar", "berapa 10 usd ke idr", "gempa", "jadwal sholat jakarta", "ingatkan aku 10 menit minum obat",
                "harga btc", "jam berapa sekarang" langsung dijalankan tanpa AI.
- Belajar     : bot belajar dari kamu & menyimpan di data/kb.json
    .ajari siapa pembuatmu? | Aku dibuat oleh Budi     -> jawaban tetap
    .simpan Panduan | teks...  atau balas dokumen dengan .simpan Panduan -> bot bisa menjawab dari isinya (pencarian BM25)
    .pengetahuan, .hapuspengetahuan <no|qa|semua>
  Hanya owner (ownerNumber di config.json) yang boleh mengajari; kalau ownerNumber kosong, semua orang bisa.

Pemasangan: package @huggingface/transformers dan tesseract.js bersifat optional (cukup berat, onnxruntime ~ratusan MB). Kalau gagal terpasang,
fitur terkait menampilkan pesan, bot tetap jalan. Pemakaian pertama tiap fitur mengunduh modelnya dulu (butuh internet keluar).

Keterbatasan yang jujur:
- Model bahasa 0.5B/1.5B JAUH lebih lemah daripada AI cloud. Tidak "tahu semua"; untuk fakta terbaru bot mencari di web dulu lalu merangkum.
  Pakai "model": "1.5b" kalau RAM cukup (dengan fitur media aktif, 0.5b lebih aman di RAM 2 GB; model media dibuang dari RAM saat 60 detik idle).
- Melatih LLM dari nol tidak mungkin di spek ini; "belajar" di sini = menyimpan pengetahuan & mengambilnya saat menjawab.
- Deskripsi gambar/video lokal kasar (tanpa detail halus). Suara TTS lokal terdengar robotik. Pembuatan gambar AI tidak tersedia (perlu GPU).
- Semua pemrosesan berat berjalan satu per satu (antre) dan lambat di CPU 90%.

=======================================================
SETELAH UPGRADE SERVER (CPU 180%, RAM 7 GB, NVMe 10 GB)
=======================================================
config.json sudah disetel ulang:
- "model": "3b"  (Qwen2.5 3B, ~2 GB) -> jauh lebih pintar dari 0.5B/1.5B, masih lancar di ~1,8 core (sekitar 3-5 kata/detik).
  Untuk coding: "coder-3b". Kalau ingin lebih cepat: "1.5b". Model 7B sengaja tidak dipakai: ~4,7 GB, terpecah beberapa file, dan terlalu lambat di CPU ini.
- "threads": 2, "contextSize": 3072 (ingatan & dokumen lebih panjang), "maxTokens": 320
- "sttModel": "Xenova/whisper-small" (mendengar bahasa Indonesia lebih akurat)
- Model media bertahan di RAM 180 detik ("idleSec") supaya balasan berikutnya lebih cepat.
Model baru diunduh otomatis saat bot dijalankan ulang (model lama tetap di folder models/, hapus manual kalau mau hemat disk).

=======================================================
STUDIO: BOT MEMBUAT DOKUMEN, FILE & GAMBAR SENDIRI
=======================================================
Semua dibuat di server sendiri (library JS), lalu dikirim ke chat. Tinggal tulis biasa di chat pribadi:
  "buatkan surat izin sakit untuk kantor dalam bentuk pdf"
  "bikin makalah tentang perubahan iklim jadi word"
  "buatkan tabel anggaran acara 17 agustus"            -> Excel (rumus =SUM ikut dibuat)
  "buatkan presentasi tentang daur ulang sampah"       -> PowerPoint
  "buatkan poster lomba 17 agustus di balai desa"      -> gambar PNG
Perintah: .buat .buatpdf .buatword .buatexcel .buatppt .buatcsv .buattxt .buathtml
Revisi lewat bahasa biasa (30 menit setelah dokumen jadi): "tambahkan bagian kesimpulan", "ubah judulnya jadi ...", "hapus bagian 2", "jadikan word", "jadikan excel/ppt/pdf".
  Atau kirim/balas dokumen (DOCX/PDF/TXT) lalu .revisi <instruksi>.
Lain-lain: .kodefile <deskripsi> (kode jadi file), .buatfile nama.ext | isi, .topdf (balas foto/teks), .kirimfile <url>,
           .fileku (daftar & kirim ulang file buatan, disimpan di data/files, otomatis dihapus >14 hari / >40 file), .hapusfile
Gambar (tanpa AI generatif, desain template + warna): .desain <deskripsi bebas> (AI memilih template & mengisi teks) atau langsung:
  .poster Judul | Subjudul | info1; info2      .ucapan Selamat Ulang Tahun | Sinta | Semoga sehat selalu
  .quote Teks | Penulis                         .sertifikat Nama | Judul | Keterangan | Tanggal | Penerbit
  .kartunama Nama | Jabatan | Telp | Email | Alamat     .banner Judul | Subjudul     .logo Nama | Slogan     .wallpaper senja
  .grafik batang Penjualan | Jan=10, Feb=20, Mar=15   (juga: garis, pie)       .meme teks atas | teks bawah  (kirim/balas foto)
  Tambah warna:laut / senja / hutan / royal / mawar / emas / malam / terang
Catatan penting:
- Penulisan dokumen oleh model lokal butuh waktu: surat/tabel ~1-3 menit, makalah/laporan (bertahap per bagian) ~3-6 menit. Bot menampilkan progres.
  Mutu tulisan model 3B cukup untuk draf; selalu periksa isinya. Data pribadi yang tak diketahui ditulis [placeholder].
- Gambar adalah desain (teks, bentuk, grafik), BUKAN foto/lukisan hasil AI. Foto realistis butuh GPU; tidak tersedia di spek ini.
- Teks pada gambar memakai font DejaVu Sans (paket dejavu-fonts-ttf). Emoji tidak tampil pada gambar/PDF.
- PDF memakai font standar Helvetica (karakter di luar Latin dasar bisa hilang).
- Paket docx, pdfkit, exceljs, pptxgenjs, @resvg/resvg-js, dejavu-fonts-ttf bersifat optional; jika ada yang gagal terpasang, fitur terkait memberi pesan jelas.

=======================================================
SANDBOX CODING (AI punya ruang kerja sendiri + internet bebas)
=======================================================
LANGKAH WAJIB: isi "ownerNumber" di config.json (nomor kamu, mis. 628123456789). Tanpa itu sandbox menolak semua orang.
Kalau bot tidak mengenalimu sebagai owner, ketik .idku di chat pribadi dan pakai angka yang ditampilkan.

Perintah (khusus owner & orang yang kamu izinkan lewat .izinkode <nomor>, hanya chat pribadi):
  .coding <tugas>        agen coding otonom: menulis file, menjalankan, membaca error, memperbaiki, sampai selesai (maks "agentSteps" langkah).
                         Contoh: "buat program python yang mengambil harga bitcoin dari internet lalu simpan grafiknya ke png".
                         Proyek berlanjut di folder yang sama: ".coding tambahkan fitur ...", ".coding baru <tugas>" untuk memulai konteks baru.
                         Atau tulis biasa: "buatkan program python hitung faktorial dan jalankan".
  .jalankan <kode>       jalankan kode langsung (js, py, sh, php, c, cpp). Bisa blok ```kode``` atau balas pesan berisi kode.
  .shell <perintah>      perintah bash bebas (curl, git, pip install, npm install, dll).
  .ws / .lihatws / .ambil / .simpanws / .hapusws / .zipws   kelola folder kerja & kirim hasilnya ke chat (file baru dikirim otomatis).
  .cekruntime            lihat runtime yang terpasang (node, python3, gcc, php, git, ...). Hanya yang ada di server yang bisa dipakai.
  .sandbox on|off, .izinkode, .cabutkode (owner)
Fitur: folder kerja pribadi per pengguna (data/sandbox/<nomor>/), internet bebas, pip/npm install (di dalam folder kerja),
  batas waktu (sandboxTimeoutSec), batas memori yang dipantau & dihentikan paksa (sandboxMemMB), batas disk (sandboxDiskMB), log audit data/sandbox.log.

KEAMANAN - BACA INI:
- Kode berjalan di server yang sama dengan bot. Kecuali bubblewrap (bwrap) tersedia dan jalan, TIDAK ada isolasi OS (cek di console saat start atau .cekruntime).
  Artinya kode yang dijalankan secara teknis bisa membaca file bot (sesi WhatsApp, config.json berisi key) dan memakai internet atas nama servermu.
  Karena itu sandbox sengaja hanya untuk owner dan orang yang benar-benar kamu percaya, dan mati di grup. JANGAN izinkan orang asing.
- "sandboxGuard" menolak pola berbahaya yang jelas (akses folder bot, rm -rf /, fork bomb, kill proses) untuk kode buatan AI dan pengguna non-owner.
  Itu hanya pengaman sederhana, bukan tembok keamanan. Owner yang menjalankan .shell/.jalankan sendiri tidak dibatasi guard ("bebas").
- Kode buatan AI model kecil bisa keliru atau melakukan hal tak terduga. Perhatikan apa yang diminta; agen hanya jalan atas perintahmu.
- Pakai wajar: banyak penyedia hosting melarang mining, DDoS, port scan, spam. Pelanggaran bisa membuat servermu disuspend.
- Memori sandbox (1500 MB) dipakai bersama model AI; kalau server sering kehabisan RAM, turunkan sandboxMemMB atau pakai model lebih kecil.

=======================================================
TAG FILE -> JALANKAN / CEK / UBAH (untuk owner & orang yang diizinkan, chat pribadi)
=======================================================
Cukup TAG (balas) sebuah file/kode lalu tulis biasa:
  [tag app.py]   "jalankan"                     -> file masuk folder kerja, dijalankan, hasil/file keluaran dikirim ke chat
  [tag app.py]   "jalankan dengan argumen 5 10 input: budi\n20"   -> argumen & input (stdin) ikut
  [tag app.py]   "cek kode ini"                 -> cek sintaks otomatis + AI mereview (fungsi, bug/risiko, saran)
  [tag app.py]   "tambahkan validasi input"     -> agen mengubah file, mengujinya, lalu MENGIRIM file hasil (cadangan asli: app.py.bak)
  [tag proyek.zip] "jalankan"/"cek"/"tambahkan fitur login" -> zip diekstrak, proyek dikenali (package.json, requirements.txt, Makefile, main.py, dll.)
  [tag pesan berisi kode] "jalankan" / "cek" / "perbaiki"  -> teks kodenya dipakai sebagai file
Setelah satu file dikerjakan, 15 menit ke depan cukup tulis "perbaiki errornya", "jalankan lagi", atau "tambahkan fitur X" tanpa tag ulang.
Perintah setara: .jalankanfile  .cekfile  .ubahfile <instruksi>  .diff <file> (lihat perubahan)  .balikkan <file> (kembali ke .bak)
  Bisa juga tanpa tag dengan menyebut nama file di folder kerja: .cekfile hello.py
Dokumen biasa (DOCX/PDF) yang di-tag + "ubah ..." diteruskan ke fitur revisi dokumen; "cek" membacanya seperti .baca.
Catatan:
- Proyek server/bot yang berjalan terus akan dihentikan di batas waktu (60-180 dtk) dan laporan log-nya dikirim.
- Instalasi paket (npm/pip) memakai internet & disk folder kerja. Zip dibatasi 60 MB (isi maks 150 MB).
- Perubahan oleh model lokal 3B pada file besar/rumit bisa keliru: selalu cek dengan .diff dan uji; .balikkan untuk membatalkan.

=======================================================
PEMAHAMAN DALAM: "membaca semuanya dan langsung mengerti"
=======================================================
Jujur: model AI tidak bisa membaca "semuanya dalam 1 token". Setiap model punya batas konteks (di sini "contextSize", kini 6144 token ~ 18 ribu karakter),
dan membaca teks lebih panjang = lebih lama di CPU. Yang dibuat adalah cara agar hasil akhirnya terasa seperti langsung paham:
1. Dokumen/halaman PANJANG dibaca bertahap (map-reduce): dipotong, tiap bagian diringkas, lalu digabung. Maks "mrMaxChunks" bagian; kalau lebih
   banyak, bagian diambil merata dari seluruh isi. Hasil disimpan di cache: dokumen yang sama dibuka lagi = jawaban INSTAN (data/sumcache.json).
2. Semua yang pernah kamu kirim untuk dibaca (dokumen, PDF, link) otomatis diindeks ("autoIndex"), hanya terlihat olehmu. Lain kali cukup tanya
   langsung di chat ("tadi di dokumen itu soal biaya bilang apa?") dan bot mencarinya, tanpa membaca ulang. .lupakanbacaan untuk menghapus.
3. Pencarian hybrid: kata kunci (BM25) + arti (embedding multilingual-e5-small, ±120 MB diunduh sekali). Mengerti sinonim & bahasa campur.
   Untuk dokumen lama yang belum terindeks arti: .indeks (owner).
4. Ringkasan percakapan berjalan ("autoSummary"): tiap "summaryEvery" pesan (default 5) bot meringkas obrolan dan menyisipkannya ke ingatan, jadi
   konteks lama tidak hilang walau riwayat dipangkas. Lihat/hapus: .ringkasanchat.
5. Peta kode: .petakode <folder> membuat daftar file, fungsi/class, dan impor seluruh proyek (juga disimpan sebagai PETA_KODE.md). Agen coding otomatis
   memakainya + kerangka file bernomor baris untuk file panjang, jadi tidak perlu membaca semua baris untuk paham proyek.
Konsekuensi: contextSize besar = memakai lebih banyak RAM (kecil, ~230 MB untuk 6144 di model 3B) dan prompt panjang diproses ~20-40 token/detik di
CPU ini, jadi membaca 4.000 token bisa 2-3 menit. Turunkan "contextSize" ke 3072 bila ingin lebih cepat. Dengan AI cloud (useCloud true) konteksnya jauh lebih besar & cepat.

=======================================================
DATA SENDIRI PER KONTAK, KUOTA/TOKEN, CACHE BERSAMA, OWNER TANPA BATAS
=======================================================
Setiap nomor/kontak punya ruang datanya sendiri (tidak terlihat kontak lain):
  fakta & nama & bahasa & persona, catatan, pengingat, file buatan, dokumen/bacaan pribadi, tanya-jawab pribadi, ringkasan percakapan, folder kerja sandbox,
  pengaturan suara, dan riwayat percakapan. Di grup, riwayat & dokumen terakhir tetap terpisah per orang.
  .profil  .kuota  .namaku <nama>  .bahasa <id/en/jv/su/ar/ja/ko/zh/ms>  .datasaya  .hapusdatasaya ya   (semua orang)
  .ajari dan .simpan oleh pengguna biasa = berlaku HANYA untuk dirinya (maks 100 tanya-jawab, 15 dokumen). Hanya owner yang bisa membuat pengetahuan umum.

Kuota harian per kontak ("token sendiri"), reset tengah malam WIB, diatur di config.json -> "limits":
  umum : 60 pesan AI, 60.000 token, 5 dokumen, 10 gambar, 12 analisis media, 15 voice note
  vip  : 300 pesan AI, 400.000 token, 30 dokumen, 60 gambar, 80 media, 100 suara   (antrean lebih cepat)
  owner: PENUH & TANPA BATAS (tanpa kuota, tanpa cooldown, antrean paling depan, tanpa pembatas sandbox)
  Token dihitung perkiraan dari panjang teks (sekitar 3,2 karakter per token) untuk semua pemakaian AI atas nama kontak itu.
Owner: .vip <nomor>  .unvip  .setkuota <nomor> <ai|tok|doc|img|media|voice> <angka>  .resetkuota <nomor>  .cekuser <nomor>  .daftaruser  .hapususer <nomor> ya

Cache dipakai bersama semua kontak, tetapi HANYA untuk hal yang aman dibagi:
  hasil info publik (cuaca, kurs, kripto, gempa, berita, sholat, kamus, Wikipedia), pencarian web, halaman link,
  transkrip suara / hasil analisis gambar / suara AI yang dibuat dari isi yang sama (dikenali dari isi file, bukan dari siapa pengirimnya),
  ringkasan dokumen panjang, dan jawaban AI untuk pertanyaan umum yang tidak pribadi & tidak bergantung waktu (12 jam; disela "⚡ dari cache").
  Percakapan pribadi, data pribadi, dan jawaban yang memakai ingatan seseorang TIDAK pernah masuk cache bersama.
  Owner: .hapuscache untuk mengosongkan semuanya.

Ketahanan (mengurangi kesalahan, bukan menjamin nol kesalahan):
  - Data disimpan atomik (file sementara lalu rename) + cadangan .bak; bila file rusak otomatis dipulihkan dari cadangan.
  - Cadangan harian ke data/backup/<tanggal> (7 hari terakhir), tiap 6 jam.
  - Uji mandiri saat start (hasilnya di console dan .cekdiri); tiap perintah dibatasi 30 menit; error tak terduga dicatat & bot tidak mati.
  - Owner: .cekdiri (cek kesehatan: model, ffmpeg, modul, font, RAM, disk, cache) dan .errorlog (15 error terakhir; kirim ke sini bila perlu perbaikan).

=======================================================
SENYAP TOTAL & KONTROL OWNER
=======================================================
Chat yang kamu ARSIPKAN, BISUKAN, atau BLOKIR di WhatsApp (nomor bot) -> bot TIDAK membalas apa pun: tidak ada balasan, tidak ada "sedang mengetik",
tidak ada tanda dibaca, tidak ada pengingat/siaran/notifikasi ke chat itu. Berlaku juga untuk grup yang diarsip/dibisukan, dan untuk nomor itu di dalam grup.
Pengecualian: chat denganmu (owner) tidak pernah disenyapkan, dan perintah owner tetap dilayani walau grupnya diarsip/dibisukan.
Cara kerja: bot mendengarkan sinkronisasi WhatsApp (arsip, bisu, daftar blokir) dan menyimpannya di data/db.json; status juga diperbarui saat kamu memakai
  .arsip .bisukan .blokir dari bot. Cek: .statuschat. Matikan salah satu jenis lewat config.json: silentOnArchive / silentOnMute / silentOnBlock.
Batasan jujur:
  - Arsip/bisu yang kamu lakukan SEBELUM bot pertama kali menyala belum tentu terkirim ke bot; status baru dikenali saat kamu mengubahnya lagi atau lewat
    .arsip/.bisukan/.senyap <nomor>. Gunakan .senyap <nomor> (alias .ban) untuk menyenyapkan permanen oleh bot.
  - WhatsApp bisa mengeluarkan chat dari arsip otomatis bila pengaturan "Tetap diarsipkan" mati; bot mengikuti status terakhir yang ia terima.
  - Kontak yang kamu blokir memang tidak bisa mengirim pesan; daftar blokir hanya dipakai agar bot tidak membalas/menyiarkan ke mereka.
Perintah owner: .statuschat  .arsip/.bukaarsip <nomor>  .bisukan <nomor> [jam]/.bukabisu  .blokir/.bukablokir <nomor>  .senyap/.bukasenyap <nomor>  .botgrup on|off
Pengaturan: .istirahat 23:00-05:00 (bot tidak melayani orang lain di jam itu)  .pemeliharaan on|off  .pergi <alasan>/.kembali  .sambutan <teks>
  .siaran <teks> lalu .siaran kirim (hanya ke kontak yang pernah memakai bot, jeda acak 5-12 dtk, bisa .siaran stop; pengguna bisa .berhenti)  .statistik  .menuowner
Perlindungan otomatis: anti-spam (lebih dari floodMax=8 perintah per 10 detik -> dijeda 5 menit; 3x -> dilarang otomatis & owner diberi tahu),
  sambutan untuk kontak baru, reaksi ⏳/✅/❌ pada tugas panjang, tanda dibaca, dan jeda mengetik acak agar terasa alami (owner tanpa jeda).

=======================================================
BOT MENGENAL SISTEMNYA SENDIRI (.sistem .bantuan)
=======================================================
Bot tahu kondisinya saat ini, bukan menebak: model yang aktif, apakah ffmpeg/modul/font terpasang, apakah GitHub aktif, batas kuota, dan (untuk owner) OS, CPU,
RAM & disk server yang terbaca langsung dari sistem (termasuk batas panel/cgroup). Pertanyaan seperti "kamu bisa apa?", "kamu pakai model apa?", "siapa yang buat kamu?",
"spek servermu?", "bisa upload ke github?" dijawab dari kondisi nyata itu (tanpa mengarang). .sistem = ringkasan; .sistem detail = lengkap (owner).
.bantuan <topik> mencari jawaban di panduan bawaan (README ini). Pengguna biasa hanya mendapat bagian publik; bagian owner/sandbox/keamanan/GitHub hanya untuk owner.
Agen coding juga diberi tahu lingkungannya (OS, arsitektur, jumlah core, RAM) agar kode yang dibuat cocok dengan server ini.

=======================================================
GITHUB: UPLOAD DENGAN KODE IZIN
=======================================================
Bot bisa mengunggah file/berkas ke GitHub dengan token milik BOT SENDIRI (dipasang owner di server; tidak pernah dikirim ke chat, tidak masuk log, tidak masuk sandbox).
Persiapan (owner):
  1. GitHub > Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token.
     Repository access: "Only select repositories" (pilih repo tujuan saja). Permissions: Contents = Read and write.
  2. Isi di config.json: "githubToken": "github_pat_..." (atau variabel lingkungan GITHUB_TOKEN di Startup panel), "githubDefaultRepo": "pemilik/nama".
     Repo lain yang boleh dipakai pengguna biasa: "githubAllowedRepos": ["pemilik/repo2"]. Cabang bawaan: "githubBranch": "main". Repo harus sudah punya minimal satu commit.
  3. Jangan pernah membagikan atau meng-commit config.json. Jika token bocor: cabut (revoke) di GitHub lalu buat baru.
Cara pakai: kirim/tag file (atau .zip dengan kata "ekstrak") lalu tulis "upload ke github" (atau .github upload; opsi: repo=pemilik/nama path=folder/ cabang=dev pesan="catatan commit").
  Sumber lain: .github upload nama.txt | isi file, .github upload fileku 2 (file buatan bot), atau nama file/folder di sandbox (khusus pengguna terpercaya).
Syarat KODE IZIN: bot meminta kode 6 digit sekali pakai. Permintaan dikirim ke owner (berisi pengaju, repo, daftar file); owner memberikan kode ke pengaju bila setuju;
  pengaju mengetik .kodegh <kode>. Kode berlaku 10 menit, hanya untuk pengaju itu, 5x salah = dikunci 15 menit. Jika pengaju adalah owner, kode tampil di chat yang sama sebagai konfirmasi.
  Owner dapat menolak: .github tolak <kode>; pengaju dapat .github batal.
Pengaman otomatis: file/jalur sensitif ditolak (.env, config.json, kunci .pem/.key, sesi, .git), folder .github (workflow) hanya untuk owner, file dipindai dari pola kunci/token
  (ghp_, github_pat_, AIza, gsk_, sk-, private key, dan kunci milik bot) dan upload dibatalkan bila ada, total maks githubMaxMB (20 MB) & 200 file, repo pengguna biasa dibatasi daftar izin,
  kuota upload per hari (umum 3, vip 20, owner tanpa batas), dan semua pesan keluar/log otomatis menyamarkan token (diganti [disembunyikan]).
Satu file = satu commit lewat Contents API (memperbarui file jika sudah ada); banyak file = satu commit lewat Git Data API. Hasil: tautan file/commit.
Catatan jujur: kode yang dijalankan owner lewat sandbox (.shell/.jalankan) bisa membaca config.json karena satu server; jangan menjalankan kode asing sebagai owner.

=======================================================
GAYA & BAHASA OTOMATIS
=======================================================
Bot mempelajari cara tiap pengguna menulis (dari pesan ke AI): bahasa (Indonesia/Inggris/Jawa/Sunda), nada (formal "saya/Anda", santai "aku/kamu", gaul "gue/lu"),
pemakaian emoji, dan panjang pesan, lalu membalas dengan gaya serupa agar terasa nyaman. Mulai berlaku setelah ±3 pesan; tidak meniru kata kasar.
Per pengguna: .gaya (lihat), .gaya off/on, .gaya reset. Pengaturan eksplisit .bahasa dan .persona selalu mengalahkan gaya otomatis.
Catatan: kemampuan model lokal untuk bahasa Jawa/Sunda terbatas; bila kurang yakin bot mencampur dengan Indonesia santai. Pengguna dengan gaya serupa berbagi cache jawaban umum.

=======================================================
ARSIP PENGGUNA & PRIVASI
=======================================================
Semua percakapan dan aktivitas disimpan di folder pengguna/ pada folder bot, satu folder per pengguna bernama <Nama>_<nomor> (nama dari profil WhatsApp / .namaku; folder otomatis
ikut diganti nama bila nama berubah). Isinya:
  chat/YYYY-MM-DD.log        riwayat pesan: ◀ dari pengguna, ▶ dari bot (teks, keterangan media, nama file; grup hanya perintah ke bot)
  aktivitas/YYYY-MM-DD.log   apa saja yang dilakukan: perintah, hasil/kegagalan, waktu proses, permintaan upload GitHub, dll.
  file/                      salinan file yang dibuat bot untuk pengguna
  profil.json, data.json     profil, tingkat, gaya terdeteksi; fakta, catatan, pengingat, kuota hari ini, ringkasan chat, dokumen & tanya-jawab pribadi
  media/                     (opsional) media yang diterima, aktifkan dengan "saveMedia": true (maks 15 MB/file, userMediaMaxMB per pengguna)
Token/kunci disamarkan di log. Berkas biasa (teks) yang bisa dibuka langsung; folder workspace sandbox tetap di data/sandbox/<nomor> (ikut dilihat lewat .folder).
Owner membuka semuanya: .riwayat <nomor> [tanggal], .aktivitas <nomor> [tanggal], .folder <nomor>, .ekspor <nomor> (zip), .caririwayat <kata>.
Pengguna: .riwayatku, .eksporku (zip data sendiri), .privasi, .jangansimpan on/off (jika logOptOut true), .hapusdatasaya ya (menghapus semuanya termasuk folder ini).
Transparansi: kontak baru mendapat pemberitahuan bahwa percakapan disimpan di server pemilik bot (matikan teks itu dengan "privacyNotice": false hanya jika kamu menyampaikannya dengan cara lain).
Pengaturan: logChats (true/false), retentionDays (0 = simpan selamanya; angka = hapus log lebih lama dari N hari), userLogMaxMB (batas per pengguna; log terlama dibuang), logOptOut.
Pertimbangan: menyimpan semua percakapan berarti data orang lain ada di servermu. Jaga akses panel/file, beri tahu pengguna, dan hormati permintaan hapus data.

=======================================================
AKSI WHATSAPP OLEH OWNER TANPA COMMAND
=======================================================
Sebagai owner kamu cukup MENGETIK BIASA di chat pribadi dengan bot (di grup awali dengan .ai). Bot memahami kalimatnya lalu langsung menjalankan di akun WhatsApp bot:
  Profil      : "ganti nama profil jadi Nova AI" · "ganti bio jadi Asisten AI siap membantu" · kirim foto lalu "ganti foto profil" · "hapus foto profil"
  Status/story: "pasang status: Selamat pagi semua warna biru" · kirim foto/video lalu "pasang status ini" · "hapus status"
  Grup        : "gabung ke grup https://chat.whatsapp.com/XXXX" · "cek info grup <tautan>" · "daftar grup" · "link grup Keluarga" · "keluar dari grup Promosi"
                "ganti deskripsi grup Keluarga jadi ..." · "ganti nama grup ini jadi ..." · "buat grup Belajar Bareng dengan anggota 628123456789"
                "jadikan 628123456789 admin" · "turunkan 628123456789" · "keluarkan 628123456789" · "tambahkan 628123456789 ke grup Keluarga" (bot harus admin)
  Privasi     : "sembunyikan last seen" · "tampilkan foto profil ke kontak saya" · "matikan centang biru" · "atur siapa yang bisa menambahkan ke grup ke kontak saya"
  Lain-lain   : "kirim pesan ke 628123456789: halo!" · "info akun"
Keamanan: hanya OWNER yang mengaksesnya (pengguna lain tidak). Aksi berisiko (keluar grup, hapus foto/status, keluarkan anggota) meminta jawaban "ya". Kalimat yang tak dikenali
  polanya dicoba ditafsirkan AI lalu SELALU dikonfirmasi dulu. Nama grup dicari dari grup yang diikuti bot (jika ada beberapa yang mirip, bot meminta nama lebih lengkap).
Status WhatsApp dilihat oleh: kontak yang pernah memakai bot (tanpa yang diarsip/bisu/blokir) + nomor bot, atau hanya owner jika "statusAudience": "owner". Status teks memakai warna latar
  (biru, hijau, merah, ungu, oranye, pink, hitam, abu, kuning, tosca). Daftar contoh juga ada di .aksiwa.
Catatan: ganti foto profil membutuhkan pustaka gambar (jimp, sudah ada di paket opsional) atau sharp. Perubahan nama/bio mengikuti batas WhatsApp (nama 25 karakter, bio 139).
Perubahan grup (deskripsi, nama, anggota) butuh bot berstatus admin. Fitur memakai API WhatsApp tidak resmi (Baileys): pemakaian wajar dan jangan berlebihan agar nomor tidak dibatasi.

=======================================================
SUARA TANPA COMMAND (LEMBUT & MANIS)
=======================================================
Semua pengguna bisa meminta suara hanya dengan kalimat biasa (tanpa .vn):
  "kirim vn: halo semuanya, selamat pagi"      -> membacakan persis teks itu
  "buatkan voice note sapa aku dong"           -> AI menulis naskah pendek lalu diucapkan
  "bikin vn pakai suara cowok: apa kabar bro"  -> gaya suara hanya untuk vn itu
  "bacain ini pakai suara" (balas/tag sebuah pesan)
  "jawab pakai voice note: apa itu inflasi?"   -> jawaban teks + voice note
  "balas pakai suara aja"  /  "balas pakai teks aja"   -> mode balas otomatis pakai suara ON/OFF
Mengubah suara (berlaku hanya untuk pengguna itu, tiap pengguna berbeda):
  "ubah suaramu jadi manis" · "suaranya yang lembut aja" · "ganti suara jadi cowok" · "lebih pelan suaranya" · "suaramu lebih cepat dong" · "ubah suara jadi bahasa Inggris"
  "suaraku sekarang apa?" untuk melihat pengaturan; .suaraku juga menampilkan pilihan.
Gaya tersedia: lembut (lembut & manis, BAWAAN), manis, ceria, tegas, cowok, berat, anak, robot, normal. Kecepatan 0,7x-1,4x. Bahasa suara: id, en, ja, ar, ko, zh, jawa, sunda.
Cara kerja: gaya = pergeseran nada + filter halus (ffmpeg) pada suara dasar; bila Gemini aktif (useCloud + key) gaya juga dikirim sebagai arahan "ucapkan dengan suara lembut, manis..." ke
  suara AI (Achernar untuk lembut). Tanpa itu suara dasar adalah TTS lokal (MMS) atau Google TTS, jadi "manis" berarti nada/tempo lembut, bukan suara manusia sungguhan.
Kuota: dihitung sebagai "voice note" (umum 15/hari). Butuh ffmpeg.

=======================================================
PLATFORM: VPS, PTERODACTYL, TERMUX, DOCKER
=======================================================
Bot mengenali tempatnya berjalan (vps / pterodactyl / termux / docker) dan menyesuaikan diri; ringkasannya tercetak di console saat start (+ peringatan bila ada komponen hilang).
Tidak ada yang wajib selain Node.js 20+: node-llama-cpp (model lokal), transformers, ffmpeg-installer, dll bersifat OPSIONAL. Jika gagal terpasang (mis. di Termux), bot TETAP jalan
  dan fitur terkait menampilkan pesan jelas. Konfigurasi bisa "model": "auto" (memilih model sesuai RAM) dan "threads": "auto".
Pilihan AI bahasa per platform:
  - VPS/Docker/Pterodactyl (Debian/Ubuntu, glibc): model lokal bawaan (node-llama-cpp) -> "model": "auto" / "3b" / "1.5b".
  - Termux/Android atau Alpine: model lokal umumnya TIDAK tersedia. Gunakan server AI lokal (Ollama / llama.cpp server) lewat
    "localServerUrl": "http://127.0.0.1:11434/v1" (+ "localServerModel": "qwen2.5:1.5b"), atau AI cloud gratis (useCloud true + key), atau jalan tanpa AI bahasa.
Skrip & berkas (jalankan dengan bash):
  install-vps.sh       pasang Node, ffmpeg, python, git (apt/dnf) lalu npm install
  install-termux.sh    pasang paket Termux, npm install, aktifkan wake-lock, buat skrip Termux:Boot
  run.sh               supervisor: restart otomatis dengan jeda bertahap, log di logs/bot.log; hentikan dengan membuat berkas .stop
  ecosystem.config.cjs PM2 (pm2 start ecosystem.config.cjs && pm2 save && pm2 startup)
  wa-ai-bot.service    systemd (edit path/user lalu salin ke /etc/systemd/system)
  Dockerfile + docker-compose.yml (volume: session, data, pengguna, models, logs)
Kestabilan di dalam bot: sambung ulang WhatsApp dengan jeda bertahap (2 -> 60 dtk + acak), pembersihan soket lama, pemantau koneksi, penyimpanan data saat SIGTERM/SIGINT/SIGHUP,
  penjaga memori (model media dibuang dari RAM bila >90% batas), model gagal dimuat tidak mematikan bot, ffmpeg diuji sebelum dipakai, waktu WIB tanpa bergantung data zona waktu sistem.
Pterodactyl: cukup unggah, JS_FILE=index.js. Termux: bash install-termux.sh lalu bash run.sh; matikan penghematan baterai untuk Termux.
Satu nomor WhatsApp = satu bot yang berjalan. Menjalankan dua instance dengan sesi yang sama akan saling menendang (kode 440).
=======
<div align="center">

<img src="docs/assets/branding/nova-logo.svg" alt="Logo Nova AI" width="320">

</div>

<p align="center">
  <img src="docs/assets/branding/nova-banner.png" alt="Banner Nova AI: asisten AI WhatsApp dengan Smart Model Router untuk qwen3.5:0.8b, qwen3.5:4b, dan qwen2.5-coder:3b" width="100%">
</p>

<h3 align="center">Asisten AI WhatsApp yang memilih otaknya sendiri.</h3>

<p align="center">
  <a href="#12-instalasi">Instal</a> ·
  <a href="docs/tutorial/README.md">Tutorial</a> ·
  <a href="docs/API.md">API</a> ·
  <a href="docs/COMMANDS.md">Perintah</a> ·
  <a href="#17-troubleshooting">Troubleshooting</a>
</p>

<p align="center">
  <img src="docs/assets/badges/node.svg" alt="Node.js 22 atau lebih baru">
  <img src="docs/assets/badges/baileys.svg" alt="WhatsApp lewat Baileys">
  <img src="docs/assets/badges/ollama.svg" alt="AI lokal dengan Ollama">
  <img src="docs/assets/badges/debian.svg" alt="Debian 13">
  <img src="docs/assets/badges/models.svg" alt="Tiga model: 0.8B, 4B, coder 3B">
  <img src="docs/assets/badges/router.svg" alt="Router model otomatis">
  <img src="docs/assets/badges/single.svg" alt="Satu model aktif pada satu waktu">
</p>

---

## Daftar isi

1. [Logo dan nama](#1-logo-dan-nama)
2. [Hero](#2-hero)
3. [Deskripsi singkat](#3-deskripsi-singkat)
4. [Badge teknologi](#4-badge-teknologi)
5. [Preview fitur](#5-preview-fitur)
6. [Dashboard](#6-dashboard)
7. [Arsitektur](#7-arsitektur)
8. [Cara kerja Smart Model Router](#8-cara-kerja-smart-model-router)
9. [Daftar model AI](#9-daftar-model-ai)
10. [Fitur lengkap](#10-fitur-lengkap)
11. [Persyaratan sistem](#11-persyaratan-sistem)
12. [Instalasi](#12-instalasi)
13. [Konfigurasi](#13-konfigurasi)
14. [Tutorial penggunaan](#14-tutorial-penggunaan)
15. [Daftar command](#15-daftar-command)
16. [API documentation](#16-api-documentation)
17. [Troubleshooting](#17-troubleshooting)
18. [FAQ](#18-faq)
19. [Changelog](#19-changelog)
20. [Kontribusi](#20-kontribusi)
21. [Lisensi](#21-lisensi)

---

## 1. Logo dan nama

**Nova AI** — bot WhatsApp berbasis [Baileys](https://github.com/WhiskeySockets/Baileys) dengan otak AI yang berjalan **lokal** lewat [Ollama](https://ollama.com). Nama paket: `ai-wa-ptero`, versi `2.0.0`.

## 2. Hero

> **Kirim pesan seperti biasa. Nova memilih model yang tepat.**
> Sapaan dijawab model ringan, pertanyaan umum model utama, kode oleh model coder — dan hanya **satu** model yang aktif pada satu waktu, jadi RAM 8 GB tetap aman.

<p align="center">
  <img src="docs/assets/screenshots/whatsapp-chat-demo.png" alt="Ilustrasi percakapan: pengguna menyapa, lalu meminta script Node.js; Nova beralih dari model ringan ke model coder" width="420"><br>
  <sub><b>Gambar 1.</b> Ilustrasi alur percakapan. Ini <i>ilustrasi</i>, bukan tangkapan layar WhatsApp; pilihan model dihitung oleh <code>ai/router.js</code> yang sebenarnya.</sub>
</p>

## 3. Deskripsi singkat

Nova AI adalah satu bot WhatsApp dengan satu AI terpadu yang memiliki beberapa model spesialis:

- memahami bahasa Indonesia santai dan formal (singkatan & typo dirapikan secara internal),
- memilih model otomatis dari **maksud** pesan, riwayat, dan kondisi RAM,
- menjalankan **satu inferensi** pada satu waktu lewat antrean dengan prioritas,
- tetap menjawab saat Ollama gagal (fallback ke model lain / cloud / model lokal),
- memberi log terstruktur dengan **lokasi file:baris** untuk setiap error,
- dilengkapi dashboard, API internal, dan sistem update yang aman.

## 4. Badge teknologi

Badge di atas adalah berkas SVG lokal (`docs/assets/badges/`), tanpa layanan eksternal. Teknologi: Node.js ESM, Baileys, Ollama, Debian 13/Ubuntu/Termux, systemd/PM2/Docker.

## 5. Preview fitur

| | Fitur | Ringkas |
|---|---|---|
| 🧭 | **Smart Model Router** | Model dipilih dari isi pesan, konteks, dan RAM — tanpa perintah dari pengguna |
| 🔒 | **Single Active Inference** | Satu inferensi & satu model termuat; model lama dibongkar dan diverifikasi lewat `/api/ps` |
| 💬 | **Percakapan cerdas** | Riwayat per pengguna dipakai bersama semua model; pertanyaan lanjutan dan multi-pertanyaan dijawab |
| 🛟 | **Fallback andal** | Model lain → cloud → model lokal → pesan ramah; hanya satu jawaban per pesan |
| 📊 | **Dashboard & monitor** | RAM, CPU, antrean, model aktif, riwayat pergantian, waktu respons |
| 🪵 | **Log yang bisa dilacak** | Waktu, level, modul, fungsi, `file:baris:kolom`, kode, penyebab, saran |
| ♻️ | **Update aman** | Cek versi, rencana perubahan, backup, rollback; tidak menyentuh config/session/data |

## 6. Dashboard

Dashboard disajikan oleh API internal di `http://127.0.0.1:8788/dashboard` (hanya lokal, data wajib token). Buka dari komputer Anda lewat SSH tunnel: `ssh -L 8788:127.0.0.1:8788 pengguna@server`.

<p align="center">
  <img src="docs/assets/screenshots/dashboard-desktop.png" alt="Pratinjau dashboard Nova AI versi desktop: model aktif, antrean, RAM, CPU, waktu respons, statistik, daftar model, riwayat perpindahan" width="760"><br>
  <sub><b>Gambar 2.</b> <b>PRATINJAU</b> — dirender dari data nyata <code>brain.dashboard()</code> dengan Ollama <i>simulasi</i> (angka RAM/CPU berasal dari mesin pembuat dokumentasi). Bukan tangkapan layar browser.</sub>
</p>

<p align="center">
  <img src="docs/assets/screenshots/dashboard-mobile.png" alt="Pratinjau dashboard Nova AI versi mobile dengan kartu bertumpuk satu kolom" width="300"><br>
  <sub><b>Gambar 3.</b> Pratinjau tampilan HP (satu kolom). Halaman asli responsif dan dibangun dari kartu yang sama.</sub>
</p>

## 7. Arsitektur

<p align="center">
  <img src="docs/assets/diagrams/architecture.svg" alt="Diagram arsitektur: pesan WhatsApp melewati Baileys, penjaga pesan, handle(), conversation engine, smart router, antrean model, model manager, lalu Ollama" width="100%"><br>
  <sub><b>Gambar 4.</b> Arsitektur sesuai kode: hanya <code>askAI0</code> di <code>index.js</code> yang memanggil modul <code>ai/</code>.</sub>
</p>

```mermaid
flowchart LR
  U[Pengguna WhatsApp] --> B[Baileys · index.js]
  B --> G[msgguard.js<br/>dedup + antrean per pengguna]
  G --> H[handle<br/>owner · cooldown · kuota]
  H --> A[askAI0 → ai/index.js]
  A --> C[koreksi typo + memori]
  C --> R[router.js]
  R --> Q[queue.js<br/>1 inferensi]
  Q --> M[models.js<br/>unload + verifikasi]
  M --> O[(Ollama :11434)]
  O --> M
  A -. gagal .-> F[cloud / model lokal]
  A --> L[logger.js]
  A --> D[dashboard + API :8788]
```

| Berkas | Tugas |
|---|---|
| `index.js` | Koneksi Baileys, `handle()`, semua command, hook tunggal ke AI |
| `msgguard.js` | Deduplikasi ID pesan (TTL + batas ukuran), antrean per pengguna |
| `ai/index.js` | `createBrain()`: koreksi, routing, antrean, fallback, memori, dashboard |
| `ai/router.js` | Klasifikasi maksud → `light` / `main` / `coder` |
| `ai/queue.js` | Antrean 1 inferensi: prioritas, afinitas model, pembatalan, kedaluwarsa |
| `ai/models.js` | Ketersediaan model, backoff, rantai fallback sadar RAM, unload + verifikasi |
| `ai/monitor.js` | Sampling RAM/CPU, peringatan, deret waktu untuk dashboard |
| `ai/memory.js` | Memori JSON per chat (terbatas, data sensitif disamarkan) |
| `ai/api.js`, `ai/dashboard.js` | API internal (token) dan halaman dashboard |
| `logger.js` | Log terstruktur dengan lokasi sumber error |
| `updater.js`, `tools/update.mjs` | Update aman + rollback |

## 8. Cara kerja Smart Model Router

<p align="center">
  <img src="docs/assets/diagrams/smart-router.svg" alt="Diagram Smart Model Router: lima tahap dari pesan masuk sampai satu inferensi, dan tiga jalur model" width="100%"><br>
  <sub><b>Gambar 5.</b> Smart Model Router memilih satu dari tiga model.</sub>
</p>

```mermaid
flowchart TD
  M[Pesan masuk] --> K[Koreksi typo - kamus, tanpa inferensi]
  K --> X{Ada sinyal kode?<br/>blok kode / error / buat-perbaiki-jelaskan kode}
  X -- ya --> CO[qwen2.5-coder:3b]
  X -- tidak --> S{Sapaan / pesan sangat sederhana<br/>tanpa riwayat lanjutan?}
  S -- ya --> LI[qwen3.5:0.8b]
  S -- tidak --> MA[qwen3.5:4b]
  CO --> RAM{RAM cukup?}
  LI --> RAM
  MA --> RAM
  RAM -- ya --> GO[Antrean → 1 inferensi]
  RAM -- tidak --> DG[turun ke model yang muat]
  DG --> GO
```

Contoh nyata (dihitung oleh `routeIntent()`):

| Pesan | Model | Alasan |
|---|---|---|
| `Hai` | `qwen3.5:0.8b` | pesan sederhana |
| `Jelaskan apa itu JavaScript` | `qwen3.5:4b` | pertanyaan/pengetahuan umum |
| `Buatkan script Node.js untuk membaca API` | `qwen2.5-coder:3b` | sinyal kode |
| `Oke, sekarang jelaskan script tadi` | `qwen2.5-coder:3b` | topik kode berlanjut |
| `Makasih ya` | `qwen3.5:0.8b` | pesan sederhana |

<p align="center">
  <img src="docs/assets/diagrams/model-switching.svg" alt="Diagram perpindahan model: lima pesan berurutan memicu unload dan load terkontrol antara 0.8B, 4B, dan coder 3B" width="100%"><br>
  <sub><b>Gambar 6.</b> Perpindahan model otomatis; <code>unload</code> diverifikasi lewat <code>/api/ps</code> sebelum model baru dimuat.</sub>
</p>

<p align="center">
  <img src="docs/assets/diagrams/queue-system.svg" alt="Diagram antrean AI: satu request berjalan, yang lain menunggu, penjadwal mendahulukan model yang sama" width="100%"><br>
  <sub><b>Gambar 7.</b> Antrean: satu inferensi; penjadwal mengelompokkan model yang sama tanpa membuat permintaan lain kelaparan.</sub>
</p>

<p align="center">
  <img src="docs/assets/diagrams/fallback-system.svg" alt="Diagram fallback: model utama, model lain di Ollama, cloud, model lokal, lalu pesan ramah" width="100%"><br>
  <sub><b>Gambar 8.</b> Sistem fallback.</sub>
</p>

Detail teknis: [docs/AI-ENGINE.md](docs/AI-ENGINE.md).

## 9. Daftar model AI

| Peran | Tag Ollama | Unduhan* | Dipakai untuk |
|---|---|---|---|
| `light` | `qwen3.5:0.8b` | ± 1,0–1,3 GB | sapaan, pesan sederhana, koreksi kalimat |
| `main` | `qwen3.5:4b` | ± 3,3–4,0 GB | percakapan umum, analisis, pertanyaan kompleks |
| `coder` | `qwen2.5-coder:3b` | ± 1,9 GB | kode, debugging, analisis kode |
| `deep` *(opsional)* | *(kosong)* | — | Qwen3 8B sengaja dilewati (RAM 8 GB / disk 20 GB) |

\* Ukuran menurut halaman katalog Ollama; periksa dengan `ollama list`. Tag dapat diubah di `config.json` → `ai.models` ([panduan](docs/tutorial/11-ganti-konfigurasi-model.md)).

## 10. Fitur lengkap

**AI & percakapan**
- Router maksud (bukan sekadar panjang pesan), sadar riwayat, sadar RAM
- Koreksi typo/singkatan tanpa inferensi (`gw bkin bot wa` → `saya bikin bot WhatsApp`), pesan asli tetap disimpan
- Beberapa pertanyaan dalam satu pesan dijawab semua; jawaban kode terpotong ditutup rapi ("balas *lanjut*")
- `think:false` untuk Qwen 3.5 (native `/api/chat`); keluaran `<think>` tidak pernah dikirim ke pengguna
- Memori JSON per pengguna/grup, terbatas, kunci/token/nomor kartu disamarkan

**Keandalan**
- Satu inferensi, satu model; unload + verifikasi; backoff eksponensial; bongkar saat idle
- Timeout, retry, pembatalan (`.reset`), kedaluwarsa antrean, pencegah inferensi ganda
- Dedup ID pesan; pesan beruntun diantrekan (tidak hilang); pesan sambutan tidak ganda dengan sapaan AI
- Fallback: model lain → cloud → model lokal → pesan ramah

**Operasional**
- Log terstruktur (`LOGGING.md`), `healthcheck.sh`, dashboard, `.aistatus` (owner)
- Update aman (`.update` / `tools/update.mjs`) dengan backup dan rollback
- systemd, PM2, Docker; satu proses bot

**Fitur bot lama (tetap ada):** 180+ perintah — AI, tulis & bahasa, gambar, info, alat, catatan & pengingat, suara, sandbox coding, kontrol owner. Lihat [docs/COMMANDS.md](docs/COMMANDS.md).

## 11. Persyaratan sistem

| Komponen | Minimum yang diuji / disarankan |
|---|---|
| OS | Debian 13 (target), Ubuntu (diuji 24.04), Termux (skrip tersedia, belum diuji) |
| CPU / RAM / disk | 4 vCPU · 8 GB · 20 GB (tanpa GPU) |
| Node.js | **22+** |
| Ollama | service lokal `127.0.0.1:11434` |
| Lainnya | `ffmpeg`, `python3`, `git`, `tar`, `zstd` (untuk installer Ollama) |

Perkiraan disk: model 6,2–7,2 GB + `node_modules` 1,4 GB + sistem. Perkiraan RAM: model 4B ± 4 GB aktif, bot ≤ 1,8 GB; hanya satu model termuat. Angka ini perkiraan; ukur dengan `bash healthcheck.sh`.

## 12. Instalasi

Ringkas (Debian 13 / Ubuntu; langkah rinci di [tutorial](docs/tutorial/README.md)):

```bash
# 1. Node.js 22 + paket dasar
sudo apt-get update && sudo apt-get install -y curl git ca-certificates ffmpeg python3 build-essential zstd
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash - && sudo apt-get install -y nodejs

# 2. Ollama + model (hanya lokal)
bash install-ollama.sh --check && sudo bash install-ollama.sh

# 3. Dependency bot
npm install --no-audit --no-fund || npm install --no-audit --no-fund --legacy-peer-deps

# 4. Konfigurasi
cp config.example.json config.json && chmod 600 config.json   # isi botNumber & ownerNumber

# 5. Uji, pairing, jalankan
npm test
node index.js            # masukkan KODE PAIRING di WhatsApp, tunggu "Bot WhatsApp terhubung."
```

> [!NOTE]
> Jalankan **satu** pengelola proses saja (systemd, PM2, atau Docker). Lihat [tutorial systemd](docs/tutorial/09-systemd.md).

> [!WARNING]
> Pada Docker, Ollama di host hanya terjangkau dengan `network_mode: host` (sudah diatur di `docker-compose.yml`).

## 13. Konfigurasi

`config.json` (rahasia — tidak di-commit; contoh: `config.example.json`). Kunci utama:

| Kunci | Arti |
|---|---|
| `botNumber`, `ownerNumber` | nomor bot (pairing) dan owner |
| `model` | `"off"` — jangan diubah; mesin lokal adalah Ollama |
| `ai.enabled` | `false` mematikan modul Ollama (bot tetap jalan dengan jalur lama) |
| `ai.models` | tag model per peran (`light`, `main`, `coder`, `deep`) |
| `ai.numCtx`, `ai.maxTokens`, `ai.timeoutSec` | konteks, batas token, batas waktu |
| `ai.queueMax`, `ai.queueWaitSec` | batas antrean & kedaluwarsa |
| `ai.idleUnloadSec` | bongkar model saat idle (detik; 0 = nonaktif) |
| `ai.ram.*` | ambang peringatan RAM dan cadangan |
| `ai.api.port` | port API/dashboard (default **8788**; 8787 milik VPS Control Center) |
| `update.source` | sumber update (`github:pemilik/repo`, URL manifest, atau path) |

Daftar lengkap: [docs/CONFIGURATION.md](docs/CONFIGURATION.md).

## 14. Tutorial penggunaan

Cukup kirim pesan biasa — tidak ada perintah untuk berganti model.

```text
Kamu : Hai
Nova : (qwen3.5:0.8b) Halo! ...
Kamu : Jelaskan apa itu JavaScript
Nova : (qwen3.5:4b) ...
Kamu : gw mau bkin bot wa pake node, gmn cra install
Nova : (qwen2.5-coder:3b) ...   ← typo dirapikan internal, tanpa pesan koreksi
Kamu : lanjut
Nova : ...                       ← tetap coder (konteks), riwayat ikut dikirim
Kamu : .reset                    ← menghapus ingatan & membatalkan permintaan yang berjalan
```

Tutorial bergambar: [docs/tutorial/](docs/tutorial/README.md).

| 1 · Server | 2 · Ollama | 3 · Model |
|---|---|---|
| <img src="docs/assets/tutorials/step-01-server.png" alt="Langkah 1: persiapan server dan Node.js" width="280"> | <img src="docs/assets/tutorials/step-02-ollama.png" alt="Langkah 2: memasang Ollama" width="280"> | <img src="docs/assets/tutorials/step-03-models.png" alt="Langkah 3: mengunduh tiga model" width="280"> |

## 15. Daftar command

Menu bot (`.menu`) dibuat dari kode; ringkasan:

| Kategori | Contoh |
|---|---|
| AI | `.ai`, `.code`, `.cari`, `.persona`, `.reset` |
| Tulis & bahasa | `.terjemah`, `.ringkas`, `.perbaiki`, `.jelaskan`, `.pantun` |
| Info & alat | `.cuaca`, `.kurs`, `.hitung`, `.password`, `.base64` |
| Catatan | `.catat`, `.ingatkan`, `.pengingat` |
| Owner | `.aistatus`, `.update`, `.statuschat`, `.istirahat`, … |

Daftar lengkap (dibuat otomatis dari `CMDS` dan menu): [docs/COMMANDS.md](docs/COMMANDS.md).

## 16. API documentation

API internal **hanya** `127.0.0.1:8788`, semua endpoint (kecuali halaman `/dashboard`) memakai `Authorization: Bearer <token>`.

| Endpoint | Fungsi |
|---|---|
| `POST /chat` | `{"message":"…","user":"id"}` → `answer`, `model`, `role`, `durationMs`, `status` |
| `GET /health` | status Ollama, model termuat, antrean |
| `GET /models` | ketersediaan tiap model |
| `GET /stats` | penghitung & statistik |
| `GET /dashboard`, `GET /dashboard/data` | halaman dan data dashboard |

```bash
TOKEN=$(cat data/ai-api-token)
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8788/health
```

Dokumen lengkap: [docs/API.md](docs/API.md).

## 17. Troubleshooting

| Gejala | Penyebab / solusi |
|---|---|
| `npm install` → `ERESOLVE` | `npm install --legacy-peer-deps` (otomatis pada skrip & Dockerfile) |
| Bot membalas "Fitur AI sedang tidak tersedia" | Ollama mati / model hilang → `bash healthcheck.sh`, `systemctl status ollama` |
| "AI lagi ramai" | antrean penuh/kedaluwarsa → [RAM penuh](docs/tutorial/13-ram-penuh.md), naikkan `ai.queueMax` |
| Jawaban sering timeout | CPU lambat → naikkan `ai.timeoutSec`; lihat log `MODEL_TIMEOUT` |
| `journalctl` kosong / "not seeing messages" | pengguna bukan grup `systemd-journal` → pakai `sudo` |
| Port 8788 dipakai | ubah `ai.api.port` (jangan memakai 8787) |
| Sesi keluar | hapus `session/`, pairing ulang ([tutorial](docs/tutorial/14-whatsapp-terputus.md)) |

Kode error lengkap: [LOGGING.md](LOGGING.md).

## 18. FAQ

**Apakah semua model berjalan bersamaan?** Tidak. Hanya satu model termuat dan satu inferensi berjalan; sisanya antre.

**Bisakah tanpa cloud?** Ya. Cloud hanya cadangan (dan untuk `.cari` dengan pencarian web).

**Apakah dashboard bisa dibuka dari internet?** Tidak — API terikat `127.0.0.1`; gunakan SSH tunnel.

**Apakah update menghapus data saya?** Tidak. `config.json`, `session/`, `data/`, `pengguna/` tidak pernah disentuh; ada backup dan rollback otomatis.

**Mengapa pratinjau dashboard diberi label?** Karena dirender dari data nyata modul AI dengan Ollama simulasi, bukan tangkapan layar browser.

**Ganti model?** Ubah `ai.models` — lihat [tutorial](docs/tutorial/11-ganti-konfigurasi-model.md).

## 19. Changelog

Lihat [CHANGELOG.md](CHANGELOG.md). Rilis terbaru: **2.0.0** — Smart Model Router + inferensi tunggal, dedup pesan, monitor RAM, dashboard, logger terstruktur, update aman, dokumentasi baru.

## 20. Kontribusi

Panduan: [CONTRIBUTING.md](CONTRIBUTING.md). Singkatnya: `npm test`, `npm run audit:flow`, jangan commit `config.json`/`session/`/`data/`.

## 21. Lisensi

Belum ada berkas lisensi di repositori ini. Pemilik proyek perlu memilih lisensi dan menambahkan berkas `LICENSE` sebelum didistribusikan; sampai saat itu berlaku "semua hak dilindungi".
>>>>>>> db40688 (update)
