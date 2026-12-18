# Konfigurasi

Semua pengaturan ada di `config.json` (contoh: `config.example.json`). **Jangan commit `config.json`** — berisi nomor dan kunci (sudah ada di `.gitignore`). Validasi:

```bash
node -e "JSON.parse(require('fs').readFileSync('config.json','utf8')); console.log('config.json valid')"
```

Konfigurasi lama tetap kompatibel: kunci yang tidak ada memakai nilai bawaan (blok `ai`/`update` boleh dihapus).

## Inti bot

| Kunci | Bawaan | Arti |
|---|---|---|
| `botNumber` | `"628xxxxxxxxxx"` | nomor bot untuk pairing (tanpa `+`) |
| `ownerNumber` | `""` | nomor owner (akses perintah owner) |
| `prefix` | `"."` | awalan perintah |
| `autoPrivate` | `true` | chat pribadi tanpa awalan dijawab AI |
| `botName` | `"Nova"` | nama bot di pesan sambutan |
| `model` | `"off"` | model GGUF lokal lama (`node-llama-cpp`). **Biarkan `off`** agar tidak ada model kedua di RAM; mesin lokal adalah Ollama |
| `cooldownSec` | `3` | jeda minimal antar perintah per pengguna; pesan dalam jeda **diantrekan**, bukan dibuang |
| `maxPendingPerUser` | `3` *(opsional)* | pesan yang boleh mengantre per pengguna saat yang sebelumnya masih diproses |
| `humanDelayMs` | `1200` | jeda acak anti-ban sebelum memproses (non-owner) |
| `reactions` | `true` | reaksi ⏳ saat proses, ✅ **setelah balasan terkirim** |
| `floodMax`, `floodWindowSec`, `floodMuteMin`, `floodBanStrikes` | `8, 10, 5, 3` | proteksi flood |
| `useCloud` | `false` | `true` mengaktifkan penyedia cloud (Gemini/Groq/OpenRouter) **bila kunci diisi**; dipakai sebagai cadangan bila Ollama gagal dan untuk `.cari` |
| `sandboxMemMB` | `1500` | batas RAM sandbox owner — **disarankan 1000** pada VPS 8 GB |

Fitur lain (kuota `limits`, suara `stt*/tts*`, dokumen `doc*`, riwayat `retentionDays`, GitHub `github*`, dst.) tidak berubah; lihat `README.txt` (panduan fitur lama).

## Blok `ai` (Ollama)

| Kunci | Bawaan | Arti |
|---|---|---|
| `enabled` | `true` | `false` → modul Ollama mati; bot tetap jalan (jalur lama) |
| `baseUrl` | `http://127.0.0.1:11434/v1` | **harus loopback**; selain itu modul dimatikan. Klien memakai API native (`/api/*`) di host yang sama |
| `models.light/main/coder/deep` | `qwen3.5:0.8b / qwen3.5:4b / qwen2.5-coder:3b / ""` | tag per peran; `deep` kosong = dilewati |
| `numCtx` | `4096` | konteks tetap (agar Ollama tidak memuat ulang model) |
| `maxTokens`, `complexMaxTokens`, `codeMaxTokens`, `lightMaxTokens` | `320, 480, 700, 160` | batas token keluaran |
| `timeoutSec`, `retries` | `240, 1` | batas waktu & percobaan ulang per model |
| `keepAlive` | `"10m"` | `keep_alive` Ollama per permintaan |
| `queueMax` | `6` | antrean penuh → `BUSY` |
| `queueWaitSec` | `120` | permintaan menunggu lebih lama dibuang |
| `idleUnloadSec` | `600` | bongkar model bila idle (0 = nonaktif) |
| `coalesce` | `true` | permintaan identik tidak diinferensi dua kali |
| `maxInputChars` | `4000` | batas pesan chat (selebihnya dipotong + `INPUT_TRUNCATED`) |
| `historyMessages`, `historyChars` | `8, 3000` | jendela riwayat ke model |
| `downSec` | `45` | jeda awal model/Ollama yang gagal (backoff eksponensial, maks 10 mnt) |
| `ram.monitor` | `true` | monitor RAM/CPU |
| `ram.reserveMB`, `ram.warnAvailMB`, `ram.critAvailMB`, `ram.intervalSec` | `400, 800, 400, 5` | cadangan untuk keputusan model, ambang peringatan, interval sampling |
| `memory.file/maxChats/maxMessages/maxMessageChars/maxBytes/ttlDays` | `ai-memory.json, 300, 24, 1200, 2097152, 30` | batas memori JSON (di `data/`) |
| `correct.enabled`, `correct.useModel` | `true, false` | koreksi typo kamus; koreksi via 0.8B hanya bila teks tampak kacau (mati default) |
| `api.enabled/host/port/token/ratePerMin/maxBodyBytes` | `true, 127.0.0.1, 8788, "", 30, 16384` | API internal; host dipaksa loopback |

## Blok `update`

| Kunci | Arti |
|---|---|
| `source` | `"github:pemilik/repo"` (release terbaru), URL manifest JSON, atau path folder/`.tgz` lokal. Kosong = belum dikonfigurasi |
| `backupKeep` | jumlah backup kode yang disimpan (bawaan 5) |

## Variabel lingkungan

| Variabel | Fungsi |
|---|---|
| `LOG_LEVEL` | `debug` · `info` (bawaan) · `warn` · `error` · `fatal` · `silent` |
| `NO_COLOR` | matikan warna log |
| `AI_API_TOKEN` | token API (≥ 16 karakter) menggantikan berkas token |
| `NOVA_RAM_MONITOR=off` | matikan monitor RAM bila tidak ditulis di config (CI/uji) |
| `BOT_NUMBER` | menimpa `botNumber` |
| `OLLAMA_*` | diatur pada service Ollama (lihat `install-ollama.sh`) |

## Keamanan konfigurasi

`config.json` dan `data/ai-api-token` berizin 600; `session/` dan `data/` hanya untuk pemilik (unit systemd memakai `UMask=0077`). Port 8787 **tidak** dipakai Nova (milik VPS Control Center).
