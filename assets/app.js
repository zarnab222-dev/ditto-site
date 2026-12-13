(function () {
  "use strict";

  var GIST_LIVE = "https://gist.githubusercontent.com/zarnab222-dev/5ed601b0816b7f3a5fa5ff536b476f75/raw/live.json";
  var REFRESH_MS = 60000;
  var $ = function (id) { return document.getElementById(id); };

  function isDitto6(label, sha) {
    var s = String(label || "");
    var h = String(sha || "").toLowerCase();
    return /ditto\s*6/i.test(s) || /spec-[a-z]/i.test(s) ||
      h.indexOf("42f545cc") === 0 || h.indexOf("1463a870") === 0 ||
      h.indexOf("6c185879") === 0 || h.indexOf("9d5ab9cb") === 0;
  }

  function ago(iso) {
    var t = Date.parse(iso);
    if (!t) return "";
    var m = Math.max(0, Math.round((Date.now() - t) / 60000));
    return m < 1 ? "updated just now" : m < 60 ? "updated " + m + "m ago" : "updated " + Math.round(m / 60) + "h ago";
  }

  function render(L) {
    if (!L || typeof L !== "object") return;
    var games = Array.isArray(L.games) ? L.games : [];
    var d6 = games.filter(function (g) {
      return g && g.mode === "ranked" && g.status === "completed" &&
        (!g.bridge_quality || g.bridge_quality.status === "clean") &&
        isDitto6(g.model_label || g.model, g.checkpoint_sha256);
    });
    var w = 0, l = 0;
    d6.forEach(function (g) {
      if (g.winner === "you") w++;
      else if (g.winner === "opponent") l++;
    });

    var am = L.active_model || {};
    var activeD6 = isDitto6(am.model_label, am.checkpoint_sha256);
    var liveElo = activeD6 && L.ratings && L.ratings.you && typeof L.ratings.you.ladder2_elo === "number"
      ? L.ratings.you.ladder2_elo : null;
    if (liveElo === null) {
      for (var i = 0; i < d6.length; i++) {
        if (typeof d6[i].elo === "number") { liveElo = d6[i].elo; break; }
      }
    }

    $("d6-elo").textContent = liveElo !== null ? Math.round(liveElo).toLocaleString("en-US") : "—";
    $("d6-wl").textContent = (w + l) > 0 ? w + "–" + l : "—";
    $("d6-state").textContent = activeD6 && L.state ? String(L.state) : "idle";
    $("d6-age").textContent = ago(L.updated_utc);
  }

  function poll() {
    fetch(GIST_LIVE + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(render)
      .catch(function () {});
  }

  poll();
  setInterval(poll, REFRESH_MS);
})();
