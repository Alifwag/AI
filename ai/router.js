// Router intent -> model. Berdasarkan maksud/konteks pesan, bukan sekadar panjang.
const CODE_FENCE_TRACE = /```|\b(traceback|stack ?trace|syntaxerror|typeerror|referenceerror|nullpointer|segfault|npm err|cannot find module|undefined is not|is not defined|unexpected token|errno|enoent|econnrefused|eaddrinuse|module not found|command not found|permission denied)\b|\bat\s+\S+\s+\(\S+:\d+:\d+\)|^\s*(import|from|const|let|var|def|class|function|public|#include)\b.*[;{:(]/im;
const DEBUG_WORDS = /\b(error|eror|erorr|bug|crash|exception|debug|debugging)\b/i;
const STRONG = /\b(kode|code|coding|script|skrip|fungsi|function|program|pemrograman|javascript|js|typescript|node|nodejs|npm|python|php|java|golang|rust|html|css|sql|mysql|mongodb|regex|json|api|endpoint|bash|shell|git|github|docker|compile|deploy|variabel|array|async|await|promise|baileys|ollama|framework|library|package|dependency|syntax|query|algoritma|class|method|loop|repo|repository)\b/gi;
const WEAK = /\b(bot|server|log|install|instal|build|command|config|terminal|string|linux|debian|database)\b/gi;
const ACTION = /\b(bikin|bikinin|buat|buatkan|membuat|membuatkan|membikin|tulis|tuliskan|menulis|perbaiki|memperbaiki|benerin|betulkan|fix|refactor|optimasi|optimalkan|konversi|ubah|convert|terjemahkan kode)\b/i;
const CREATE_PROJECT = /\b(bikin|bikinin|buat|buatkan|membuat|bangun|membangun|develop|kembangkan)\s+(sebuah\s+|suatu\s+|satu\s+)?(bot|aplikasi|app|website|web|situs|script|skrip|program|api|fitur|game|extension|plugin|library|modul)\b/i;
const EXPLAIN_CODE = /\b(jelaskan|jelasin|terangkan|analisis|analisa|review|cek|periksa)\b[^.?!\n]{0,40}\b(kode|code|script|skrip|fungsi|function|program|error|bug|log)\b/i;
const KNOW_Q = /\b(apa itu|apa perbedaan|perbedaan|bandingkan|perbandingan|vs|versus|lebih baik|kelebihan|kekurangan|sejarah|pengertian|definisi|siapa yang|kapan)\b/i;
const FOLLOWUP = /^(terus|trus|lalu|lanjut|lanjutkan|next|kalau|kalo|gimana|bagaimana|coba|yang|bagian|kenapa|kok|maksudnya|maksud|jelasin|jelaskan|contohnya|contoh|detail|ulangi|ulang|tambah|tambahkan|ubah|ganti|bisa|boleh|dan|tapi|tetapi|berarti|jadi)\b/i;
const GREETING = /^(h+a+i+|h+a+l+o+|hi+|hey+|p|ping|assalamualaikum|salam|selamat (pagi|siang|sore|malam)|makasih|terima ?kasih|thanks?|thx|ok(e|ee)?|sip+|siap|mantap|wkwk\w*|haha\w*|hehe\w*|oh|ooh|iya|ya|yap|yoi|good|bagus|keren)(\W|$)/i;
const QUESTION = /\b(apa|siapa|kenapa|mengapa|bagaimana|gimana|kapan|dimana|di mana|berapa|cara|jelaskan|apakah|bisakah|bisa)\b|\?/i;
const QWORD_START = /(^|[.!?\n]\s*)(apa|apakah|siapa|kenapa|mengapa|bagaimana|gimana|kapan|dimana|di mana|berapa|bisakah|bolehkah)\b/gi;
const FIX_TEXT = /^\s*(koreksi|perbaiki|benerin|rapikan|betulkan)\s+(kalimat|teks|tulisan|ejaan|typo|kata|tata bahasa)/i;
const COMPLEX = /\b(analisis|analisa|bandingkan|perbandingan|evaluasi|strategi|rancang|rencanakan|arsitektur|kelebihan dan kekurangan|pro dan kontra|mengapa|secara mendalam|langkah demi langkah|simpulkan|pertimbangkan|rekomendasi|pertimbangan)\b/i;

const words = (s) => (s.trim().match(/\S+/g) || []).length;
const count = (re, s) => (s.match(re) || []).length;

/** Perkiraan jumlah pertanyaan terpisah dalam satu pesan. */
export function countQuestions(text) {
  const t = String(text || "");
  const marks = (t.match(/\?/g) || []).length;
  const numbered = (t.match(/^\s*(\d{1,2}[.)]|[-•*])\s+\S/gm) || []).length;
  const qwords = (t.match(QWORD_START) || []).length;
  return Math.max(marks, numbered >= 2 ? numbered : 0, qwords);
}

/**
 * @param {string} text   pesan (sudah dikoreksi bila perlu)
 * @param {{lastRole?:string, forceRole?:string, hasDeep?:boolean, hasHistory?:boolean}} ctx
 * @returns {{role:'light'|'main'|'coder'|'deep', intent:string, score:number, reason:string, questions:number}}
 */
export function routeIntent(text, ctx = {}) {
  const t = String(text || "");
  const questions = countQuestions(t);
  const R = (role, intent, score, reason) => ({ role, intent, score, reason, questions });
  if (ctx.forceRole) return R(ctx.forceRole, "forced", 0, "dipaksa pemanggil");
  const wc = words(t), tt = t.trim();

  const fence = CODE_FENCE_TRACE.test(t), dbg = DEBUG_WORDS.test(t);
  const strong = Math.min(3, count(STRONG, t)), weak = Math.min(2, count(WEAK, t));
  const create = CREATE_PROJECT.test(t), explain = EXPLAIN_CODE.test(t), action = ACTION.test(t);
  let score = (fence ? 3 : 0) + (dbg ? 2 : 0) + strong + weak * 0.5 + (create ? 3 : 0) + (explain ? 2 : 0) + (action && strong ? 1 : 0);
  const codeIntent = fence || dbg || create || explain || (action && strong >= 1) || (strong >= 2 && !KNOW_Q.test(t));
  const follow = FOLLOWUP.test(tt);
  const sticky = ctx.lastRole === "coder" && wc <= 12 && !KNOW_Q.test(t) && (strong + weak >= 1 || follow || score >= 1);

  if (codeIntent || sticky) {
    const intent = dbg ? "debug" : questions >= 2 ? "multi-coding" : explain ? "code-review" : "coding";
    return R("coder", intent, score, sticky && !codeIntent ? "lanjutan topik kode" : "sinyal kode");
  }
  if (FIX_TEXT.test(t) && t.length < 500) return R("light", "koreksi", score, "koreksi kalimat");
  // Pesan lanjutan ("terus?", "lanjut", "kenapa gitu") butuh riwayat -> jangan ke 0.8B
  if (ctx.hasHistory && follow && wc <= 12) return R("main", "followup", score, "pertanyaan lanjutan");
  if (wc <= 4 && !QUESTION.test(t) && (GREETING.test(tt) || (wc <= 2 && !ctx.hasHistory && !follow))) return R("light", "simple", score, "pesan sederhana");
  if (questions >= 2) return R(ctx.hasDeep && t.length > 700 ? "deep" : "main", "multi", score, `${questions} pertanyaan dalam satu pesan`);
  if (COMPLEX.test(t) || t.length > 700) return R(ctx.hasDeep ? "deep" : "main", "complex", score, "analisis/penalaran");
  return R("main", "general", score, "percakapan umum");
}
