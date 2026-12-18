# 04. Instalasi Ollama

[← Instalasi di Termux](03-instalasi-termux.md) · [Daftar tutorial](README.md) · [Unduh model →](05-unduh-model.md)

> **Status verifikasi:** `install-ollama.sh` diuji dengan perintah **stub** (mode `--check`, idempoten, peringatan bind publik, kegagalan unduh). **Installer resmi Ollama belum dijalankan** di lingkungan pengembangan.

<p align="center"><img src="../assets/tutorials/step-02-ollama.png" alt="Langkah 2: memasang Ollama" width="640"></p>

## Tujuan

Memasang Ollama sebagai service terpisah yang hanya mendengarkan `127.0.0.1:11434`, dengan satu model termuat.

## Persyaratan

- Langkah 01 selesai (ada `curl`, `zstd`)
- Disk bebas ≥ 12 GB, RAM ≥ 6 GB (peringatan bila kurang)

## Langkah-langkah

```bash
bash install-ollama.sh --check     # lihat rencana; tidak mengubah apa pun
sudo bash install-ollama.sh        # pasang + tulis drop-in + unduh model yang belum ada
systemctl status ollama --no-pager
ss -ltn | grep 11434               # harus 127.0.0.1:11434
```

## Penjelasan singkat

Skrip mengunduh installer resmi `ollama.com/install.sh` ke berkas sementara, lalu menulis `/etc/systemd/system/ollama.service.d/override.conf` berisi `OLLAMA_HOST=127.0.0.1:11434`, `OLLAMA_MAX_LOADED_MODELS=1`, `OLLAMA_NUM_PARALLEL=1`, `OLLAMA_KEEP_ALIVE=10m`. Tidak menyentuh firewall, swap, atau layanan lain. Aman dijalankan ulang.

## Contoh hasil

```text
Ollama mendengarkan di: 127.0.0.1:11434
Selesai.
```

## Troubleshooting

| Gejala | Solusi |
|---|---|
| `Ollama TIDAK hanya lokal!` | periksa `override.conf`, lalu `sudo systemctl restart ollama` |
| Installer gagal ekstraksi | pastikan `zstd` terpasang |
| Port 11434 tidak merespons | `journalctl -u ollama -n 50 --no-pager` |

---
[← Instalasi di Termux](03-instalasi-termux.md) · [Daftar tutorial](README.md) · [Unduh model →](05-unduh-model.md)
