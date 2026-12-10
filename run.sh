#!/usr/bin/env bash
# Supervisor sederhana: menjalankan bot terus-menerus dan memulai ulang bila berhenti/crash.
# Pakai: bash run.sh    (berhenti permanen: buat file kosong bernama .stop)
cd "$(dirname "$0")" || exit 1
mkdir -p logs
delay=3
max=120
while true; do
  [ -f .stop ] && { echo "[$(date '+%F %T')] .stop ditemukan, supervisor berhenti." >> logs/bot.log; rm -f .stop; break; }
  start=$(date +%s)
  node index.js >> logs/bot.log 2>&1
  code=$?
  ran=$(( $(date +%s) - start ))
  echo "[$(date '+%F %T')] bot berhenti (kode $code) setelah ${ran} dtk" >> logs/bot.log
  if [ "$ran" -gt 300 ]; then delay=3; else delay=$(( delay * 2 )); [ "$delay" -gt "$max" ] && delay=$max; fi
  if [ -f logs/bot.log ] && [ "$(wc -c < logs/bot.log)" -gt 20971520 ]; then mv -f logs/bot.log logs/bot.old.log; fi
  sleep "$delay"
done
