# 05. Unduh model

[← Instalasi Ollama](04-instalasi-ollama.md) · [Daftar tutorial](README.md) · [Konfigurasi bot →](06-konfigurasi-bot.md)

> **Status verifikasi:** tag `qwen3.5:0.8b`, `qwen3.5:4b`, `qwen2.5-coder:3b` dicocokkan dengan halaman resmi katalog Ollama. **`ollama pull` belum dijalankan** di lingkungan pengembangan.

<p align="center"><img src="../assets/tutorials/step-03-models.png" alt="Langkah 3: mengunduh tiga model" width="640"></p>

## Tujuan

Mengunduh tiga model yang dipakai Nova AI tanpa mengunduh ulang yang sudah ada.

## Persyaratan

- Ollama aktif (langkah 04)
- Periksa disk dulu: `df -h /` (tiga model ± 6,2–7,2 GB)

## Langkah-langkah

```bash
df -h /
ollama list
ollama pull qwen3.5:4b
ollama pull qwen3.5:0.8b
ollama pull qwen2.5-coder:3b
ollama list
```
Atau otomatis (hanya yang belum ada): `sudo bash install-ollama.sh`.

## Penjelasan singkat

Qwen3 8B sengaja **tidak** dipakai (RAM 8 GB / disk 20 GB). Bot tetap berjalan jika sebuah tag belum terpasang: router memakai model lain dan mencatat `MODEL_NOT_INSTALLED`.

## Contoh hasil

```text
NAME                 SIZE
qwen3.5:4b           ...
qwen3.5:0.8b         ...
qwen2.5-coder:3b     ...
```

## Troubleshooting

- `pull model manifest: file does not exist` → periksa ejaan tag di katalog Ollama.
- Disk penuh → hapus model yang tak dipakai: `ollama rm <tag>`.

---
[← Instalasi Ollama](04-instalasi-ollama.md) · [Daftar tutorial](README.md) · [Konfigurasi bot →](06-konfigurasi-bot.md)
