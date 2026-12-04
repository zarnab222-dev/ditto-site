(function () {
  "use strict";

  var GIST = "https://gist.githubusercontent.com/zarnab222-dev/5ed601b0816b7f3a5fa5ff536b476f75/raw/";
  var TARGET = 2000;
  var REFRESH_MS = 60000;

  /* Static, issue-sourced context for each model generation. */
  var MODEL_META = {
    "Ditto 2-large":     { exp: "Exp 05", chg: "6L×384d scale-up, 38.4M PPO decisions" },
    "Ditto 2.1-large":   { exp: "Exp 06", chg: "8h continuation, LR restart, PFSP-32" },
    "Ditto 2.1-large-s": { exp: "Eng 3",  chg: "2.1-large + live CRN-PIMC search" },
    "Ditto 3-large-s":   { exp: "Exp 07", chg: "46-deck meta pool + repaired search" },
    "Ditto 4-large":     { exp: "Exp 08", chg: "146-deck pool, PPO + ExIt, greedy" },
    "Ditto 5":           { exp: "Exp 11", chg: "Tick–tock league, HammerPult specialist" },
    "Ditto 5.1":         { exp: "Exp 13", chg: "Tock #2 vs exploiter-v3b league" },
    "Ditto 5.2":         { exp: "Exp 14", chg: "90u Tick #3 → Tock #3 league" }
  };

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n, d) {
    if (n === null || n === undefined || isNaN(n)) return "—";
    return Number(n).toLocaleString("en-US", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  };
  var sign = function (n, d) { return (n > 0 ? "+" : n < 0 ? "−" : "±") + fmt(Math.abs(n), d); };
  var esc = function (s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var short = function (m) { return String(m || "").replace(/^Ditto\s+/, ""); };
  var ago = function (iso) {
    var t = Date.parse(iso);
    if (!t) return { txt: "", min: Infinity };
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    var txt = m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago";
    return { txt: "updated " + txt, min: m };
  };

  /* ---------- whitelist normalisers (mirror tools/build_snapshot.py) ---------- */
  function pick(o, keys) { var r = {}; o = o || {}; keys.forEach(function (k) { r[k] = o[k]; }); return r; }
  function normLive(l) {
    var e = l.elo_tracker || {}, cal = e.calibration || {}, m = l.match || {}, feed = l.feed || [];
    var side = function (s) { return pick(s, ["prizes", "deckCount", "handCount"]); };
    return {
      updated_utc: l.updated_utc, state: l.state, mode: l.mode, deck: l.deck,
      active_model: pick(l.active_model, ["model_label", "checkpoint_update", "checkpoint_sha256"]),
      opponent_archetype: l.opponent_archetype, win_prob: l.win_prob,
      inference_ms: feed.length ? feed[0].inference_ms : null,
      match: { turn: m.turn, went: m.went, you: side(m.you), opponent: side(m.opponent) },
      totals: l.totals,
      elo: {
        current: e.current_elo, peak: e.peak_elo, peak_model: e.peak_elo_model, arceus_games: e.arceus_games,
        by_model: e.by_model || [], per_model: cal.per_model || {},
        history: (e.history || []).map(function (h) {
          return pick(h, ["n", "at", "model", "winner", "opp", "opp_elo", "elo", "elo_after", "delta", "status"]);
        })
      }
    };
  }
  function normMetrics(m) {
    var p = (m.ppo || {}).latest || {};
    return {
      updated_utc: m.updated_utc, run_name: m.run_name,
      status: pick(m.status, ["phase", "preset", "elapsed_min", "budget_min"]),
      gpu: pick(m.gpu, ["name", "util_pct"]),
      ppo: pick(p, ["update", "total_decisions", "dec_per_s", "entropy", "approx_kl", "clip_frac", "anchor_wr", "lr"])
    };
  }

  /* Ditto 6: whitelisted display fields only (mirror tools/build_snapshot.py sanitize_ditto6). */
  function normD6(d) {
    var s = d.stage2b || {};
    return {
      updated_utc: d.updated_utc, stage_label: s.stage_label, issue: s.issue,
      arms: (s.arms || []).map(function (a) {
        var c = a.cell || {}, L = c.latest || {};
        return { id: a.id, status: c.status, u: L.u != null ? L.u : c.updates, target_u: a.target_updates, dec: L.dec != null ? L.dec : c.total_decisions, dec_s: L.dec_s };
      })
    };
  }
  /* The active Ditto 6 run. The feed's continuation block reports whichever stage the publisher sees;
     while it still reports an archived stage, the active run has no data yet. */
  var D6_ACTIVE = { stage: "stage 2e", title: "100M scale-up", u0: 775, u1: 1288, dec1: 100007936 };
  var D6_ARCHIVED = ["phase 0", "phase 1", "phase 2", "stage 2b", "stage 2c", "stage 2d"];
  function d6Run() {
    var D = data.d6, label = D && String(D.stage_label || "").toLowerCase();
    if (!D || !label || D6_ARCHIVED.indexOf(label) >= 0) return { live: false, stage: D6_ACTIVE.stage, D: D };
    var a = (D.arms || [])[0] || {};
    return { live: true, stage: label, D: D, arm: a };
  }
  function d6Text() {
    var R = d6Run();
    if (!R.live) return R.stage + " · " + D6_ACTIVE.title + " · awaiting first update";
    var a = R.arm, t = [R.stage];
    if (a.u != null) t.push("update " + a.u + "/" + (a.target_u || D6_ACTIVE.u1));
    if (a.dec != null) t.push(fmt(a.dec / 1e6, 1) + "M decisions");
    if (a.dec_s != null) t.push(fmt(a.dec_s) + " dec/s");
    if (a.status) t.push(String(a.status).toLowerCase());
    return t.join(" · ");
  }

  var snap = window.DITTO_SNAPSHOT || { live: null, metrics: null, ditto6: null };
  var data = { live: snap.live, metrics: snap.metrics, d6: snap.ditto6 || null, src: "snapshot" };

  /* ---------- KPIs ---------- */
  function renderKpis() {
    var L = data.live; if (!L) return;
    var e = L.elo;
    $("k-elo").textContent = fmt(e.current);
    $("k-elo-s").textContent = L.active_model && L.active_model.model_label ? L.active_model.model_label + " live" : "";
    $("k-peak").textContent = fmt(e.peak);
    $("k-peak-s").textContent = e.peak_model || "";
    $("k-gap").textContent = e.current ? fmt(Math.max(0, TARGET - e.current)) : "—";
    var w = 0, l = 0;
    e.by_model.forEach(function (r) { w += r.wins || 0; l += r.losses || 0; });
    $("k-games").textContent = fmt(e.arceus_games || w + l);
    $("k-games-s").textContent = w + l ? w + "–" + l + " W–L" : "";
  }

  function renderExpKpi() {
    var X = (window.DITTO_LEDGER || []).filter(function (r) { return r.cat !== "eng"; });
    var c = function (v) { return X.filter(function (r) { return r.v === v; }).length; };
    var n6 = X.filter(function (r) { return r.ln === "d6"; }).length;
    $("k-exp").textContent = X.length;
    $("k-exp-s").textContent = n6 + " ditto 6 · " + c("promoted") + " promoted";
  }

  /* ---------- status strip ---------- */
  function trainingModel(M) {
    var s = (M.status && M.status.preset) || M.run_name || "";
    var mm = s.match(/Ditto\s+\d+(?:\.\d+)?(?:-[a-z]+)?/i);
    return mm ? mm[0] : null;
  }
  function renderStatus() {
    var L = data.live, M = data.metrics;
    var R = d6Run();
    $("s-d6").textContent = d6Text();
    if (R.D) {
      var a6 = ago(R.D.updated_utc), st6 = R.live ? String(R.arm.status || "") : "";
      $("s-d6-t").textContent = a6.txt + (a6.min > 30 ? " (stale)" : "");
      $("d-d6").className = "dot" + (R.live && a6.min <= 30 && /train|run/i.test(st6) ? " on" : "");
    }
    if (L) {
      var a = ago(L.updated_utc), am = L.active_model || {}, m = L.match || {};
      var stale = a.min > 30;
      var parts = [];
      if (L.state === "playing") {
        parts.push((am.model_label || "Ditto") + (am.checkpoint_update ? " u" + am.checkpoint_update : "") + (am.checkpoint_sha256 ? " · " + String(am.checkpoint_sha256).slice(0, 8) : ""));
        parts.push("vs " + (L.opponent_archetype || "unknown archetype"));
        if (m.turn) parts.push("turn " + m.turn);
        if (m.you && m.opponent && m.you.prizes != null) parts.push("prizes left " + m.you.prizes + "–" + m.opponent.prizes);
        if (L.win_prob != null) parts.push("value est. " + Math.round(L.win_prob * 100) + "%");
      } else {
        parts.push(String(L.state || "idle").replace(/[^a-z_ -]/gi, "").replace(/_/g, " "));
        if (am.model_label) parts.push(am.model_label + (am.checkpoint_update ? " u" + am.checkpoint_update : ""));
      }
      $("s-live").textContent = parts.join(" · ");
      $("s-live-t").textContent = a.txt + (stale ? " (stale)" : "");
      $("d-live").className = "dot" + (L.state === "playing" && !stale ? " on" : "");
    }
    if (M) {
      var b = ago(M.updated_utc), st = M.status || {}, p = M.ppo || {};
      var exp = (String(M.run_name || "").match(/Exp\s*#?\s*(\d+)/i) || [])[1];
      var ph = (String(st.phase || "").match(/phase\s*(\d)/i) || [])[1];
      var tgt = (String(st.preset || "").match(/(\d+)u\b/) || [])[1];
      var tp = [];
      if (exp) tp.push("Exp " + (exp.length < 2 ? "0" + exp : exp) + (ph ? " · phase " + ph : ""));
      var tm = trainingModel(M); if (tm) tp.push(tm);
      if (p.update != null) tp.push("update " + p.update + (tgt ? "/" + tgt : ""));
      if (p.total_decisions != null) tp.push(fmt(p.total_decisions / 1e6, 2) + "M decisions");
      if (p.dec_per_s != null) tp.push(fmt(p.dec_per_s) + " dec/s");
      if (M.gpu && M.gpu.name) tp.push(String(M.gpu.name).replace(/^NVIDIA\s+/, "").replace(/-SXM4/, ""));
      if (st.elapsed_min != null && st.budget_min) tp.push(fmt(st.elapsed_min) + "/" + fmt(st.budget_min) + " min");
      $("s-train").textContent = tp.join(" · ") || "idle";
      var bstale = b.min > 30;
      $("s-train-t").textContent = b.txt + (bstale ? " (stale)" : "");
      $("d-train").className = "dot" + (!bstale && /phase/i.test(st.phase || "") && !/fail|done|complete/i.test(st.phase || "") ? " on" : "");
    }
  }

  /* ---------- Fig 1: Elo chart ---------- */
  var chartState = null;
  function games() {
    var h = (data.live && data.live.elo.history) || [];
    return h.filter(function (g) { return g.status === "completed" && g.elo_after != null; });
  }
  function renderChart() {
    var el = $("chart"); if (!data.live) return;
    var G = games(); if (!G.length) return;
    var W = el.clientWidth, H = el.clientHeight;
    var narrow = W < 560;
    var ml = narrow ? 34 : 40, mr = narrow ? 6 : 12, mt = 26, mb = 22;
    var iw = W - ml - mr, ih = H - mt - mb;
    var vals = [G[0].elo]; G.forEach(function (g) { vals.push(g.elo_after); });
    var cur = data.live.elo.current; if (cur) vals.push(cur);
    var lo = Math.floor((Math.min.apply(null, vals) - 10) / 25) * 25;
    var hi = Math.ceil((Math.max.apply(null, vals) + 10) / 25) * 25;
    var n = G.length;
    var x = function (i) { return ml + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw); };
    var y = function (v) { return mt + (1 - (v - lo) / (hi - lo)) * ih; };
    var step = n > 1 ? iw / (n - 1) : iw;
    var s = [];
    s.push('<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true">');
    // bands
    var bands = [], start = 0;
    for (var i = 1; i <= n; i++) {
      if (i === n || G[i].model !== G[start].model) { bands.push({ m: G[start].model, a: start, b: i - 1 }); start = i; }
    }
    bands.forEach(function (bd, k) {
      var x0 = k === 0 ? ml : x(bd.a) - step / 2, x1 = k === bands.length - 1 ? ml + iw : x(bd.b) + step / 2;
      if (k % 2 === 0) s.push('<rect class="band" x="' + x0.toFixed(1) + '" y="' + mt + '" width="' + (x1 - x0).toFixed(1) + '" height="' + ih + '"/>');
      if (k > 0) s.push('<line class="band-sep" x1="' + x0.toFixed(1) + '" x2="' + x0.toFixed(1) + '" y1="' + (mt - 18) + '" y2="' + (mt + ih) + '"/>');
      var lab = short(bd.m), lw = lab.length * 6.2 + 8;
      if (x1 - x0 >= lw) s.push('<text class="band-l" x="' + (x0 + 4).toFixed(1) + '" y="' + (mt - 8) + '">' + esc(lab) + "</text>");
    });
    // grid + y axis
    var gstep = (hi - lo) > 200 ? 50 : 25;
    for (var v = lo; v <= hi; v += gstep) {
      s.push('<line class="grid" x1="' + ml + '" x2="' + (ml + iw) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '"/>');
      s.push('<text class="axis" x="' + (ml - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + fmt(v) + "</text>");
    }
    // x axis ticks
    var xt = narrow ? 50 : 25;
    for (var t = 0; t < n; t += xt) {
      s.push('<text class="axis" x="' + x(t).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="' + (t === 0 ? "start" : "middle") + '">' + (t === 0 ? "Game 1" : t) + "</text>");
    }
    // peak
    var pk = data.live.elo.peak;
    if (pk) {
      s.push('<line class="peak" x1="' + ml + '" x2="' + (ml + iw) + '" y1="' + y(pk).toFixed(1) + '" y2="' + y(pk).toFixed(1) + '"/>');
      s.push('<text class="peak-l" x="' + (ml + iw) + '" y="' + (y(pk) - 5).toFixed(1) + '" text-anchor="end">Peak ' + fmt(pk) + "</text>");
    }
    // line
    var d = "M" + x(0).toFixed(1) + "," + y(G[0].elo).toFixed(1);
    G.forEach(function (g, i) { d += "L" + x(i).toFixed(1) + "," + y(g.elo_after).toFixed(1); });
    s.push('<path class="line" d="' + d + '"/>');
    // dots
    var r = narrow ? 1.6 : Math.min(3, Math.max(1.8, step * 0.32));
    G.forEach(function (g, i) {
      var won = g.winner === "you";
      s.push('<circle class="' + (won ? "w" : "l") + '" cx="' + x(i).toFixed(1) + '" cy="' + y(g.elo_after).toFixed(1) + '" r="' + (won ? r : r * 0.9).toFixed(2) + '"/>');
    });
    s.push('<line class="xh" id="xh" x1="0" x2="0" y1="' + mt + '" y2="' + (mt + ih) + '" visibility="hidden"/>');
    s.push('<circle class="hl" id="hl" r="4.5" cx="0" cy="0" visibility="hidden"/>');
    s.push("</svg>");
    el.innerHTML = s.join("");
    chartState = { G: G, x: x, y: y, ml: ml, iw: iw, n: n };
    var last = G[n - 1];
    $("elo-meta").textContent = n + " games · " + fmt(G[0].elo) + " → " + fmt(last.elo_after);
    el.setAttribute("aria-label", "Live Arceus League Elo over " + n + " Ranked games, from " + G[0].elo + " to " + last.elo_after + ", peak " + pk + ", segmented by model generation.");
  }
  function hover(ev) {
    if (!chartState) return;
    var el = $("chart"), rect = el.getBoundingClientRect(), cs = chartState;
    var px = ev.clientX - rect.left;
    var i = Math.round(((px - cs.ml) / cs.iw) * (cs.n - 1));
    if (i < 0 || i >= cs.n || px < cs.ml - 10 || px > cs.ml + cs.iw + 10) return unhover();
    var g = cs.G[i], cx = cs.x(i), cy = cs.y(g.elo_after);
    var xh = $("xh"), hl = $("hl");
    xh.setAttribute("x1", cx); xh.setAttribute("x2", cx); xh.setAttribute("visibility", "visible");
    hl.setAttribute("cx", cx); hl.setAttribute("cy", cy); hl.setAttribute("visibility", "visible");
    var won = g.winner === "you";
    var tip = $("tip");
    tip.innerHTML = "<b>Game " + (i + 1) + "</b> · " + esc(g.model) +
      "<br>" + (won ? "Win" : "Loss") + " vs " + esc(g.opp || "unknown") + (g.opp_elo ? " <span class=t2>(" + fmt(g.opp_elo) + ")</span>" : "") +
      "<br>" + fmt(g.elo) + " → <b>" + fmt(g.elo_after) + "</b> <span class=t2>(" + (g.delta != null ? sign(g.delta) : "—") + ")</span>" +
      (g.at ? "<br><span class=t2>" + new Date(g.at * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC</span>" : "");
    tip.hidden = false;
    var tw = tip.offsetWidth, th = tip.offsetHeight;
    var tx = rect.left + cx + 12; if (tx + tw > window.innerWidth - 8) tx = rect.left + cx - tw - 12;
    var ty = rect.top + cy - th - 10; if (ty < 8) ty = rect.top + cy + 14;
    tip.style.left = Math.max(8, tx) + "px"; tip.style.top = ty + "px";
  }
  function unhover() {
    $("tip").hidden = true;
    var xh = $("xh"), hl = $("hl");
    if (xh) xh.setAttribute("visibility", "hidden");
    if (hl) hl.setAttribute("visibility", "hidden");
  }
  function renderGameLog() {
    var G = games(), rows = [];
    for (var i = G.length - 1; i >= 0; i--) {
      var g = G[i], won = g.winner === "you";
      rows.push("<tr><td>" + (i + 1) + "</td><td>" + esc(short(g.model)) + "</td><td>" + esc(g.opp || "—") + '</td><td class="r">' + fmt(g.opp_elo) +
        "</td><td>" + (won ? "W" : "L") + '</td><td class="r">' + fmt(g.elo_after) + '</td><td class="r ' + (g.delta > 0 ? "pos" : g.delta < 0 ? "neg" : "") + '">' + (g.delta != null ? sign(g.delta) : "—") + "</td></tr>");
    }
    document.querySelector("#gamelog tbody").innerHTML = rows.join("");
  }

  /* ---------- Fig 2: ladder ---------- */
  function renderLadder() {
    var L = data.live; if (!L) return;
    var active = L.active_model && L.active_model.model_label;
    var rows = [];
    var models = L.elo.by_model.slice();
    var tm = data.metrics && trainingModel(data.metrics);
    models.forEach(function (r) {
      var c = L.elo.per_model[r.model_label] || {};
      var meta = MODEL_META[r.model_label] || {};
      var g = (r.wins || 0) + (r.losses || 0) + (r.draws || 0);
      var wr = g ? (r.wins / g) * 100 : null;
      rows.push('<tr class="' + (r.model_label === active ? "cur" : "") + '"><td>' + esc(r.model_label) +
        (r.model_label === active ? '<span class="tag">live</span>' : "") + '</td><td class="r">' + fmt(g) + '</td><td class="r">' + r.wins + "–" + r.losses +
        '</td><td class="r">' + (wr != null ? fmt(wr, 1) + "%" : "—") + '</td><td class="r">' + fmt(c.perf_elo) +
        '</td><td class="r ci">' + (c.ci95 ? "[" + fmt(c.ci95[0]) + ", " + fmt(c.ci95[1]) + "]" : "—") +
        '</td><td class="r">' + fmt(r.peak_elo) + '</td><td class="r ' + (r.net_delta > 0 ? "pos" : r.net_delta < 0 ? "neg" : "") + '">' + sign(r.net_delta || 0) +
        '</td><td class="chg">' + esc([meta.exp, meta.chg].filter(Boolean).join(" · ") || "—") + "</td></tr>");
    });
    var known = models.some(function (r) { return r.model_label === tm; });
    if (tm && !known && data.metrics && data.metrics.ppo && data.metrics.ppo.update != null) {
      var meta = MODEL_META[tm] || {};
      var tgt = (String((data.metrics.status || {}).preset || "").match(/(\d+)u\b/) || [])[1];
      rows.push('<tr><td>' + esc(tm) + '<span class="tag">training</span></td><td class="r">—</td><td class="r">—</td><td class="r">—</td><td class="r">—</td><td class="r ci">—</td><td class="r">—</td><td class="r">—</td><td class="chg">' +
        esc([meta.exp, meta.chg].filter(Boolean).join(" · ")) + (tgt ? " · u" + data.metrics.ppo.update + "/" + tgt : "") + "</td></tr>");
    }
    document.querySelector("#ladder-t tbody").innerHTML = rows.join("");
  }

  /* ---------- Fig 3: ledger ---------- */
  var VLABEL = { promoted: "promoted", null: "null", failed: "failed gate", negative: "negative", running: "running", baseline: "baseline", merged: "merged", open: "open", parked: "parked", shipped: "shipped", active: "active" };
  var LINEAGE = [
    { ln: "d6", title: "ditto 6", note: "pure self-play from scratch · no Ditto 1–5 weights, pools or evals" },
    { ln: "", title: "ditto 1–5.2", note: "archived lineage · Ditto 5.2 sealed for one held-out check before phase 4" }
  ];
  var filter = "all", newest = true;
  function renderLedger() {
    var all = (window.DITTO_LEDGER || []).slice();
    var keep = function (r) {
      if (filter === "all") return true;
      if (filter === "eng") return r.cat === "eng";
      if (filter === "failed") return r.v === "failed" || r.v === "negative";
      return r.v === filter;
    };
    var M = data.metrics, prog = "";
    var runExp = parseInt((String((M && M.run_name) || "").match(/Exp\s*#?\s*(\d+)\b/i) || [])[1], 10);
    if (M && M.ppo && M.ppo.update != null) {
      var tgt = (String((M.status || {}).preset || "").match(/(\d+)u\b/) || [])[1];
      var tm = trainingModel(M);
      prog = (tm ? tm + ": " : "") + "update " + M.ppo.update + (tgt ? "/" + tgt : "") + " · " + fmt(M.ppo.total_decisions / 1e6, 2) + "M decisions · " + ago(M.updated_utc).txt;
    }
    var d6prog = d6Run().live ? d6Text() + (data.d6 ? " · " + ago(data.d6.updated_utc).txt : "") : "";
    var row = function (r) {
      var lp = r.live === "d6" ? d6prog : (r.live && prog && runExp === parseInt(r.id.replace(/\D/g, ""), 10) ? prog : "");
      return '<tr><td class="id">' + esc(r.id) + '</td><td class="dt">' + esc(r.d.slice(5).replace("-", "/")) + '</td><td class="mt">' + esc(r.m) +
        '</td><td class="res">' + esc(r.r) + (lp ? '<span class="liveprog">' + esc(lp) + "</span>" : "") +
        '</td><td class="vdc"><span class="vd ' + esc(r.v) + '">' + esc(VLABEL[r.v] || r.v) + '</span></td><td class="tk">' + esc(r.t) + "</td></tr>";
    };
    var html = LINEAGE.map(function (g) {
      var mine = all.filter(function (r) { return (r.ln || "") === g.ln; });
      var exps = mine.filter(function (r) { return r.cat !== "eng"; }), eng = mine.filter(function (r) { return r.cat === "eng"; });
      if (newest) { exps.reverse(); eng.reverse(); }
      var rs = exps.concat(eng).filter(keep);
      if (!rs.length) return "";
      return '<tr class="grp"><th colspan="6" scope="rowgroup"><b>' + esc(g.title) + "</b> <span>" + esc(g.note) + "</span></th></tr>" + rs.map(row).join("");
    }).join("");
    document.querySelector("#ledger-t tbody").innerHTML = html || '<tr><td colspan="6">no entries.</td></tr>';
  }

  /* ---------- Fig 4: system spec ---------- */
  function renderSpec() {
    var L = data.live, M = data.metrics;
    var am = (L && L.active_model) || {};
    var liveDps = M && M.ppo && M.ppo.dec_per_s;
    var spec = [
      ["simulator", "Vectorized C++ engine, continuous-refill slots: <span class=num>~62k</span> decisions/s raw rollout"],
      ["training throughput", "<span class=num>~2k</span> decisions/s end-to-end PPO on one A100-40GB" + (liveDps ? " (now: " + fmt(liveDps) + ")" : "")],
      ["policy network", "Atoms + SDPA transformer, 6L × 384d; <span class=num>10.65M</span> body / <span class=num>20.41M</span> params; 10.6 ms batch-1 CPU"],
      ["observation", "100% live-observable: <span class=num>322+</span> privileged simulator fields masked; card-ID and unknown-card dropout"],
      ["training", "Privileged DAgger from a <span class=num>26.8M</span> full-information teacher → PPO + PFSP → asymmetric PSRO-style tick–tock league (exploiter ↔ main)"],
      ["opponent field", "147-deck pool frozen by hash; <span class=num>77</span>-family field, weighted 50% online tournament / 50% Ranked"],
      ["evaluation", "Paired seat-swapped clusters, bootstrap 95% CI, pre-registered gates, fail-fast exit, sealed lockbox opponent"],
      ["live rating", "Opponent-adjusted Bradley–Terry Perf Elo per model; sim-to-live calibration anchor"],
      ["live execution", "Live client execution under the training mask; deterministic greedy policy; replay-verified input guards" + (L && L.inference_ms ? "; <span class=num>" + fmt(L.inference_ms) + " ms</span> last decision" : "")],
      ["checkpoint pinning", "SHA-256 pinned" + (am.checkpoint_sha256 ? ": " + esc(am.model_label || "") + " <code>" + esc(String(am.checkpoint_sha256).slice(0, 12)) + "</code>" : "") + "; provenance-bound eval reuse"]
    ];
    $("spec").innerHTML = spec.map(function (r) { return "<div><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>"; }).join("");
  }

  function renderSrc() {
    var L = data.live, M = data.metrics;
    $("src-state").textContent = (data.src === "live" ? "source: live feed" : "source: verified snapshot") +
      (data.d6 ? " · ditto 6 " + String(data.d6.updated_utc || "").replace("T", " ").replace("Z", " UTC") : "") +
      (L ? " · ranked " + String(L.updated_utc || "").replace("T", " ").replace("Z", " UTC") : "") +
      (M ? " · ditto 5 run " + String(M.updated_utc || "").replace("T", " ").replace("Z", " UTC") : "");
  }

  function renderAll() {
    renderKpis(); renderExpKpi(); renderStatus(); renderChart(); renderGameLog(); renderLadder(); renderLedger(); renderSpec(); renderSrc();
  }

  /* ---------- hydration ---------- */
  function get(name) {
    return fetch(GIST + name + "?t=" + Math.floor(Date.now() / 60000), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(name + " " + r.status);
      return r.json();
    });
  }
  function hydrate() {
    Promise.allSettled([get("live.json"), get("metrics.json"), get("ditto6.json")]).then(function (res) {
      var ok = false;
      if (res[0].status === "fulfilled") {
        try { var l = normLive(res[0].value); if (l.elo && l.elo.history.length) { data.live = l; ok = true; } } catch (e) {}
      }
      if (res[1].status === "fulfilled") {
        try { data.metrics = normMetrics(res[1].value); ok = true; } catch (e) {}
      }
      if (res[2].status === "fulfilled") {
        try { data.d6 = normD6(res[2].value); ok = true; } catch (e) {}
      }
      if (ok) data.src = "live";
      renderAll();
    });
  }

  /* ---------- events ---------- */
  document.querySelectorAll(".filters button[data-f]").forEach(function (b) {
    b.addEventListener("click", function () {
      filter = b.getAttribute("data-f");
      document.querySelectorAll(".filters button[data-f]").forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
      renderLedger();
    });
  });
  $("sort").addEventListener("click", function () {
    newest = !newest; this.textContent = newest ? "newest first" : "oldest first"; renderLedger();
  });
  var chart = $("chart");
  chart.addEventListener("pointermove", hover);
  chart.addEventListener("pointerdown", hover);
  chart.addEventListener("pointerleave", unhover);
  window.addEventListener("scroll", unhover, { passive: true });
  var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(renderChart, 120); });

  renderAll();
  hydrate();
  setInterval(hydrate, REFRESH_MS);
  setInterval(renderStatus, 30000);
})();
