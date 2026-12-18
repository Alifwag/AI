# 18. Menggunakan API AI

[← Melihat log](17-melihat-log.md) · [Daftar tutorial](README.md)

> **Status verifikasi:** semua endpoint, autentikasi, batas, dan dashboard **diuji** otomatis dengan Ollama simulasi.

## Tujuan

Memakai API internal Nova AI dan membuka dashboard dengan aman.

## Persyaratan

- Bot berjalan (API aktif secara default)
- Token: `data/ai-api-token` (izin 600) atau env `AI_API_TOKEN`

## Langkah-langkah

```bash
TOKEN=$(cat data/ai-api-token)        # jangan tempel ke tempat umum
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8788/health
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8788/models
curl -s -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
     -d '{"message":"gmn cra install node?","user":"tes"}' http://127.0.0.1:8788/chat
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8788/health   # tanpa token → 401
```
Dashboard dari komputer Anda: `ssh -L 8788:127.0.0.1:8788 pengguna@server`, lalu buka `http://127.0.0.1:8788/dashboard` dan masukkan token.

## Penjelasan singkat

API hanya mendengarkan `127.0.0.1`, menolak Host selain lokal, membatasi laju (60 detik) dan ukuran permintaan, dan membatasi tebakan token. Port 8787 milik VPS Control Center tidak dipakai. Dokumen lengkap: [API.md](../API.md).

## Contoh hasil

```json
{"ok":true,"status":"ok","ollama":"up","loaded":["qwen3.5:0.8b"],"queue":0,"uptimeSec":812}
```

## Troubleshooting

| Gejala | Solusi |
|---|---|
| `401 unauthorized` | token salah/kosong |
| `429 rate_limited` | terlalu sering; tunggu 1 menit |
| `503 unavailable` | Ollama mati dan tak ada cadangan |
| port 8788 terpakai | ubah `ai.api.port` |

---
[← Melihat log](17-melihat-log.md) · [Daftar tutorial](README.md)
