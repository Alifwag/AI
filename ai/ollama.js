// Klien Ollama lokal. Memakai host dari baseUrl (…/v1) tetapi memanggil API native (/api/*)
// karena hanya API native yang bisa mengatur num_ctx, keep_alive, think=false, dan unload model.
export class OllamaError extends Error {
  constructor(kind, message, extra = {}) { super(message); this.name = "OllamaError"; this.kind = kind; Object.assign(this, extra); }
}

const mapErr = (e) => {
  if (e instanceof OllamaError) return e;
  if (e?.name === "TimeoutError") return new OllamaError("timeout", "timeout");
  if (e?.name === "AbortError") return new OllamaError("aborted", "aborted");
  return new OllamaError("down", e?.cause?.code || e?.message || "fetch failed");
};

export const stripThink = (t) => String(t || "")
  .replace(/<think>[\s\S]*?<\/think>/gi, "") // blok lengkap
  .replace(/^[\s\S]*?<\/think>/i, "")       // hanya tag penutup (pembuka dipotong)
  .replace(/<think>[\s\S]*$/i, "")           // tak tertutup (terpotong batas token) -> jangan bocor
  .trim();

export class OllamaClient {
  constructor({ baseUrl, keepAlive = "10m", numCtx = 4096 }) {
    this.origin = new URL(baseUrl).origin;
    this.keepAlive = keepAlive;
    this.numCtx = numCtx;
    this.noThink = new Set(); // model yang menolak parameter think
  }

  async req(method, path, body, timeoutMs, signal) {
    const sigs = [AbortSignal.timeout(timeoutMs)];
    if (signal) sigs.push(signal);
    try {
      const res = await fetch(this.origin + path, {
        method,
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.any(sigs),
      });
      if (!res.ok) {
        let detail = "";
        try { detail = (await res.text()).slice(0, 300); } catch {}
        throw new OllamaError("http", `HTTP ${res.status}`, { status: res.status, detail });
      }
      return await res.json();
    } catch (e) { throw mapErr(e); }
  }

  async tags() {
    const d = await this.req("GET", "/api/tags", null, 4000);
    return (d.models || []).map((m) => m.name || m.model).filter(Boolean);
  }
  async tagsDetailed() {
    const d = await this.req("GET", "/api/tags", null, 4000);
    return (d.models || []).map((m) => ({ name: m.name || m.model, sizeMB: m.size ? Math.round(m.size / 1048576) : 0 })).filter((m) => m.name);
  }
  async psDetailed() {
    const d = await this.req("GET", "/api/ps", null, 4000);
    return (d.models || []).map((m) => ({ name: m.name || m.model, sizeMB: m.size ? Math.round(m.size / 1048576) : 0, expiresAt: m.expires_at })).filter((m) => m.name);
  }
  async ps() {
    const d = await this.req("GET", "/api/ps", null, 4000);
    return (d.models || []).map((m) => m.name || m.model).filter(Boolean);
  }
  async unload(model) {
    await this.req("POST", "/api/generate", { model, keep_alive: 0 }, 8000);
  }

  async chat({ model, messages, maxTokens, temperature = 0.6, timeoutMs = 240000, signal }) {
    const body = {
      model, messages, stream: false, keep_alive: this.keepAlive,
      options: { num_ctx: this.numCtx, num_predict: maxTokens, temperature, top_p: 0.9, repeat_penalty: 1.1 },
    };
    // Qwen3.x berpikir secara default; matikan agar cepat di CPU. Model lain tidak diberi parameter ini.
    if (/^qwen3/i.test(model) && !this.noThink.has(model)) body.think = false;
    let d;
    try { d = await this.req("POST", "/api/chat", body, timeoutMs, signal); }
    catch (e) {
      if (e.kind === "http" && e.status === 400 && "think" in body && /think/i.test(e.detail || "")) {
        this.noThink.add(model); delete body.think;
        d = await this.req("POST", "/api/chat", body, timeoutMs, signal);
      } else throw e;
    }
    const text = stripThink(d?.message?.content);
    if (!text) throw new OllamaError("empty", "empty response");
    return { text, evalCount: d.eval_count || 0, promptEvalCount: d.prompt_eval_count || 0, truncated: d.done_reason === "length" };
  }
}
