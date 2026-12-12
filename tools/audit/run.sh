#!/usr/bin/env bash
# Audit end-to-end di FOLDER SEMENTARA: tidak menyentuh data/, session/, config.json asli, dan tidak mengirim pesan WhatsApp
# (sock palsu + Ollama palsu di port FAKE_PORT, default 21434). Memakai index.js asli dari project ini.
#   bash tools/audit/run.sh flow              # 14 skenario percakapan/gagal-Ollama/timeout/dll.
#   bash tools/audit/run.sh cmds [dari] [sampai]   # semua command (hasil JSONL di $CMD_OUT)
set -euo pipefail
MODE="${1:-flow}"; SRC="$(cd "$(dirname "$0")/../.." && pwd)"; T="$(mktemp -d /tmp/wa-audit.XXXXXX)"; trap 'rm -rf "$T"' EXIT
export FAKE_PORT="${FAKE_PORT:-21434}" CMD_OUT="${CMD_OUT:-/tmp/cmd-results.jsonl}"
[ -d "$SRC/node_modules" ] || { echo "Jalankan npm install dulu." >&2; exit 1; }
cp -r "$SRC/index.js" "$SRC/logger.js" "$SRC/ai" "$SRC/package.json" "$SRC/config.json" "$T/"; ln -s "$SRC/node_modules" "$T/node_modules"
cp "$SRC/tools/audit/"*.harness.mjs "$T/"
node -e '
const fs=require("fs"),f=process.argv[1],p=process.argv[2];const c=JSON.parse(fs.readFileSync(f,"utf8"));
Object.assign(c,{ownerNumber:"62800000001",botNumber:"628999000111",model:"off",cooldownSec:0});
c.ai={...(c.ai||{}),baseUrl:`http://127.0.0.1:${p}/v1`,downSec:5,timeoutSec:5,retries:0,api:{...((c.ai||{}).api||{}),enabled:false}};
fs.writeFileSync(f,JSON.stringify(c,null,2))' "$T/config.json" "$FAKE_PORT"
if [ "$MODE" = flow ]; then
  echo 'if (process.env.AUDIT_FLOW) await (await import("./flow.harness.mjs")).default({ handle, PREFIX, als, wrapSock, cfg, logger, aiBrain });' >> "$T/index.js"
  cd "$T" && AUDIT_FLOW=1 LOG_LEVEL=silent timeout 240 node index.js 2>&1 | sed -n '/HASIL ALUR/,$p'
else
  echo 'if (process.env.AUDIT_CMDS) await (await import("./commands.harness.mjs")).default({ handle, CMDS, ALIAS, PREFIX, als, wrapSock, OWNER, cfg, logger });' >> "$T/index.js"
  cd "$T" && AUDIT_CMDS=1 CMD_FROM="${2:-0}" CMD_TO="${3:-1000}" LOG_LEVEL=silent timeout 280 node index.js 2>&1 | tail -2; echo "hasil: $CMD_OUT"
fi
