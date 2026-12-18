# 08. Menjalankan bot

[← Pairing WhatsApp](07-pairing-whatsapp.md) · [Daftar tutorial](README.md) · [Mengaktifkan systemd →](09-systemd.md)

> **Status verifikasi:** start `index.js` diuji (self-test internal lulus, API hidup); koneksi WhatsApp **belum** diuji.

<p align="center"><img src="../assets/tutorials/step-06-run.png" alt="Langkah 6: menjalankan bot" width="640"></p>

## Tujuan

Menjalankan bot di foreground untuk uji, sebelum dijadikan service.

## Persyaratan

- Pairing selesai; Ollama dan model siap

## Langkah-langkah

```bash
node index.js                    # normal
LOG_LEVEL=debug node index.js    # log rinci (termasuk error yang diabaikan)
bash healthcheck.sh              # di terminal lain
```
Kirim `.ping` dari ponsel lain; harus ada **satu** balasan `Pong!`.

## Penjelasan singkat

Satu proses saja. Menjalankan `node index.js` bersamaan dengan service systemd/PM2 membuat dua bot berebut sesi.

## Contoh hasil

```text
  [OK]    satu proses bot (PID 1234)
  [OK]    port 8788 dimiliki proses bot
```

## Troubleshooting

- `healthcheck.sh` melaporkan >1 proses → hentikan yang berlebih (`pgrep -af 'node.*index.js'`).

---
[← Pairing WhatsApp](07-pairing-whatsapp.md) · [Daftar tutorial](README.md) · [Mengaktifkan systemd →](09-systemd.md)
