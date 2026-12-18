# 14. Mengatasi WhatsApp terputus

[← RAM penuh](13-ram-penuh.md) · [Daftar tutorial](README.md) · [Backup dan restore →](15-backup-restore.md)

> **Status verifikasi:** logika reconnect dan pencatatan `WA_DISCONNECTED`/`WA_LOGGED_OUT` ada di kode, tetapi **belum diuji dengan koneksi WhatsApp nyata**.

## Tujuan

Memahami dan memulihkan koneksi WhatsApp yang putus.

## Persyaratan

- Akses log bot

## Langkah-langkah

```bash
sudo journalctl -u wa-ai-bot -n 100 --no-pager | grep -E "WA_|terhubung|Sesi keluar"
ping -c 3 web.whatsapp.com
```
Jika log menyatakan `Sesi keluar` (perangkat dihapus dari ponsel):
```bash
sudo systemctl stop wa-ai-bot
mv session session.lama      # simpan dulu, jangan langsung dihapus
node index.js                # pairing ulang (tutorial 07), lalu Ctrl+C
sudo systemctl start wa-ai-bot
```

## Penjelasan singkat

Putus biasa (`WA_DISCONNECTED`) dipulihkan otomatis dengan jeda bertahap; soket lama dibersihkan agar tidak ada dua koneksi. Pesan yang dikirim ulang Baileys setelah reconnect diabaikan oleh deduplikasi (`DUPLICATE_MESSAGE`).

## Contoh hasil

```text
[WARN] [WHATSAPP] Koneksi WhatsApp terputus; akan menyambung ulang  code=WA_DISCONNECTED statusCode=408
[INFO] [WHATSAPP] Bot WhatsApp terhubung.
```

## Troubleshooting

- Terputus berulang → cek internet/DNS VPS dan jam sistem (`timedatectl`).
- Dua perangkat memakai nomor yang sama → hentikan salah satu bot.

---
[← RAM penuh](13-ram-penuh.md) · [Daftar tutorial](README.md) · [Backup dan restore →](15-backup-restore.md)
