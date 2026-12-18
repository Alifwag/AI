// Helper gambar SVG untuk aset dokumentasi Nova AI (palet & gaya konsisten).
export const C = { bg: "#0b1220", bg2: "#0f1a33", panel: "#111a2e", panel2: "#16223d", line: "#1e2b47", txt: "#e6edf7", mut: "#8da0bf", cy: "#22d3ee", bl: "#3b82f6", vi: "#8b5cf6", ok: "#34d399", warn: "#fbbf24", bad: "#f87171", white: "#ffffff" };
export const FONT = "Inter, 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
export const MONO = "'JetBrains Mono', 'DejaVu Sans Mono', 'SFMono-Regular', Consolas, monospace";
export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const DEFS = `<linearGradient id="gA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.cy}"/><stop offset="1" stop-color="${C.bl}"/></linearGradient>
<linearGradient id="gB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.cy}"/><stop offset="1" stop-color="${C.vi}"/></linearGradient>
<linearGradient id="gBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1220"/><stop offset="1" stop-color="#14264d"/></linearGradient>
<marker id="ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${C.cy}"/></marker>
<marker id="arG" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${C.mut}"/></marker>
<marker id="arV" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${C.vi}"/></marker>`;

export const svg = (w, h, body, { title = "Nova AI", desc = "", bg = C.bg } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-labelledby="t d" font-family="${esc(FONT)}"><title id="t">${esc(title)}</title><desc id="d">${esc(desc || title)}</desc><defs>${DEFS}</defs>${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ""}${body}</svg>`;

export const T = (x, y, s, { size = 16, fill = C.txt, weight = 400, anchor = "start", mono = false, opacity = 1, spacing } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}"${mono ? ` font-family="${esc(MONO)}"` : ""}${opacity !== 1 ? ` opacity="${opacity}"` : ""}${spacing ? ` letter-spacing="${spacing}"` : ""}>${esc(s)}</text>`;
/** Beberapa baris teks (lineHeight otomatis). */
export const TL = (x, y, lines, o = {}) => lines.map((l, i) => T(x, y + i * (o.lh || (o.size || 16) * 1.35), l, o)).join("");
export const R = (x, y, w, h, { r = 14, fill = C.panel, stroke = C.line, sw = 1.5, opacity = 1, dash } = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ""}${opacity !== 1 ? ` opacity="${opacity}"` : ""}${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
export const pillW = (s, size = 13) => Math.round(String(s).length * size * 0.6 + 20);
export const pill = (x, y, s, { fill = "#16264a", color = C.cy, size = 13, h = 24, stroke } = {}) => { const w = pillW(s, size); return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}"${stroke ? ` stroke="${stroke}"` : ""}/>${T(x + w / 2, y + h / 2 + size * 0.35, s, { size, fill: color, weight: 600, anchor: "middle" })}`; };
export const arrow = (x1, y1, x2, y2, { color = C.cy, dash, w = 2.2, mk = "ar" } = {}) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""} marker-end="url(#${mk})"/>`;
export const path = (d, { color = C.cy, dash, w = 2.2, mk = "ar", fill = "none" } = {}) => `<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}${mk ? ` marker-end="url(#${mk})"` : ""}/>`;
/** Kotak komponen: judul, subjudul, strip aksen kiri. */
export const box = (x, y, w, h, title, sub = "", { accent = C.cy, fill = C.panel, tsize = 16, ssize = 12.5, stroke = C.line, lines } = {}) =>
  `${R(x, y, w, h, { fill, stroke })}<rect x="${x}" y="${y + 10}" width="4" height="${h - 20}" rx="2" fill="${accent}"/>${T(x + 18, y + 26, title, { size: tsize, weight: 650 })}${lines ? TL(x + 18, y + 46, lines, { size: ssize, fill: C.mut, lh: ssize * 1.4 }) : sub ? T(x + 18, y + 46, sub, { size: ssize, fill: C.mut }) : ""}`;
export const logoMark = (x, y, s = 64) => `<g transform="translate(${x} ${y}) scale(${s / 64})"><circle cx="32" cy="32" r="28" fill="#0d1730" stroke="url(#gB)" stroke-width="4"/><path d="M20 45V20l24 25V20" fill="none" stroke="url(#gB)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M50 8l1.9 5.1L57 15l-5.1 1.9L50 22l-1.9-5.1L43 15l5.1-1.9z" fill="${C.white}"/></g>`;
export const grid = (w, h, step = 40, o = 0.05) => { let s = ""; for (let x = 0; x <= w; x += step) s += `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="#fff" stroke-opacity="${o}"/>`; for (let y = 0; y <= h; y += step) s += `<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="#fff" stroke-opacity="${o}"/>`; return s; };
export const caption = (w, h, s) => T(w / 2, h - 16, s, { size: 12, fill: C.mut, anchor: "middle" });

/** Badge datar lokal (tanpa layanan eksternal). */
export function badge(label, value, color = C.bl) {
  const w1 = Math.round(label.length * 6.6 + 16), w2 = Math.round(value.length * 6.6 + 16), W = w1 + w2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="22" viewBox="0 0 ${W} 22" role="img" aria-label="${esc(label)}: ${esc(value)}"><title>${esc(label)}: ${esc(value)}</title><clipPath id="c"><rect width="${W}" height="22" rx="4"/></clipPath><g clip-path="url(#c)"><rect width="${w1}" height="22" fill="#1e2b47"/><rect x="${w1}" width="${w2}" height="22" fill="${color}"/></g><g fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11" text-anchor="middle"><text x="${w1 / 2}" y="15">${esc(label)}</text><text x="${w1 + w2 / 2}" y="15" font-weight="700">${esc(value)}</text></g></svg>`;
}
