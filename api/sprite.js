// GET /api/sprite?slug=<slug>
// CORS-enabled pass-through for Pokémon sprites so they can be drawn onto <canvas>
// without tainting it (the upstream CDN sends no Access-Control-Allow-Origin header).
const SLUG = /^[a-z0-9-]+$/;
const UPSTREAM = "https://r2.limitlesstcg.net/pokemon/gen9/";

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    res.statusCode = 405;
    return res.end("method not allowed");
  }
  const slug = new URL(req.url, "http://localhost").searchParams.get("slug") || "";
  if (slug.length > 64 || !SLUG.test(slug)) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end("bad slug");
  }
  try {
    const up = await fetch(UPSTREAM + slug + ".png", { signal: AbortSignal.timeout(8000) });
    const type = up.headers.get("content-type") || "";
    if (!up.ok || !type.startsWith("image/png")) {
      res.statusCode = up.status === 404 || up.status === 403 ? 404 : 502;
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      return res.end("sprite unavailable");
    }
    const body = Buffer.from(await up.arrayBuffer());
    res.statusCode = 200;
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Content-Length", String(body.length));
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800");
    return res.end(req.method === "HEAD" ? undefined : body);
  } catch (e) {
    res.statusCode = 502;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    return res.end("upstream error");
  }
};
