import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "../..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
function walk(dir, out = []) { for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const rel = path.posix.join(dir, e.name); if (e.isDirectory()) { if (!["node_modules", ".git", "data", "session", "backups"].includes(e.name)) walk(rel, out); } else out.push(rel); } return out; }
const MD = ["README.md", "CHANGELOG.md", "CONTRIBUTING.md", "LOGGING.md", "DEPLOYMENT.md", "DEPLOY-VPS.md", "HEALTHCHECK.md", "ai/README.md", ...walk("docs").filter((f) => f.endsWith(".md"))];
const slug = (h) => h.trim().toLowerCase().replace(/<[^>]+>/g, "").replace(/[`*~]/g, "").replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
const anchors = (md) => new Set([...md.replace(/```[\s\S]*?```/g, "").matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => slug(m[1])));
const refs = (md) => { const t = md.replace(/```[\s\S]*?```/g, ""); const out = []; for (const m of t.matchAll(/!?\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) out.push({ img: m[0].startsWith("!"), alt: m[1], url: m[2] }); for (const m of t.matchAll(/<img\s[^>]*?src="([^"]+)"[^>]*>/g)) out.push({ img: true, alt: (/alt="([^"]*)"/.exec(m[0]) || [])[1], url: m[1], tag: true }); for (const m of t.matchAll(/<a\s[^>]*?href="([^"]+)"/g)) out.push({ img: false, url: m[1] }); return out; };

test("dokumentasi: semua tautan lokal & jangkar valid, semua gambar ada dan punya alt text", () => {
  const bad = [];
  for (const f of MD) {
    const md = read(f), own = anchors(md);
    for (const r of refs(md)) {
      const u = r.url; if (/^(https?:|mailto:|data:)/.test(u)) continue;
      const [p, frag] = u.split("#"); const target = p ? path.posix.normalize(path.posix.join(path.posix.dirname(f), p.split("?")[0])) : f;
      if (!fs.existsSync(path.join(ROOT, target))) { bad.push(`${f}: tidak ada -> ${u}`); continue; }
      if (frag && target.endsWith(".md") && !(target === f ? own : anchors(read(target))).has(frag)) bad.push(`${f}: jangkar tidak ada -> ${u}`);
      if (r.img && !String(r.alt || "").trim()) bad.push(`${f}: gambar tanpa alt -> ${u}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("aset wajib ada, valid, dan efisien (PNG < 700 KB, SVG valid XML dengan <title>)", async () => {
  const need = ["branding/nova-logo.svg", "branding/nova-logo.png", "branding/nova-banner.png", "screenshots/whatsapp-chat-demo.png", "screenshots/dashboard-desktop.png", "screenshots/dashboard-mobile.png", "diagrams/architecture.svg", "diagrams/smart-router.svg", "diagrams/model-switching.svg", "diagrams/queue-system.svg", "diagrams/fallback-system.svg", "tutorials/step-01-server.png", "tutorials/step-02-ollama.png", "tutorials/step-03-models.png", "tutorials/step-04-config.png", "tutorials/step-05-whatsapp.png", "tutorials/step-06-run.png", "tutorials/step-07-status.png", "tutorials/step-08-router.png"];
  for (const rel of need) {
    const f = path.join(ROOT, "docs/assets", rel); assert.ok(fs.existsSync(f), "hilang: " + rel);
    const buf = fs.readFileSync(f); assert.ok(buf.length > 500, "terlalu kecil: " + rel);
    if (rel.endsWith(".png")) { assert.equal(buf.subarray(1, 4).toString(), "PNG"); const m = await sharp(buf).metadata(); assert.ok(m.width >= 300 && m.height >= 100, `${rel} ${m.width}x${m.height}`); assert.ok(buf.length < 700 * 1024, `${rel} ${(buf.length / 1024) | 0} KB`); }
    else { const t = buf.toString("utf8"); assert.match(t, /^<svg[\s>]/); assert.match(t, /<title[ >]/); assert.ok((t.match(/<svg/g) || []).length === 1); assert.ok(!/<script|javascript:|href="http/i.test(t), "SVG tidak boleh memuat script/tautan eksternal"); await sharp(buf).metadata(); }
  }
});

test("pratinjau dashboard diberi label jujur (bukan screenshot palsu) di README dan pada gambar", () => {
  const r = read("README.md"); assert.match(r, /PRATINJAU/); assert.match(r, /bukan tangkapan layar browser/i); assert.match(r, /ilustrasi.*bukan tangkapan layar WhatsApp/is);
  const data = JSON.parse(read("docs/assets/screenshots/dashboard-preview-data.json")); assert.match(data.catatan, /Ollama simulasi/); assert.ok(data.data.models.length === 3);
});

test("README: 21 bagian berurutan sesuai daftar isi + diagram Mermaid", () => {
  const r = read("README.md"); const heads = [...r.matchAll(/^## (\d+)\. (.+)$/gm)].map((m) => `${m[1]}`);
  assert.deepEqual(heads, Array.from({ length: 21 }, (_, i) => String(i + 1)));
  const toc = [...r.matchAll(/^\d+\. \[([^\]]+)\]\(#([^)]+)\)$/gm)]; assert.equal(toc.length, 21);
  assert.ok((r.match(/```mermaid/g) || []).length >= 2, "minimal 2 diagram Mermaid");
  for (const need of ["nova-logo", "nova-banner", "architecture.svg", "smart-router.svg", "model-switching.svg", "queue-system.svg", "fallback-system.svg", "dashboard-desktop", "dashboard-mobile", "whatsapp-chat-demo", "step-01-server"]) assert.ok(r.includes(need), "README belum memuat " + need);
});

test("tutorial: 18 berkas, tiap berkas lengkap (tujuan, persyaratan, langkah, penjelasan, contoh hasil, troubleshooting, status verifikasi)", () => {
  const files = fs.readdirSync(path.join(ROOT, "docs/tutorial")).filter((f) => /^\d\d-.*\.md$/.test(f)); assert.equal(files.length, 18);
  for (const f of files) { const t = read("docs/tutorial/" + f); for (const h of ["## Tujuan", "## Persyaratan", "## Langkah-langkah", "## Penjelasan singkat", "## Contoh hasil", "## Troubleshooting", "**Status verifikasi:**"]) assert.ok(t.includes(h), `${f} tanpa ${h}`); }
  const need = ["debian", "ubuntu", "termux", "ollama", "model", "konfigurasi", "pairing", "menjalankan", "systemd", "router", "ganti", "gagal", "ram", "terputus", "backup", "update", "log", "api"];
  for (const k of need) assert.ok(files.some((f) => f.includes(k)), "tutorial hilang: " + k);
});

test("perintah di dokumentasi merujuk berkas/skrip yang ada", () => {
  const pk = JSON.parse(read("package.json")); const bad = [];
  for (const f of MD) { const code = [...read(f).matchAll(/```[a-z]*\n([\s\S]*?)```/g)].map((m) => m[1]).join("\n") + [...read(f).matchAll(/`([^`\n]+)`/g)].map((m) => m[1]).join("\n");
    for (const m of code.matchAll(/(?:^|\s)(?:sudo\s+)?(?:bash|sh)\s+((?:\.\/)?[\w./-]+\.sh)\b/g)) if (!m[1].startsWith("/tmp/") && !fs.existsSync(path.join(ROOT, m[1]))) bad.push(`${f}: skrip tidak ada ${m[1]}`);
    for (const m of code.matchAll(/\bnode\s+((?:tools\/)[\w./-]+\.mjs)/g)) if (!fs.existsSync(path.join(ROOT, m[1]))) bad.push(`${f}: berkas tidak ada ${m[1]}`);
    for (const m of code.matchAll(/\bnpm run ([\w:-]+)/g)) if (!pk.scripts[m[1]]) bad.push(`${f}: npm script tidak ada ${m[1]}`); }
  assert.deepEqual(bad, []);
});

test("konsistensi: tag model = konfigurasi, port 8787 hanya disebut sebagai milik VPSCC, tanpa rahasia", () => {
  const cfg = JSON.parse(read("config.example.json")); const tags = new Set(Object.values(cfg.ai.models).filter(Boolean)); assert.deepEqual([...tags].sort(), ["qwen2.5-coder:3b", "qwen3.5:0.8b", "qwen3.5:4b"]);
  assert.equal(cfg.ai.api.port, 8788);
  const secret = /(AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|xox[abp]-[A-Za-z0-9-]{10,}|gsk_[A-Za-z0-9]{20,})/;
  for (const f of [...MD, "config.example.json", "config.json"]) { const t = read(f); assert.ok(!secret.test(t), `${f} memuat pola rahasia`);
    for (const m of t.matchAll(/qwen[\w.]*:[\w.-]+/g)) assert.ok(tags.has(m[0]) || /^qwen3\.5:(2b|9b|27b)$/.test(m[0]) || f === "CHANGELOG.md", `${f}: tag tak dikenal ${m[0]}`);
    t.split("\n").forEach((l, i) => { if (/\b8787\b/.test(l)) assert.match(l, /VPS Control Center|VPSCC|jangan|bukan|milik|tidak (dipakai|disentuh)|tidak memakai|Port: 8787/i, `${f}:${i + 1} menyebut 8787 tanpa konteks`); }); }
});
