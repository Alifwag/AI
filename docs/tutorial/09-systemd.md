# 09. Mengaktifkan systemd

[← Menjalankan bot](08-menjalankan-bot.md) · [Daftar tutorial](README.md) · [Smart Model Router →](10-smart-model-router.md)

> **Status verifikasi:** pembuatan unit dengan `sed` dan `systemd-analyze verify` **diuji**; menjalankan service di VPS nyata belum diuji di lingkungan pengembangan.

<p align="center"><img src="../assets/tutorials/step-06-run.png" alt="Langkah 6: service systemd" width="640"></p>

## Tujuan

Membuat bot hidup otomatis saat boot dan restart otomatis saat crash.

## Persyaratan

- Bot sudah bisa jalan manual; Node di `$(command -v node)`

## Langkah-langkah

```bash
cd ~/nova-ai
# unit disesuaikan dengan pengguna & folder Anda
sed -e "s|^User=.*|User=$(id -un)|" -e "s|^WorkingDirectory=.*|WorkingDirectory=$PWD|" -e "s|^ExecStart=.*|ExecStart=$(command -v node) $PWD/index.js|" wa-ai-bot.service | sudo tee /etc/systemd/system/wa-ai-bot.service >/dev/null
systemd-analyze verify /etc/systemd/system/wa-ai-bot.service
sudo systemctl daemon-reload
sudo systemctl enable --now wa-ai-bot
systemctl status wa-ai-bot --no-pager
```
Untuk VPS pada proyek ini (`u0_a342`, `/data/home/AI`) gunakan `sudo bash vps-apply.sh --check` lalu `sudo bash vps-apply.sh`.

## Penjelasan singkat

Unit memakai `Restart=always`, `RestartSec=5`, `NODE_ENV=production`, `UMask=0077`, dan `After=ollama.service`. **Jangan** juga menjalankan PM2 atau `run.sh`.

## Contoh hasil

```text
● wa-ai-bot.service - WhatsApp AI Bot (Baileys + Ollama)
   Active: active (running)
```

## Troubleshooting

- `status=217/USER` → nama pengguna di `User=` salah.
- `status=200/CHDIR` → `WorkingDirectory` salah.
- Lihat log: [17](17-melihat-log.md).

---
[← Menjalankan bot](08-menjalankan-bot.md) · [Daftar tutorial](README.md) · [Smart Model Router →](10-smart-model-router.md)
