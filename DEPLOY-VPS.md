# DEPLOY-VPS — khusus VPS ini (Debian 13, user `u0_a342`, project `/data/home/AI`)

Ringkasan: bot WhatsApp (Baileys) + Ollama lokal (`127.0.0.1:11434`, service terpisah). API internal bot di **`127.0.0.1:8788`** (port **8787 milik `vpscc.service`** — tidak disentuh).

> **Batas pengujian.** Semua yang ada di dokumen ini diuji di lingkungan pengembangan saya (Ollama *palsu*, `systemctl`/`ss` *stub*). Belum diuji di VPS Anda: Ollama & ketiga model asli, systemd asli, koneksi WhatsApp. Bagian "Verifikasi di VPS" adalah cara membuktikannya.

## 1. Perubahan pada rilis ini
| Perubahan | Alasan |
|---|---|
| Port API internal 8787 → **8788** (`ai/config.js`, `config.json`, dokumen, `healthcheck.sh`) | 8787 dipakai VPSCC |
| `ai/ollama.js`: `<think>` yang **tak tertutup** (terpotong batas token) tidak lagi bocor ke pengguna | bug nyata, ada test |
| `wa-ai-bot.service`: sesuai VPS (user, path, `/usr/local/bin/node`, `Restart=always`, `RestartSec=5`, `NODE_ENV=production`, `UMask=0077`); `StartLimitIntervalSec` dipindah ke `[Unit]` | di unit lama kunci itu salah bagian (diabaikan systemd) |
| `vps-apply.sh` (baru): preflight → backup → set port → pasang unit → verifikasi | penerapan aman, tanpa hapus/ubah VPSCC |
| `healthcheck.sh`: memeriksa pemilik port 8788 (harus proses bot) dan bahwa bot tidak memakai 8787 | cegah konflik port |
| 6 test baru (total 34) | thinking, `think:false`, port, bentrok port, AI nonaktif |

Tidak diubah: `index.js` (hook AI sebelumnya), session, database, memori, fitur WhatsApp.

## 2. Memperbarui file project TANPA menimpa data (jalankan sebagai root)

```bash
cd /data/home
# 1) cadangan penuh dulu (di luar folder project)
tar czf /data/home/AI-prebackup-$(date +%F-%H%M).tgz -C /data/home AI --exclude=AI/node_modules --exclude=AI/models
# 2) ekstrak zip baru ke folder sementara
rm -rf /tmp/ai-new && mkdir /tmp/ai-new && unzip -q /path/ke/ai-ptero-ollama.zip -d /tmp/ai-new
# 3) salin hanya KODE (config.json, session, data, pengguna, models, logs, node_modules TIDAK disentuh)
tar -C /tmp/ai-new --exclude=./config.json --exclude=./node_modules --exclude=./session --exclude=./data \
    --exclude=./pengguna --exclude=./models --exclude=./logs -cf - . | sudo -u u0_a342 tar -C /data/home/AI -xf -
# 4) dependency hanya bila package.json berubah (dengan fallback ERESOLVE)
sudo -u u0_a342 bash -c 'cd /data/home/AI && (npm install --no-audit --no-fund || npm install --no-audit --no-fund --legacy-peer-deps)'
```

## 3. Uji lalu terapkan

```bash
cd /data/home/AI
sudo -u u0_a342 npm test                    # harapan: 34 lulus
sudo bash vps-apply.sh --check              # preflight saja, tidak mengubah apa pun
sudo bash vps-apply.sh                      # rencana → konfirmasi → backup → port 8788 → unit → start → verifikasi
```
`vps-apply.sh` **tidak** menghapus apa pun, **tidak** mengunduh model, **tidak** mematikan/mengubah VPSCC atau Ollama, dan **menolak lanjut** bila ada proses bot lain (PM2 / `run.sh` / manual) — hentikan itu sendiri dulu (`pm2 delete <nama> && pm2 save`, atau hentikan `run.sh`). Satu-satunya perubahan pada `config.json`: kunci `ai.api.port` menjadi 8788 (salinan `config.json.bak-<waktu>`).

Bila WhatsApp belum pernah dipasangkan: jalankan `sudo -u u0_a342 node index.js` sekali di foreground untuk pairing (kode muncul di layar), tunggu `Bot WhatsApp terhubung.`, Ctrl+C, lalu `vps-apply.sh`. **Jangan menghapus folder `session/`** kecuali log berkata `Sesi keluar`.

## 4. Verifikasi di VPS (buktikan sendiri)

```bash
cd /data/home/AI && bash healthcheck.sh
systemctl status wa-ai-bot --no-pager
curl -s http://127.0.0.1:11434/api/tags | grep -o '"name":"[^"]*"'            # 3 model
ss -ltnp | grep -E ':(8787|8788|11434)\b'                                     # 8787=vpscc, 8788=bot(node), 11434=ollama; semua 127.0.0.1
TOKEN=$(sudo cat /data/home/AI/data/ai-api-token)
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8788/health
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8788/models
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8788/health           # tanpa token → 401
systemctl is-active vpscc; systemctl show vpscc -p MainPID                       # tidak berubah
pgrep -af 'node.*/data/home/AI/index.js'                                         # tepat 1 baris
free -h; df -h /data
```
Uji WhatsApp (manual, satu pesan saja): dari HP lain kirim `.ping` → harus ada **satu** balasan `🏓 Pong!`. Lalu satu chat biasa dan satu pertanyaan kode (log AI: `curl … /stats`, lihat `byModel`).

## 5. Endpoint API internal (`127.0.0.1:8788`, header `Authorization: Bearer <token>`)
`GET /health` · `GET /models` · `GET /stats` · `POST /chat` (`{"message":"…","user":"id"}`). Token: `data/ai-api-token` (mode 600) atau env `AI_API_TOKEN`. Tidak pernah dicetak ke log.

## 6. Operasional
```bash
journalctl -u wa-ai-bot -f                 # log langsung
journalctl -u wa-ai-bot -n 200 --no-pager  # 200 baris terakhir
sudo systemctl restart wa-ai-bot           # restart
sudo systemctl stop wa-ai-bot              # henti
sudo systemctl status wa-ai-bot --no-pager
```
Otomatis hidup saat reboot (`enable`) dan restart 5 detik setelah crash (`Restart=always`, `RestartSec=5`).

**Rollback**: `sudo systemctl disable --now wa-ai-bot; cp config.json.bak-<waktu> config.json; tar xzf /data/home/AI-backup-<waktu>.tgz -C /data/home/AI`.

## 7. Sumber daya (perkiraan, belum diukur di VPS Anda)
Model 4B aktif ± 3,8–4,2 GiB, Coder 3B ± 2,3 GiB, 0,8B ± 1,3–1,6 GiB (hanya satu termuat). Bot ≤ ~1,8 GB. Dengan RAM 8 GB + swap 4 GB seharusnya cukup; turunkan `sandboxMemMB` ke 1000 bila memakai sandbox. Pantau dengan `healthcheck.sh`.

## 8. Risiko tersisa
Kualitas jawaban/kecepatan model asli di CPU belum teruji; koneksi WhatsApp belum teruji; jalur chat biasa kini lewat Ollama lebih dulu (tanpa pencarian web Gemini, kecuali `.cari`); agen kode dijawab Coder 3B.
