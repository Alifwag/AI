# 02. Instalasi di Ubuntu

[← Instalasi di Debian 13](01-instalasi-debian-13.md) · [Daftar tutorial](README.md) · [Instalasi di Termux →](03-instalasi-termux.md)

> **Status verifikasi:** langkah-langkahnya identik dengan Debian dan **diuji di Ubuntu 24.04** (`npm install`, `npm test`, boot `index.js`, audit alur). Ollama dan WhatsApp tidak diuji.

## Tujuan

Memasang Nova AI di Ubuntu (22.04/24.04).

## Persyaratan

- Ubuntu 22.04 atau 24.04, `sudo`
- Internet

## Langkah-langkah

```bash
sudo apt-get update
sudo apt-get install -y curl git ca-certificates ffmpeg python3 python3-pip build-essential zstd unzip
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -
sudo apt-get install -y nodejs
node -v

mkdir -p ~/nova-ai && unzip -o AI-master-fixed.zip -d ~/nova-ai && cd ~/nova-ai
npm install --no-audit --no-fund || npm install --no-audit --no-fund --legacy-peer-deps
npm test
```

## Penjelasan singkat

Perbedaan dengan Debian hanya pada versi paket bawaan; Node.js tetap dari NodeSource agar mendapat versi 22.

## Contoh hasil

```text
# pass ... 
# fail 0
```

## Troubleshooting

- `E: Unable to locate package` → jalankan `sudo apt-get update` dulu.
- Build native gagal → pastikan `build-essential` terpasang.

---
[← Instalasi di Debian 13](01-instalasi-debian-13.md) · [Daftar tutorial](README.md) · [Instalasi di Termux →](03-instalasi-termux.md)
