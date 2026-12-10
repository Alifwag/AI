#!/usr/bin/env bash
# Memasang Ollama (resmi) sebagai service TERPISAH dan mengunduh 3 model yang dipakai bot.
# Aman dijalankan ulang (idempotent). Hanya menyentuh: paket ollama, drop-in systemd ollama, dan model.
# TIDAK menyentuh: firewall, swap, sysctl, SSH, user lain, service lain.
#
#   bash install-ollama.sh --check     # hanya periksa & tampilkan rencana (tidak mengubah apa pun)
#   bash install-ollama.sh             # pasang + unduh model yang belum ada
#   bash install-ollama.sh --skip-pull # pasang tanpa unduh model
set -euo pipefail

MODELS=(${OLLAMA_BOT_MODELS:-qwen3.5:4b qwen3.5:0.8b qwen2.5-coder:3b})
OVERRIDE_DIR="${OVERRIDE_DIR:-/etc/systemd/system/ollama.service.d}"
INSTALL_URL="${OLLAMA_INSTALL_URL:-https://ollama.com/install.sh}"
API="${OLLAMA_API:-http://127.0.0.1:11434}"
MIN_FREE_GB="${MIN_FREE_GB:-12}"   # perkiraan: Ollama ~1-2 GB + model ~7.2 GB + cadangan
CHECK=0; PULL=1
for a in "$@"; do case "$a" in --check) CHECK=1;; --skip-pull) PULL=0;; -h|--help) sed -n '2,10p' "$0"; exit 0;; *) echo "Argumen tidak dikenal: $a" >&2; exit 2;; esac; done

if [ -z "${SUDO+x}" ]; then SUDO=""; [ "$(id -u)" != "0" ] && SUDO="sudo"; fi
say()  { printf '%s\n' "$*"; }
warn() { printf 'PERINGATAN: %s\n' "$*" >&2; }
run()  { if [ "$CHECK" = 1 ]; then say "[--check] akan menjalankan: $*"; else "$@"; fi; }

say "== Pemeriksaan awal =="
[ "$(uname -s)" = "Linux" ] || { echo "Skrip ini hanya untuk Linux." >&2; exit 1; }
[ -r /etc/os-release ] && . /etc/os-release && say "OS: ${PRETTY_NAME:-?}"
case "${ID:-}${ID_LIKE:-}" in *debian*|*ubuntu*) ;; *) warn "OS bukan Debian/Ubuntu; jalur apt tidak akan dipakai.";; esac
RAM_MB=$(awk '/MemTotal/{printf "%d",$2/1024}' /proc/meminfo); say "RAM: ${RAM_MB} MB"
[ "$RAM_MB" -ge 6000 ] || warn "RAM < 6 GB: model 4B (±4 GiB saat aktif) akan sangat ketat."
FREE_GB=$(df -Pk / | awk 'NR==2{printf "%d",$4/1048576}'); say "Disk bebas di /: ${FREE_GB} GB"
HAVE_OLLAMA=0; command -v ollama >/dev/null 2>&1 && HAVE_OLLAMA=1
[ "$HAVE_OLLAMA" = 1 ] && say "Ollama sudah terpasang: $(command -v ollama)" || say "Ollama belum terpasang."
if [ "$HAVE_OLLAMA" = 0 ] && [ "$FREE_GB" -lt "$MIN_FREE_GB" ]; then
  echo "Disk bebas ${FREE_GB} GB < ${MIN_FREE_GB} GB. Kosongkan ruang dulu (atau set MIN_FREE_GB bila yakin)." >&2; exit 1
fi
if [ "$CHECK" = 1 ]; then say "Model yang akan dipastikan ada: ${MODELS[*]}"; say "Drop-in systemd: $OVERRIDE_DIR/override.conf (OLLAMA_HOST=127.0.0.1:11434, 1 model termuat, 1 request paralel)"; fi

# --- 1. Pemasangan Ollama (installer resmi, diunduh dulu ke file sementara, bukan piped) ---
if [ "$HAVE_OLLAMA" = 0 ]; then
  say "== Memasang Ollama =="
  if command -v apt-get >/dev/null 2>&1; then
    NEED=(); for p in curl zstd ca-certificates; do dpkg -s "$p" >/dev/null 2>&1 || NEED+=("$p"); done   # zstd dibutuhkan installer Ollama untuk ekstraksi
    [ "${#NEED[@]}" -eq 0 ] || run $SUDO apt-get install -y --no-install-recommends "${NEED[@]}"
  fi
  if [ "$CHECK" = 1 ]; then say "[--check] akan mengunduh $INSTALL_URL lalu menjalankannya dengan sh"; else
    TMP="$(mktemp /tmp/ollama-install.XXXXXX.sh)"; trap 'rm -f "$TMP"' EXIT
    curl -fsSL "$INSTALL_URL" -o "$TMP"
    say "Installer resmi diunduh ke $TMP ($(wc -c <"$TMP") byte). Menjalankan..."
    $SUDO sh "$TMP"
  fi
fi

# --- 2. Drop-in systemd: hanya lokal, satu model, satu request ---
WANT='[Service]
Environment="OLLAMA_HOST=127.0.0.1:11434"
Environment="OLLAMA_MAX_LOADED_MODELS=1"
Environment="OLLAMA_NUM_PARALLEL=1"
Environment="OLLAMA_KEEP_ALIVE=10m"'
CHANGED=0
if [ "$(cat "$OVERRIDE_DIR/override.conf" 2>/dev/null || true)" != "$WANT" ]; then
  say "== Menulis $OVERRIDE_DIR/override.conf =="
  CHANGED=1
  if [ "$CHECK" = 0 ]; then $SUDO mkdir -p "$OVERRIDE_DIR"; printf '%s\n' "$WANT" | $SUDO tee "$OVERRIDE_DIR/override.conf" >/dev/null; fi
else say "Drop-in systemd sudah sesuai."; fi
if command -v systemctl >/dev/null 2>&1 && [ -z "${NO_SYSTEMD:-}" ]; then
  if [ "$CHANGED" = 1 ]; then run $SUDO systemctl daemon-reload; fi
  if [ "$CHANGED" = 1 ] || ! systemctl is-active --quiet ollama 2>/dev/null; then run $SUDO systemctl enable --now ollama; [ "$CHANGED" = 1 ] && run $SUDO systemctl restart ollama; fi
fi

# --- 3. Tunggu API lalu unduh model yang belum ada (tanpa unduh ulang) ---
if [ "$CHECK" = 0 ]; then
  for i in $(seq 1 30); do curl -fsS "$API/api/tags" >/dev/null 2>&1 && break; sleep 1; done
  curl -fsS "$API/api/tags" >/dev/null 2>&1 || { echo "Ollama tidak merespons di $API. Cek: systemctl status ollama; journalctl -u ollama -n 50" >&2; exit 1; }
  if [ "$PULL" = 1 ]; then
    for m in "${MODELS[@]}"; do
      if ollama list | awk 'NR>1{print $1}' | grep -qx "$m"; then say "sudah ada: $m"
      else say "mengunduh: $m"; ollama pull "$m" || { echo "GAGAL mengunduh $m. Pastikan tag ada di https://ollama.com/library dan koneksi/disk cukup." >&2; exit 1; }; fi
    done
  fi
  say "== Model terpasang =="; ollama list
  if command -v ss >/dev/null 2>&1; then
    L="$(ss -ltn 2>/dev/null | awk '$4 ~ /:11434$/{print $4}')"; say "Ollama mendengarkan di: ${L:-?}"
    echo "$L" | grep -qvE '^(127\.0\.0\.1|\[::1\]):11434$' && [ -n "$L" ] && warn "Ollama TIDAK hanya lokal! Periksa $OVERRIDE_DIR/override.conf dan restart ollama."
  fi
fi
say "Selesai."
