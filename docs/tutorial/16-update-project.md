# 16. Update project

[← Backup dan restore](15-backup-restore.md) · [Daftar tutorial](README.md) · [Melihat log →](17-melihat-log.md)

> **Status verifikasi:** modul `updater.js` dan CLI `tools/update.mjs` **diuji** (rencana, penerapan, backup, rollback manual & otomatis, checksum, arsip tak aman, sumber lokal & HTTP lokal). Sumber GitHub nyata belum diuji (tanpa jaringan).

## Tujuan

Memperbarui kode dengan aman: lihat perubahan dulu, backup otomatis, rollback bila gagal.

## Persyaratan

- `update.source` di `config.json`: `"github:pemilik/repo"` (memakai *release* terbaru), URL manifest JSON `{version, changelog, tarball, sha256}`, atau path folder/.tgz lokal

## Langkah-langkah

```bash
node tools/update.mjs check            # versi + changelog
node tools/update.mjs plan             # unduh & tampilkan perubahan (belum diterapkan)
node tools/update.mjs apply --yes      # terapkan (backup otomatis)
sudo systemctl restart wa-ai-bot
# batal / salah:
node tools/update.mjs rollback --yes
```
Dari WhatsApp (owner): `.update cek` → `.update rencana` → `.update ya <kode>` → `.update restart`.

## Penjelasan singkat

Yang diperbarui: semua berkas di root project (termasuk modul baru) dan folder `ai/`, `tools/`, `docs/`. Yang **tidak pernah** disentuh: `config.json`, `session/`, `data/`, `pengguna/`, `models/`, `logs/`, `node_modules/`. Paket divalidasi (syntax ESM) sebelum diterapkan; checksum SHA-256 dicek bila tersedia; arsip dengan symlink/`../` ditolak; berkas lokal yang tak ada di rilis baru **tidak dihapus**. Jika setelah diterapkan validasi gagal, rollback berjalan otomatis. Dependency yang berubah ditandai (`npm install` dijalankan manual).

## Contoh hasil

```text
2.0.0 -> 2.1.0
  baru   : 2
  berubah: 5
  config.json, session/, data/, pengguna/, models/, logs/ tidak disentuh.
```

## Troubleshooting

| Gejala | Solusi |
|---|---|
| `UPDATE_NOT_CONFIGURED` | isi `update.source` |
| `UPDATE_CHECKSUM_MISMATCH` | paket rusak/diubah — update dibatalkan |
| `UPDATE_INVALID_PACKAGE` | rilis memiliki syntax error — tidak diterapkan |
| `UPDATE_LOCKED` | update lain berjalan; tunggu 15 menit atau hapus `data/update.lock` bila yakin tidak ada |

---
[← Backup dan restore](15-backup-restore.md) · [Daftar tutorial](README.md) · [Melihat log →](17-melihat-log.md)
