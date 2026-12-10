#!/usr/bin/env bash
# Pemasangan cepat untuk VPS (Debian/Ubuntu, atau Fedora/Rocky/Alma). Jalankan di folder bot: bash install-vps.sh
set -e
SUDO=""
[ "$(id -u)" != "0" ] && SUDO="sudo"
need_node() { ! command -v node >/dev/null 2>&1 || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; }
if command -v apt-get >/dev/null 2>&1; then
  $SUDO apt-get update -y
  $SUDO apt-get install -y curl git ca-certificates ffmpeg python3 python3-pip build-essential
  if need_node; then curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO -E bash -; $SUDO apt-get install -y nodejs; fi
elif command -v dnf >/dev/null 2>&1; then
  $SUDO dnf install -y curl git python3 python3-pip gcc-c++ make
  if need_node; then curl -fsSL https://rpm.nodesource.com/setup_22.x | $SUDO bash -; $SUDO dnf install -y nodejs; fi
  echo "Catatan: ffmpeg di RHEL-family butuh repo tambahan (RPM Fusion). Tanpa itu bot memakai ffmpeg bawaan paket npm."
elif command -v apk >/dev/null 2>&1; then
  echo "Alpine (musl) kurang cocok untuk model AI lokal. Disarankan Debian/Ubuntu, atau pakai server AI lokal (Ollama) / AI cloud."
  $SUDO apk add --no-cache nodejs npm git ffmpeg python3
else
  echo "Paket manager tidak dikenali. Pasang manual: Node.js 20+, git, ffmpeg, python3."
fi
npm install --no-audit --no-fund || npm install --no-audit --no-fund --legacy-peer-deps   # fallback bila ERESOLVE (peer jimp)
cat <<'MSG'

Selesai. Cara menjalankan (pilih satu):
  node index.js                      # langsung
  bash run.sh                        # dengan supervisor (restart otomatis)
  npm i -g pm2 && pm2 start ecosystem.config.cjs && pm2 save && pm2 startup
  sudo cp wa-ai-bot.service /etc/systemd/system/ && sudo systemctl enable --now wa-ai-bot   (edit path/user dulu)
MSG
