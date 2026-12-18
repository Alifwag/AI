# 06. Konfigurasi bot

[← Unduh model](05-unduh-model.md) · [Daftar tutorial](README.md) · [Pairing WhatsApp →](07-pairing-whatsapp.md)

> **Status verifikasi:** `config.example.json` valid dan dipakai oleh `npm test`/audit. Nilai nomor WhatsApp adalah milik Anda.

<p align="center"><img src="../assets/tutorials/step-04-config.png" alt="Langkah 4: konfigurasi Nova AI" width="640"></p>

## Tujuan

Membuat `config.json` yang benar tanpa membocorkan rahasia.

## Persyaratan

- Folder project, `npm install` selesai

## Langkah-langkah

```bash
cp config.example.json config.json
chmod 600 config.json
nano config.json
node -e "JSON.parse(require('fs').readFileSync('config.json','utf8')); console.log('config.json valid')"
```
Isi minimal: `botNumber` (nomor bot, tanpa `+`), `ownerNumber` (nomor Anda). Biarkan `"model": "off"`.

## Penjelasan singkat

`config.json` masuk `.gitignore` karena berisi kunci. Daftar kunci: [CONFIGURATION.md](../CONFIGURATION.md). Mengubah `ai.api.port` ke port lain boleh; **jangan 8787** bila VPS Control Center berjalan.

## Contoh hasil

```text
config.json valid
```

## Troubleshooting

- `Unexpected token` → koma/kurung JSON salah; validasi dengan perintah di atas.
- Bot tetap berjalan bila blok `ai` dihapus: nilai bawaan dipakai.

---
[← Unduh model](05-unduh-model.md) · [Daftar tutorial](README.md) · [Pairing WhatsApp →](07-pairing-whatsapp.md)
