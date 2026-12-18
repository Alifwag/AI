# DEPLOYMENT — dari VPS Debian 13 kosong sampai bot aktif

Target: Debian 13, 4 vCPU, 8 GiB RAM, 20 GiB disk, tanpa GPU. Satu bot WhatsApp (Baileys) + satu mesin AI lokal (Ollama, **service terpisah**).

> **Status pengujian.** Yang sudah diuji: syntax, test otomatis (memakai Ollama *palsu*), start `index.js` asli, persistensi data lewat restart, `install-ollama.sh` dengan perintah *stub*, dan `healthcheck.sh` terhadap Ollama palsu.
> **Belum pernah diuji:** Ollama asli, model asli, koneksi WhatsApp/Baileys aktif, Docker build, VPS Debian 13 sungguhan. Lakukan langkah 8–10 dan `HEALTHCHECK.md` untuk membuktikannya di server Anda.

## 0. Gambaran & kebutuhan sumber daya

```
WhatsApp ⇄ Baileys (index.js, 1 proses) ──▶ ai/ (router, koreksi typo, memori JSON, antrean)
                                              └─▶ Ollama 127.0.0.1:11434 (service systemd terpisah, 1 model aktif)
API internal AI: 127.0.0.1:8788 (wajib token)   Bot TIDAK pernah menjalankan Ollama sendiri.
```

| Model (tag) | Ukuran unduhan | Peran |
|---|---|---|
| `qwen3.5:4b` | 3,3–4,0 GB | utama: percakapan, analisis |
| `qwen3.5:0.8b` | 1,0–1,3 GB | sapaan, pesan sederhana, koreksi kalimat |
| `qwen2.5-coder:3b` | 1,9 GB | kode & debugging |

Tag dan ukuran dicocokkan dengan halaman resmi katalog Ollama (`ollama.com/library/qwen3.5`, `/qwen3.5/tags`, `/library/qwen2.5-coder`). Qwen3 8B **dilewati** (disk/RAM).

**Disk (20 GiB) — perkiraan, bukan hasil ukur di VPS Anda**

| Komponen | Perkiraan |
|---|---|
| Debian 13 minimal + paket (ffmpeg, python3, build-essential, git) | 2–3 GB *(asumsi)* |
| Ollama (binary/pustaka) | 1–2 GB *(asumsi)* |
| 3 model | 6,2–7,2 GB |
| `node_modules` (diukur: instalasi penuh dengan paket opsional) | 1,4 GB |
| cache model suara/OCR/embedding bot (`models/hf`, unduh saat dipakai) | 0,5–1,5 GB *(asumsi)* |
| log, data, sesi | < 0,5 GB |
| **Total** | **± 12–16 GB** → sisa ± 4–8 GB. Pantau dengan `df -h`. |

Hemat ±0,7 GB (opsional, aman karena `"model": "off"`): `rm -rf node_modules/@node-llama-cpp` (kembali lagi bila `npm install` diulang).

**RAM (8 GiB) — perkiraan**: model 4B aktif ± 3,8–4,2 GiB (angka pihak ketiga pada konteks 4K–8K), Coder 3B ± 2,3 GiB, 0,8B ± 1,3–1,6 GiB. Hanya **satu** model termuat sekaligus (bot membongkar model lama sebelum memuat yang baru; Ollama dibatasi `OLLAMA_MAX_LOADED_MODELS=1`). Bot ≤ 1,8 GB (PM2 me-restart di 1800M), OS ± 0,4 GB → kasus terburuk ± 6,5 GiB. Perintah sandbox (khusus owner) bisa memakai sampai `sandboxMemMB` (default 1500) tambahan → **turunkan ke 1000** di `config.json` (langkah 6).

**Kecepatan (CPU saja)**: tidak diukur di sini. Perkirakan beberapa token/detik untuk 4B pada 4 vCPU; jawaban 300+ token bisa 1–2 menit. Pemuatan model pertama/pindah model: beberapa detik.

## 1. Persiapan VPS (sebagai root)

```bash
apt-get update && apt-get -y upgrade
timedatectl set-timezone Asia/Jakarta            # opsional
adduser --disabled-password --gecos "" bot       # user khusus bot
```
Firewall: **tidak ada port masuk yang perlu dibuka** selain SSH. Ollama (11434) dan API bot (8788) hanya `127.0.0.1`. Skrip ini tidak mengubah firewall.

Swap (opsional, mengurangi risiko OOM; memakan disk 2 GB): `fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab`

## 2. Paket sistem dan Node.js 22

Debian 13 membawa Node 20 di repo bawaan; bot ini sebaiknya Node ≥ 22.

```bash
apt-get install -y curl git ca-certificates ffmpeg python3 python3-pip build-essential zstd
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
node -v      # harus v22.x
```
Pintasan: `bash install-vps.sh` melakukan hal serupa (+ `npm install`, dengan fallback `--legacy-peer-deps`).

## 3. Unggah project

```bash
mkdir -p /opt/wa-ai-bot && cd /opt/wa-ai-bot
# dari komputer Anda:  scp ai-ptero-ollama.zip root@IP_VPS:/opt/wa-ai-bot/
apt-get install -y unzip && unzip -o ai-ptero-ollama.zip && rm ai-ptero-ollama.zip
chown -R bot:bot /opt/wa-ai-bot
```

## 4. Pasang Ollama + model

```bash
cd /opt/wa-ai-bot
bash install-ollama.sh --check     # lihat rencana; tidak mengubah apa pun
bash install-ollama.sh             # jalankan sebagai root (atau pakai sudo)
```
Yang dilakukan skrip: pasang Ollama lewat installer resmi (`ollama.com/install.sh`, diunduh dulu ke file sementara), tulis drop-in `/etc/systemd/system/ollama.service.d/override.conf` (`OLLAMA_HOST=127.0.0.1:11434`, 1 model termuat, 1 request paralel, keep-alive 10 menit), unduh model yang **belum** ada, lalu memeriksa Ollama hanya mendengarkan di localhost. Aman diulang. Tidak menyentuh firewall/swap/sysctl/SSH. Bila ingin menelaah installer resmi lebih dulu, pasang Ollama manual (`curl -fsSL https://ollama.com/install.sh -o /tmp/o.sh && less /tmp/o.sh && sh /tmp/o.sh`), lalu jalankan skrip kami (pemasangan dilewati bila `ollama` sudah ada).

Verifikasi: `ollama list` (3 model), `ss -ltn | grep 11434` (harus `127.0.0.1:11434`).
Bila ada tag gagal diunduh, skrip berhenti dengan pesan; cek nama tag di katalog resmi.

## 5. Dependency bot

```bash
su - bot -c 'cd /opt/wa-ai-bot && (npm install --no-audit --no-fund || npm install --no-audit --no-fund --legacy-peer-deps)'
```
Percobaan pertama memang gagal `ERESOLVE` (peer `jimp` Baileys vs `jimp@0.22`); fallback otomatis berhasil (diuji: 535 paket, 1,4 GB).

## 6. Konfigurasi `config.json`

Edit minimal (nomor tanpa `+`):
- `"botNumber": "62812xxxxxxx"` — nomor WhatsApp **bot** (yang akan menautkan perangkat).
- `"ownerNumber": "62..."` — nomor Anda (hak owner).
- `"model": "off"` — **jangan diubah**; Ollama adalah mesin lokal (model GGUF lama akan memuat model kedua di RAM).
- `"sandboxMemMB": 1000` — disarankan (lihat RAM di atas).
- Blok `"ai"` sudah berisi tag model, API (`127.0.0.1:8788`), memori. Biarkan default dulu.
- Kunci cloud (`geminiKey`, `groqKey`, … **dan** `"useCloud": true`) opsional: dipakai sebagai cadangan bila Ollama gagal, dan untuk pencarian web `.cari`.

```bash
chmod 600 /opt/wa-ai-bot/config.json && chown bot:bot /opt/wa-ai-bot/config.json
```

## 7. Jalankan test

```bash
su - bot -c 'cd /opt/wa-ai-bot && npm test'      # harapan: fail 0 (± 15–60 detik)
```
Test memakai Ollama *palsu*; ini membuktikan logika, bukan kualitas model asli.

## 8. Pairing WhatsApp (pertama kali, di foreground)

```bash
su - bot -c 'cd /opt/wa-ai-bot && node index.js'
```
Tunggu `KODE PAIRING: XXXX-XXXX`. Di HP bot: **WhatsApp → Perangkat tertaut → Tautkan dengan nomor telepon** → masukkan kode. Tunggu `Bot WhatsApp terhubung.` lalu hentikan dengan Ctrl+C (sesi tersimpan di `session/`).

## 9. Jalankan permanen — pilih SATU (jangan digabung)

**A. systemd (disarankan)**
```bash
cp /opt/wa-ai-bot/wa-ai-bot.service /etc/systemd/system/
# periksa: User=bot, WorkingDirectory=/opt/wa-ai-bot, ExecStart=/usr/bin/node index.js (cek `which node`)
systemctl daemon-reload && systemctl enable --now wa-ai-bot
journalctl -u wa-ai-bot -f
```
Unit sudah `After=ollama.service` (urutan saja; Ollama tetap service sendiri).

**B. PM2**
```bash
npm i -g pm2 && su - bot -c 'cd /opt/wa-ai-bot && pm2 start ecosystem.config.cjs && pm2 save'
pm2 startup systemd -u bot --hp /home/bot    # jalankan perintah yang dicetak
```
`max_memory_restart` = 1800M (hanya proses bot).

**C. Docker** (Ollama tetap di host dari langkah 4)
```bash
# pasang Docker Engine + plugin Compose mengikuti https://docs.docker.com/engine/install/debian/ (belum diuji di sini)
cd /opt/wa-ai-bot && mkdir -p session data pengguna models logs && test -f config.json   # config.json HARUS ada, jika tidak Docker membuatnya sebagai folder
docker compose build && docker compose up -d && docker compose logs -f
```
`docker-compose.yml` memakai `network_mode: host` supaya container menjangkau `127.0.0.1:11434`. Dockerfile mencoba `npm install` biasa lalu `--legacy-peer-deps`. Pairing (langkah 8) dilakukan lewat `docker compose logs -f` pada start pertama.

## 10. Verifikasi

```bash
cd /opt/wa-ai-bot && bash healthcheck.sh
```
Lalu dari HP lain: `.ping`, `.status`, kirim chat biasa ("gw mau bkin bot wa") dan pertanyaan kode ("knp error trus"), `.reset`. Detail: `HEALTHCHECK.md`.

## 11. Persistensi, cadangan, pembaruan

Folder yang **harus** bertahan: `session/` (login WhatsApp), `data/` (database bot, memori AI `ai-memory.json`, token API `ai-api-token`), `pengguna/`, `models/`, `logs/`, `config.json`. Di Docker semuanya adalah volume host; di systemd/PM2 semuanya relatif terhadap `WorkingDirectory`. Teruji: memori AI dan token tetap ada setelah proses dihentikan dengan SIGTERM dan dinyalakan lagi.

```bash
# cadangan (hentikan bot dulu agar konsisten)
systemctl stop wa-ai-bot && tar czf /root/bot-backup-$(date +%F).tgz -C /opt/wa-ai-bot session data pengguna config.json && systemctl start wa-ai-bot
```
Pembaruan: ekstrak zip baru **tanpa** menimpa `config.json`, `session/`, `data/`, `pengguna/`; jalankan `npm install` (dengan fallback), `npm test`, restart service. Reset memori AI saja: hapus `data/ai-memory.json` saat bot berhenti, atau `.reset` per pengguna.

## 12. Masalah umum

| Gejala | Penyebab / solusi |
|---|---|
| `npm install` → ERESOLVE | Pakai `--legacy-peer-deps` (sudah otomatis di skrip & Dockerfile). |
| Bot membalas "AI lagi ramai" | Ollama mati / semua model gagal dan `model` = `off` tanpa cloud. `systemctl status ollama`, `healthcheck.sh`. |
| Jawaban sering terpotong waktu / timeout | CPU lambat. Naikkan `ai.timeoutSec` (mis. 300) atau turunkan `ai.codeMaxTokens`. |
| Docker: Ollama tidak terjangkau | Pastikan `network_mode: host` aktif. |
| `model ... not found` | Jalankan `bash install-ollama.sh` ulang atau `ollama pull <tag>`; bot otomatis memakai model lain yang ada. |
| RAM habis / proses ter-kill | Aktifkan swap (langkah 1), turunkan `sandboxMemMB`, pastikan hanya satu proses bot (`healthcheck.sh`). |
| `Sesi keluar` | Hapus folder `session/`, pairing ulang (langkah 8). |
| Port 8788 sudah dipakai | Ubah `ai.api.port` di `config.json`. |

## 13. Risiko yang tersisa
- Kualitas bahasa Indonesia model 0.8B belum teruji; hanya dipakai untuk sapaan/koreksi kalimat.
- Dengan Ollama aktif, chat biasa tidak memakai pencarian web Gemini (kecuali `.cari`, yang tetap ke cloud bila kunci ada).
- Agen kode (`.agen`) kini dijawab Coder 3B lebih dulu; format `FILE/RUN` belum teruji dengan model asli.
- Ringkasan percakapan otomatis berjalan di antrean AI yang sama dan bisa memperlambat balasan sesaat.
