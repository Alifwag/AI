# 11. Mengganti konfigurasi model

[← Smart Model Router](10-smart-model-router.md) · [Daftar tutorial](README.md) · [Model gagal dimuat →](12-model-gagal-dimuat.md)

> **Status verifikasi:** logika pemilihan/fallback **diuji** dengan model simulasi; tag pengganti Anda harus Anda uji sendiri.

## Tujuan

Mengganti tag model per peran tanpa mengubah kode.

## Persyaratan

- Model baru sudah di-`ollama pull`

## Langkah-langkah

```bash
ollama pull <tag-baru>          # tag yang benar-benar ada di katalog Ollama
nano config.json                # ubah ai.models.light
node -e "console.log(JSON.parse(require('fs').readFileSync('config.json','utf8')).ai.models)"
sudo systemctl restart wa-ai-bot
```
Blok yang diubah:
```json
"ai": { "models": { "light": "<tag-baru>", "main": "qwen3.5:4b", "coder": "qwen2.5-coder:3b", "deep": "" } }
```

## Penjelasan singkat

`deep` kosong = tidak dipakai. Kunci Qwen3.x otomatis memakai `think:false`; model lain tidak diberi parameter itu. Tag yang tidak terpasang tidak membuat bot gagal — dialihkan ke model lain dan dicatat.

## Contoh hasil

```text
[12:00:03] [WARN] [MODEL] Model Ollama yang dikonfigurasi belum terpasang  code=MODEL_NOT_INSTALLED
```
(hanya muncul bila tag belum di-pull)

## Troubleshooting

- Jawaban aneh setelah ganti model → konteks/ukuran berbeda; sesuaikan `ai.numCtx`/`ai.maxTokens`.
- Model besar membuat RAM penuh → [13](13-ram-penuh.md).

---
[← Smart Model Router](10-smart-model-router.md) · [Daftar tutorial](README.md) · [Model gagal dimuat →](12-model-gagal-dimuat.md)
