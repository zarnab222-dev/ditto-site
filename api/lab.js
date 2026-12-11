// /api/lab?path=/api/<route>  (or ?route=<route>)
// same-origin pass-through to the ditto 6 matchup lab backend, so the browser never needs cors.
// only the five lab routes are reachable; the upstream host comes from LAB_BACKEND_URL, never from the request.
const { Readable } = require("stream");

const ROUTES = {
  health: "GET",
  presets: "GET",
  cards: "GET",
  "validate-deck": "POST",
  simulate: "POST",
};
const PATH_RE = /^\/api\/(health|presets|cards|validate-deck|simulate)$/;
const MAX_BODY = 64 * 1024;
const TIMEOUT_MS = 55000;
const MAX_ERR_TEXT = 2048;

function send(res, status, obj, extra) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  if (extra) for (const k of Object.keys(extra)) res.setHeader(k, extra[k]);
  res.end(JSON.stringify(obj));
}

function backendBase() {
  const raw = String(process.env.LAB_BACKEND_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return null;
  let u;
  try { u = new URL(raw); } catch (e) { return undefined; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return undefined;
  return raw;
}

function routeOf(url) {
  const q = new URL(url, "http://localhost").searchParams;
  const r = q.get("route");
  if (r != null) return Object.prototype.hasOwnProperty.call(ROUTES, r) ? r : null;
  const p = q.get("path");
  if (p == null) return null;
  const m = PATH_RE.exec(p);
  return m ? m[1] : null;
}

function clientIp(req) {
  const h = req.headers;
  const real = typeof h["x-real-ip"] === "string" ? h["x-real-ip"].trim() : "";
  if (real) return real;
  const xff = typeof h["x-forwarded-for"] === "string" ? h["x-forwarded-for"].split(",")[0].trim() : "";
  if (xff) return xff;
  return (req.socket && req.socket.remoteAddress) || "";
}

class TooLarge extends Error {}

async function readBody(req) {
  const declared = parseInt(req.headers["content-length"] || "", 10);
  if (declared > MAX_BODY) throw new TooLarge();
  const chunks = [];
  let n = 0;
  if (!req.readableEnded) {
    for await (const c of req) {
      const b = Buffer.isBuffer(c) ? c : Buffer.from(c);
      n += b.length;
      if (n > MAX_BODY) throw new TooLarge();
      chunks.push(b);
    }
  }
  if (n) return Buffer.concat(chunks);
  // some runtimes buffer the body before the handler runs and expose it as req.body
  const pre = req.body;
  if (pre == null) return Buffer.alloc(0);
  const b = Buffer.isBuffer(pre) ? pre : Buffer.from(typeof pre === "string" ? pre : JSON.stringify(pre));
  if (b.length > MAX_BODY) throw new TooLarge();
  return b;
}

module.exports = async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");

  const route = routeOf(req.url);
  if (!route) {
    return send(res, 404, { ok: false, error: "unknown lab route (allowed: health, presets, cards, validate-deck, simulate)" });
  }
  const method = ROUTES[route];
  if (req.method !== method) {
    return send(res, 405, { ok: false, error: "method not allowed: " + route + " takes " + method }, { Allow: method });
  }

  const base = backendBase();
  if (base === null) {
    return send(res, 503, { ok: false, error: "matchup lab backend not configured (LAB_BACKEND_URL unset)" });
  }
  if (base === undefined) {
    return send(res, 503, { ok: false, error: "matchup lab backend misconfigured (LAB_BACKEND_URL is not an http(s) url)" });
  }

  const headers = { Accept: "application/json" };
  const pass = req.headers["x-lab-passphrase"];
  if (typeof pass === "string" && pass) {
    if (pass.length > 256) return send(res, 400, { ok: false, error: "passphrase too long" });
    headers["X-Lab-Passphrase"] = pass;
  }
  const ip = clientIp(req);
  if (ip) { headers["X-Forwarded-For"] = ip; headers["X-Real-IP"] = ip; }

  let body;
  if (method === "POST") {
    try {
      body = await readBody(req);
    } catch (e) {
      if (e instanceof TooLarge) return send(res, 413, { ok: false, error: "request body over 64 KB" });
      return send(res, 400, { ok: false, error: "could not read request body" });
    }
    try { JSON.parse(body.toString("utf8") || "null"); } catch (e) {
      return send(res, 400, { ok: false, error: "request body is not valid json" });
    }
    headers["Content-Type"] = "application/json";
  }

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  let up;
  try {
    up = await fetch(base + "/api/" + route, { method, headers, body, signal: ctl.signal, redirect: "error" });
  } catch (e) {
    clearTimeout(timer);
    if (ctl.signal.aborted) return send(res, 504, { ok: false, error: "lab backend timed out after " + TIMEOUT_MS / 1000 + " s" });
    return send(res, 502, { ok: false, error: "lab backend unreachable" });
  }

  const extra = {};
  const ra = up.headers.get("retry-after");
  if (ra) extra["Retry-After"] = ra;
  const type = up.headers.get("content-type") || "";

  try {
    if (!/\bjson\b/i.test(type)) {
      // a sleeping or crashed container often answers with an html page: never pass that through
      const txt = (await up.text()).slice(0, MAX_ERR_TEXT);
      clearTimeout(timer);
      const status = up.ok ? 502 : up.status;
      return send(res, status, { ok: false, error: "lab backend sent a non-json reply (http " + up.status + ")", detail: txt.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300) }, extra);
    }
    res.statusCode = up.status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    for (const k of Object.keys(extra)) res.setHeader(k, extra[k]);
    if (!up.body) { clearTimeout(timer); return res.end(); }
    await new Promise((resolve, reject) => {
      const s = Readable.fromWeb(up.body);
      s.on("error", reject);
      res.on("close", resolve);
      s.on("end", resolve);
      s.pipe(res);
    });
  } catch (e) {
    if (!res.headersSent) return send(res, ctl.signal.aborted ? 504 : 502, { ok: false, error: ctl.signal.aborted ? "lab backend timed out" : "lab backend stream failed" }, extra);
    res.destroy();
  } finally {
    clearTimeout(timer);
  }
};
