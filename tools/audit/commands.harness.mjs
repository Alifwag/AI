import http from "node:http";
import fs from "node:fs";
const OUT = process.env.CMD_OUT || "/tmp/cmd-results.jsonl";
const S = (v) => new Promise((r) => setTimeout(r, v));
// Ollama palsu (hanya agar jalur AI bisa diuji; bukan model asli)
const srv = http.createServer(async (req, res) => { let b = ""; for await (const ch of req) b += ch; const j = b ? JSON.parse(b) : {}; const o = (x, c = 200) => { res.writeHead(c, { "content-type": "application/json" }); res.end(JSON.stringify(x)); };
  if (req.url === "/api/tags") return o({ models: ["qwen3.5:0.8b", "qwen3.5:4b", "qwen2.5-coder:3b"].map((name) => ({ name })) }); if (req.url === "/api/ps") return o({ models: [] }); if (req.url === "/api/generate") return o({});
  if (req.url === "/api/chat") return o({ message: { content: `JAWABAN-PALSU(${j.model}) ` + String(j.messages.at(-1).content).slice(0, 30) } }); o({}, 404); });
await new Promise((r) => srv.listen(Number(process.env.FAKE_PORT || 21434), "127.0.0.1", r));

export default async function run({ handle, CMDS, ALIAS, PREFIX, als, wrapSock, OWNER, cfg, logger }) {
  const events = []; logger.configure({ level: "debug", dedupeMs: 0, color: false, sink: (t, r) => events.push(r) });
  const outbox = [];
  const mkSock = () => { const s = { user: { id: "62899@s.whatsapp.net" }, async sendMessage(jid, content) { outbox.push({ jid, content }); return { key: { id: "X" + outbox.length, remoteJid: jid } }; },
    async sendPresenceUpdate() {}, async readMessages() {}, async groupMetadata() { return { subject: "G", participants: [] }; }, async updateMediaMessage(m) { return m; }, ev: { on() {} }, ws: {}, logout: async () => {}, onWhatsApp: async () => [] }; wrapSock(s); return s; };
  const sock = mkSock();
  const names = Object.keys(CMDS).filter((k) => !k.startsWith("_")).sort();
  const from = Number(process.env.CMD_FROM || 0), to = Number(process.env.CMD_TO || names.length);
  const READONLY_OWNER = new Set(["status", "statistik", "errorlog", "menuowner", "idku", "daftaruser", "cekdiri", "cekruntime", "kuota", "aktivitas", "sistem", "riwayat", "menu", "ping"]);
  const ARG = { cuaca: "Jakarta", kurs: "usd idr", hitung: "2+2*3", terbilang: "123", base64: "halo", json: '{"a":1}', qr: "halo", dadu: "", acak: "1 10", tebakangka: "5", password: "12", terjemah: "en halo dunia", jam: "", ai: "halo apa kabar", code: "buatkan fungsi javascript balik string", ingat: "tes ingat", ingatkan: "10 menit tes", catat: "tes", buat: "ringkasan 1 halaman tentang kucing" };
  const tests = [];
  names.slice(from, to).forEach((name, i) => tests.push({ cmd: name, arg: ARG[name] ?? "halo", owner: false, idx: from + i }));
  for (const t of tests) {
    const sender = `6281${String(t.idx).padStart(6, "0")}@s.whatsapp.net`;
    const m = { key: { remoteJid: sender, fromMe: false, id: "T" + t.idx }, pushName: "Penguji", message: { conversation: `${PREFIX}${t.cmd} ${t.arg}`.trim() } };
    outbox.length = 0; events.length = 0; const t0 = Date.now(); let timedOut = false, threw = null;
    try { await Promise.race([als.run({ bypass: false }, () => handle(sock, m)), S(12000).then(() => { timedOut = true; })]); } catch (e) { threw = e.message; }
    await S(30);
    const texts = outbox.map((o) => o.content.text || (o.content.image ? "[gambar]" : o.content.audio ? "[audio]" : o.content.document ? "[dokumen]" : o.content.sticker ? "[stiker]" : o.content.react ? null : "[lain]")).filter(Boolean).filter((x) => !/^Halo! Aku \*Nova\*/.test(x)); // abaikan pesan sambutan pengguna baru
    const errs = events.filter((e) => e.level === "error" || e.level === "fatal"), warns = events.filter((e) => e.level === "warn");
    const codes = [...new Set([...errs, ...warns].map((e) => e.code).filter((c) => c && !/^WA_DISCONNECTED|^WA_LOGGED/.test(c)))];
    const generic = texts.some((x) => /Lagi bermasalah/.test(x));
    const double = texts.length >= 2 && texts.some((x, i) => i && x === texts[i - 1]);
    const ownerOnly = texts.length > 0 && texts.every((x) => x.length < 140 && /khusus owner|hanya owner|owner saja|bukan owner|owner bot/i.test(x));
    const net = codes.includes("NETWORK_ERROR") || errs.some((e) => /NETWORK_ERROR/.test(e.code || ""));
    let verdict;
    if (timedOut) verdict = "TIMEOUT"; else if (threw) verdict = "THREW";
    else if (net) verdict = "BUTUH_JARINGAN"; else if (generic || errs.some((e) => /^BUG_|UNEXPECTED/.test(e.code || ""))) verdict = "GAGAL";
    else if (ownerOnly) verdict = "OWNER_ONLY"; else if (texts.length) verdict = "OK"; else verdict = codes.includes("EMPTY_RESPONSE") ? "TANPA_BALASAN" : "SENYAP";
    const row = { cmd: t.cmd, arg: t.arg, verdict, ms: Date.now() - t0, replies: texts.length, double, codes, first: (texts[0] || "").slice(0, 110).replace(/\n/g, " "), all: texts.slice(0, 3).map((x) => x.slice(0, 60).replace(/\n/g, " ")), err: errs[0] ? `${errs[0].code} ${errs[0].location} ${errs[0].message}`.slice(0, 200) : undefined };
    fs.appendFileSync(OUT, JSON.stringify(row) + "\n");
  }
  console.log("CHUNK_DONE", from, to); process.exit(0);
}
