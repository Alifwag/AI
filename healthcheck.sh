#!/usr/bin/env bash
# Pemeriksaan kesehatan (HANYA MEMBACA, tidak mengubah apa pun). Jalankan di folder bot: bash healthcheck.sh
# Opsional: BOT_DIR, DATA_DIR, OLLAMA_API, AI_API_URL, AI_API_TOKEN.
DIR="${BOT_DIR:-$(cd "$(dirname "$0")" && pwd)}"; DATA="${DATA_DIR:-$DIR/data}"
OLLAMA_API="${OLLAMA_API:-http://127.0.0.1:11434}"; API_URL="${AI_API_URL:-http://127.0.0.1:8788}"
MODELS=(qwen3.5:4b qwen3.5:0.8b qwen2.5-coder:3b)
OK=0; WARN=0; FAIL=0
ok()  { echo "  [OK]    $*"; OK=$((OK+1)); }
wr()  { echo "  [WARN]  $*"; WARN=$((WARN+1)); }
bad() { echo "  [FAIL]  $*"; FAIL=$((FAIL+1)); }
inf() { echo "  [info]  $*"; }
sec() { echo; echo "== $* =="; }
has() { command -v "$1" >/dev/null 2>&1; }

sec "Node.js"
if has node; then v="$(node -v)"; m="${v#v}"; m="${m%%.*}"
  if [ "$m" -ge 22 ]; then ok "node $v"; elif [ "$m" -ge 20 ]; then wr "node $v (disarankan >= 22)"; else bad "node $v terlalu lama"; fi
else bad "node tidak ditemukan"; fi

sec "Ollama"
if has ollama; then inf "$(ollama --version 2>/dev/null | tail -1)"; else wr "perintah 'ollama' tidak ada di PATH"; fi
if has systemctl && systemctl list-unit-files ollama.service >/dev/null 2>&1; then
  systemctl is-active --quiet ollama && ok "service ollama aktif" || bad "service ollama TIDAK aktif (sudo systemctl status ollama)"
fi
TAGS="$(curl -fsS --max-time 4 "$OLLAMA_API/api/tags" 2>/dev/null)"
if [ -n "$TAGS" ]; then ok "API Ollama merespons ($OLLAMA_API)"
  for m in "${MODELS[@]}"; do echo "$TAGS" | grep -qF "\"name\":\"$m\"" && ok "model terpasang: $m" || bad "model BELUM terpasang: $m (ollama pull $m)"; done
  PS="$(curl -fsS --max-time 4 "$OLLAMA_API/api/ps" 2>/dev/null)"; N=$(echo "$PS" | grep -o '"name"' | wc -l)
  [ "$N" -le 1 ] && ok "model termuat saat ini: $N (maks 1)" || wr "model termuat: $N (seharusnya maks 1; cek OLLAMA_MAX_LOADED_MODELS)"
else bad "API Ollama tidak merespons di $OLLAMA_API"; fi
if has ss; then A="$(ss -ltn 2>/dev/null | awk '$4 ~ /:11434$/{print $4}')"
  if [ -z "$A" ]; then inf "tidak ada listener :11434"; elif echo "$A" | grep -qvE '^(127\.0\.0\.1|\[::1\]):11434$'; then bad "Ollama terbuka bukan-lokal: $A"; else ok "Ollama hanya lokal ($A)"; fi; fi

sec "Sumber daya (RAM / CPU / disk)"
read -r tot avail < <(awk '/MemTotal/{t=$2}/MemAvailable/{a=$2}END{printf "%d %d",t/1024,a/1024}' /proc/meminfo)
inf "RAM total ${tot} MB, tersedia ${avail} MB"; [ "$avail" -ge 1500 ] && ok "RAM tersedia cukup" || wr "RAM tersedia < 1500 MB"
SW=$(awk '/SwapTotal/{printf "%d",$2/1024}' /proc/meminfo); inf "swap ${SW} MB"
CPUS=$(nproc 2>/dev/null || echo 1); L1=$(cut -d' ' -f1 /proc/loadavg)
inf "CPU ${CPUS} core, load 1/5/15 mnt: $(cut -d' ' -f1-3 /proc/loadavg)"
awk -v l="$L1" -v c="$CPUS" 'BEGIN{exit !(l>c*2)}' && wr "load tinggi (> 2x jumlah core)" || ok "load wajar"
FREE_KB=$(df -Pk "$DIR" | awk 'NR==2{print $4}'); FREE_GB=$((FREE_KB/1048576)); inf "disk bebas di $DIR: ${FREE_GB} GB"
[ "$FREE_GB" -ge 3 ] && ok "disk bebas cukup" || { [ "$FREE_GB" -ge 1 ] && wr "disk bebas < 3 GB" || bad "disk hampir penuh"; }
for d in /usr/share/ollama/.ollama/models "$HOME/.ollama/models"; do [ -d "$d" ] && inf "model Ollama $d: $(du -sh "$d" 2>/dev/null | cut -f1)"; done
for d in node_modules session data models logs; do [ -d "$DIR/$d" ] && inf "$d: $(du -sh "$DIR/$d" 2>/dev/null | cut -f1)"; done

sec "Proses bot"
PIDS="$(pgrep -f 'node( .*)? index\.js' 2>/dev/null | tr '\n' ' ')"; NP=$(echo "$PIDS" | wc -w)
if [ "$NP" -eq 1 ]; then ok "satu proses bot (PID $PIDS)"; RSS=$(ps -o rss= -p "$PIDS" | awk '{printf "%d",$1/1024}'); inf "RSS bot: ${RSS} MB"; [ "$RSS" -lt 1800 ] && ok "RSS di bawah batas PM2 (1800 MB)" || wr "RSS mendekati/melewati 1800 MB"
elif [ "$NP" -eq 0 ]; then bad "proses bot tidak berjalan"; else bad "ada $NP proses bot ($PIDS) -> kemungkinan ganda (PM2 + systemd/run.sh?)"; fi
has systemctl && systemctl list-unit-files wa-ai-bot.service >/dev/null 2>&1 && inf "systemd wa-ai-bot: $(systemctl is-active wa-ai-bot 2>/dev/null)"
has pm2 && inf "pm2: $(pm2 jlist 2>/dev/null | grep -o '"status":"[a-z]*"' | head -1)"
has docker && docker ps --format '{{.Names}} {{.Status}}' 2>/dev/null | grep -i wa-ai-bot | sed 's/^/  [info]  docker: /'

sec "API internal AI"
TOKEN="${AI_API_TOKEN:-}"; [ -z "$TOKEN" ] && [ -r "$DATA/ai-api-token" ] && TOKEN="$(tr -d '[:space:]' < "$DATA/ai-api-token")"
if [ -f "$DATA/ai-api-token" ]; then P=$(stat -c '%a' "$DATA/ai-api-token"); [ "$P" = "600" ] && ok "izin ai-api-token = 600" || wr "izin ai-api-token = $P (seharusnya 600)"; fi
[ -f "$DATA/ai-memory.json" ] && { P=$(stat -c '%a' "$DATA/ai-memory.json"); [ "$P" = "600" ] && ok "izin ai-memory.json = 600" || wr "izin ai-memory.json = $P"; }
if [ -z "$TOKEN" ]; then wr "token API tidak ditemukan (bot belum pernah jalan?)"; else
  jget() { curl -fsS --max-time 6 -H "Authorization: Bearer $TOKEN" "$API_URL$1" 2>/dev/null; }
  H="$(jget /health)"
  if [ -n "$H" ]; then ok "GET /health: $(echo "$H" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);console.log("ollama="+j.ollama+" antrean="+j.queue+" termuat="+JSON.stringify(j.loaded))}catch{console.log("respons bukan JSON")}})')"
    jget /models >/dev/null && ok "GET /models"; jget /stats >/dev/null && ok "GET /stats"
    C="$(curl -s -o /dev/null -w '%{http_code}' --max-time 4 "$API_URL/health")"; [ "$C" = "401" ] && ok "tanpa token ditolak (401)" || bad "tanpa token mengembalikan HTTP $C (seharusnya 401)"
  else bad "API internal tidak merespons di $API_URL (bot jalan? ai.api.enabled?)"; fi
fi
if has ss; then A="$(ss -ltn 2>/dev/null | awk '$4 ~ /:8788$/{print $4}')"; if [ -z "$A" ]; then inf "tidak ada listener :8788"; elif echo "$A" | grep -qvE '^(127\.0\.0\.1|\[::1\]):8788$'; then bad "API terbuka bukan-lokal: $A"; else ok "API hanya lokal ($A)"; fi
  O88="$(ss -ltnp 2>/dev/null | awk '$4 ~ /:8788$/' | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2)"
  if [ -n "$O88" ]; then case " $PIDS " in *" $O88 "*) ok "port 8788 dimiliki proses bot (PID $O88)";; *) bad "port 8788 dimiliki PID $O88 yang BUKAN proses bot";; esac; fi
  O87="$(ss -ltnp 2>/dev/null | awk '$4 ~ /:8787$/' | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2)"
  if [ -n "$O87" ]; then case " $PIDS " in *" $O87 "*) bad "bot memakai port 8787 (milik VPSCC)!";; *) inf "port 8787 dimiliki PID $O87 (bukan bot) — biarkan";; esac; fi
fi

sec "WhatsApp (Baileys)"
[ -f "$DIR/session/creds.json" ] && ok "session/creds.json ada (sudah pairing)" || wr "session/creds.json belum ada (belum pairing)"
LOGS=""
[ -f "$DIR/logs/bot.log" ] && LOGS="$(tail -n 400 "$DIR/logs/bot.log")"
[ -z "$LOGS" ] && has journalctl && LOGS="$(journalctl -u wa-ai-bot -n 400 --no-pager 2>/dev/null)"
[ -z "$LOGS" ] && [ -f "$HOME/.pm2/logs/wa-ai-bot-out.log" ] && LOGS="$(tail -n 400 "$HOME/.pm2/logs/wa-ai-bot-out.log")"
[ -z "$LOGS" ] && has docker && LOGS="$(docker logs --tail 400 wa-ai-bot 2>&1 || true)"
if [ -z "$LOGS" ]; then wr "log bot tidak ditemukan (logs/bot.log, journald, PM2, docker)"; else
  LAST="$(echo "$LOGS" | grep -E 'Bot WhatsApp terhubung|Sesi keluar|Gagal minta kode pairing|KODE PAIRING' | tail -1)"
  case "$LAST" in *terhubung*) ok "log terakhir: Bot WhatsApp terhubung";; *"Sesi keluar"*) bad "sesi WhatsApp keluar: hapus folder session lalu pairing ulang";; *PAIRING*) wr "menunggu pairing";; "") wr "belum ada baris koneksi di log terakhir";; *) wr "$LAST";; esac
fi
inf "Konfirmasi akhir (manual): kirim .ping dari HP lain; bot harus membalas 'Pong!'."

echo; echo "Ringkasan: $OK OK, $WARN peringatan, $FAIL gagal"; [ "$FAIL" -eq 0 ]
