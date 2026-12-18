# 17. Melihat log

[← Update project](16-update-project.md) · [Daftar tutorial](README.md) · [API AI →](18-api-ai.md)

> **Status verifikasi:** format dan kode log **diuji** (`npm test`); perintah `journalctl` adalah standar systemd.

<p align="center"><img src="../assets/tutorials/step-07-status.png" alt="Langkah 7: memeriksa status" width="640"></p>

## Tujuan

Membaca log bot dan memahami lokasi sumber error.

## Persyaratan

- Bot berjalan sebagai service systemd (atau foreground)

## Langkah-langkah

```bash
sudo journalctl -u wa-ai-bot -f                          # langsung
sudo journalctl -u wa-ai-bot -n 200 --no-pager           # 200 baris terakhir
sudo journalctl -u wa-ai-bot -p warning -n 100 --no-pager  # WARN ke atas
sudo journalctl -u wa-ai-bot | grep -E "Code +: "         # semua kode error
LOG_LEVEL=debug node index.js                            # debug (jalan manual)
```
Tanpa `sudo`: `sudo usermod -aG systemd-journal $(id -un)` lalu login ulang.

## Penjelasan singkat

Jika `journalctl` menampilkan *"You are currently not seeing messages from other users and the system"*, pengguna Anda bukan anggota grup `systemd-journal` — pakai `sudo` atau tambahkan ke grup itu. Setiap error memuat `Module`, `Function`, `Location file:baris:kolom`, `Code`, `Reason`, `Action`. Tabel kode: [LOGGING.md](../../LOGGING.md).

## Contoh hasil

```text
[18:30:15] [ERROR] [AI]
Module   : ai/index.js
Function : ask()
Location : ai/ollama.js:44:13
Code     : OLLAMA_DOWN  (temporary)
Reason   : Ollama tidak dapat dihubungi (service mati / port salah).
Action   : Cek: systemctl status ollama; curl http://127.0.0.1:11434/api/tags
```

## Troubleshooting

- Log kosong → servis belum jalan: `systemctl status wa-ai-bot`.
- Terlalu bising → `LOG_LEVEL=warn`.

---
[← Update project](16-update-project.md) · [Daftar tutorial](README.md) · [API AI →](18-api-ai.md)
