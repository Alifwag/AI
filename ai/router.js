// Router intent -> model. Berdasarkan maksud/konteks pesan, bukan sekadar panjang.
const CODE_STRONG = /```|\b(traceback|stack ?trace|syntaxerror|typeerror|referenceerror|nullpointer|segfault|npm err|cannot find module|undefined is not|is not defined|unexpected token|errno|enoent|econnrefused|eaddrinuse|module not found|command not found|permission denied)\b|\bat\s+\S+\s+\(\S+:\d+:\d+\)|^\s*(import|from|const|let|var|def|class|function|public|#include)\b.*[;{:(]/im;
const CODE_DEBUG = /\b(error|eror|erorr|bug|crash|exception|debug|debugging)\b/i;
const CODE_WORDS = /\b(kode|code|coding|script|skrip|fungsi|function|program|pemrograman|javascript|js|node|nodejs|npm|python|php|java|golang|rust|html|css|sql|mysql|mongodb|regex|json|api|endpoint|bash|shell|git|github|docker|linux|debian|server|library|package|dependency|compile|build|deploy|log|terminal|command|install|instal|config|database|query|variabel|loop|array|string|async|await|promise|baileys|ollama|bot)\b/gi;
const ACTION = /\b(bikin|bikinin|buat|buatkan|tulis|tuliskan|perbaiki|benerin|betulkan|fix|cek|periksa|analisis|analisa|refactor|optimasi|optimalkan|jelaskan)\b/i;
const FOLLOWUP = /^(terus|lanjut|lalu|kalau|kalo|gimana|bagaimana|coba|yang|bagian|kenapa|itu|ini|oke|ok)\b/i;
const GREETING = /^(h+a+i+|h+a+l+o+|hi+|hey+|p|ping|assalamualaikum|salam|selamat (pagi|siang|sore|malam)|makasih|terima ?kasih|thanks?|thx|ok(e|ee)?|sip+|siap|mantap|wkwk\w*|haha\w*|hehe\w*|oh|ooh|iya|ya|yap|yoi|good|bagus|keren)(\W|$)/i;
const QUESTION = /\b(apa|siapa|kenapa|mengapa|bagaimana|gimana|kapan|dimana|di mana|berapa|cara|jelaskan|apakah|bisakah|bisa)\b|\?/i;
const FIX_TEXT = /^\s*(koreksi|perbaiki|benerin|rapikan|betulkan)\s+(kalimat|teks|tulisan|ejaan|typo|kata|tata bahasa)/i;
const COMPLEX = /\b(analisis|analisa|bandingkan|perbandingan|evaluasi|strategi|rancang|rencanakan|arsitektur|kelebihan dan kekurangan|pro dan kontra|mengapa|secara mendalam|langkah demi langkah|simpulkan|pertimbangkan|rekomendasi|pertimbangan)\b/i;

const words = (s) => (s.trim().match(/\S+/g) || []).length;

/**
 * @param {string} text   pesan (sudah dikoreksi bila perlu)
 * @param {{lastRole?:string, forceRole?:string, hasDeep?:boolean}} ctx
 * @returns {{role:'light'|'main'|'coder'|'deep', intent:string, score:number, reason:string}}
 */
export function routeIntent(text, ctx = {}) {
  const t = String(text || "");
  if (ctx.forceRole) return { role: ctx.forceRole, intent: "forced", score: 0, reason: "forced" };
  const wc = words(t);

  let score = 0;
  if (CODE_STRONG.test(t)) score += 3;
  if (CODE_DEBUG.test(t)) score += 2;
  score += Math.min(3, (t.match(CODE_WORDS) || []).length);
  if (ACTION.test(t) && score > 0) score += 1;
  const sticky = ctx.lastRole === "coder" && wc <= 10 && (score >= 1 || FOLLOWUP.test(t.trim()));
  if (score >= 2 || sticky) return { role: "coder", intent: CODE_DEBUG.test(t) ? "debug" : "coding", score, reason: sticky && score < 2 ? "lanjutan topik kode" : "sinyal kode" };

  if (FIX_TEXT.test(t) && t.length < 500) return { role: "light", intent: "koreksi", score, reason: "koreksi kalimat" };
  if (wc <= 4 && !QUESTION.test(t) && (GREETING.test(t.trim()) || wc <= 2)) return { role: "light", intent: "simple", score, reason: "pesan sederhana" };

  if (COMPLEX.test(t) || t.length > 700) return { role: ctx.hasDeep ? "deep" : "main", intent: "complex", score, reason: "analisis/penalaran" };
  return { role: "main", intent: "general", score, reason: "percakapan umum" };
}
