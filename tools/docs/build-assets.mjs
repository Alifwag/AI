// Membangun semua aset dokumentasi:  node tools/docs/build-assets.mjs [branding|diagrams|screens|tutorials]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import * as D from "./diagrams.mjs";
import * as S from "./screens.mjs";
import { badge, C } from "./lib.mjs";
import { routeIntent } from "../../ai/router.js";

const root = path.resolve(import.meta.dirname, "../../docs/assets");
const wr = (rel, data) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const png = async (svgText, rel, { width, density = 144 } = {}) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); await sharp(Buffer.from(svgText), { density }).resize(width ? { width } : undefined).png({ compressionLevel: 9 }).toFile(f); };
const MODEL = { light: "qwen3.5:0.8b", main: "qwen3.5:4b", coder: "qwen2.5-coder:3b" };
const route = (msg, ctx) => { const r = routeIntent(msg, ctx); return { ...r, model: MODEL[r.role] }; };
const only = process.argv[2];

const jobs = {
  async branding() { const l = D.logo(); wr("branding/nova-logo.svg", l); await png(l, "branding/nova-logo.png", { width: 840 }); const b = D.banner(); wr("branding/nova-banner.svg", b); await png(b, "branding/nova-banner.png", { width: 1600 }); },
  async badges() { for (const [f, l, v, c] of [["node", "Node.js", "≥ 22", "#3c873a"], ["baileys", "WhatsApp", "Baileys", "#128c7e"], ["ollama", "AI lokal", "Ollama", "#3b82f6"], ["debian", "OS", "Debian 13", "#a80030"], ["models", "model", "0.8B · 4B · coder 3B", "#8b5cf6"], ["router", "router", "otomatis", "#0ea5b7"], ["single", "inferensi", "1 model aktif", "#16a34a"]]) wr(`badges/${f}.svg`, badge(l, v, c)); },
  async diagrams() {
    // perpindahan model dihitung dari router.js SUNGGUHAN (bukan karangan)
    const seq = [["Hai", {}], ["Jelaskan apa itu JavaScript", { hasHistory: true }], ["Buatkan script Node.js untuk membaca API", { hasHistory: true }], ["Oke, sekarang jelaskan script tadi", { hasHistory: true, lastRole: "coder" }], ["Makasih ya", { hasHistory: true, lastRole: "coder" }]];
    const wrap = (s, n) => { const w = s.split(" "), out = []; let cur = ""; for (const x of w) { if ((cur + " " + x).trim().length > n) { out.push(cur); cur = x; } else cur = (cur + " " + x).trim(); } out.push(cur); return out.slice(0, 3); };
    let prev = null; const steps = seq.map(([msg, ctx]) => { const r = route(msg, ctx); const s = { msg, role: r.role, model: r.model, msgLines: wrap('"' + msg + '"', 22), whyLines: wrap(`${r.intent}: ${r.reason}`, 26), switched: prev && prev !== r.model ? { from: prev, to: r.model } : null }; prev = r.model; return s; });
    if (steps.map((s) => s.model).join() !== [MODEL.light, MODEL.main, MODEL.coder, MODEL.coder, MODEL.light].join()) throw new Error("router.js tidak lagi menghasilkan urutan contoh: " + steps.map((s) => s.model));
    for (const [n, svgText] of Object.entries({ architecture: D.architecture(), "smart-router": D.smartRouter(), "model-switching": D.modelSwitching(steps), "queue-system": D.queueSystem(), "fallback-system": D.fallbackSystem() })) { wr(`diagrams/${n}.svg`, svgText); await png(svgText, `diagrams/${n}.png`, { width: 1600 }); }
  },
  async screens() {
    const rt = [route("Hai Nova", {}), route("Buatkan script Node.js untuk membaca API", { hasHistory: true }), route("Oke, jelaskan script tadi", { hasHistory: true, lastRole: "coder" })];
    await png(S.chatDemo(rt), "screenshots/whatsapp-chat-demo.png", { width: 900 });
    // dashboard: data NYATA dari brain.dashboard() dengan Ollama simulasi
    const { startFake } = await import("../../ai/test/fake-ollama.js");
    const { createBrain } = await import("../../ai/index.js");
    const fake = await startFake({ delayMs: 25 }); const dir = fs.mkdtempSync(path.join(os.tmpdir(), "docs-"));
    const brain = createBrain({ cfg: { ai: { baseUrl: fake.url, api: { enabled: false }, idleUnloadSec: 0 } }, defaultSystem: "SYS", dataDir: dir });
    brain.setStatusProvider(() => ({ whatsapp: { state: "open", reconnects: 0 } }));
    brain._internals.mm.monitor = { availableMB: () => 6000 }; // simulasi VPS 8 GB agar pemilihan model di contoh tidak dipengaruhi RAM mesin pembuat dokumentasi
    for (const [u, m] of [["a", "Hai"], ["b", "Jelaskan apa itu JavaScript"], ["c", "Buatkan script Node.js untuk membaca API"], ["c", "Oke, sekarang jelaskan script tadi"], ["a", "Makasih ya"], ["d", "bandingkan Python vs Java untuk pemula"], ["e", "knp error trus"], ["a", "halo lagi"]]) await brain.ask(u, m);
    await new Promise((r) => setTimeout(r, 300)); const data = brain.dashboard(); brain.close(); fake.close();
    await png(S.dashboard(data, {}), "screenshots/dashboard-desktop.png", { width: 1280 });
    await png(S.dashboard(data, { mobile: true }), "screenshots/dashboard-mobile.png", { width: 780 });
    fs.writeFileSync(path.join(root, "screenshots/dashboard-preview-data.json"), JSON.stringify({ catatan: "Data nyata dari brain.dashboard() dengan Ollama simulasi (fake-ollama.js); dipakai untuk merender pratinjau.", data }, null, 2));
  },
  async tutorials() {
    const T = S.tutorialStep, N = 8;
    const steps = [
      ["step-01-server", "Persiapan server & Node.js", ["Debian 13 / Ubuntu. Siapkan paket dasar dan Node.js 22 (versi 22 atau lebih baru)."], ["sudo apt-get update && sudo apt-get install -y curl git ca-certificates ffmpeg python3 build-essential zstd", "curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -", "sudo apt-get install -y nodejs", "node -v", ">v22.x.x"], "Contoh hasil: node -v menampilkan v22 atau lebih baru."],
      ["step-02-ollama", "Pasang Ollama (lokal saja)", ["Skrip memasang Ollama sebagai service terpisah, hanya di 127.0.0.1,", "dengan satu model termuat. Jalankan --check dulu."], ["bash install-ollama.sh --check", "sudo bash install-ollama.sh", "ss -ltn | grep 11434", ">LISTEN ... 127.0.0.1:11434"], "Port 11434 harus 127.0.0.1, bukan 0.0.0.0."],
      ["step-03-models", "Unduh tiga model", ["Skrip hanya mengunduh model yang belum ada. Qwen3 8B sengaja dilewati", "(RAM 8 GB, disk 20 GB)."], ["ollama pull qwen3.5:4b", "ollama pull qwen3.5:0.8b", "ollama pull qwen2.5-coder:3b", "ollama list", ">qwen3.5:4b   qwen3.5:0.8b   qwen2.5-coder:3b"], "Total unduhan sekitar 6–7 GB. Cek ruang disk dulu: df -h /"],
      ["step-04-config", "Konfigurasi Nova AI", ["Salin contoh konfigurasi lalu isi nomor bot dan owner.", "Biarkan \"model\": \"off\" — Ollama adalah mesin lokal."], ["cp config.example.json config.json", "chmod 600 config.json", "# edit: botNumber, ownerNumber", "npm install --no-audit --no-fund", "npm test"], "config.json berisi rahasia: jangan di-commit ke Git."],
      ["step-05-whatsapp", "Pairing WhatsApp", ["Jalankan sekali di foreground. Masukkan kode pairing di HP bot:", "Perangkat tertaut → Tautkan dengan nomor telepon."], ["node index.js", " ... KODE PAIRING: XXXX-XXXX", ">Bot WhatsApp terhubung.", "# lalu hentikan dengan Ctrl+C"], "Sesi tersimpan di folder session/ — jangan dihapus."],
      ["step-06-run", "Jalankan sebagai service", ["Satu pengelola proses saja: systemd (disarankan), PM2, atau Docker.", "Jangan digabung."], ["sudo cp wa-ai-bot.service /etc/systemd/system/", "sudo systemctl daemon-reload", "sudo systemctl enable --now wa-ai-bot", "journalctl -u wa-ai-bot -f"], "Sesuaikan User= dan WorkingDirectory= di wa-ai-bot.service."],
      ["step-07-status", "Periksa status AI", ["Skrip healthcheck memeriksa Node, Ollama, RAM, disk, API, dan Baileys.", "Atau kirim .aistatus dari nomor owner."], ["bash healthcheck.sh", "TOKEN=$(cat data/ai-api-token)", "curl -H \"Authorization: Bearer $TOKEN\" http://127.0.0.1:8788/health", ">{\"ok\":true,\"ollama\":\"up\", ...}"], "Dashboard: http://127.0.0.1:8788/dashboard (lewat SSH tunnel)."],
      ["step-08-router", "Gunakan Smart Model Router", ["Cukup kirim pesan biasa. Router memilih model sendiri;", "lihat pilihannya di log atau .aistatus."], ["\"Hai\"                  → qwen3.5:0.8b", "\"Jelaskan apa itu API\"  → qwen3.5:4b", "\"Buatkan script Node.js\" → qwen2.5-coder:3b", "# LOG_LEVEL=debug node index.js  untuk detail"], "Tidak perlu mengetik perintah untuk mengganti model."],
    ];
    for (const [file, title, cap, lines, note] of steps) await png(T(Number(file.slice(5, 7)), N, title, cap, lines, { note }), `tutorials/${file}.png`, { width: 1200 });
  },
};
for (const [k, fn] of Object.entries(jobs)) if (!only || only === k) await fn();
console.log("aset dibuat di", root);
