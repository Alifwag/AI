#!/usr/bin/env bash
# Penerapan aman di VPS: preflight -> backup -> pasang wa-ai-bot.service -> start -> verifikasi.
# TIDAK menghapus apa pun, TIDAK mengunduh model, TIDAK menyentuh vpscc.service / Ollama / user lain.
#   sudo bash vps-apply.sh --check     # hanya preflight (tidak mengubah apa pun)
#   sudo bash vps-apply.sh             # tampilkan rencana, tanya konfirmasi, lalu terapkan
#   sudo bash vps-apply.sh --yes       # tanpa tanya
set -uo pipefail
APP="${APP:-/data/home/AI}"; SVC_USER="${SVC_USER:-u0_a342}"; NODE_BIN="${NODE_BIN:-/usr/local/bin/node}"
UNIT_DIR="${UNIT_DIR:-/etc/systemd/system}"; OLLAMA_API="${OLLAMA_API:-http://127.0.0.1:11434}"
BOT_PORT="${BOT_PORT:-8788}"; VPSCC_UNIT="${VPSCC_UNIT:-vpscc.service}"; VPSCC_PORT="${VPSCC_PORT:-8787}"
MODELS=(qwen3.5:0.8b qwen3.5:4b qwen2.5-coder:3b)
CHECK=0; YES=0; for a in "$@"; do case "$a" in --check) CHECK=1;; --yes) YES=1;; *) echo "argumen tidak dikenal: $a" >&2; exit 2;; esac; done
FAILS=0; ok(){ echo "  [OK]   $*"; }; bad(){ echo "  [GAGAL] $*"; FAILS=$((FAILS+1)); }; inf(){ echo "  [info] $*"; }; wr(){ echo "  [WARN] $*"; }
has(){ command -v "$1" >/dev/null 2>&1; }
[ "$(id -u)" = 0 ] || { echo "Jalankan dengan sudo/root." >&2; exit 1; }
TS="$(date +%Y%m%d-%H%M%S)"

echo "== 1. Preflight (read-only) =="
[ -d "$APP" ] && ok "project: $APP" || bad "folder $APP tidak ada"
id "$SVC_USER" >/dev/null 2>&1 && ok "user $SVC_USER ada" || bad "user $SVC_USER tidak ada (JANGAN membuat user baru; periksa nama user)"
[ -d "$APP" ] && [ "$(stat -c %U "$APP" 2>/dev/null)" = "$SVC_USER" ] && ok "folder dimiliki $SVC_USER" || wr "pemilik folder bukan $SVC_USER"
if [ -x "$NODE_BIN" ]; then V="$("$NODE_BIN" -v)"; [ "${V#v}" != "$V" ] && [ "$(echo "${V#v}" | cut -d. -f1)" -ge 22 ] && ok "node $V" || bad "node $V (<22)"; else bad "$NODE_BIN tidak ada"; fi
for f in index.js config.json package.json ai/index.js wa-ai-bot.service; do [ -e "$APP/$f" ] && ok "$f" || bad "$f hilang"; done
[ -d "$APP/node_modules/@whiskeysockets" ] && ok "node_modules terpasang" || bad "node_modules belum lengkap (jalankan npm install sebagai $SVC_USER)"
if [ -f "$APP/config.json" ] && [ -x "$NODE_BIN" ]; then
  "$NODE_BIN" -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$APP/config.json" 2>/dev/null && ok "config.json valid" || bad "config.json BUKAN JSON valid"
  P="$("$NODE_BIN" -p 'try{(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).ai||{}).api?.port??"(default)"}catch{"?"}' "$APP/config.json")"; inf "ai.api.port di config.json: $P (harus $BOT_PORT atau default)"
  [ "$P" = "$VPSCC_PORT" ] && wr "ai.api.port = $VPSCC_PORT bentrok dengan VPSCC — akan diubah ke $BOT_PORT pada langkah 3"
fi
# Ollama + model
TAGS="$(curl -fsS --max-time 4 "$OLLAMA_API/api/tags" 2>/dev/null)"
if [ -n "$TAGS" ]; then ok "Ollama merespons"; for m in "${MODELS[@]}"; do echo "$TAGS" | grep -qF "\"name\":\"$m\"" && ok "model $m" || bad "model $m tidak ada (skrip ini TIDAK mengunduh)"; done; else bad "Ollama tidak merespons di $OLLAMA_API"; fi
# port
if has ss; then
  B="$(ss -ltnp 2>/dev/null | awk -v p=":$BOT_PORT\$" '$4 ~ p')"; [ -z "$B" ] && ok "port $BOT_PORT bebas" || { echo "$B" | grep -q "wa-ai-bot\|node" && inf "port $BOT_PORT sudah dipakai: $(echo "$B" | awk '{print $4, $NF}' | head -1)" || bad "port $BOT_PORT dipakai proses lain: $B"; }
  V8="$(ss -ltnp 2>/dev/null | awk -v p=":$VPSCC_PORT\$" '$4 ~ p' | head -1)"; [ -n "$V8" ] && inf "port $VPSCC_PORT (VPSCC): $(echo "$V8" | awk '{print $4, $NF}')" || wr "tidak ada listener di $VPSCC_PORT"
fi
VMAIN_BEFORE="$(systemctl show "$VPSCC_UNIT" -p MainPID --value 2>/dev/null || true)"; VSTATE_BEFORE="$(systemctl is-active "$VPSCC_UNIT" 2>/dev/null || true)"
inf "$VPSCC_UNIT: $VSTATE_BEFORE, MainPID=$VMAIN_BEFORE (hanya dibaca, tidak diubah)"
# proses ganda
# proses bot = proses bernama 'node' yang menjalankan $APP/index.js (atau index.js dengan cwd $APP); tidak mencocokkan teks perintah lain
bot_procs() { local pid cwd cmd; for pid in $(pgrep -x node 2>/dev/null); do cmd="$(tr '\0' ' ' < /proc/$pid/cmdline 2>/dev/null)"; cwd="$(readlink /proc/$pid/cwd 2>/dev/null)"
  case "$cmd" in *"$APP/index.js"*) echo "$pid $cmd";; *" index.js"*) [ "$cwd" = "$APP" ] && echo "$pid $cmd";; esac; done; }
DUP="$(bot_procs)"
if systemctl is-active --quiet wa-ai-bot 2>/dev/null; then inf "wa-ai-bot.service sudah aktif"; elif [ -n "$DUP" ]; then bad "ada proses bot di luar systemd (PM2/run.sh/manual) — hentikan SECARA MANUAL dulu, skrip tidak akan membunuhnya:"; echo "$DUP" | sed 's/^/           /'; else ok "tidak ada proses bot lain"; fi
has pm2 && inf "PM2 terdeteksi; pastikan 'pm2 list' tidak memuat bot ini (pm2 delete <nama> + pm2 save bila ada)"
pgrep -af "bash.*run\.sh" 2>/dev/null | grep -F "$APP" >/dev/null && bad "supervisor run.sh ($APP) sedang berjalan"
# sumber daya
FREE_MB=$(df -Pm "$APP" | awk 'NR==2{print $4}'); inf "disk bebas: ${FREE_MB} MB"; [ "$FREE_MB" -ge 2048 ] && ok "disk cukup untuk backup" || bad "disk bebas < 2 GB"
awk '/MemAvailable/{printf "  [info] RAM tersedia: %d MB\n",$2/1024}' /proc/meminfo
[ "$FAILS" -eq 0 ] || { echo; echo "Preflight GAGAL ($FAILS). Tidak ada perubahan dilakukan."; exit 1; }
[ "$CHECK" = 1 ] && { echo; echo "Preflight lulus. (--check: tidak ada perubahan)"; exit 0; }

echo; echo "== Rencana =="
echo " 1. Backup (tar.gz, mode 600) config.json, data/, session/, pengguna/, kode & unit -> ${APP%/*}/AI-backup-$TS.tgz (node_modules/models tidak ikut)"
echo " 2. Pastikan ai.api.port = $BOT_PORT di config.json (hanya kunci itu; sisanya utuh; salinan config.json.bak-$TS)"
echo " 3. Perketat izin: chmod go-rwx pada session/, data/, config.json (tanpa chown, tanpa hapus)"
echo " 4. Pasang $UNIT_DIR/wa-ai-bot.service (yang lama, bila ada, dicadangkan), daemon-reload, enable --now"
echo " 5. Verifikasi: service aktif, port $BOT_PORT milik bot, $VPSCC_UNIT tidak berubah, hanya satu proses bot"
if [ "$YES" != 1 ]; then read -r -p "Lanjutkan? [y/N] " A; [ "$A" = y ] || [ "$A" = Y ] || { echo "Dibatalkan."; exit 0; }; fi

echo; echo "== 2. Backup =="
BK="${APP%/*}/AI-backup-$TS.tgz"; ( cd "$APP" && tar czf "$BK" --ignore-failed-read config.json data session pengguna index.js ai package.json ecosystem.config.cjs run.sh wa-ai-bot.service 2>/dev/null ) ; chmod 600 "$BK"
tar tzf "$BK" >/dev/null 2>&1 && ok "backup: $BK ($(du -h "$BK" | cut -f1))" || { bad "backup gagal; dihentikan"; exit 1; }
[ -f "$UNIT_DIR/wa-ai-bot.service" ] && cp -a "$UNIT_DIR/wa-ai-bot.service" "$UNIT_DIR/wa-ai-bot.service.bak-$TS" && inf "unit lama dicadangkan"

echo; echo "== 3. config.json (port) =="
cp -a "$APP/config.json" "$APP/config.json.bak-$TS"
OWN="$(stat -c %U:%G "$APP/config.json")"
"$NODE_BIN" -e '
const fs=require("fs"),f=process.argv[1],port=Number(process.argv[2]);const c=JSON.parse(fs.readFileSync(f,"utf8"));
c.ai=c.ai&&typeof c.ai==="object"?c.ai:{};c.ai.api=c.ai.api&&typeof c.ai.api==="object"?c.ai.api:{};
if(c.ai.api.port===port){console.log("port sudah "+port);process.exit(0)}
c.ai.api.port=port;fs.writeFileSync(f+".tmp",JSON.stringify(c,null,2)+"\n");fs.renameSync(f+".tmp",f);console.log("ai.api.port -> "+port)' "$APP/config.json" "$BOT_PORT"
chown "$OWN" "$APP/config.json"; chmod 600 "$APP/config.json"
echo; echo "== 4. Izin =="; chmod -R go-rwx "$APP/session" "$APP/data" 2>/dev/null; ok "session/ dan data/ hanya untuk pemilik"

echo; echo "== 5. systemd =="
install -m 644 "$APP/wa-ai-bot.service" "$UNIT_DIR/wa-ai-bot.service"
has systemd-analyze && systemd-analyze verify "$UNIT_DIR/wa-ai-bot.service" 2>&1 | sed 's/^/  [verify] /'
systemctl daemon-reload && systemctl enable --now wa-ai-bot && ok "wa-ai-bot di-enable & dijalankan" || { bad "gagal start; lihat: journalctl -u wa-ai-bot -n 80 --no-pager"; exit 1; }

echo; echo "== 6. Verifikasi =="; sleep 10
systemctl is-active --quiet wa-ai-bot && ok "wa-ai-bot aktif" || bad "wa-ai-bot TIDAK aktif"
MP="$(systemctl show wa-ai-bot -p MainPID --value)"; inf "MainPID bot: $MP"
if has ss; then OWNP="$(ss -ltnp 2>/dev/null | awk -v p=":$BOT_PORT\$" '$4 ~ p' | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2)"
  [ -n "$OWNP" ] && { [ "$OWNP" = "$MP" ] && ok "port $BOT_PORT milik bot (PID $OWNP), bind: $(ss -ltn | awk -v p=":$BOT_PORT\$" '$4 ~ p{print $4}')" || bad "port $BOT_PORT dimiliki PID $OWNP, bukan bot ($MP)"; } || wr "belum ada listener $BOT_PORT (API bisa terlambat / ai.api.enabled=false)"; fi
VMAIN_AFTER="$(systemctl show "$VPSCC_UNIT" -p MainPID --value 2>/dev/null || true)"
[ "$VMAIN_BEFORE" = "$VMAIN_AFTER" ] && ok "$VPSCC_UNIT tidak berubah (MainPID $VMAIN_AFTER)" || wr "MainPID $VPSCC_UNIT berubah: $VMAIN_BEFORE -> $VMAIN_AFTER (bukan dari skrip ini; periksa)"
N="$(bot_procs | grep -c .)"; [ "$N" -eq 1 ] && ok "tepat satu proses bot" || bad "jumlah proses bot = $N"
echo; echo "Log      : journalctl -u wa-ai-bot -f"; echo "Restart  : sudo systemctl restart wa-ai-bot"; echo "Rollback : sudo systemctl disable --now wa-ai-bot; cp $APP/config.json.bak-$TS $APP/config.json; tar xzf $BK -C $APP"
echo "Status WhatsApp: cek log ('Bot WhatsApp terhubung.' atau 'KODE PAIRING') lalu kirim .ping dari HP lain."
[ "$FAILS" -eq 0 ]
