# 10. Menggunakan Smart Model Router

[← Mengaktifkan systemd](09-systemd.md) · [Daftar tutorial](README.md) · [Mengganti konfigurasi model →](11-ganti-konfigurasi-model.md)

> **Status verifikasi:** perilaku router, antrean, perpindahan model, dan fallback **diuji otomatis** (`npm test`, `npm run audit:flow`) dengan Ollama *simulasi*. Kualitas jawaban model asli belum diuji.

<p align="center"><img src="../assets/tutorials/step-08-router.png" alt="Langkah 8: menggunakan Smart Model Router" width="640"></p>

## Tujuan

Memahami bagaimana Nova memilih model dan cara memeriksanya.

## Persyaratan

- Bot berjalan; tiga model terpasang

## Langkah-langkah

```text
Kamu : Hai                                   → qwen3.5:0.8b
Kamu : Jelaskan apa itu JavaScript            → qwen3.5:4b
Kamu : Buatkan script Node.js untuk membaca API → qwen2.5-coder:3b
Kamu : Oke, jelaskan script tadi              → qwen2.5-coder:3b (tanpa pergantian)
Kamu : Makasih ya                             → qwen3.5:0.8b
```
Melihat keputusan router:
```bash
journalctl -u wa-ai-bot -f | grep -E "Model dipilih|Pergantian model"
```
Atau kirim `.aistatus` dari nomor owner. Dashboard: [18](18-api-ai.md).

## Penjelasan singkat

Router menilai **maksud** (kode/umum/sederhana), riwayat, dan RAM. Pergantian model dilakukan di dalam antrean: model lama di-unload dan diverifikasi lewat `/api/ps`, baru model baru dimuat. Lihat [AI-ENGINE.md](../AI-ENGINE.md).

## Contoh hasil

```text
[12:01:10] [INFO] [AI] Model dipilih  role=coder model=qwen2.5-coder:3b intent=coding alasan=sinyal kode
[12:01:10] [INFO] [MODEL] Pergantian model  dari=qwen3.5:4b ke=qwen2.5-coder:3b
```

## Troubleshooting

- Pertanyaan umum masuk ke coder → mungkin memuat kata kode; tambahkan konteks.
- Model besar tidak dipakai → cek log `LOW_MEMORY_DOWNGRADE` (RAM kurang).

---
[← Mengaktifkan systemd](09-systemd.md) · [Daftar tutorial](README.md) · [Mengganti konfigurasi model →](11-ganti-konfigurasi-model.md)
