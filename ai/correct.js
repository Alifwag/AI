// Koreksi typo/singkatan TANPA inferensi: kamus + fuzzy ringan untuk istilah teknis.
// Hasilnya hanya dipakai internal (dikirim ke model), tidak pernah dikirim ke pengguna.
const SLANG = {
  gw: "saya", gue: "saya", gua: "saya", sy: "saya", aq: "aku", lu: "kamu", lo: "kamu", loe: "kamu", elu: "kamu",
  knp: "kenapa", napa: "kenapa", gmn: "bagaimana", gmna: "bagaimana", gimana: "bagaimana", gmana: "bagaimana", bgmn: "bagaimana",
  kpn: "kapan", dmn: "di mana", dimana: "di mana", kmn: "ke mana", kemana: "ke mana", brp: "berapa", brapa: "berapa",
  cra: "cara", bkin: "bikin", bikn: "bikin", bwt: "buat", bs: "bisa", bsa: "bisa", mw: "mau",
  gk: "tidak", ga: "tidak", gak: "tidak", nggak: "tidak", ngga: "tidak", enggak: "tidak", tdk: "tidak", ngk: "tidak",
  gabisa: "tidak bisa", gbs: "tidak bisa", gaada: "tidak ada", gada: "tidak ada",
  udh: "sudah", udah: "sudah", sdh: "sudah", sudh: "sudah", blm: "belum", belom: "belum",
  jd: "jadi", jdi: "jadi", krn: "karena", karna: "karena", klo: "kalau", kalo: "kalau",
  yg: "yang", yng: "yang", dgn: "dengan", dg: "dengan", utk: "untuk", untk: "untuk", tp: "tapi", tpi: "tapi",
  dr: "dari", pd: "pada", sma: "sama", trus: "terus", trs: "terus", lg: "lagi", lgi: "lagi", hrs: "harus", bkn: "bukan", sj: "saja",
  skrg: "sekarang", skrng: "sekarang", bgt: "banget", bngt: "banget", emg: "memang", emang: "memang", msh: "masih",
  mnrt: "menurut", tlg: "tolong", tolg: "tolong", plis: "tolong", mksh: "makasih", pke: "pakai", pake: "pakai",
  smpe: "sampai", sampe: "sampai", dpt: "dapat", dapet: "dapat", gtu: "begitu", gt: "begitu",
  bnr: "benar", bner: "benar", bener: "benar", slh: "salah", salh: "salah", apaan: "apa",
  jgn: "jangan", jngn: "jangan", kyk: "kayak", lbh: "lebih", krg: "kurang", bnyk: "banyak", byk: "banyak", sdkt: "sedikit",
  tmn: "teman", dlu: "dulu", nnti: "nanti", ntar: "nanti", bsk: "besok", kmrn: "kemarin", tdi: "tadi", mgkn: "mungkin",
  smua: "semua", pny: "punya", pnya: "punya", mksd: "maksud", ttg: "tentang", tntg: "tentang", dlm: "dalam", sbg: "sebagai", spt: "seperti",
  // istilah teknis / merek
  wa: "WhatsApp", wasap: "WhatsApp", wasapp: "WhatsApp", watsap: "WhatsApp", whatsap: "WhatsApp", wapp: "WhatsApp",
  erorr: "error", eror: "error", errror: "error", instal: "install", intall: "install", isntall: "install", instll: "install",
  pyton: "python", phyton: "python", pyhton: "python", javascipt: "javascript", javasript: "javascript",
};
const TECH = ["javascript", "whatsapp", "database", "function", "dependency", "frontend", "backend", "terminal", "variable", "library", "package", "command", "timeout", "install", "typescript", "framework", "deploy", "restart"];
const INFORMAL = /\b(gw|gue|gua|lu|lo|loe|nih|dong|deh|sih|kok|banget|bgt|wkwk\w*|hehe|bro|gan|kak|bang|aja|nggak|gak|ga|udah|kalo|gimana|trus|knp|gmn)\b/i;

// Damerau–Levenshtein terbatas (cukup untuk jarak <= 1)
function dist1(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 1) return 2;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const A = a.slice(i), B = b.slice(i);
  if (!A || !B) return 1; // sisipan di ujung
  if (A.slice(1) === B.slice(1)) return 1; // substitusi
  if (A.slice(1) === B) return 1; // hapus
  if (A === B.slice(1)) return 1; // sisip
  if (A.length > 1 && B.length > 1 && A[0] === B[1] && A[1] === B[0] && A.slice(2) === B.slice(2)) return 1; // tukar
  return 2;
}
const fuzzyTech = (w) => {
  if (w.length < 7 || TECH.includes(w)) return null;
  const hit = TECH.filter((t) => t[0] === w[0] && dist1(w, t) === 1);
  return hit.length === 1 ? hit[0] : null;
};
const matchCase = (orig, rep) => (/^\p{Lu}/u.test(orig) && !/^[A-Z]/.test(rep) ? rep[0].toUpperCase() + rep.slice(1) : rep);

const PROTECT = /```[\s\S]*?```|`[^`\n]+`|https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+\.[\w.-]+/g;

export function correctText(input) {
  const src = String(input ?? "");
  const saved = [];
  const masked = src.replace(PROTECT, (m) => { saved.push(m); return `\u0000${saved.length - 1}\u0000`; });
  let changed = 0, tokens = 0, garbled = 0;
  const out = masked.split(/(\s+)/).map((part) => {
    if (!part || /^\s+$/.test(part) || part.includes("\u0000")) return part;
    const m = part.match(/^([("'“\[]*)(.*?)([.,!?;:)"'”\]…]*)$/u);
    if (!m) return part;
    const [, pre, core0, post] = m;
    if (!core0) return part;
    tokens++;
    if (/[\d_/\\@#.]/.test(core0)) return part; // path, identifier, versi, mention
    if (core0.length > 1 && core0 === core0.toUpperCase() && /\p{L}/u.test(core0)) return part; // singkatan huruf besar (API, WA)
    let core = core0.replace(/(\p{L})\1{2,}/gu, "$1$1"); // "halooo" -> "haloo"
    const low = core.toLowerCase();
    let rep = SLANG[low] ?? fuzzyTech(low);
    if (rep) { core = matchCase(core, rep); changed++; }
    else if (core !== core0) changed++;
    else if (core.length >= 6 && /[^aeiou\W\d_]{5,}/i.test(core)) garbled++;
    return pre + core + post;
  }).join("").replace(/\u0000(\d+)\u0000/g, (_, i) => saved[Number(i)]);
  return { text: changed ? out : src, changed, tokens, garbled, informal: INFORMAL.test(src) };
}
