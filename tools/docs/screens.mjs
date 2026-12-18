import { C, svg, T, TL, R, pill, pillW, arrow, path, box, logoMark, grid, esc, MONO } from "./lib.mjs";

// ---------- ilustrasi percakapan WhatsApp ----------
export function chatDemo(rt) {
  // rt = hasil routeIntent sungguhan untuk dua pesan contoh
  const W = 900, H = 1180; let b = `<rect width="${W}" height="${H}" fill="#0a1628"/>${grid(W, H, 30, 0.025)}`;
  b += R(0, 0, W, 96, { fill: "#0f2036", stroke: null, r: 0 }) + logoMark(28, 20, 56) + T(104, 52, "Nova AI", { size: 26, weight: 700 }) + T(104, 78, "asisten AI  ·  ilustrasi alur", { size: 14, fill: C.mut });
  const user = (y, lines) => { const w = 60 + Math.max(...lines.map((l) => l.length)) * 11.5, x = W - 40 - w; return R(x, y, w, 30 + lines.length * 26, { fill: "#0d4a3f", stroke: null, r: 18 }) + TL(x + 20, y + 34, lines, { size: 19, lh: 26 }); };
  const bot = (y, lines, { mono = false, w: ww } = {}) => { const w = ww || 60 + Math.max(...lines.map((l) => l.length)) * (mono ? 10.6 : 11.2); return R(40, y, w, 30 + lines.length * (mono ? 25 : 26), { fill: "#17263d", stroke: null, r: 18 }) + TL(60, y + 34, lines, { size: mono ? 17 : 19, lh: mono ? 25 : 26, mono, fill: mono ? "#cfe8ff" : C.txt }); };
  const badge = (y, text, c, sub) => R(40, y, 820, 52, { fill: "#0c1b30", stroke: c, r: 14, dash: "5 4" }) + `<circle cx="66" cy="${y + 26}" r="7" fill="${c}"/>` + T(86, y + 23, text, { size: 15.5, weight: 700, fill: c }) + T(86, y + 42, sub, { size: 12.5, fill: C.mut });
  b += user(130, ["Hai Nova"]);
  b += badge(200, `Router → ${rt[0].model}`, C.ok, `intent: ${rt[0].intent} (${rt[0].reason}) · model ringan dimuat`);
  b += bot(272, ["Halo! Aku Nova. Ada yang bisa", "kubantu hari ini?"]);
  b += T(W / 2, 392, "· · ·  beberapa saat kemudian  · · ·", { size: 13, fill: C.mut, anchor: "middle" });
  b += user(420, ["Buatkan script Node.js", "untuk membaca API"]);
  b += badge(528, `Router → ${rt[1].model}  (beralih otomatis)`, C.vi, `intent: ${rt[1].intent} (${rt[1].reason}) · unload 0.8B → load coder, lewat antrean`);
  b += bot(600, ["Ini contoh script-nya:", "", "const r = await fetch(URL);", "if (!r.ok) throw new Error(r.status);", "const data = await r.json();", "console.log(data);", "", "Simpan sebagai api.js lalu: node api.js"], { mono: false, w: 640 });
  b += bot(860, ["Mau kutambahkan penanganan", "error & timeout?"]);
  b += user(960, ["Oke, jelaskan script tadi"]);
  b += badge(1030, `Router → ${rt[2].model}  (model sama, tanpa pergantian)`, C.vi, `intent: ${rt[2].intent} (${rt[2].reason}) · riwayat percakapan ikut dikirim`);
  b += T(W / 2, 1120, "ILUSTRASI alur Nova AI — bukan tangkapan layar WhatsApp. Pilihan model dihitung oleh router.js yang sebenarnya.", { size: 12.5, fill: C.warn, anchor: "middle" });
  b += T(W / 2, 1144, "Teks jawaban pada gambar adalah contoh; jawaban nyata dihasilkan model Ollama.", { size: 12, fill: C.mut, anchor: "middle" });
  return svg(W, H, b, { title: "Ilustrasi percakapan WhatsApp dengan Nova AI", desc: "Pengguna menyapa lalu meminta script Node.js; Nova beralih dari model ringan ke model coder secara otomatis." });
}

// ---------- pratinjau dashboard (dirender dari data nyata brain.dashboard()) ----------
const fmtMs = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + " dtk" : Math.round(n) + " ms");
const gb = (mb) => (mb >= 1024 ? (mb / 1024).toFixed(1) + " GB" : mb + " MB");
function spark(x, y, w, h, arr, color = C.cy) { if (!arr || arr.length < 2) return ""; const pts = arr.map((v, i) => `${(x + (i * w) / (arr.length - 1)).toFixed(1)},${(y + h - (Math.min(v, 100) / 100) * h).toFixed(1)}`).join(" "); return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2"/>`; }
const bar = (x, y, w, pct, color = "url(#gA)") => R(x, y, w, 8, { fill: "#0d1730", stroke: null, r: 4 }) + `<rect x="${x}" y="${y}" width="${Math.max(4, (w * Math.min(100, pct)) / 100)}" height="8" rx="4" fill="${color}"/>`;

export function dashboard(d, { mobile = false } = {}) {
  const W = mobile ? 390 : 1280, pad = mobile ? 14 : 24, gap = 12, cols = mobile ? 1 : 3, cw = (W - pad * 2 - gap * (cols - 1)) / cols;
  let y = 60 + 34; let body = ""; const label = mobile ? 11 : 12;
  const card = (c, r, title, h, span = 1) => { const x = pad + c * (cw + gap), w = cw * span + gap * (span - 1); body += R(x, r, w, h, { fill: C.panel, r: 14 }) + T(x + 14, r + 24, title.toUpperCase(), { size: label, weight: 700, fill: C.mut, spacing: 1.1 }); return { x: x + 14, y: r + 24, w: w - 28 }; };
  const row = (x, yy, w, k, v, size = 13) => T(x, yy, k, { size, fill: C.mut }) + T(x + w, yy, v, { size, anchor: "end" });
  const slots = []; const place = (title, h, span = 1) => slots.push({ title, h, span });
  // tata letak: hitung posisi kolom sederhana (baris per baris)
  const plan = mobile
    ? [["model", 150], ["queue", 120], ["ram", 150], ["cpu", 130], ["perf", 130], ["stats", 270], ["models", 160], ["switch", 220], ["recent", 250]]
    : [["model", 160, 1], ["queue", 160, 1], ["ram", 160, 1], ["cpu", 150, 1], ["perf", 150, 1], ["stats", 150, 1], ["models", 150, 3], ["switch", 230, 3], ["recent", 250, 3]];
  const L = {}; let col = 0, rowTop = y, rowH = 0;
  for (const [k, h, span = 1] of plan) { if (col + span > cols) { rowTop += rowH + gap; col = 0; rowH = 0; } L[k] = { c: col, r: rowTop, h, span }; col += span; rowH = Math.max(rowH, h); if (col >= cols) { rowTop += rowH + gap; col = 0; rowH = 0; } }
  const H = Math.max(...Object.values(L).map((l) => l.r + l.h)) + 70;
  // header
  body += R(0, 0, W, 60, { fill: "#0b1220", stroke: C.line, r: 0 }) + logoMark(pad, 14, 32) + T(pad + 42, 32, "Nova AI", { size: 17, weight: 700 }) + T(pad + 42, 49, `v${d.version} · aktif ${Math.max(1, Math.round(d.uptimeSec / 60))} mnt`, { size: 11, fill: C.mut });
  const wa = d.whatsapp.state === "open";
  const pw1 = pillW("WhatsApp: " + (wa ? "terhubung" : d.whatsapp.state), 11), pw2 = pillW("Ollama: " + (d.ollama.up ? "aktif" : "mati"), 11);
  body += pill(W - pad - pw2, 18, "Ollama: " + (d.ollama.up ? "aktif" : "mati"), { color: d.ollama.up ? C.ok : C.bad, size: 11, fill: "#0d1730", stroke: C.line });
  if (!mobile) body += pill(W - pad - pw2 - pw1 - 8, 18, "WhatsApp: " + (wa ? "terhubung" : d.whatsapp.state), { color: wa ? C.ok : C.warn, size: 11, fill: "#0d1730", stroke: C.line });
  // banner label di bawah header
  body += R(0, 60, W, 28, { fill: "#2a2410", stroke: null, r: 0 }) + T(W / 2, 79, mobile ? "PRATINJAU · data nyata modul AI + Ollama simulasi" : "PRATINJAU — dirender dari data nyata modul AI (Ollama simulasi); bukan tangkapan layar browser", { size: mobile ? 10.5 : 12, fill: C.warn, anchor: "middle", weight: 600 });
  const sys = d.system, k = d.counters;
  let c = card(L.model.c, L.model.r, "Model aktif", L.model.h, L.model.span);
  body += T(c.x, c.y + 34, d.active || "— (tidak ada di RAM)", { size: mobile ? 20 : 22, weight: 700 }) + T(c.x, c.y + 56, d.inference.state === "running" ? `inferensi berjalan (${d.inference.role})` : "tidak ada inferensi · 1 model per waktu", { size: 12.5, fill: C.mut }) + row(c.x, c.y + 84, c.w, "Terakhir", d.lastUse ? d.lastUse.model : "-", 12.5) + T(c.x, c.y + 106, d.lastUse ? `${d.lastUse.intent}: ${d.lastUse.reason}`.slice(0, mobile ? 44 : 50) : "", { size: 11.5, fill: C.mut });
  c = card(L.queue.c, L.queue.r, "Antrean AI", L.queue.h, L.queue.span);
  body += T(c.x, c.y + 38, `${d.queue.waiting} menunggu`, { size: 24, weight: 700 }) + T(c.x, c.y + 60, `${d.queue.running ? "1 berjalan" : "idle"} · batas ${d.queue.max}`, { size: 12.5, fill: C.mut }) + row(c.x, c.y + 88, c.w, "Dipindah/dihemat", String(k.switchesAvoided), 12.5);
  c = card(L.ram.c, L.ram.r, "RAM", L.ram.h, L.ram.span);
  if (sys) body += T(c.x, c.y + 38, `${sys.ramUsedPct}%`, { size: 26, weight: 700 }) + T(c.x, c.y + 58, `${gb(sys.ramAvailMB)} tersedia / ${gb(sys.ramTotalMB)} · bot ${sys.rssMB} MB`, { size: 12, fill: C.mut }) + bar(c.x, c.y + 70, c.w, sys.ramUsedPct) + spark(c.x, c.y + 88, c.w, 36, sys.series.ram);
  c = card(L.cpu.c, L.cpu.r, "CPU", L.cpu.h, L.cpu.span);
  if (sys) body += T(c.x, c.y + 38, `${sys.cpuPct}%`, { size: 26, weight: 700 }) + T(c.x, c.y + 58, `load ${sys.load1} · ${sys.cores} core`, { size: 12, fill: C.mut }) + bar(c.x, c.y + 70, c.w, sys.cpuPct) + spark(c.x, c.y + 86, c.w, 30, sys.series.cpu);
  c = card(L.perf.c, L.perf.r, "Waktu respons", L.perf.h, L.perf.span);
  body += T(c.x, c.y + 38, fmtMs(d.perf.avgMs), { size: 24, weight: 700 }) + T(c.x, c.y + 58, `rata-rata · ${d.perf.n} permintaan`, { size: 12, fill: C.mut }) + row(c.x, c.y + 86, c.w, "p95", fmtMs(d.perf.p95Ms), 12.5) + row(c.x, c.y + 108, c.w, "terakhir", fmtMs(d.perf.lastMs), 12.5);
  c = card(L.stats.c, L.stats.r, "Statistik permintaan", L.stats.h, L.stats.span);
  const st = [["Total", k.requests], ["Berhasil", k.ok], ["Gagal", k.failed], ["Cadangan", k.fallthrough], ["Duplikat dicegah", k.deduped], ["Pergantian model", k.switches]];
  if (mobile) st.forEach(([a, v], i) => (body += row(c.x, c.y + 34 + i * 24, c.w, a, String(v), 12.5))); else st.forEach(([a, v], i) => (body += row(c.x + (i % 2) * (c.w / 2 + 6), c.y + 36 + Math.floor(i / 2) * 28, c.w / 2 - 14, a, String(v), 12.5)));
  c = card(L.models.c, L.models.r, "Model", L.models.h, L.models.span);
  d.models.forEach((m, i) => { const yy = c.y + 34 + i * 32; body += T(c.x, yy, m.name, { size: 14, weight: 650 }) + pill(c.x + (mobile ? 170 : 200), yy - 15, m.role, { color: m.role === "coder" ? "#c4b5fd" : C.cy, size: 10.5, h: 20, fill: m.role === "coder" ? "#241b48" : "#16264a" }) + (m.active ? pill(c.x + (mobile ? 235 : 270), yy - 15, "aktif", { color: C.ok, size: 10.5, h: 20, fill: "#0f2b25" }) : "") + T(c.x + c.w, yy, m.installed ? (m.sizeMB ? gb(m.sizeMB) : "terpasang") : "belum terpasang", { size: 12.5, fill: C.mut, anchor: "end" }); });
  c = card(L.switch.c, L.switch.r, "Riwayat perpindahan model", L.switch.h, L.switch.span);
  const sw = d.switches.slice(0, mobile ? 4 : 6);
  body += T(c.x, c.y + 30, "Dari", { size: 11.5, fill: C.mut }) + T(c.x + (mobile ? 100 : 210), c.y + 30, "Ke", { size: 11.5, fill: C.mut }) + T(c.x + c.w, c.y + 30, "Bongkar", { size: 11.5, fill: C.mut, anchor: "end" });
  sw.forEach((s, i) => { const yy = c.y + 54 + i * 26; body += T(c.x, yy, (s.from || "-").slice(0, mobile ? 14 : 24), { size: 12.5 }) + T(c.x + (mobile ? 100 : 210), yy, s.to.slice(0, mobile ? 14 : 24), { size: 12.5 }) + T(c.x + c.w, yy, fmtMs(s.unloadMs), { size: 12.5, anchor: "end" }) + (mobile ? "" : T(c.x + 440, yy, (s.reason || "").slice(0, 60), { size: 11.5, fill: C.mut })); });
  c = card(L.recent.c, L.recent.r, "Permintaan terakhir", L.recent.h, L.recent.span);
  d.recent.slice(0, mobile ? 6 : 8).forEach((r, i) => { const yy = c.y + 34 + i * 26; body += T(c.x, yy, r.model.slice(0, mobile ? 14 : 22), { size: 12.5 }) + T(c.x + (mobile ? 118 : 220), yy, (r.intent || r.role || "").slice(0, mobile ? 10 : 14), { size: 12.5, fill: C.mut }) + T(c.x + c.w, yy, r.ok ? fmtMs(r.ms) : r.code || "gagal", { size: 12.5, anchor: "end", fill: r.ok ? C.txt : C.bad }); });
  return svg(W, H, `<rect width="${W}" height="${H}" fill="${C.bg}"/>` + body, { bg: C.bg, title: `Pratinjau dashboard Nova AI (${mobile ? "mobile" : "desktop"})`, desc: "Pratinjau dashboard dirender dari data nyata modul AI dengan Ollama simulasi; bukan tangkapan layar browser." });
}

// ---------- gambar tutorial ----------
export function tutorialStep(n, total, title, caption, lines, { note } = {}) {
  const W = 1200, H = 630; let b = `<rect width="${W}" height="${H}" fill="url(#gBg)"/>${grid(W, H, 40, 0.03)}`;
  b += `<circle cx="96" cy="108" r="44" fill="url(#gB)"/>` + T(96, 124, String(n), { size: 46, weight: 800, fill: C.bg, anchor: "middle" }) + T(160, 96, `LANGKAH ${n} DARI ${total}`, { size: 14, weight: 800, fill: C.cy, spacing: 1.6 }) + T(160, 134, title, { size: 38, weight: 750 });
  b += TL(60, 214, caption, { size: 21, fill: C.mut, lh: 32 });
  const ty = 330, th = 36 + lines.length * 34 + 24;
  b += R(60, ty, 1080, th, { fill: "#060d1a", stroke: C.line, r: 16 }) + `<circle cx="88" cy="${ty + 24}" r="6" fill="#f87171"/><circle cx="108" cy="${ty + 24}" r="6" fill="#fbbf24"/><circle cx="128" cy="${ty + 24}" r="6" fill="#34d399"/>`;
  lines.forEach((l, i) => { const y = ty + 66 + i * 34, isC = !l.startsWith("#") && !l.startsWith(" ") && !l.startsWith(">"); b += T(88, y, l.startsWith(">") ? l.slice(1) : l, { size: 19, mono: true, fill: l.startsWith("#") ? C.mut : l.startsWith(">") ? C.ok : l.startsWith(" ") ? C.mut : C.txt }) ; if (isC) b += T(66, y, "$", { size: 19, mono: true, fill: C.cy }); });
  if (note) b += R(60, H - 92, 1080, 52, { fill: "#2a2410", stroke: C.warn, r: 12, dash: "5 4" }) + T(84, H - 59, note, { size: 15.5, fill: C.warn });
  b += logoMark(W - 96, 40, 44) + T(W - 40, H - 14, "Nova AI · docs/tutorial", { size: 12, fill: C.mut, anchor: "end" });
  return svg(W, H, b, { bg: null, title: `Langkah ${n}: ${title}`, desc: caption.join(" ") });
}
