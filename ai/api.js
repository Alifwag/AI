// API internal: hanya loopback, wajib token, rate limit, batas ukuran. Tidak membuka koneksi WhatsApp.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { logger } from "../logger.js";
import { dashboardHtml } from "./dashboard.js";

const LOCAL_ADDR = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

function loadToken(cfg, dataDir) {
  const env = String(process.env.AI_API_TOKEN || "").trim();
  if (env.length >= 16) return env;
  if (String(cfg.token || "").length >= 16) return String(cfg.token);
  const file = path.join(dataDir, "ai-api-token");
  try { const t = fs.readFileSync(file, "utf8").trim(); if (t.length >= 32) return t; } catch {}
  const t = crypto.randomBytes(24).toString("hex");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(file, t + "\n", { mode: 0o600 });
  return t;
}
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const clean = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();

export function createApi({ brain, cfg, maxInputChars = 2000, dataDir = "data", log = console }) {
  const token = loadToken(cfg, dataDir);
  const hits = [], bad = [], dashHits = [];
  const send = (res, code, obj) => {
    const b = JSON.stringify(obj);
    res.writeHead(code, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(b), "cache-control": "no-store", "x-content-type-options": "nosniff" });
    res.end(b);
  };
  const fail = (res, code, status) => send(res, code, { ok: false, status });

  async function readBody(req) {
    const chunks = []; let n = 0;
    for await (const ch of req) { n += ch.length; if (n > cfg.maxBodyBytes) throw Object.assign(new Error("big"), { code: "BIG" }); chunks.push(ch); }
    return Buffer.concat(chunks).toString("utf8");
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (!LOCAL_ADDR.has(req.socket.remoteAddress)) return fail(res, 403, "forbidden");
      const host = String(req.headers.host || "").toLowerCase();
      if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)) return fail(res, 403, "forbidden");
      // Halaman dashboard (HTML statis, tanpa data) boleh dibuka tanpa token; datanya tetap wajib token.
      if (req.method === "GET" && String(req.url).split("?")[0] === "/dashboard") {
        const nonce = crypto.randomBytes(12).toString("base64");
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "no-referrer",
          "content-security-policy": `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` });
        return res.end(dashboardHtml(nonce));
      }
      const auth = String(req.headers.authorization || "");
      const given = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : String(req.headers["x-api-key"] || "");
      const t0 = Date.now();
      while (bad.length && t0 - bad[0] > 60000) bad.shift();
      if (bad.length >= 10) return fail(res, 429, "rate_limited"); // cegah tebak token
      if (!given || !safeEq(given, token)) { bad.push(t0); logger.warn("API", "Permintaan API internal tanpa/dengan token salah ditolak", { fn: "handler", code: "API_AUTH_FAILED", path: String(req.url).split("?")[0], gagalMenit: bad.length }); return fail(res, 401, "unauthorized"); }

      const now = Date.now();
      const url = new URL(req.url, "http://localhost");
      if (req.method === "GET" && url.pathname === "/dashboard/data") { // polling dashboard: kuota sendiri agar tidak menghabiskan kuota /chat
        while (dashHits.length && now - dashHits[0] > 60000) dashHits.shift();
        if (dashHits.length >= 120) return fail(res, 429, "rate_limited");
        dashHits.push(now);
        return send(res, 200, { ok: true, status: "ok", ...(await brain.dashboardLive()) });
      }
      while (hits.length && now - hits[0] > 60000) hits.shift();
      if (hits.length >= cfg.ratePerMin) return fail(res, 429, "rate_limited");
      hits.push(now);

      if (req.method === "GET" && url.pathname === "/health") { const h = await brain.health(); return send(res, 200, { ...h, status: h.ok ? "ok" : "degraded" }); }
      if (req.method === "GET" && url.pathname === "/models") return send(res, 200, { ok: true, status: "ok", ...(await brain.models()) });
      if (req.method === "GET" && url.pathname === "/stats") return send(res, 200, { ok: true, status: "ok", ...brain.stats() });

      if (req.method === "POST" && url.pathname === "/chat") {
        if (!String(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) return fail(res, 415, "unsupported_media_type");
        let body;
        try { body = JSON.parse(await readBody(req)); } catch (e) { return fail(res, e.code === "BIG" ? 413 : 400, e.code === "BIG" ? "too_large" : "bad_json"); }
        if (!body || typeof body.message !== "string") return fail(res, 400, "bad_request");
        const message = clean(body.message);
        if (!message) return fail(res, 400, "empty_message");
        if (message.length > maxInputChars) return fail(res, 413, "message_too_long");
        const user = body.user === undefined ? "default" : String(body.user);
        if (!/^[\w.@:-]{1,64}$/.test(user)) return fail(res, 400, "bad_user");
        const role = ["light", "main", "coder"].includes(body.role) ? body.role : undefined;
        const t0 = Date.now();
        try {
          const r = await brain.chat(message, { user, reset: body.reset === true, role });
          return send(res, 200, { ok: true, status: "ok", answer: r.text, model: r.model, role: r.role, intent: r.intent, durationMs: Date.now() - t0 });
        } catch (e) {
          if (e?.code === "BUSY") return fail(res, 429, "busy");
          if (e?.code === "UNAVAILABLE") return fail(res, 503, "unavailable");
          logger.fail("API", e, { fn: "/chat", message: "Error tak terduga pada /chat" });
          return fail(res, 500, "error");
        }
      }
      return fail(res, 404, "not_found");
    } catch (e) { logger.fail("API", e, { fn: "handler", message: "Error tak terduga pada API internal" }); try { fail(res, 500, "error"); } catch {} }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  server.on("error", (e) => logger.error("API", "API internal gagal start", { err: e, fn: "listen", code: e.code === "EADDRINUSE" ? "API_PORT_IN_USE" : "API_START_FAILED", reason: e.code === "EADDRINUSE" ? `Port ${cfg.port} sudah dipakai proses lain (mis. VPSCC di 8787).` : e.message, action: "Ubah ai.api.port di config.json ke port bebas (default 8788)." }));
  server.listen(cfg.port, cfg.host, () => logger.info("API", "API internal aktif", { alamat: `http://${cfg.host}:${cfg.port}`, tokenDi: path.join(dataDir, "ai-api-token") }));
  return { server, token };
}
