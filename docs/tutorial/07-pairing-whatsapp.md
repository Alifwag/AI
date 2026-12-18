# 07. Pairing WhatsApp

[← Konfigurasi bot](06-konfigurasi-bot.md) · [Daftar tutorial](README.md) · [Menjalankan bot →](08-menjalankan-bot.md)

> **Status verifikasi:** **belum diuji** dengan WhatsApp nyata (butuh nomor dan koneksi ke server WhatsApp).

<p align="center"><img src="../assets/tutorials/step-05-whatsapp.png" alt="Langkah 5: pairing WhatsApp" width="640"></p>

## Tujuan

Menautkan nomor bot ke Baileys dan menyimpan sesi di `session/`.

## Persyaratan

- `botNumber` terisi di `config.json`
- Ponsel dengan WhatsApp nomor bot

## Langkah-langkah

```bash
node index.js
# tunggu:  KODE PAIRING: XXXX-XXXX
```
Di ponsel: **WhatsApp → Perangkat tertaut → Tautkan perangkat → Tautkan dengan nomor telepon**, masukkan kode. Tunggu `Bot WhatsApp terhubung.` lalu tekan **Ctrl+C**.

## Penjelasan singkat

Sesi tersimpan di `session/` (dilindungi izin owner). Jangan menghapus folder ini kecuali log menyatakan `Sesi keluar`.

## Contoh hasil

```text
[12:00:01] [INFO] [WHATSAPP] Bot WhatsApp terhubung.
```

## Troubleshooting

- `Gagal minta kode pairing` → cek internet; nomor harus berformat 62…
- Kode kedaluwarsa → jalankan ulang `node index.js`.

---
[← Konfigurasi bot](06-konfigurasi-bot.md) · [Daftar tutorial](README.md) · [Menjalankan bot →](08-menjalankan-bot.md)
