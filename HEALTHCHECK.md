# HEALTHCHECK — pemeriksaan Ollama, Node.js, RAM, CPU, disk, API, dan Baileys

Cara tercepat (hanya membaca, tidak mengubah apa pun):
```bash
cd /opt/wa-ai-bot && bash healthcheck.sh      # kode keluar 0 bila tidak ada [FAIL]
```
Hasil: `[OK]`, `[WARN]` (perlu perhatian), `[FAIL]` (harus diperbaiki). Perintah manualnya di bawah. Perintah ini tidak membuktikan WhatsApp berfungsi; itu hanya terbukti lewat uji kirim pesan (bagian 7).

## 1. Node.js
```bash
node -v                 # harus v22.x (minimal v20)
npm -v
```

## 2. Ollama
```bash
systemctl status ollama --no-pager        # active (running)
curl -s http://127.0.0.1:11434/api/tags   # daftar model terpasang (JSON)
ollama list                               # harus ada qwen3.5:4b, qwen3.5:0.8b, qwen2.5-coder:3b
ollama ps                                 # model yang sedang termuat: maksimal 1
ss -ltn | grep 11434                      # harus 127.0.0.1:11434 (BUKAN 0.0.0.0 / *)
journalctl -u ollama -n 50 --no-pager     # log terbaru
```
Tes inferensi langsung (menyebabkan model dimuat; tunggu beberapa detik–menit):
```bash
curl -s http://127.0.0.1:11434/api/chat -d '{"model":"qwen3.5:0.8b","stream":false,"think":false,"messages":[{"role":"user","content":"Halo, jawab satu kata."}],"options":{"num_predict":20}}'
```

## 3. RAM
```bash
free -h                                   # kolom "available" idealnya > 1,5 GiB saat ada model termuat
ps -o pid,rss,cmd -C node | head          # RSS bot (MB = rss/1024); PM2 me-restart di 1800M
ps -o pid,rss,cmd -C ollama               # RSS Ollama (naik saat model termuat)
dmesg -T 2>/dev/null | grep -i "out of memory" | tail   # jejak OOM-killer (perlu root)
```

## 4. CPU
```bash
nproc; uptime                             # load 1/5/15 menit; waspada bila terus > 2x jumlah core
top -b -n1 | head -15                     # saat model menjawab, CPU Ollama tinggi itu normal
```

## 5. Disk
```bash
df -h /                                   # sisa ruang (peringatan bila < 3 GB)
du -sh /usr/share/ollama/.ollama/models 2>/dev/null   # model Ollama (service Linux) — butuh root
du -sh /opt/wa-ai-bot/{node_modules,models,session,data,logs} 2>/dev/null
ls -la /opt/wa-ai-bot/data/ai-api-token /opt/wa-ai-bot/data/ai-memory.json   # izin harus -rw------- (600)
```

## 6. API internal AI (hanya 127.0.0.1, wajib token)
```bash
cd /opt/wa-ai-bot
TOKEN=$(cat data/ai-api-token)            # jangan tempel token ke chat/log publik
ss -ltn | grep 8787                       # harus 127.0.0.1:8787
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8787/health
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8787/models
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8787/stats
curl -s -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
     -d '{"message":"gmn cra install node?","user":"cek"}' http://127.0.0.1:8787/chat
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8787/health     # tanpa token → 401
```
`/chat` mengembalikan `answer`, `model`, `role`, `durationMs`, `status`. `/models` menampilkan ketersediaan tiap model (`deep` = dilewati). `/stats` memuat jumlah permintaan, fallback, `tooLarge`, antrean, ukuran memori.

## 7. Bot & WhatsApp (Baileys)
```bash
# proses & manajer (pilih yang Anda pakai) — harus SATU proses bot
pgrep -af 'node.* index.js'
systemctl status wa-ai-bot --no-pager     # systemd
pm2 status                                # PM2
docker compose ps                         # Docker

# status koneksi dari log
journalctl -u wa-ai-bot -n 200 --no-pager | grep -E "terhubung|Sesi keluar|KODE PAIRING"   # systemd
tail -n 200 logs/bot.log | grep -E "terhubung|Sesi keluar|KODE PAIRING"                      # run.sh
pm2 logs wa-ai-bot --lines 100 --nostream                                                    # PM2
docker compose logs --tail 200 | grep -E "terhubung|Sesi keluar|KODE PAIRING"                # Docker

ls -la session/creds.json                 # ada = sudah pairing
```
Tanda sehat: baris `Bot WhatsApp terhubung.` terbaru, tidak ada `Sesi keluar`.
**Bukti sebenarnya (manual):** dari HP lain kirim ke nomor bot:
1. `.ping` → balasan `🏓 Pong!` (tepat satu balasan).
2. `.status` → ringkasan bot.
3. `gw mau bkin bot wa` → satu jawaban natural (tanpa pesan koreksi terpisah).
4. `knp error trus` → jawaban bertema debugging.
5. `.reset` → "Ingatan percakapan sudah dihapus ✅".
Cek di log/`/stats` bahwa model yang dipakai sesuai (chat umum → `qwen3.5:4b`, kode → `qwen2.5-coder:3b`).

## Ambang cepat
| Hal | Sehat | Waspada | Gagal |
|---|---|---|---|
| RAM tersedia | > 1,5 GiB | < 1,5 GiB | OOM di `dmesg` |
| Model termuat | 0–1 | 2 | — |
| Disk bebas | > 3 GB | 1–3 GB | < 1 GB |
| Proses bot | 1 | — | 0 atau > 1 |
| Port 11434 / 8787 | `127.0.0.1` | — | `0.0.0.0` / `*` |
