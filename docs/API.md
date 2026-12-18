# API internal

- Alamat: `http://127.0.0.1:8788` (port diatur `ai.api.port`; **8787 milik VPS Control Center — jangan dipakai**).
- Hanya koneksi dari loopback; header `Host` selain `127.0.0.1`/`localhost`/`[::1]` ditolak (403).
- Autentikasi: `Authorization: Bearer <token>` atau `x-api-key`. Token: env `AI_API_TOKEN`, atau `ai.api.token`, atau dibuat otomatis di `data/ai-api-token` (izin 600). Token tidak pernah dicetak ke log.
- Batas: `ai.api.ratePerMin` (default 30/menit), 120/menit untuk polling dashboard, 10 percobaan token salah/menit (lalu 429), ukuran body `ai.api.maxBodyBytes` (16 KB), panjang pesan `ai.maxInputChars`.
- Kesalahan: JSON `{"ok":false,"status":"…"}` tanpa detail internal.

## Endpoint

### `POST /chat`
```json
{"message":"gmn cra install node?","user":"tes","role":"coder","reset":false}
```
`user` opsional (`^[\w.@:-]{1,64}$`, memisahkan riwayat); `role` opsional (`light|main|coder`); `reset:true` menghapus riwayat user itu dan membatalkan permintaannya.

Respons 200:
```json
{"ok":true,"status":"ok","answer":"…","model":"qwen2.5-coder:3b","role":"coder","intent":"coding","durationMs":4210}
```
| Kode | `status` | Arti |
|---|---|---|
| 400 | `bad_json` / `bad_request` / `empty_message` / `bad_user` | input tidak valid |
| 401 | `unauthorized` | token salah/kosong |
| 413 | `too_large` / `message_too_long` | terlalu besar |
| 415 | `unsupported_media_type` | bukan `application/json` |
| 429 | `rate_limited` / `busy` | terlalu sering / antrean penuh |
| 503 | `unavailable` | tidak ada mesin AI yang menjawab |

### `GET /health`
```json
{"ok":true,"ollama":"up","loaded":["qwen3.5:0.8b"],"queue":0,"uptimeSec":812,"status":"ok"}
```
Ollama mati → `"ok":false,"status":"degraded"` (HTTP 200).

### `GET /models`
Ketersediaan tiap peran (`deep` = `dilewati` bila kosong), model aktif, daftar terpasang.

### `GET /stats`
Penghitung: `requests`, `ok`, `failed`, `fallthrough`, `busy`, `deduped`, `cancelled`, `truncated`, `modelSwitches`, `scheduler`, `memory`, dll.

### `GET /dashboard` dan `GET /dashboard/data`
`/dashboard` = halaman HTML statis (tanpa data; CSP ketat dengan nonce, tanpa sumber eksternal). `/dashboard/data` (wajib token) = JSON status lengkap: WhatsApp, Ollama, model aktif/terpasang, alasan pemilihan, antrean, status inferensi, RAM/CPU (+deret waktu), waktu respons (rata-rata/p95), penghitung, riwayat pergantian, permintaan terakhir. Tidak memuat nomor/JID pengguna.

Contoh lengkap: [tutorial 18](tutorial/18-api-ai.md).
