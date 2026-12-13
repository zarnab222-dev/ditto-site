/* Ditto — Matchup spread card. Renders to a 2x <canvas>; the preview is the exported PNG. */
(function () {
  "use strict";

  var LIVE_URL = "https://gist.githubusercontent.com/zarnab222-dev/5ed601b0816b7f3a5fa5ff536b476f75/raw/live.json";
  var SPRITE_API = location.protocol === "file:" ? "https://ditto.zarnab.dev/api/sprite" : "/api/sprite";
  var S = 2;            // device pixels per layout pixel
  var W = 800;          // layout width -> 1600 px PNG
  var H169 = 450;       // 16:9 -> 1600 x 900
  var SLUG = /^[a-z0-9-]+$/;
  var ALL = "__all__";

  var DECKS = {
    hammers: { sprites: ["dragapult", "ditto"], name: "Dragapult ex · Crushing Hammer" },
    hammerpult: { sprites: ["dragapult", "ditto"], name: "Dragapult ex · Crushing Hammer" }
  };

  var THEMES = {
    dark: {
      bg: "#0D1117", tile: "#141922", frame: "#0F141B", line: "#232A35", lineSoft: "#1B212B",
      ink: "#E6EDF3", ink2: "#9AA5B4", ink3: "#6E7887", track: "#232A35",
      fav: "#38BDF8", even: "#94A3B8", unf: "#FB923C", glowA: "rgba(56,189,248,0.10)", glowB: "rgba(251,146,60,0.045)"
    },
    light: {
      bg: "#F7F6F2", tile: "#FFFFFF", frame: "#F3F1EC", line: "#DEDAD0", lineSoft: "#E9E6DE",
      ink: "#141413", ink2: "#55534E", ink3: "#6B6963", track: "#ECE9E1",
      fav: "#0369A1", even: "#475569", unf: "#C2410C", glowA: "rgba(3,105,161,0.05)", glowB: "rgba(194,65,12,0.03)"
    }
  };

  var SANS = '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  var MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Consolas, monospace';

  // ---------- state ----------
  var q = new URLSearchParams(location.search);
  var EXPORT = q.get("export") === "1";
  var state = {
    model: q.get("model") || null,
    theme: q.get("theme") === "light" ? "light" : "dark",
    group: q.get("group") !== "0",
    aspect: q.get("aspect") === "16x9" || q.get("aspect") === "16:9" ? "16x9" : "auto"
  };
  var data = null;
  var canvas = document.getElementById("card");
  var ctx = canvas.getContext("2d");
  var $ = function (id) { return document.getElementById(id); };

  function isDitto6(label, sha) {
    var s = String(label || "");
    var h = String(sha || "").toLowerCase();
    return /ditto\s*6/i.test(s) || /spec-[a-z]/i.test(s) ||
      h.indexOf("42f545cc") === 0 || h.indexOf("1463a870") === 0 ||
      h.indexOf("6c185879") === 0 || h.indexOf("9d5ab9cb") === 0;
  }

  // ---------- data ----------
  function normalize(raw, src) {
    raw = raw || {};
    var et = raw.elo_tracker, e = raw.elo;
    var elo = et ? { current: et.current_elo, peak: et.peak_elo, byModel: (et.by_model || []).filter(function (b) { return isDitto6(b.model_label || b.model, b.checkpoint_sha256); }) }
      : e ? { current: e.current, peak: e.peak, byModel: (e.by_model || []).filter(function (b) { return isDitto6(b.model_label || b.model, b.checkpoint_sha256); }) }
      : { current: null, peak: null, byModel: [] };
    var games = (raw.games || []).filter(function (g) {
      return g && g.mode === "ranked" && (g.bridge_quality || {}).status === "clean" &&
        (g.winner === "you" || g.winner === "opponent") && g.elo != null &&
        isDitto6(g.model_label || g.model, g.checkpoint_sha256);
    });
    return {
      src: src, updated: raw.updated_utc || null, deck: raw.deck || null,
      deckSprites: raw.deck_sprites || [], active: (raw.active_model || {}).model_label || null,
      games: games, elo: elo
    };
  }

  function loadData() {
    var url = LIVE_URL + "?t=" + Math.floor(Date.now() / 60000);
    return fetch(url, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      var d = normalize(j, "live");
      if (!d.games.length) throw new Error("no games");
      return d;
    }).catch(function () {
      var snap = window.DITTO_SNAPSHOT && window.DITTO_SNAPSHOT.live;
      return normalize(snap, "snapshot");
    });
  }

  function modelList(d) {
    var seen = {}, out = [];
    d.games.forEach(function (g) { seen[g.model_label] = (seen[g.model_label] || 0) + 1; });
    // Newest generation first: tracker order is chronological.
    d.elo.byModel.map(function (m) { return m.model_label; }).reverse().forEach(function (m) {
      if (seen[m] && out.indexOf(m) < 0) out.push(m);
    });
    Object.keys(seen).forEach(function (m) { if (out.indexOf(m) < 0) out.push(m); });
    return out.map(function (m) { return { label: m, n: seen[m] }; });
  }

  function defaultModel(d) {
    var ms = modelList(d);
    if (d.active && ms.some(function (m) { return m.label === d.active; })) return d.active;
    return ms.length ? ms[0].label : ALL;
  }

  function resolveModel(d, want) {
    if (!want) return defaultModel(d);
    if (want === ALL || /^all( arceus)?$/i.test(want)) return ALL;
    var ms = modelList(d), lw = want.toLowerCase();
    for (var i = 0; i < ms.length; i++) if (ms[i].label.toLowerCase() === lw) return ms[i].label;
    return defaultModel(d);
  }

  function argmax(counts) {
    var best = null, bc = -1;
    Object.keys(counts).sort().forEach(function (k) { if (counts[k] > bc) { best = k; bc = counts[k]; } });
    return { key: best, count: bc };
  }

  function summarize(d, model, group) {
    var games = model === ALL ? d.games : d.games.filter(function (g) { return g.model_label === model; });
    var w = 0, l = 0, f1 = [0, 0], f2 = [0, 0], by = {}, order = [];
    games.forEach(function (g) {
      var won = g.winner === "you";
      won ? w++ : l++;
      if (g.went === "1st") { f1[1]++; if (won) f1[0]++; }
      if (g.went === "2nd") { f2[1]++; if (won) f2[0]++; }
      var name = g.opponent_archetype || "Unknown";
      var a = by[name];
      if (!a) { a = by[name] = { name: name, w: 0, l: 0, n: 0, prim: {}, games: [] }; order.push(name); }
      a.n++; won ? a.w++ : a.l++;
      a.games.push(g);
      var sp = (g.opponent_sprites || []).filter(function (s) { return SLUG.test(s || ""); });
      if (sp[0]) a.prim[sp[0]] = (a.prim[sp[0]] || 0) + 1;
    });
    var arch = order.map(function (k) {
      var a = by[k], p = argmax(a.prim).key, sec = {};
      a.games.forEach(function (g) {
        var other = (g.opponent_sprites || []).filter(function (s) { return SLUG.test(s || "") && s !== p; })[0];
        if (other) sec[other] = (sec[other] || 0) + 1;
      });
      var s2 = argmax(sec);
      var sprites = p ? [p] : [];
      // Partner sprite only when it is a real pattern, not a one-off.
      if (p && s2.key && s2.count >= 2 && s2.count * 2 >= a.n) sprites.push(s2.key);
      return { name: a.name, w: a.w, l: a.l, n: a.n, sprites: sprites };
    });
    arch.sort(function (a, b) { return b.n - a.n || b.w - a.w || a.name.localeCompare(b.name); });

    var tiles = arch, ones = arch.filter(function (a) { return a.n === 1; });
    if (group && ones.length >= 2) {
      tiles = arch.filter(function (a) { return a.n >= 2; });
      var o = { other: true, name: "Other", count: ones.length, w: 0, l: 0, n: 0, sprites: [], strip: [] };
      ones.forEach(function (a) { o.w += a.w; o.l += a.l; o.n += a.n; if (a.sprites[0]) o.strip.push(a.sprites[0]); });
      tiles.push(o);
    }

    var tm = null;
    d.elo.byModel.forEach(function (m) { if (m.model_label === model) tm = m; });
    var elo = model === ALL ? { cur: d.elo.current, peak: d.elo.peak, live: true }
      : tm ? { cur: tm.current_elo, peak: tm.peak_elo, live: model === d.active }
      : { cur: null, peak: null, live: model === d.active };

    return { model: model, n: games.length, w: w, l: l, f1: f1, f2: f2, archetypes: arch.length, tiles: tiles, elo: elo };
  }

  // Keep the first cap-1 tiles; merge the rest (incl. an existing Other) into one Other tile.
  function fold(tiles, cap) {
    if (tiles.length <= cap) return tiles;
    var keep = tiles.filter(function (t) { return !t.other; }).slice(0, cap - 1);
    var o = { other: true, name: "Other", count: 0, w: 0, l: 0, n: 0, sprites: [], strip: [], more: true };
    tiles.forEach(function (t) {
      if (keep.indexOf(t) >= 0) return;
      o.count += t.other ? t.count : 1; o.w += t.w; o.l += t.l; o.n += t.n;
      o.strip = o.strip.concat(t.other ? t.strip : t.sprites.slice(0, 1));
    });
    return keep.concat([o]);
  }

  function deckInfo(d) {
    var k = String(d.deck || "").toLowerCase();
    if (DECKS[k]) return DECKS[k];
    var sp = (d.deckSprites || []).filter(function (s) { return SLUG.test(s) && !DECKS[s]; });
    var nm = k ? k.replace(/[-_]+/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); }) : "Ditto";
    return { sprites: sp.length ? sp.slice(0, 2) : ["ditto"], name: nm };
  }

  // ---------- sprites ----------
  var spriteCache = {};
  var tainted = false;
  function loadSprite(slug) {
    if (!slug || !SLUG.test(slug)) return Promise.resolve(null);
    if (spriteCache[slug]) return spriteCache[slug];
    spriteCache[slug] = new Promise(function (resolve) {
      var img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = function () { resolve(trim(img)); };
      // Missing form (e.g. a new Mega): fall back to the base species sprite.
      var base = slug.replace(/-mega(-[xy])?$/, "");
      img.onerror = function () { base !== slug ? loadSprite(base).then(resolve) : resolve(null); };
      img.src = SPRITE_API + "?slug=" + encodeURIComponent(slug);
    });
    return spriteCache[slug];
  }
  function trim(img) {
    var c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    var x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    var px;
    try { px = x.getImageData(0, 0, c.width, c.height).data; } catch (e) { tainted = true; return { src: img, w: img.naturalWidth, h: img.naturalHeight }; }
    var x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (var y = 0; y < c.height; y++) for (var i = 0; i < c.width; i++) {
      if (px[(y * c.width + i) * 4 + 3] > 8) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return null;
    var o = document.createElement("canvas");
    o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
    o.getContext("2d").drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return { src: o, w: o.width, h: o.height };
  }

  // Integer device-pixel scale that fits (bw x bh) layout px; <1 only for oversized sprites.
  function spriteScale(sp, bw, bh) {
    var k = Math.min(bw * S / sp.w, bh * S / sp.h);
    return k >= 1 ? Math.floor(k) : k;
  }
  // Draw sprites side by side, bottom-aligned on a shared baseline, centered in the box.
  // align: "center" (default) or "left" within the box.
  function drawSprites(sprites, bx, by, bw, bh, align) {
    var list = sprites.filter(Boolean);
    if (!list.length) return 0;
    var gap = 2 * S, each = list.length > 1 ? (bw * S - gap) / list.length / S : bw;
    var ks = list.map(function (sp) { return spriteScale(sp, each, bh); });
    var ws = list.map(function (sp, i) { return Math.round(sp.w * ks[i]); });
    var hs = list.map(function (sp, i) { return Math.round(sp.h * ks[i]); });
    var total = ws.reduce(function (a, b) { return a + b; }, 0) + gap * (list.length - 1);
    var maxH = Math.max.apply(null, hs);
    var x = Math.round(bx * S + (align === "left" ? 0 : (bw * S - total) / 2));
    var base = Math.round(by * S + (bh * S + maxH) / 2);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    list.forEach(function (sp, i) {
      ctx.imageSmoothingEnabled = ks[i] < 1;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(sp.src, 0, 0, sp.w, sp.h, x, base - hs[i], ws[i], hs[i]);
      x += ws[i] + gap;
    });
    ctx.restore();
    return total / S;  // drawn width, layout px
  }

  // ---------- drawing helpers ----------
  function font(weight, size, fam) { ctx.font = weight + " " + size + "px " + (fam || SANS); }
  function spacing(px) { if ("letterSpacing" in ctx) ctx.letterSpacing = px + "px"; }
  // Tabular figures: canvas cannot enable "tnum", so lay digits out on a fixed advance.
  function numWidth(str) {
    var dw = digitW(), w = 0;
    for (var i = 0; i < str.length; i++) w += /\d/.test(str[i]) ? dw : ctx.measureText(str[i]).width;
    return w;
  }
  var dwCache = {};
  function digitW() {
    var k = ctx.font;
    if (dwCache[k] == null) {
      var m = 0;
      for (var i = 0; i < 10; i++) m = Math.max(m, ctx.measureText(String(i)).width);
      dwCache[k] = m;
    }
    return dwCache[k];
  }
  function num(str, x, y, align) {
    var w = numWidth(str), dw = digitW();
    if (align === "right") x -= w; else if (align === "center") x -= w / 2;
    ctx.textAlign = "left";
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (/\d/.test(ch)) { var cw = ctx.measureText(ch).width; ctx.fillText(ch, x + (dw - cw) / 2, y); x += dw; }
      else { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width; }
    }
    return w;
  }
  // Inter's hyphen carries wide sidebearings and canvas cannot kern it; pull it in a touch.
  function hyphenK() { var m = /([\d.]+)px/.exec(ctx.font); return m ? parseFloat(m[1]) * 0.07 : 0; }
  function textW(str) { return ctx.measureText(str).width - (str.split("-").length - 1) * 2 * hyphenK(); }
  function text(str, x, y, align) {
    var w = textW(str);
    if (str.indexOf("-") < 0) { ctx.textAlign = align || "left"; ctx.fillText(str, x, y); return w; }
    if (align === "right") x -= w; else if (align === "center") x -= w / 2;
    ctx.textAlign = "left";
    var k = hyphenK(), parts = str.split("-");
    parts.forEach(function (p, i) {
      ctx.fillText(p, x, y); x += ctx.measureText(p).width;
      if (i < parts.length - 1) { x -= k; ctx.fillText("-", x, y); x += ctx.measureText("-").width - k; }
    });
    return w;
  }
  function fitText(str, maxW) {
    if (textW(str) <= maxW) return str;
    var s = str;
    while (s.length > 1 && textW(s + "…") > maxW) s = s.slice(0, -1);
    return s.replace(/\s+$/, "") + "…";
  }
  function hline(x0, x1, y, color) { ctx.fillStyle = color; ctx.fillRect(x0, Math.round(y * S) / S, x1 - x0, 1); }
  function vline(x, y0, y1, color) { ctx.fillStyle = color; ctx.fillRect(Math.round(x * S) / S, y0, 1, y1 - y0); }
  function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function fmtInt(n) { return n == null ? "—" : Math.round(n).toLocaleString("en-US"); }
  function pct(a, b, dp) { return b ? (100 * a / b).toFixed(dp || 0) + "%" : "—"; }
  function cat(w, n) { var r = n ? w / n : 0.5; return r > 0.55 ? "fav" : r < 0.45 ? "unf" : "even"; }
  // Shape-coded symbol so favourability never depends on hue alone.
  function glyph(kind, cx, cy, r, color) {
    ctx.fillStyle = color; ctx.beginPath();
    if (kind === "fav") { ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 1.1, cy + r * 0.8); ctx.lineTo(cx - r * 1.1, cy + r * 0.8); }
    else if (kind === "unf") { ctx.moveTo(cx, cy + r); ctx.lineTo(cx + r * 1.1, cy - r * 0.8); ctx.lineTo(cx - r * 1.1, cy - r * 0.8); }
    else { ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); }
    ctx.closePath(); ctx.fill();
  }

  // ---------- layout ----------
  function gridLayout(n, gridW, gridH, aspect) {
    if (aspect === "auto") {
      var cols = 3, gap = 10;
      return { cols: cols, gap: gap, tileW: (gridW - gap * (cols - 1)) / cols, tileH: 64, rows: Math.ceil(n / cols) };
    }
    var best = null;
    [3, 4, 5].forEach(function (c) {
      var rows = Math.ceil(n / c), gap = rows > 6 ? 6 : 8;
      var th = Math.floor((gridH - gap * (rows - 1)) / rows);
      var tw = (gridW - gap * (c - 1)) / c;
      var qual = Math.min(Math.min(th, 64), tw / 3.6);
      if (!best || qual > best.qual + 0.5) best = { cols: c, gap: gap, tileW: tw, tileH: Math.min(th, 76), rows: rows, qual: qual };
    });
    return best;
  }

  function measureStats(sum, T) {
    var blocks = [
      { k: "Record", v: [[sum.w + "–" + sum.l, T.ink]], s: sum.n + " games" },
      { k: "Win rate", v: [[pct(sum.w, sum.n, 1), T[cat(sum.w, sum.n)]]], s: "vs field", g: cat(sum.w, sum.n) },
      { k: "Going 1st / 2nd", v: [[pct(sum.f1[0], sum.f1[1]), T.ink], [" / ", T.ink3], [pct(sum.f2[0], sum.f2[1]), T.ink]], s: sum.f1[1] + " / " + sum.f2[1] + " games" },
      { k: sum.elo.live ? "Elo" : "Final Elo", v: [[fmtInt(sum.elo.cur), T.ink]], s: "Peak " + fmtInt(sum.elo.peak) }
    ];
    blocks.forEach(function (b) {
      font(600, 9.5); spacing(0.9); var kw = ctx.measureText(b.k.toUpperCase()).width; spacing(0);
      font(700, 21); var vw = b.v.reduce(function (a, p) { return a + numWidth(p[0]); }, 0) + (b.g ? 14 : 0);
      font(400, 11); var sw = numWidth(b.s);
      b.w = Math.ceil(Math.max(kw, vw, sw)) + 26;
    });
    return blocks;
  }

  // ---------- render ----------
  var renderSeq = 0;
  function render() {
    if (!data) return Promise.resolve();
    var seq = ++renderSeq;
    var sum = summarize(data, state.model, state.group);
    var deck = deckInfo(data);
    var slugs = deck.sprites.slice();
    sum.tiles.forEach(function (t) { slugs = slugs.concat(t.sprites, t.strip || []); });
    var spr = {};
    return Promise.all(slugs.map(function (s) { return loadSprite(s).then(function (v) { spr[s] = v; }); })).then(function () {
      if (seq !== renderSeq) return;
      draw(sum, deck, deck.sprites.map(function (s) { return spr[s]; }), spr);
    });
  }

  function draw(sum, deck, deckSp, spr) {
    var T = THEMES[state.theme], wide = state.aspect === "16x9";
    var PAD = wide ? 26 : 32;
    var bannerH = 66;
    var y0 = PAD + 2;
    var gridTop = y0 + bannerH + 18 + 30;
    var footH = 40;
    var gridW = W - PAD * 2;
    var Ht, gl;
    if (wide) {
      var availH = H169 - gridTop - footH - 16;
      var cap = 4 * Math.floor((availH + 8) / (42 + 8));
      sum.tiles = fold(sum.tiles, cap);
    }
    var n = sum.tiles.length || 1;
    if (wide) {
      Ht = H169;
      gl = gridLayout(n, gridW, Ht - gridTop - footH - 16, "16x9");
    } else {
      gl = gridLayout(n, gridW, 0, "auto");
      Ht = gridTop + gl.rows * gl.tileH + (gl.rows - 1) * gl.gap + 16 + footH + 6;
    }

    canvas.width = W * S; canvas.height = Ht * S;
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.textBaseline = "alphabetic";
    spacing(0);

    // background + atmosphere
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, Ht);
    var g1 = ctx.createRadialGradient(W * 0.12, -30, 0, W * 0.12, -30, 460);
    g1.addColorStop(0, T.glowA); g1.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g1; ctx.fillRect(0, 0, W, Math.min(Ht, 420));
    var g2 = ctx.createRadialGradient(W * 0.95, -60, 0, W * 0.95, -60, 380);
    g2.addColorStop(0, T.glowB); g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, Math.min(Ht, 400));
    var bar = ctx.createLinearGradient(0, 0, W, 0);
    bar.addColorStop(0, T.fav); bar.addColorStop(0.5, T.even); bar.addColorStop(1, T.unf);
    ctx.fillStyle = bar; ctx.fillRect(0, 0, W, 3);

    // ---- banner: identity (left) ----
    // Deck sprites: draw left-aligned at full integer scale, then hang the title off their real width.
    var dW = drawSprites(deckSp, PAD, y0, 100, bannerH - 4, "left");
    var tx = PAD + (dW ? dW + 16 : 0);
    var title = sum.model === ALL ? "Ditto" : sum.model;
    var blocks = measureStats(sum, T);
    var statsW = blocks.reduce(function (a, b) { return a + b.w; }, 0);
    var statsX = W - PAD - statsW;
    var maxTitle = statsX - tx - 18;

    var tsize = 30;
    font(700, tsize); spacing(-0.6);
    while (tsize > 20 && textW(title) > maxTitle - 60) { tsize -= 1; font(700, tsize); }
    ctx.fillStyle = T.ink;
    var tw = text(fitText(title, maxTitle - 60), tx, y0 + 28);
    spacing(0);
    // live / scope pill
    var pill = sum.model === ALL ? "ALL MODELS" : sum.elo.live ? "LIVE" : null;
    if (pill) {
      font(600, 9, MONO); spacing(0.8);
      var pw = ctx.measureText(pill).width + (sum.model !== ALL ? 22 : 14), px = tx + tw + 10, py = y0 + 13;
      rrect(px, py, pw, 17, 8.5); ctx.strokeStyle = sum.model === ALL ? T.line : T.fav; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = sum.model === ALL ? T.ink2 : T.fav;
      if (sum.model !== ALL) { ctx.beginPath(); ctx.arc(px + 10, py + 8.5, 2.6, 0, Math.PI * 2); ctx.fill(); }
      text(pill, px + (sum.model !== ALL ? 17 : 7), py + 12);
      spacing(0);
    }
    // subtitle, wrapped at " · " to stay clear of the stats
    font(400, 12); ctx.fillStyle = T.ink2;
    var one = deck.name + " · PTCGL Arceus League";
    var lines = ctx.measureText(one).width <= maxTitle ? [one] : [deck.name, "PTCGL Arceus League"];
    lines.forEach(function (ln, i) { text(fitText(ln, maxTitle), tx, y0 + 47 + i * 16); });

    // ---- banner: stats (right) ----
    var bx = statsX;
    blocks.forEach(function (b, i) {
      if (i > 0) vline(bx, y0 + 2, y0 + bannerH - 6, T.line);
      var ix = bx + (i === 0 ? 6 : 14);
      font(600, 9.5); spacing(0.9); ctx.fillStyle = T.ink3; text(b.k.toUpperCase(), ix, y0 + 13); spacing(0);
      font(700, 21);
      var vx = ix;
      if (b.g) { glyph(b.g, vx + 5, y0 + 34, 4.6, T[b.g]); vx += 14; }
      b.v.forEach(function (p) { ctx.fillStyle = p[1]; vx += num(p[0], vx, y0 + 40); });
      font(400, 11); ctx.fillStyle = T.ink3; num(b.s, ix, y0 + 57);
      bx += b.w;
    });

    // ---- section header ----
    var sy = y0 + bannerH + 18;
    hline(PAD, W - PAD, sy, T.line);
    font(600, 9.5); spacing(0.9); ctx.fillStyle = T.ink3;
    text("MATCHUP SPREAD", PAD, sy + 19); spacing(0);
    font(400, 11); ctx.fillStyle = T.ink3;
    var other = sum.tiles.filter(function (t) { return t.other; })[0];
    var meta = sum.archetypes + " archetypes · sorted by games played" + (other ? " · " + other.count + (other.more ? " smaller decks grouped" : " decks seen once grouped") : "");
    num(meta, W - PAD, sy + 19, "right");

    // ---- grid ----
    var gy = gridTop;
    if (wide) {
      var used = gl.rows * gl.tileH + (gl.rows - 1) * gl.gap;
      var avail = Ht - gridTop - footH - 16;
      gy += Math.max(0, Math.floor((avail - used) / 2));
    }
    sum.tiles.forEach(function (t, i) {
      var c = i % gl.cols, r = Math.floor(i / gl.cols);
      var span = t.other ? gl.cols - c : 1;
      var x = PAD + c * (gl.tileW + gl.gap), y = gy + r * (gl.tileH + gl.gap);
      var w = gl.tileW * span + gl.gap * (span - 1);
      drawTile(t, x, y, w, gl.tileH, T, spr);
    });
    if (!sum.tiles.length) {
      font(400, 13); ctx.fillStyle = T.ink3; text("No clean Ranked games for this model yet.", W / 2, gy + 34, "center");
    }

    // ---- footer ----
    var fy = Ht - footH;
    hline(PAD, W - PAD, fy, T.line);
    var by2 = fy + 23;
    font(500, 11, MONO); ctx.fillStyle = T.ink; var fx = PAD;
    fx += text("ditto.zarnab.dev", fx, by2);
    font(400, 11, MONO); ctx.fillStyle = T.ink3;
    var stamp = (data.updated || new Date().toISOString()).slice(0, 10);
    var scope = sum.model === ALL ? "all models" : "";
    text("  ·  n = " + sum.n + " clean Arceus games" + (scope ? " (" + scope + ")" : "") + "  ·  " + stamp + " UTC", fx, by2);
    // legend (right)
    var leg = [["fav", ">55%"], ["even", "45–55%"], ["unf", "<45%"]], lx = W - PAD;
    font(500, 11, MONO);
    for (var li = leg.length - 1; li >= 0; li--) {
      var lw = ctx.measureText(leg[li][1]).width;
      ctx.fillStyle = T.ink2; text(leg[li][1], lx, by2, "right");
      glyph(leg[li][0], lx - lw - 8, by2 - 4, 4, T[leg[li][0]]);
      lx -= lw + 8 + 18;
    }

    var done = document.documentElement;
    done.setAttribute("data-render", String(renderSeq));
    afterDraw(sum);
  }

  function drawTile(t, x, y, w, h, T, spr) {
    var k = cat(t.w, t.n), col = T[k], r = 6;
    // body
    rrect(x, y, w, h, r); ctx.fillStyle = T.tile; ctx.fill();
    ctx.save(); rrect(x, y, w, h, r); ctx.clip();
    // win-rate bar on the bottom edge
    var bh = h >= 40 ? 3 : 2;
    ctx.fillStyle = T.track; ctx.fillRect(x, y + h - bh, w, bh);
    ctx.fillStyle = col; ctx.fillRect(x, y + h - bh, Math.round(w * (t.n ? t.w / t.n : 0) * S) / S, bh);
    ctx.restore();
    rrect(x + 0.5, y + 0.5, w - 1, h - 1, r - 0.5); ctx.strokeStyle = T.lineSoft; ctx.lineWidth = 1; ctx.stroke();
    // 50% tick
    ctx.fillStyle = T.bg; ctx.fillRect(Math.round((x + w / 2) * S) / S, y + h - bh, 1, bh);

    var one = h < 40;
    var s = Math.max(0.78, Math.min(1.15, h / 64));
    var fp = Math.round(5 * s), zh = h - bh - fp * 2;
    var zw = one ? Math.round(zh * 1.9) : Math.round(Math.min(w * 0.36, 52 * 1.7 * s));
    var zx = x + fp, zy = y + fp;
    rrect(zx, zy, zw, zh, Math.max(3, r - 2)); ctx.fillStyle = T.frame; ctx.fill();

    if (t.other) {
      font(600, one ? 11 : Math.round(15 * s), MONO); ctx.fillStyle = T.ink2;
      num("+" + t.count, zx + zw / 2, zy + zh / 2 + (one ? 4 : 5 * s), "center");
    } else {
      var sps = t.sprites.map(function (sl) { return spr[sl]; });
      if (!drawSprites(sps, zx + 3, zy + 3, zw - 6, zh - 6)) {
        font(600, 14 * s); ctx.fillStyle = T.ink3; text("?", zx + zw / 2, zy + zh / 2 + 5 * s, "center");
      }
    }

    var tx = zx + zw + Math.round(11 * s), right = x + w - Math.round(11 * s);
    var wr = pct(t.w, t.n), rec = t.w + "–" + t.l;
    if (one) {
      var mid = y + (h - bh) / 2 + 4;
      font(600, 11); var wrW = numWidth(wr);
      ctx.fillStyle = col; num(wr, right, mid, "right"); glyph(k, right - wrW - 7, mid - 4, 3.6, col);
      font(700, 11.5); ctx.fillStyle = T.ink; var rw = numWidth(rec); num(rec, right - wrW - 18, mid, "right");
      font(600, 11); ctx.fillStyle = T.ink;
      text(fitText(t.name + (t.other ? " · " + t.count + " decks" : ""), right - wrW - 18 - rw - 10 - tx), tx, mid);
      return;
    }

    var nameSize = Math.round(13 * s * 10) / 10, recSize = Math.round(19 * s), wrSize = Math.round(13 * s * 10) / 10;
    var ny = y + Math.round(h * 0.38) + 1, ry = y + h - bh - Math.round(h * 0.17);
    // name (shrink a touch, then ellipsize)
    var avail = right - tx, ns = nameSize;
    font(600, ns);
    while (ns > nameSize * 0.86 && textW(t.name) > avail) { ns -= 0.5; font(600, ns); }
    ctx.fillStyle = T.ink;
    var nw = text(fitText(t.name, avail), tx, ny);
    if (t.other) {
      font(400, Math.max(10, 11 * s)); ctx.fillStyle = T.ink3;
      var sub = t.count + (t.more ? " more decks" : " decks seen once");
      if (nw + 8 + textW(sub) <= avail) text(sub, tx + nw + 8, ny);
    }
    // record + win rate
    font(700, recSize); ctx.fillStyle = T.ink; var rw2 = num(rec, tx, ry);
    font(600, wrSize); var ww = numWidth(wr);
    ctx.fillStyle = col; num(wr, right, ry, "right");
    glyph(k, right - ww - 8 * s, ry - wrSize * 0.36, 4.2 * s, col);
    // games count, quiet
    font(400, Math.max(10, 11 * s)); ctx.fillStyle = T.ink3;
    var gtxt = t.n + (t.n === 1 ? " game" : " games");
    var gx = tx + rw2 + 8;
    if (gx + numWidth(gtxt) < right - ww - 22 * s) num(gtxt, gx, ry);

    // Other spanning several columns: show the one-off decks as a sprite strip.
    if (t.other && t.strip && w > 360) {
      var stripX = tx + Math.max(rw2 + 8 + numWidth(gtxt) + 24, 190), stripR = right - ww - 36;
      var sh = Math.min(28, zh - 8), cell = Math.max(sh * 0.9, 22);
      var fit = Math.floor((stripR - stripX) / cell);
      var list = t.strip.map(function (sl) { return spr[sl]; }).filter(Boolean).slice(0, Math.max(0, fit));
      list.forEach(function (sp, j) { drawSprites([sp], stripX + j * cell, ry - sh + 6, cell - 2, sh); });
    }
  }

  // ---------- page wiring ----------
  function fileName() {
    var m = state.model === ALL ? "all-arceus" : state.model.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-|-$/g, "");
    return "ditto-" + m.replace(/^ditto-/, "") + "-matchup-spread" + (state.aspect === "16x9" ? "-16x9" : "") + "-" + state.theme + ".png";
  }

  function syncUrl() {
    if (EXPORT) return;
    var p = new URLSearchParams();
    if (state.model !== defaultModel(data)) p.set("model", state.model === ALL ? "all" : state.model);
    if (state.theme !== "dark") p.set("theme", state.theme);
    if (!state.group) p.set("group", "0");
    if (state.aspect !== "auto") p.set("aspect", "16x9");
    var s = p.toString();
    history.replaceState(null, "", location.pathname + (s ? "?" + s : ""));
  }

  function setStatus(msg) { var el = $("status"); if (el) el.textContent = msg; }

  function afterDraw(sum) {
    canvas.setAttribute("aria-label", "Matchup spread for " + (sum.model === ALL ? "all models" : sum.model) + ": " + sum.w + " wins, " + sum.l + " losses across " + sum.archetypes + " archetypes.");
    var dims = canvas.width + " × " + canvas.height + " px";
    var src = data.src === "live" ? "Live feed" : "Offline snapshot";
    var age = data.updated ? " · updated " + data.updated.replace("T", " ").slice(0, 16) + " UTC" : "";
    setStatus(src + age + " · " + dims + (tainted ? " · sprite CORS failed, export disabled" : ""));
    if (EXPORT) {
      var out = $("export-out");
      try { out.textContent = canvas.toDataURL("image/png"); document.documentElement.setAttribute("data-export", "ready"); }
      catch (e) { out.textContent = "ERROR " + e.message; document.documentElement.setAttribute("data-export", "error"); }
      document.documentElement.setAttribute("data-model", sum.model === ALL ? "all" : sum.model);
    }
  }

  function toBlob() {
    return new Promise(function (resolve, reject) {
      try { canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error("toBlob failed")); }, "image/png"); }
      catch (e) { reject(e); }
    });
  }

  function flash(btn, msg) {
    var old = btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", old);
    btn.textContent = msg;
    clearTimeout(btn._t);
    btn._t = setTimeout(function () { btn.textContent = old; }, 1600);
  }

  function wire() {
    var sel = $("model");
    sel.innerHTML = "";
    var oa = document.createElement("option"); oa.value = ALL; oa.textContent = "All Arceus · " + data.games.length; sel.appendChild(oa);
    modelList(data).forEach(function (m) {
      var o = document.createElement("option"); o.value = m.label;
      o.textContent = m.label + (m.label === data.active ? " (live)" : "") + " · " + m.n;
      sel.appendChild(o);
    });
    sel.value = state.model;
    sel.onchange = function () { state.model = sel.value; update(); };

    document.querySelectorAll("[data-seg]").forEach(function (b) {
      var key = b.getAttribute("data-seg"), val = b.getAttribute("data-val");
      b.setAttribute("aria-pressed", String(state[key] === val));
      b.onclick = function () {
        state[key] = val;
        document.querySelectorAll('[data-seg="' + key + '"]').forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        update();
      };
    });
    var grp = $("group");
    grp.setAttribute("aria-checked", String(state.group));
    grp.onclick = function () { state.group = !state.group; grp.setAttribute("aria-checked", String(state.group)); update(); };

    $("dl").onclick = function () {
      var btn = this;
      toBlob().then(function (b) {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(b); a.download = fileName();
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        flash(btn, "Saved ✓");
      }).catch(function (e) { flash(btn, "Export failed"); console.error(e); });
    };
    var cp = $("copy");
    if (!(navigator.clipboard && window.ClipboardItem)) cp.hidden = true;
    cp.onclick = function () {
      var btn = this;
      navigator.clipboard.write([new ClipboardItem({ "image/png": toBlob() })])
        .then(function () { flash(btn, "Copied ✓"); })
        .catch(function (e) { flash(btn, "Copy blocked"); console.error(e); });
    };
  }

  function update() { syncUrl(); render(); }

  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var faces = ["400 12px Inter", "500 12px Inter", "600 12px Inter", "700 12px Inter", '400 12px "JetBrains Mono"', '500 12px "JetBrains Mono"'];
    var all = Promise.all(faces.map(function (f) { return document.fonts.load(f).catch(function () {}); }));
    return Promise.race([all, new Promise(function (r) { setTimeout(r, 5000); })]);
  }

  Promise.all([loadData(), fontsReady()]).then(function (res) {
    data = res[0];
    state.model = resolveModel(data, state.model);
    if (!EXPORT) wire();
    update();
  });
})();
