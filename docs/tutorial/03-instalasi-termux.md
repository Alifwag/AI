# 03. Instalasi di Termux (Android)

[← Instalasi di Ubuntu](02-instalasi-ubuntu.md) · [Daftar tutorial](README.md) · [Instalasi Ollama →](04-instalasi-ollama.md)

> **Status verifikasi:** **belum diuji.** Skrip `install-termux.sh` ada di repositori tetapi tidak dijalankan di lingkungan pengembangan. Ollama dan model 4B umumnya terlalu berat untuk ponsel; gunakan cloud atau model kecil.

## Tujuan

Menjalankan bot (tanpa Ollama lokal) di Termux.

## Persyaratan

- Termux terbaru (dari F-Droid), ruang penyimpanan beberapa GB
- Disarankan mengisi kunci cloud di `config.json` karena model lokal berat di ponsel

## Langkah-langkah

```bash
pkg update && pkg install -y git nodejs-lts ffmpeg python
node -v        # perlu 22+ (pkg install nodejs bila LTS < 22)
bash install-termux.sh
cp config.example.json config.json   # isi botNumber, ownerNumber, kunci cloud
node index.js
```

## Penjelasan singkat

Pada Termux tidak ada systemd; gunakan `tmux`/`termux-services` agar bot tetap hidup. Setel `"ai": {"enabled": false}` bila tidak memakai Ollama.

## Contoh hasil

Setelah pairing: `Bot WhatsApp terhubung.`

## Troubleshooting

- Versi Node < 22 → perbarui paket `nodejs`.
- Kehabisan RAM → matikan AI lokal (`ai.enabled=false`) dan pakai cloud.

---
[← Instalasi di Ubuntu](02-instalasi-ubuntu.md) · [Daftar tutorial](README.md) · [Instalasi Ollama →](04-instalasi-ollama.md)
