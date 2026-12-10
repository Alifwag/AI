#!/data/data/com.termux/files/usr/bin/bash
# Pemasangan untuk Termux (Android). Jalankan di folder bot: bash install-termux.sh
set -e
pkg update -y
pkg upgrade -y
pkg install -y nodejs-lts git ffmpeg python curl
termux-wake-lock || true
npm install --no-audit --no-fund || npm install --no-audit --no-fund --legacy-peer-deps
mkdir -p "$HOME/.termux/boot"
cat > "$HOME/.termux/boot/wa-ai-bot" <<BOOT
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock
cd "$PWD" && bash run.sh
BOOT
chmod +x "$HOME/.termux/boot/wa-ai-bot"
cat <<'MSG'

Selesai.
- Jalankan bot:            bash run.sh
- Jalan otomatis saat HP menyala: pasang aplikasi "Termux:Boot" dari F-Droid, buka sekali.
- Agar tidak dimatikan Android: Pengaturan > Baterai > Termux > "Tanpa batasan".
- Catatan: model AI lokal (node-llama-cpp) umumnya tidak jalan di Termux. Pilihan:
  1) pkg install ollama (atau llama-cpp) lalu isi "localServerUrl" di config.json (mis. http://127.0.0.1:11434/v1), atau
  2) pakai AI cloud gratis (useCloud true + key), atau
  3) lanjut tanpa AI bahasa (menu, alat, dokumen, desain, GitHub, dll tetap jalan).
MSG
