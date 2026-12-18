# 01. Instalasi di Debian 13

[Daftar tutorial](README.md) · [Instalasi di Ubuntu →](02-instalasi-ubuntu.md)

> **Status verifikasi:** diuji di Ubuntu 24.04 (lingkungan pengembangan): `npm install`, `npm test`, start `index.js`. **Belum diuji** di Debian 13 sungguhan; NodeSource untuk Debian 13 dilaporkan berfungsi oleh sumber pihak ketiga.

<p align="center"><img src="../assets/tutorials/step-01-server.png" alt="Langkah 1: persiapan server dan Node.js" width="640"></p>

## Tujuan

Menyiapkan server Debian 13 sampai bot siap dikonfigurasi (belum terhubung ke WhatsApp).

## Persyaratan

- Debian 13 x86_64, akses `sudo`, 4 vCPU / 8 GB RAM / 20 GB disk disarankan
- Koneksi internet
- Berkas project (ZIP rilis) sudah di server

## Langkah-langkah

```bash
# 1. Paket dasar (zstd dibutuhkan installer Ollama)
sudo apt-get update
sudo apt-get install -y curl git ca-certificates ffmpeg python3 python3-pip build-essential zstd unzip

# 2. Node.js 22 (repo bawaan Debian 13 hanya Node 20)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -
sudo apt-get install -y nodejs
node -v          # harus v22.x

# 3. Ekstrak project (ganti nama ZIP)
mkdir -p ~/nova-ai && unzip -o AI-master-fixed.zip -d ~/nova-ai
cd ~/nova-ai

# 4. Dependency (otomatis mengulang dengan --legacy-peer-deps bila ERESOLVE)
npm install --no-audit --no-fund || npm install --no-audit --no-fund --legacy-peer-deps

# 5. Uji
npm test
```

## Penjelasan singkat

`install-vps.sh` melakukan langkah 1–4 sekaligus. `npm test` memakai Ollama *palsu*, jadi tidak membutuhkan Ollama terpasang.

## Contoh hasil

```text
v22.23.5
...
added 462 packages in 1m
...
# pass <jumlah test>
# fail 0
```
*(jumlah test bertambah seiring rilis; yang penting `fail 0`)*

## Troubleshooting

| Gejala | Solusi |
|---|---|
| `node -v` menampilkan v20 | ulangi langkah 2; pastikan `setup_22.x` berhasil |
| `ERESOLVE` | sudah ditangani oleh `||` pada langkah 4 |
| `unzip: command not found` | `sudo apt-get install -y unzip` |

---
[Daftar tutorial](README.md) · [Instalasi di Ubuntu →](02-instalasi-ubuntu.md)
