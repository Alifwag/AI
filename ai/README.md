# Multi-Model AI (Ollama) untuk bot WhatsApp ini

Alur: pesan WhatsApp -> `handle()` (tetap: owner, cooldown, kuota, flood) -> command `.ai`/chat pribadi -> `askAI` -> **hook di `askAI0`** -> `ai/index.js`:
koreksi typo lokal (kamus, tanpa inferensi) -> router intent -> model (0.8B / 4B / Coder 3B) -> memori JSON -> balasan lewat koneksi Baileys yang sama.
Jika Ollama mati / model gagal, `ask()` mengembalikan `null` dan jalur lama (cloud, atau model lokal bila `"model"` bukan `"off"`) tetap dipakai.

| Role | Tag default | Dipakai untuk |
|---|---|---|
| light | `qwen3.5:0.8b` | sapaan, pesan sederhana, koreksi kalimat |
| main | `qwen3.5:4b` | percakapan umum, analisis, pertanyaan kompleks |
| coder | `qwen2.5-coder:3b` | kode, error, debugging, analisis file/proyek |
| deep | *(kosong)* | Qwen3 8B dilewati (RAM/disk) |

Rantai fallback bila model tidak terpasang/gagal: light→main→coder, main→coder→light, coder→main→light.

## API internal (127.0.0.1:8788, wajib token)
Token: env `AI_API_TOKEN`, atau `ai.api.token`, atau dibuat otomatis di `data/ai-api-token` (mode 600).
```
curl -H "Authorization: Bearer $(cat data/ai-api-token)" http://127.0.0.1:8788/health
curl -H "Authorization: Bearer $(cat data/ai-api-token)" -H 'content-type: application/json' \
     -d '{"message":"gmn cra install node?","user":"tes"}' http://127.0.0.1:8788/chat
```
Endpoint: `POST /chat`, `GET /health`, `GET /models`, `GET /stats`.

## Memori
`data/ai-memory.json`: per kunci chat (pribadi = JID, grup = JID:pengirim), pesan asli disimpan, kunci/password/nomor kartu disamarkan,
batas: 300 chat, 24 pesan/chat, 1200 karakter/pesan, 2 MB, 30 hari. Hapus: `.reset` (juga ikut terhapus saat data pengguna dihapus).

## Test
`npm test` (memakai server Ollama palsu di `ai/test/fake-ollama.js`; BUKAN pengujian dengan model asli).


> Dokumentasi lengkap mesin AI: [../docs/AI-ENGINE.md](../docs/AI-ENGINE.md). Konfigurasi: [../docs/CONFIGURATION.md](../docs/CONFIGURATION.md).
