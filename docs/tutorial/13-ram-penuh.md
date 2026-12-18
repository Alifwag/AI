# 13. Mengatasi RAM penuh

[← Model gagal dimuat](12-model-gagal-dimuat.md) · [Daftar tutorial](README.md) · [WhatsApp terputus →](14-whatsapp-terputus.md)

> **Status verifikasi:** monitor RAM, peringatan, penurunan model, dan bongkar-saat-idle **diuji dengan simulasi**; pemakaian RAM nyata di VPS Anda belum diukur.

## Tujuan

Memeriksa dan mengurangi pemakaian RAM pada VPS 8 GB.

## Persyaratan

- Akses terminal

## Langkah-langkah

```bash
free -h
ps -eo pid,rss,cmd --sort=-rss | head -8     # RSS dalam KB
ollama ps                                       # model yang termuat
bash healthcheck.sh                             # ringkasan
# tambah swap 2 GB bila belum ada (memakai 2 GB disk)
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
```
Turunkan batas sandbox owner di `config.json`: `"sandboxMemMB": 1000`.

## Penjelasan singkat

Hanya satu model termuat. Bila RAM tersedia kurang dari ukuran model × 1,1 + 400 MB, router memilih model yang muat dan mencatat `LOW_MEMORY_DOWNGRADE`. Model dibongkar otomatis bila idle (`ai.idleUnloadSec`, default 600 dtk). Peringatan `RAM_LOW` muncul di bawah 800 MB, `RAM_CRITICAL` di bawah 400 MB.

## Contoh hasil

```text
[WARN] [SYSTEM] RAM tersisa rendah: 712 MB tersedia dari 7900 MB  Code: RAM_LOW
```

## Troubleshooting

- Bot sering "AI lagi ramai" → turunkan beban; naikkan `ai.queueMax` hanya bila CPU longgar.
- OOM-killer (`dmesg | grep -i 'out of memory'`) → tambah swap, kecilkan `ai.numCtx`.

---
[← Model gagal dimuat](12-model-gagal-dimuat.md) · [Daftar tutorial](README.md) · [WhatsApp terputus →](14-whatsapp-terputus.md)
