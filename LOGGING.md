# LOGGING — membaca log terminal bot

Semua log memakai `logger.js` (tanpa dependency). Tiap kejadian punya waktu, level, modul, dan — untuk WARN/ERROR/FATAL — file, fungsi, lokasi `file:baris:kolom`, kode, penyebab, saran, dan stack trace.

```
[18:30:15] [ERROR] [AI]
Module   : ai/index.js
Function : ask()
Location : ai/ollama.js:44:13
Code     : OLLAMA_DOWN  (temporary)
Message  : Ollama gagal menjawab; memakai jalur cadangan (cloud/model lokal)
Reason   : Ollama tidak dapat dihubungi (service mati / port salah).
Action   : Cek: systemctl status ollama; curl http://127.0.0.1:11434/api/tags
Stack    :
    at OllamaClient.req (ai/ollama.js:44:13)
    ...
[18:30:16] [INFO] [WHATSAPP] Pesan terkirim  jenis=text ke=628***789@s.whatsapp.net ms=212
```
*Location* = tempat error **dilempar** (dari `Error.stack`), *Module/Function* = pemanggil `logger`. INFO/DEBUG satu baris, WARN/ERROR/FATAL berblok. WARN/ERROR/FATAL juga masuk buffer perintah owner `.errorlog`.

**Level**: `LOG_LEVEL=debug|info|warn|error|fatal|silent` (default `info`; `debug` menampilkan juga error yang sengaja diabaikan, modul `SWALLOWED`). Log berulang yang identik dalam 5 detik diringkas ("+N kejadian serupa disembunyikan").

**Privasi**: token/kunci/Bearer/hex panjang disamarkan; nomor telepon/JID dipotong (`628***789`); isi pesan pengguna **tidak** dicatat (hanya panjang/jenis).

## Perintah melihat log
```bash
journalctl -u wa-ai-bot -f                       # langsung
journalctl -u wa-ai-bot -p warning -n 100 --no-pager   # hanya WARN ke atas
journalctl -u wa-ai-bot | grep -E "Code +: "     # semua kode error
LOG_LEVEL=debug node index.js                    # jalan manual dengan debug
```

## Daftar kode
| Kode | Jenis | Arti / tindakan |
|---|---|---|
| `OLLAMA_DOWN` | sementara | Ollama tak terjangkau → `systemctl status ollama` |
| `MODEL_TIMEOUT`, `AI_TIMEOUT` | timeout | Model lambat → naikkan `ai.timeoutSec` / kurangi beban |
| `MODEL_NOT_FOUND`, `MODEL_NOT_INSTALLED` | model tak tersedia | `ollama pull <tag>`; bot memakai model lain |
| `MODEL_EMPTY_RESPONSE`, `OLLAMA_HTTP_ERROR` | sementara | Dicoba ulang / dialihkan |
| `MODEL_FALLBACK`, `NO_MODEL_AVAILABLE` | info/error | Rantai fallback model |
| `QUEUE_FULL` | antrean penuh | Pengguna diminta mengulang; `ai.queueMax` |
| `REQUEST_TOO_LARGE`, `INPUT_TRUNCATED`, `OUTPUT_TRUNCATED` | terlalu besar | Dialihkan / dipotong / "balas *lanjut*" |
| `AI_UNAVAILABLE` | sementara | Tak ada mesin AI aktif (pengguna dapat pesan jelas) |
| `QUOTA_EXCEEDED`, `COOLDOWN`, `USER_BUSY`, `ENTRY_GATE` | pengguna | Bukan error program |
| `UNKNOWN_COMMAND`, `OWNER_ONLY_DENIED` | info | Sengaja diam, kini tercatat |
| `EMPTY_RESPONSE`, `NON_TEXT_RESPONSE` | WARN | Perintah selesai tanpa balasan → periksa `CMDS.<nama>` |
| `WA_SEND_FAILED`, `WA_DISCONNECTED`, `WA_LOGGED_OUT` | WhatsApp | Kirim gagal / putus (auto-reconnect) / sesi keluar (hapus `session/`) |
| `NETWORK_ERROR`, `FILE_ERROR_*`, `DISK_FULL`, `JSON_PARSE_ERROR`, `DEPENDENCY_MISSING` | config/sementara | Lihat *Reason/Action* |
| `BUG_TYPEERROR` / `BUG_REFERENCEERROR` / `UNEXPECTED_ERROR` | fatal | Bug kode: ikuti *Location* & *Stack* |
| `HANDLER_CRASH`, `UNHANDLED_REJECTION`, `UNCAUGHT_EXCEPTION` | fatal | Error lolos dari semua try/catch |
| `API_PORT_IN_USE`, `API_AUTH_FAILED` | config/keamanan | Ubah `ai.api.port` / token salah ditolak |
| `MEMORY_*`, `SUMCACHE_SAVE_FAILED`, `USER_DATA_DELETE_FAILED` | penyimpanan | Cek disk/izin `data/` |
| `DUPLICATE_MESSAGE`, `USER_QUEUED`, `COOLDOWN_QUEUED`, `GREETING_AFTER_WELCOME` | info | pesan duplikat diabaikan / diantrekan (tidak hilang) / sapaan setelah sambutan dilewati |
| `DUPLICATE_INFERENCE_PREVENTED` | info | permintaan identik yang sedang berjalan tidak diinferensi dua kali |
| `REQUEST_CANCELLED`, `QUEUE_TIMEOUT` | info/warn | permintaan dibatalkan (`.reset`) / menunggu terlalu lama di antrean |
| `MODEL_LOAD_FAILED`, `MODEL_BACKOFF`, `MODEL_UNLOAD_FAILED`, `MODEL_UNLOAD_UNVERIFIED` | model | gagal memuat (RAM) / model ditunda / unload gagal atau tak terverifikasi → `OLLAMA_MAX_LOADED_MODELS=1` |
| `LOW_MEMORY_DOWNGRADE`, `RAM_LOW`, `RAM_CRITICAL`, `MODEL_IDLE_UNLOAD`, `PS_FAILED` | RAM | RAM tak cukup → model lebih kecil; peringatan RAM; model dibongkar saat idle; `/api/ps` gagal dibaca |
| `UPDATE_NOT_CONFIGURED`, `UPDATE_INVALID_PACKAGE`, `UPDATE_CHECKSUM_MISMATCH`, `UNSAFE_PACKAGE`, `UPDATE_ROLLED_BACK`, `UPDATE_LOCKED` | update | lihat [tutorial 16](docs/tutorial/16-update-project.md) |

## Kebijakan catch
Tidak ada lagi `catch {}` / `.catch(() => {})` kosong: yang penting (kehilangan data, notifikasi owner, penghapusan data pengguna) dicatat WARN/ERROR; yang kosmetik (reaksi, presence, baca-pesan) dicatat DEBUG lewat `logger.swallow(tag)`.

## Audit otomatis (aman: folder sementara, sock & Ollama palsu)
`npm run audit:flow` (14 skenario) · `npm run audit:cmds` (semua command). Tidak menyentuh `data/`, `session/`, atau `config.json`.
