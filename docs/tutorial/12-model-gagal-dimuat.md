# 12. Mengatasi model gagal dimuat

[← Mengganti konfigurasi model](11-ganti-konfigurasi-model.md) · [Daftar tutorial](README.md) · [RAM penuh →](13-ram-penuh.md)

> **Status verifikasi:** penanganan (`MODEL_LOAD_FAILED`, backoff, fallback) **diuji dengan simulasi** kegagalan server; pesan Ollama asli dapat berbeda.

## Tujuan

Mendiagnosis dan memperbaiki model yang tidak mau dimuat.

## Persyaratan

- Akses `sudo` dan log

## Langkah-langkah

```bash
ollama list                                      # model ada?
ollama ps                                         # apa yang termuat?
journalctl -u ollama -n 80 --no-pager | tail -40  # alasan dari Ollama
free -h                                           # RAM tersedia
ollama run qwen3.5:0.8b "halo"                    # uji model kecil langsung
```

## Penjelasan singkat

Bila memuat gagal karena memori, bot membongkar model itu, menandainya gagal dengan *backoff* (45 dtk → 90 dtk → … maks 10 mnt) dan memakai model yang lebih kecil. Router juga lebih dulu menghindari model yang tak muat di RAM.

## Contoh hasil

```text
[WARN] [AI] Model qwen3.5:4b gagal  Code: MODEL_LOAD_FAILED  Reason: Model gagal dimuat (kemungkinan RAM tidak cukup)
[WARN] [AI] Fallback ke model berikutnya  ke=qwen2.5-coder:3b
```

## Troubleshooting

| Kode | Arti | Tindakan |
|---|---|---|
| `MODEL_NOT_FOUND` | tag belum di-pull | `ollama pull <tag>` |
| `MODEL_LOAD_FAILED` | RAM kurang | tambah swap / hentikan proses lain |
| `MODEL_TIMEOUT` | terlalu lambat | naikkan `ai.timeoutSec` |
| `MODEL_UNLOAD_UNVERIFIED` | dua model termuat | pastikan `OLLAMA_MAX_LOADED_MODELS=1`, restart ollama |

---
[← Mengganti konfigurasi model](11-ganti-konfigurasi-model.md) · [Daftar tutorial](README.md) · [RAM penuh →](13-ram-penuh.md)
