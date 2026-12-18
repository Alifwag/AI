# 15. Backup dan restore

[← WhatsApp terputus](14-whatsapp-terputus.md) · [Daftar tutorial](README.md) · [Update project →](16-update-project.md)

> **Status verifikasi:** pembuatan backup (`tools/update.mjs backup`) dan pemulihan data dengan `tar` **diuji**.

## Tujuan

Mencadangkan dan memulihkan kode serta data penting.

## Persyaratan

- Folder project; `tar` terpasang

## Langkah-langkah

```bash
# backup (kode + data terpisah, izin 600, di folder backups/)
node tools/update.mjs backup
node tools/update.mjs backups          # daftar

# restore DATA (config.json, data/, session/, pengguna/) — hentikan bot dulu
sudo systemctl stop wa-ai-bot
BK=$(ls backups/data-*.tgz | tail -1)
tar -xzf "$BK" -C .
sudo systemctl start wa-ai-bot

# restore KODE saja (rollback)
node tools/update.mjs rollback --yes
```
Backup manual harian (opsional):
```bash
tar czf ~/nova-backup-$(date +%F).tgz session data pengguna config.json && chmod 600 ~/nova-backup-*.tgz
```

## Penjelasan singkat

Backup berisi rahasia (kunci & sesi): simpan di tempat aman dan jangan di-commit. `rollback` hanya memulihkan **kode**; data pengguna terbaru tidak ditimpa.

## Contoh hasil

```text
Backup dibuat:
  backups/code-20261216120000-v2.0.0-manual.tgz
  backups/data-20261216120000-v2.0.0-manual.tgz
```

## Troubleshooting

- `tar: Removing leading /` → normal.
- Restore data lama menimpa data baru → hentikan bot sebelum restore dan pilih backup yang tepat.

---
[← WhatsApp terputus](14-whatsapp-terputus.md) · [Daftar tutorial](README.md) · [Update project →](16-update-project.md)
