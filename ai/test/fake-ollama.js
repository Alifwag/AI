// Server Ollama PALSU untuk test lokal (bukan Ollama asli). Melacak model yang "termuat".
import http from "node:http";
export function startFake({ installed = ["qwen3.5:0.8b", "qwen3.5:4b", "qwen2.5-coder:3b"], delayMs = 0, failModels = [], rejectThink = [], hangUnloadMs = 0 } = {}) {
  const st = { loaded: new Set(), maxLoaded: 0, calls: [], unloads: [], events: [], delayMs, hangUnloadMs, installed: [...installed] };
  const server = http.createServer(async (req, res) => {
    let body = ""; for await (const ch of req) body += ch;
    const j = body ? JSON.parse(body) : {};
    const out = (o, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    if (req.url === "/api/tags") return out({ models: st.installed.map((name) => ({ name })) });
    if (req.url === "/api/ps") return out({ models: [...st.loaded].map((name) => ({ name })) });
    if (req.url === "/api/generate") { if (st.hangUnloadMs) await new Promise((r) => setTimeout(r, st.hangUnloadMs)); if (j.keep_alive === 0) { st.loaded.delete(j.model); st.unloads.push(j.model); st.events.push("unload:" + j.model); } return out({ done: true }); }
    if (req.url === "/api/chat") {
      if (rejectThink.includes(j.model) && "think" in j) return out({ error: "does not support thinking" }, 400);
      st.calls.push({ model: j.model, body: j });
      if (!st.installed.includes(j.model)) return out({ error: "model not found" }, 404);
      if (failModels.includes(j.model)) return out({ error: "boom" }, 500);
      st.events.push("load:" + j.model); st.loaded.add(j.model); st.maxLoaded = Math.max(st.maxLoaded, st.loaded.size);
      if (st.delayMs) await new Promise((r) => setTimeout(r, st.delayMs));
      const last = j.messages[j.messages.length - 1].content;
      if (st.replyFull) return out(st.replyFull(j));
      if (st.reply) return out({ message: st.reply(j) });
      return out({ message: { role: "assistant", content: `[${j.model}] ${last.slice(0, 60)}` }, eval_count: 5, prompt_eval_count: 9 });
    }
    out({ error: "nf" }, 404);
  });
  return new Promise((r) => server.listen(0, "127.0.0.1", () => r({ st, server, url: `http://127.0.0.1:${server.address().port}/v1`, close: () => { server.closeAllConnections?.(); server.close(); } })));
}
