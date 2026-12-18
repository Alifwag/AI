import { C, svg, T, TL, R, pill, pillW, arrow, path, box, logoMark, grid, esc, MONO } from "./lib.mjs";

export function logo() {
  const body = `${logoMark(10, 10, 108)}${T(132, 76, "Nova", { size: 54, weight: 750 })}${T(132 + 160, 76, "AI", { size: 54, weight: 750, fill: C.cy })}${T(134, 102, "Modern WhatsApp AI Assistant", { size: 15, fill: C.mut, spacing: 0.5 })}`;
  return svg(420, 128, body, { bg: null, title: "Logo Nova AI", desc: "Lingkaran gradien cyan-violet dengan huruf N dan bintang kecil, teks Nova AI." });
}
export function banner() {
  const W = 1600, H = 420;
  let b = `<rect width="${W}" height="${H}" fill="url(#gBg)"/>${grid(W, H, 40, 0.035)}<circle cx="1350" cy="60" r="260" fill="${C.vi}" opacity="0.13"/><circle cx="1500" cy="380" r="220" fill="${C.cy}" opacity="0.10"/>`;
  b += logoMark(96, 96, 120) + T(240, 168, "Nova", { size: 96, weight: 800 }) + T(240 + 296, 168, "AI", { size: 96, weight: 800, fill: C.cy });
  b += T(100, 252, "Asisten AI WhatsApp yang memilih otaknya sendiri.", { size: 34, weight: 600 });
  b += T(100, 296, "Smart Model Router  ·  Satu model aktif  ·  Berjalan lokal dengan Ollama", { size: 22, fill: C.mut });
  let x = 100; for (const [t, c] of [["qwen3.5:0.8b", C.ok], ["qwen3.5:4b", C.cy], ["qwen2.5-coder:3b", C.vi]]) { b += pill(x, 330, t, { color: c, size: 17, h: 34, fill: "#0d1730", stroke: c }); x += pillW(t, 17) + 16; }
  // kartu model kecil di kanan
  const cards = [["ringan", "0.8B", C.ok, 1130, 90], ["umum", "4B", C.cy, 1130, 190], ["kode", "coder 3B", C.vi, 1130, 290]];
  for (const [t, m, c, cx, cy] of cards) b += R(cx, cy, 380, 76, { fill: "#0d1730cc", stroke: c, r: 16 }) + `<circle cx="${cx + 38}" cy="${cy + 38}" r="9" fill="${c}"/>` + T(cx + 64, cy + 34, m, { size: 24, weight: 700 }) + T(cx + 64, cy + 58, t, { size: 15, fill: C.mut });
  b += path("M1100 128 C1060 128 1060 228 1100 228", { color: C.mut, mk: "", dash: "4 5", w: 1.6 }) + path("M1100 328 C1060 328 1060 228 1100 228", { color: C.mut, mk: "", dash: "4 5", w: 1.6 }) + T(1030, 232, "pilih 1", { size: 15, fill: C.mut, anchor: "end" });
  return svg(W, H, b, { bg: null, title: "Banner Nova AI", desc: "Banner Nova AI dengan tiga model: 0.8B ringan, 4B umum, coder 3B kode." });
}

export function architecture() {
  const W = 1280, H = 860; let b = `${grid(W, H, 40, 0.03)}`;
  b += T(40, 54, "Arsitektur Nova AI", { size: 28, weight: 750 }) + T(40, 80, "Alur satu pesan WhatsApp dari masuk sampai jawaban — sesuai kode di repositori ini", { size: 14, fill: C.mut });
  const col = (x, w, y, h, t, ac) => R(x, y, w, h, { fill: C.bg2, stroke: C.line, r: 18 }) + T(x + 18, y + 26, t, { size: 12, fill: ac, weight: 700, spacing: 1.2 });
  b += col(30, 380, 110, 490, "WHATSAPP", C.ok) + col(430, 440, 110, 490, "OTAK AI  ·  ai/", C.cy) + col(890, 360, 110, 490, "MESIN LOKAL  ·  Ollama", C.vi);
  // kolom WhatsApp
  b += box(50, 150, 340, 70, "Pengguna WhatsApp", "pesan pribadi / grup", { accent: C.ok });
  b += box(50, 248, 340, 80, "Baileys  ·  index.js", "satu koneksi, pairing, session/", { accent: C.ok });
  b += box(50, 356, 340, 86, "Penjaga pesan  ·  msgguard.js", "", { accent: C.ok, lines: ["dedup ID pesan (TTL 10 mnt)", "antrean per pengguna (tidak ada pesan hilang)"] });
  b += box(50, 470, 340, 96, "handle()  ·  index.js", "", { accent: C.ok, lines: ["perintah/alias · owner · cooldown · kuota", "welcome · flood · reaksi status"] });
  b += arrow(220, 220, 220, 248, { color: C.ok }) + arrow(220, 328, 220, 356, { color: C.ok }) + arrow(220, 442, 220, 470, { color: C.ok });
  // kolom AI
  b += box(450, 150, 400, 66, "askAI0 → createBrain().ask()", "hook tunggal di index.js", { accent: C.cy });
  b += box(450, 238, 400, 70, "Conversation Engine", "", { accent: C.cy, lines: ["koreksi typo (kamus) · memori JSON per chat", "riwayat dipakai bersama semua model"] });
  b += box(450, 330, 400, 66, "Smart Model Router  ·  router.js", "maksud pesan → light / main / coder", { accent: C.cy });
  b += box(450, 418, 400, 70, "Antrean Model  ·  queue.js", "", { accent: C.cy, lines: ["1 inferensi · prioritas · afinitas model", "pembatalan · batas waktu tunggu"] });
  b += box(450, 506, 400, 60, "Model Manager  ·  models.js", "bongkar+verifikasi · backoff · sadar RAM", { accent: C.cy });
  b += arrow(650, 216, 650, 238) + arrow(650, 308, 650, 330) + arrow(650, 396, 650, 418) + arrow(650, 488, 650, 506);
  b += path("M390 518 L430 518 L430 183 L450 183", { color: C.ok, mk: "ar" });
  // kolom Ollama
  b += box(910, 150, 320, 70, "Ollama  127.0.0.1:11434", "/api/chat · /api/ps · /api/generate", { accent: C.vi });
  for (const [i, [n, d, c]] of [["qwen3.5:0.8b", "ringan · sapaan, koreksi", C.ok], ["qwen3.5:4b", "umum · penalaran", C.cy], ["qwen2.5-coder:3b", "kode · debugging", C.vi]].entries()) b += box(910, 250 + i * 80, 320, 66, n, d, { accent: c, fill: C.panel2 });
  b += T(1070, 506, "hanya SATU model termuat", { size: 13, fill: C.warn, anchor: "middle", weight: 650 }) + T(1070, 526, "(OLLAMA_MAX_LOADED_MODELS=1)", { size: 12, fill: C.mut, anchor: "middle" });
  b += path("M850 536 L880 536 L880 185 L910 185", { color: C.vi, mk: "arV" });
  // jawaban kembali
  b += path("M650 566 L650 610 L220 610 L220 568", { color: C.ok, mk: "ar", dash: "6 5" }) + T(440, 604, "jawaban → dikirim lewat koneksi Baileys yang sama (satu kali)", { size: 12.5, fill: C.ok, anchor: "middle" });
  // bawah: komponen pendukung
  const sup = [["Cloud fallback", "bila useCloud=true + kunci diisi", C.warn], ["Memori", "data/ai-memory.json (600)", C.cy], ["Logger", "logger.js · lokasi file:baris", C.mut], ["Monitor RAM/CPU", "monitor.js · idle-unload", C.cy], ["Dashboard + API", "127.0.0.1:8788 · token", C.vi], ["Updater", "updater.js · backup+rollback", C.ok]];
  sup.forEach(([t, d, c], i) => { b += box(30 + (i % 3) * 412, 650 + Math.floor(i / 3) * 90, 392, 74, t, d, { accent: c }); });
  b += T(W / 2, H - 14, "Port: 8787 = VPS Control Center (tidak disentuh) · 8788 = API/dashboard Nova AI · 11434 = Ollama", { size: 12, fill: C.mut, anchor: "middle" });
  return svg(W, H, b, { title: "Arsitektur Nova AI", desc: "Pesan WhatsApp melewati Baileys, penjaga pesan, handle(), conversation engine, smart router, antrean model, model manager lalu Ollama; jawaban kembali lewat koneksi yang sama." });
}

export function smartRouter() {
  const W = 1280, H = 760; let b = grid(W, H, 40, 0.03);
  b += T(40, 54, "Smart Model Router", { size: 28, weight: 750 }) + T(40, 80, "Memilih SATU model dari isi pesan, riwayat, dan kondisi RAM — tanpa perintah dari pengguna", { size: 14, fill: C.mut });
  const stage = (x, t, n, ac) => `<circle cx="${x + 22}" cy="140" r="16" fill="${ac}"/>${T(x + 22, 146, n, { size: 15, weight: 800, fill: C.bg, anchor: "middle" })}${T(x + 48, 146, t, { size: 15, weight: 650 })}`;
  b += R(30, 100, 1220, 80, { fill: C.bg2, r: 18 });
  [[50, "Pesan masuk", 1, C.ok], [250, "Koreksi typo (kamus)", 2, C.cy], [530, "Klasifikasi maksud", 3, C.cy], [790, "Pilih model + cek RAM", 4, C.vi], [1060, "1 inferensi", 5, C.ok]].forEach(([x, t, n, c]) => (b += stage(x, t, n, c)));
  b += [[205, 140, 245], [500, 140, 525], [755, 140, 785], [1030, 140, 1055]].map(([x1, y, x2]) => arrow(x1, y, x2, y, { w: 2 })).join("");
  // aturan
  const cols = [
    ["qwen3.5:0.8b", "RINGAN", C.ok, ["sapaan & basa-basi (hai, makasih, oke)", "pesan sangat pendek tanpa pertanyaan", "koreksi kalimat / ejaan"], ["\"Hai Nova\"", "\"makasih ya\""]],
    ["qwen3.5:4b", "UMUM & PENALARAN", C.cy, ["pengetahuan umum, penjelasan", "analisis, perbandingan, strategi", "beberapa pertanyaan sekaligus", "pertanyaan lanjutan (\"terus?\")"], ["\"Jelaskan apa itu JavaScript\"", "\"bandingkan Python vs Java\""]],
    ["qwen2.5-coder:3b", "KODE", C.vi, ["blok kode ``` / stack trace / error", "buat · perbaiki · jelaskan kode/script", "\"bikin bot/aplikasi/fungsi …\"", "lanjutan topik kode (konteks)"], ["\"Buatkan script Node.js …\"", "\"knp error trus\""]],
  ];
  cols.forEach(([m, t, c, rules, ex], i) => {
    const x = 30 + i * 412; b += R(x, 220, 392, 330, { fill: C.panel, r: 18 }) + `<rect x="${x}" y="220" width="392" height="6" rx="3" fill="${c}"/>` + T(x + 22, 262, t, { size: 13, weight: 800, fill: c, spacing: 1.4 }) + T(x + 22, 292, m, { size: 24, weight: 750 });
    b += rules.map((r, j) => `<circle cx="${x + 28}" cy="${326 + j * 30}" r="3.5" fill="${c}"/>` + T(x + 42, 331 + j * 30, r, { size: 14, fill: C.txt })).join("");
    b += ex.map((e, j) => pill(x + 22, 470 + j * 34, e, { color: C.txt, fill: "#0d1730", stroke: c, size: 13, h: 26 })).join("");
  });
  b += R(30, 575, 1220, 150, { fill: C.bg2, r: 18 }) + T(52, 606, "Pertimbangan tambahan", { size: 13, weight: 800, fill: C.warn, spacing: 1.4 });
  b += TL(52, 634, ["•  Konteks: topik kode sebelumnya + pesan pendek → tetap coder; pesan lanjutan tidak pernah ke 0.8B.", "•  RAM: bila RAM tersedia < ukuran model + cadangan, router turun ke model yang muat (LOW_MEMORY_DOWNGRADE).", "•  Gagal / tidak terpasang: rantai fallback, mis. main → coder → light; model yang gagal di-backoff.", "•  Penjadwal antrean mengelompokkan permintaan yang memakai model sama untuk menghemat pergantian."], { size: 14, fill: C.txt, lh: 23 });
  return svg(W, H, b, { title: "Smart Model Router", desc: "Alur: pesan masuk, koreksi typo, klasifikasi maksud, pilih model dan cek RAM, satu inferensi. Tiga jalur: ringan 0.8B, umum 4B, kode coder 3B." });
}

// ---------- perpindahan model ----------
export function modelSwitching(steps) {
  // steps: [{msg, role, model, why, switched:{from,to}|null}] dihitung dari router sungguhan oleh build-assets
  const W = 1280, H = 760, lanes = [["qwen3.5:0.8b", C.ok], ["qwen3.5:4b", C.cy], ["qwen2.5-coder:3b", C.vi]];
  let b = grid(W, H, 40, 0.03) + T(40, 54, "Perpindahan model otomatis", { size: 28, weight: 750 }) + T(40, 80, "Satu percakapan, beberapa model — pergantian dilakukan terkontrol di dalam antrean, tanpa perintah dari pengguna", { size: 14, fill: C.mut });
  const x0 = 250, cw = 200, y0 = 230, lh = 96;
  lanes.forEach(([n, c], i) => { b += R(30, y0 + i * lh, W - 60, lh - 12, { fill: C.bg2, r: 14 }) + `<rect x="30" y="${y0 + i * lh + 8}" width="4" height="${lh - 28}" rx="2" fill="${c}"/>` + T(50, y0 + i * lh + 40, n, { size: 17, weight: 700 }) + T(50, y0 + i * lh + 62, ["ringan", "umum", "kode"][i], { size: 13, fill: C.mut }); });
  steps.forEach((s, k) => {
    const x = x0 + k * cw, li = lanes.findIndex((l) => l[0] === s.model), [, c] = lanes[li];
    b += T(x + 90, 118, `${k + 1}`, { size: 13, fill: C.mut, anchor: "middle", weight: 800 }) + R(x, 126, 184, 62, { fill: C.panel, r: 12 });
    b += TL(x + 92, 150, s.msgLines, { size: 12.5, anchor: "middle", lh: 16 });
    const lane = (idx) => y0 + idx * lh + 12, first = k === 0;
    const blk = (xx, yy, ww, t, sub, st) => R(xx, yy, ww, 50, { fill: st.f, stroke: st.c, r: 10, dash: st.d }) + T(xx + ww / 2, yy + 22, t, { size: 12.5, fill: st.c, anchor: "middle", weight: 700 }) + T(xx + ww / 2, yy + 39, sub, { size: 10.5, fill: C.mut, anchor: "middle" });
    const ST = { act: { f: "#0d2a1f", c: C.ok }, unl: { f: "#2a2410", c: C.warn, d: "4 4" }, ld: { f: "#0d2a33", c: C.cy, d: "4 4" } };
    if (s.switched || first) {
      b += arrow(x + 92, 188, x + 92, lane(li) - 8, { color: c, w: 1.6 });
      b += blk(x + 2, lane(li), 86, "load", first ? "muat pertama" : "model baru", ST.ld) + blk(x + 96, lane(li), 86, "inferensi", "selesai", ST.act);
      if (s.switched) { const fi = lanes.findIndex((l) => l[0] === s.switched.from); b += blk(x + 2, lane(fi), 86, "unload", "+ cek /api/ps", ST.unl); b += fi < li ? path(`M${x + 45} ${lane(fi) + 52} L${x + 45} ${lane(li) - 2}`, { color: C.warn, dash: "3 3", w: 1.4, mk: "arG" }) : path(`M${x + 45} ${lane(fi) - 2} L${x + 45} ${lane(li) + 52}`, { color: C.warn, dash: "3 3", w: 1.4, mk: "arG" }); }
    } else {
      b += arrow(x + 92, 188, x + 92, lane(li) - 8, { color: c, w: 1.6 });
      b += blk(x + 2, lane(li), 180, "inferensi", "model sama: tanpa pergantian", ST.act);
    }
    b += T(x + 92, 560, s.role === "light" ? "ringan" : s.role === "coder" ? "kode" : "umum", { size: 12, fill: c, anchor: "middle", weight: 800, spacing: 1 }) + TL(x + 92, 580, s.whyLines, { size: 11.5, fill: C.mut, anchor: "middle", lh: 15 });
  });
  b += R(30, 640, 1220, 92, { fill: C.bg2, r: 16 });
  const lg = [["Model aktif", C.ok, "#0d2a1f"], ["Membongkar (unload + cek /api/ps)", C.warn, "#2a2410"], ["Memuat", C.cy, "#0d2a33"]];
  let lx = 52; lg.forEach(([t, c, f]) => { b += `<rect x="${lx}" y="662" width="26" height="16" rx="5" fill="${f}" stroke="${c}"/>` + T(lx + 36, 675, t, { size: 13 }); lx += 56 + t.length * 7.4; });
  b += T(52, 708, "Pergantian terjadi di dalam antrean (queue.js): selama unload/load tidak ada inferensi lain. Penjadwal mengelompokkan permintaan bermodel sama untuk mengurangi pergantian.", { size: 13, fill: C.mut });
  return svg(W, H, b, { title: "Perpindahan model otomatis", desc: "Lima pesan berurutan memicu perpindahan 0.8B, 4B, coder, coder, 0.8B dengan unload dan load terkontrol." });
}

// ---------- antrean ----------
export function queueSystem() {
  const W = 1280, H = 720; let b = grid(W, H, 40, 0.03) + T(40, 54, "Antrean AI: satu inferensi pada satu waktu", { size: 28, weight: 750 }) + T(40, 80, "Permintaan lain menunggu; penjadwal menghindari pergantian model yang tidak perlu", { size: 14, fill: C.mut });
  b += T(40, 128, "KEDATANGAN", { size: 12, weight: 800, fill: C.mut, spacing: 1.5 }) + T(430, 128, "ANTREAN  (maks 6)", { size: 12, weight: 800, fill: C.mut, spacing: 1.5 }) + T(930, 128, "OLLAMA", { size: 12, weight: 800, fill: C.mut, spacing: 1.5 });
  const req = (x, y, id, who, msg, model, c, st) => R(x, y, 340, 84, { fill: C.panel, stroke: st || C.line, r: 14 }) + `<rect x="${x}" y="${y + 10}" width="4" height="64" rx="2" fill="${c}"/>` + T(x + 20, y + 30, `Request ${id}`, { size: 16, weight: 700 }) + T(x + 20, y + 52, `${who}: ${msg}`, { size: 13, fill: C.mut }) + pill(x + 20, y + 58, model, { color: c, size: 11.5, h: 20 });
  b += req(40, 150, 1, "Pengguna A", "\"Hai\"", "qwen3.5:0.8b", C.ok) + req(40, 250, 2, "Pengguna B", "\"buat script Node.js\"", "qwen2.5-coder:3b", C.vi) + req(40, 350, 3, "Pengguna C", "\"makasih\"", "qwen3.5:0.8b", C.ok);
  b += R(410, 150, 440, 330, { fill: C.bg2, r: 18 });
  b += R(430, 170, 400, 84, { fill: "#0d2a1f", stroke: C.ok, r: 14, sw: 2 }) + T(450, 200, "Request 1  ·  BERJALAN", { size: 15, weight: 750, fill: C.ok }) + T(450, 224, "satu-satunya yang melakukan inferensi", { size: 13, fill: C.mut });
  b += R(430, 270, 400, 66, { fill: C.panel, stroke: C.warn, r: 14, dash: "5 4" }) + T(450, 298, "Request 3  ·  menunggu → maju", { size: 14.5, weight: 700, fill: C.warn }) + T(450, 320, "model sama dengan yang aktif (afinitas)", { size: 12.5, fill: C.mut });
  b += R(430, 352, 400, 66, { fill: C.panel, stroke: C.line, r: 14, dash: "5 4" }) + T(450, 380, "Request 2  ·  menunggu", { size: 14.5, weight: 700 }) + T(450, 402, "butuh pergantian ke coder · tidak kelaparan", { size: 12.5, fill: C.mut });
  b += T(630, 454, "urutan eksekusi:  1  →  3  →  2", { size: 14, anchor: "middle", weight: 700, fill: C.cy });
  b += arrow(380, 192, 430, 212, { color: C.ok }) + arrow(380, 292, 430, 303, { color: C.mut, mk: "arG" }) + arrow(380, 392, 430, 385, { color: C.mut, mk: "arG" });
  b += R(910, 150, 330, 330, { fill: C.bg2, r: 18 }) + R(930, 180, 290, 90, { fill: C.panel, stroke: C.ok, r: 14, sw: 2 }) + T(1075, 214, "SLOT TUNGGAL", { size: 13, weight: 800, fill: C.ok, anchor: "middle", spacing: 1.5 }) + T(1075, 242, "qwen3.5:0.8b", { size: 20, weight: 750, anchor: "middle" });
  b += T(1075, 306, "model lain tidak dimuat", { size: 13, fill: C.mut, anchor: "middle" }) + [["qwen3.5:4b", 330], ["qwen2.5-coder:3b", 362]].map(([n, y]) => R(950, y - 18, 250, 28, { fill: "none", stroke: C.line, r: 8, dash: "4 4" }) + T(1075, y + 1, n + "  (di disk)", { size: 13, fill: C.mut, anchor: "middle" })).join("");
  b += arrow(850, 212, 930, 222, { color: C.ok });
  const rules = [["Prioritas", "owner > pengguna biasa > latar belakang (ringkasan otomatis)", C.cy], ["Afinitas model", "tugas bermodel sama didahulukan; batas lompatan + batas 15 dtk agar adil", C.warn], ["Pembatalan", ".reset membatalkan yang menunggu & menghentikan yang berjalan", C.bad], ["Kedaluwarsa", "menunggu > 120 dtk dibuang (sudah tidak relevan) → pesan \"AI lagi ramai\"", C.vi], ["Antrean penuh", "> 6 permintaan: ditolak segera dengan pesan ramah", C.ok], ["Duplikat", "permintaan identik yang sedang berjalan tidak diinferensi dua kali", C.mut]];
  rules.forEach(([t, d, c], i) => { const x = 30 + (i % 3) * 412, y = 510 + Math.floor(i / 3) * 96; b += box(x, y, 392, 84, t, d.length > 60 ? "" : d, { accent: c, lines: d.length > 60 ? [d.slice(0, d.lastIndexOf(" ", 56)), d.slice(d.lastIndexOf(" ", 56) + 1)] : undefined }); });
  return svg(W, H, b, { title: "Sistem antrean AI", desc: "Tiga request: satu berjalan, dua menunggu; penjadwal mendahulukan model yang sama sehingga urutan 1, 3, 2." });
}

// ---------- fallback ----------
export function fallbackSystem() {
  const W = 1280, H = 700; let b = grid(W, H, 40, 0.03) + T(40, 54, "Sistem fallback", { size: 28, weight: 750 }) + T(40, 80, "Jika satu langkah gagal, langkah berikutnya mencoba — pengguna tetap hanya menerima SATU jawaban", { size: 14, fill: C.mut });
  const steps = [["1", "Model utama (Ollama)", "role terpilih; retry terkontrol", C.cy], ["2", "Model lain di Ollama", "rantai: main → coder → light, dst.", C.cy], ["3", "AI cloud", "Gemini / Groq / OpenRouter … bila useCloud=true + kunci diisi", C.warn], ["4", "Model lokal GGUF", "node-llama-cpp bila \"model\" ≠ off", C.vi], ["5", "Pesan ramah", "AI tidak tersedia / terlalu lama / ramai", C.bad]];
  steps.forEach(([n, t, d, c], i) => { const x = 30 + i * 248; b += R(x, 130, 228, 150, { fill: C.panel, r: 16 }) + `<rect x="${x}" y="130" width="228" height="6" rx="3" fill="${c}"/><circle cx="${x + 30}" cy="176" r="16" fill="${c}"/>` + T(x + 30, 182, n, { size: 15, weight: 800, fill: C.bg, anchor: "middle" }) + TL(x + 56, 172, t.length > 20 ? [t.slice(0, t.lastIndexOf(" ", 20)), t.slice(t.lastIndexOf(" ", 20) + 1)] : [t], { size: 15.5, weight: 700, lh: 19 }) + TL(x + 18, 226, d.length > 30 ? [d.slice(0, d.lastIndexOf(" ", 30)), d.slice(d.lastIndexOf(" ", 30) + 1)] : [d], { size: 12.5, fill: C.mut, lh: 17 }); if (i < 4) b += arrow(x + 230, 205, x + 246, 205, { color: C.warn, w: 2 }) + T(x + 239, 196, "gagal", { size: 10, fill: C.warn, anchor: "middle" }); });
  b += R(30, 310, 1220, 150, { fill: C.bg2, r: 18 }) + T(52, 342, "Yang memicu perpindahan ke langkah berikutnya", { size: 13, weight: 800, fill: C.warn, spacing: 1.2 });
  const codes = [["OLLAMA_DOWN", "Ollama mati / tak terjangkau"], ["MODEL_TIMEOUT", "model tak menjawab tepat waktu"], ["MODEL_NOT_FOUND", "tag belum di-pull"], ["MODEL_LOAD_FAILED", "RAM tak cukup memuat model"], ["MODEL_EMPTY_RESPONSE", "keluaran kosong / hanya thinking"], ["REQUEST_TOO_LARGE", "prompt melebihi konteks"]];
  codes.forEach(([c, d], i) => { const x = 52 + (i % 3) * 400, y = 366 + Math.floor(i / 3) * 40; b += pill(x, y, c, { color: C.cy, size: 12, h: 24, fill: "#0d1730", stroke: C.line }) + T(x + pillW(c, 12) + 10, y + 17, d, { size: 12.5, fill: C.mut }); });
  b += R(30, 485, 600, 170, { fill: C.panel, r: 16 }) + T(52, 516, "Pesan yang diterima pengguna", { size: 13, weight: 800, fill: C.ok, spacing: 1.2 });
  b += TL(52, 546, ["AI tidak tersedia  →  \"Fitur AI sedang tidak tersedia … coba lagi\"", "Timeout            →  \"AI butuh waktu terlalu lama … pecah pertanyaan\"", "Antrean penuh      →  \"AI lagi ramai, coba lagi sebentar ya\"", "Kuota habis        →  pesan kuota (tidak dihitung sebagai error)"], { size: 12.5, fill: C.txt, mono: true, lh: 24 });
  b += R(650, 485, 600, 170, { fill: C.panel, r: 16 }) + T(672, 516, "Jaminan", { size: 13, weight: 800, fill: C.ok, spacing: 1.2 });
  b += TL(672, 546, ["•  Setiap kegagalan dicatat: kode, lokasi file:baris, penyebab, saran", "•  Model yang gagal di-backoff (45 dtk → 10 mnt) lalu dicoba lagi", "•  Ollama hidup lagi → pulih otomatis tanpa restart bot", "•  Riwayat disinkronkan antara jalur Ollama dan jalur cadangan"], { size: 13, lh: 24 });
  return svg(W, H, b, { title: "Sistem fallback AI", desc: "Lima langkah berurutan: model utama, model lain di Ollama, cloud, model lokal GGUF, pesan ramah." });
}
const TLx = TL; // alias aman
