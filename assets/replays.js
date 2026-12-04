/* ditto 6 replay viewer. static: reads /replays/manifest.json and one match file at a time. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var GLYPH = ['●', '■'];
  var ENERGY_KEY = {
    fire: 'R', water: 'W', grass: 'G', lightning: 'L', psychic: 'P', fighting: 'F',
    dark: 'D', darkness: 'D', metal: 'M', dragon: 'N', colorless: 'C', fairy: 'Y'
  };
  var ENERGY_LETTERS = 'RWGLPFDMNCY';

  var S = {
    manifest: null, art: {}, match: null, steps: [], vis: [], vi: 0,
    playing: false, timer: null, speed: 800,
    skip: true, hands: true, drawer: true,
    kinds: null, cache: {}, lastIdx: -1, loadToken: 0
  };

  function normName(s) {
    return String(s == null ? '' : s).replace(/[’'`]/g, "'").trim().toLowerCase();
  }
  function artOf(name) {
    return S.art[normName(name)] || null;
  }

  /* ---------- storage (per-viewer convenience only) ---------- */
  function store(k, v) { try { if (v === undefined) return localStorage.getItem('ditto-rp-' + k); localStorage.setItem('ditto-rp-' + k, v); } catch (e) { return null; } return null; }

  /* ---------- text helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pip(letter, cls) {
    var L = ENERGY_LETTERS.indexOf(letter) >= 0 ? letter : 'C';
    return '<span class="pip e-' + L + (cls ? ' ' + cls : '') + '" title="' + L + ' energy">' + L + '</span>';
  }
  function energyLetter(e) {
    if (!e) return 'C';
    var k = ENERGY_KEY[String(e.key || '').toLowerCase()];
    if (k) return k;
    var m = /\{([A-Z])\}/.exec(e.name || '');
    return m ? m[1] : 'C';
  }
  function plainLabel(label) {
    var s = String(label == null ? '' : label);
    if (s.charAt(0) === '{') {
      try {
        var o = JSON.parse(s);
        var what = o.type === 'EnergyCard' ? 'energy card' : (o.type ? String(o.type).toLowerCase() : 'target');
        var bits = [what];
        if (o.playerIndex != null) bits.push('P' + o.playerIndex + ' ' + (GLYPH[o.playerIndex] || ''));
        if (o.energyIndex != null) bits.push('energy #' + (o.energyIndex + 1));
        if (o.area != null) bits.push('zone ' + o.area + ' · slot ' + o.index);
        return bits.join(' · ');
      } catch (e) { return s; }
    }
    var m = /^Action#(\d+)$/.exec(s);
    if (m) return 'option #' + m[1] + ' (unlabeled)';
    return s;
  }
  /* label -> html with {X} energy tokens drawn as letter pips */
  function fmtLabel(label) {
    return esc(plainLabel(label)).replace(/\{([A-Z])\}/g, function (_, L) { return pip(L, 'sm'); });
  }
  function cardName(n) {
    return esc(n).replace(/\{([A-Z])\}/g, function (_, L) { return pip(L, 'sm'); });
  }
  function pct(x, d) { return (x * 100).toFixed(d == null ? 0 : d) + '%'; }
  function seatHTML(s) { return s === 0 || s === 1 ? '<span class="seat s' + s + '">' + GLYPH[s] + ' P' + s + '</span>' : ''; }

  /* ---------- card kinds, inferred from the replay's own board ---------- */
  /* accumulates across every replay loaded this session; a card never seen on the board stays untagged */
  var KINDS = { pokemon: {}, tool: {}, stadium: {} };
  function buildKinds(steps) {
    var k = KINDS;
    steps.forEach(function (st) {
      var b = st.board; if (!b) return;
      if (b.stadium && b.stadium.name) k.stadium[b.stadium.name] = 1;
      (b.players || []).forEach(function (p) {
        (p.active || []).concat(p.bench || []).forEach(function (m) {
          k.pokemon[m.name] = 1;
          (m.tools || []).forEach(function (t) { k.tool[t.name] = 1; });
        });
      });
    });
    return k;
  }
  function kindOf(name) {
    if (/Energy/.test(name)) return 'energy';
    if (S.kinds.pokemon[name]) return 'pokemon';
    if (S.kinds.tool[name]) return 'tool';
    if (S.kinds.stadium[name]) return 'stadium';
    return '';
  }

  /* ---------- board rendering ---------- */
  function monCard(m, seat, opts) {
    opts = opts || {};
    var hp = m.hp != null ? m.hp : (m.maxHp || 0) - (m.dmg || 0);
    var max = m.maxHp || hp || 1;
    var frac = Math.max(0, Math.min(1, hp / max));
    var a = artOf(m.name);
    var zAttr = a ? ' data-zoom="' + esc(a.lg || a.sm) + '" data-zname="' + esc(m.name) + '"' : '';
    var h = '<div class="card p' + seat + (opts.active ? ' active' : '') + (a ? ' has-art' : '') + (opts.hit ? ' hit' : '') + '"' + zAttr + ' title="' + esc(m.name) + ' · hp ' + hp + '/' + max + '">';
    if (m.new) h += '<span class="newt">new</span>';
    if (m.dmg > 0) h += '<span class="dmg" title="damage">' + m.dmg + '</span>';
    if (a) {
      h += '<div class="artbox"><img src="' + esc(a.sm) + '" alt="' + esc(m.name) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer">';
      if (m.energies && m.energies.length) {
        h += '<div class="ens">' + m.energies.map(function (e) { return pip(energyLetter(e)); }).join('') + '</div>';
      }
      h += '</div>';
      h += '<div class="hud">';
      h += '<div class="hpl"><span>' + esc(m.name) + '</span><span><b>' + hp + '</b><span class="mx">/' + max + '</span></span></div>';
      h += '<div class="hpbar' + (frac <= 1 / 3 ? ' low' : '') + '"><i style="width:' + (frac * 100).toFixed(1) + '%"></i></div>';
      if (opts.status && opts.status.length) {
        h += '<div class="sts">' + opts.status.map(function (s) { return '<span class="st-pill">' + esc(s) + '</span>'; }).join('') + '</div>';
      }
      if (m.tools && m.tools.length) h += '<div class="tool" title="' + esc(m.tools.map(function (t) { return t.name; }).join(', ')) + '">' + esc(m.tools.map(function (t) { return t.name; }).join(', ')) + '</div>';
      h += '</div>';
    } else {
      h += '<div class="nm">' + cardName(m.name) + '</div>';
      h += '<div class="hpl"><span>hp</span><span><b>' + hp + '</b><span class="mx"> / ' + max + '</span></span></div>';
      h += '<div class="hpbar' + (frac <= 1 / 3 ? ' low' : '') + '"><i style="width:' + (frac * 100).toFixed(1) + '%"></i></div>';
      if (opts.status && opts.status.length) {
        h += '<div class="sts">' + opts.status.map(function (s) { return '<span class="st-pill">' + esc(s) + '</span>'; }).join('') + '</div>';
      }
      if (m.tools && m.tools.length) h += '<div class="tool" title="' + esc(m.tools.map(function (t) { return t.name; }).join(', ')) + '">' + esc(m.tools.map(function (t) { return t.name; }).join(', ')) + '</div>';
      h += '<div class="ens">' + (m.energies || []).map(function (e) { return pip(energyLetter(e)); }).join('') + '</div>';
    }
    return h + '</div>';
  }

  function handCards(hand, hidden) {
    if (!hand.length) return '<div class="hand-empty">empty hand</div>';
    if (hidden) {
      return '<div class="hand" aria-label="' + hand.length + ' hidden cards">' + hand.map(function () { return '<div class="mc back"><span>?</span></div>'; }).join('') + '</div>';
    }
    return '<div class="hand">' + hand.map(function (c) {
      var a = artOf(c.name);
      if (a) {
        return '<div class="mc has-art" data-zoom="' + esc(a.lg || a.sm) + '" data-zname="' + esc(c.name) + '" title="' + esc(c.name) + '"><img src="' + esc(a.sm) + '" alt="' + esc(c.name) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>';
      }
      var k = kindOf(c.name);
      if (k === 'energy') {
        var L = (/\{([A-Z])\}/.exec(c.name) || [])[1] || 'C';
        var short = /^Basic \{[A-Z]\} Energy$/.test(c.name) ? 'basic' : esc(c.name);
        return '<div class="mc k-energy" title="' + esc(c.name) + '">' + pip(L) + '<span class="n">' + short + '</span></div>';
      }
      return '<div class="mc' + (k ? ' k-' + k : '') + '" title="' + esc(c.name) + '"><span class="k">' + (k === 'pokemon' ? 'pokémon' : k || '&nbsp;') + '</span><span class="n">' + esc(c.name) + '</span></div>';
    }).join('') + '</div>';
  }

  function prizePips(n, seat, unset) {
    var h = '<span class="prz s' + seat + '" aria-hidden="true">';
    for (var i = 0; i < 6; i++) h += '<i class="' + (!unset && i < n ? 'on' : '') + '"></i>';
    return h + '</span>';
  }

  function hitMap(prevB, b) {
    var hits = {};
    if (!prevB) return hits;
    [0, 1].forEach(function (p) {
      var a = prevB.players[p], c = b.players[p];
      if (!a || !c) return;
      function cmp(x, y, key) { if (x && y && x.name === y.name && (y.dmg || 0) > (x.dmg || 0)) hits[key] = 1; }
      cmp((a.active || [])[0], (c.active || [])[0], p + 'a');
      (c.bench || []).forEach(function (m, i) { cmp((a.bench || [])[i], m, p + 'b' + i); });
    });
    return hits;
  }

  function renderSide(seat, st, hits) {
    var b = st.board, p = b.players[seat] || {};
    var m = S.match;
    var deckName = seat === 0 ? m.deck0Name : m.deck1Name;
    var acting = st.seat === seat;
    var unset = b.turn === 0 && !p.prizes;
    var h = '<div class="meta">';
    h += '<div class="who"><span class="seat s' + seat + '">' + GLYPH[seat] + ' P' + seat + '</span>' + (acting ? '<span class="acting-tag">to act</span>' : '') + '</div>';
    h += '<div class="deck">' + esc(deckName) + '</div>';
    h += '<div class="row"><span>prizes</span><span>' + prizePips(p.prizes || 0, seat, unset) + ' <b>' + (unset ? '—' : p.prizes) + '</b></span></div>';
    h += '<div class="row"><span>deck</span><b>' + (p.deckCount != null ? p.deckCount : '—') + '</b></div>';
    h += '<div class="row"><span>hand</span><b>' + (p.hand || []).length + '</b></div>';
    var recent = (p.discardRecent || []).slice().reverse();
    h += '<div class="disc"><div class="row"><span>discard</span><b>' + (p.discardCount || 0) + '</b></div>';
    var dtArt = p.discardTop ? artOf(p.discardTop.name) : null;
    var dtZoom = dtArt ? ' data-zoom="' + esc(dtArt.lg || dtArt.sm) + '" data-zname="' + esc(p.discardTop.name) + '"' : '';
    h += p.discardTop ? '<span class="chip"' + dtZoom + ' title="recent: ' + esc(recent.join(' · ')) + '">' + cardName(p.discardTop.name) + '</span>' : '<span class="chip muted">empty</span>';
    h += '</div></div>';

    var act = (p.active || [])[0];
    h += '<div class="zone-active"><p class="zlabel">active</p>' + (act ? monCard(act, seat, { active: true, status: p.status, hit: hits[seat + 'a'] }) : '<div class="slot active">no active</div>') + '</div>';

    h += '<div class="zone-bench"><p class="zlabel">bench ' + (p.bench || []).length + '/5</p><div class="row5">';
    for (var i = 0; i < 5; i++) {
      var bm = (p.bench || [])[i];
      h += bm ? monCard(bm, seat, { hit: hits[seat + 'b' + i] }) : '<div class="slot">·</div>';
    }
    h += '</div></div>';

    var hidden = seat === 1 && !S.hands;
    h += '<div class="zone-hand"><p class="zlabel">hand ' + (p.hand || []).length + (hidden ? ' · hidden' : '') + '</p>' + handCards(p.hand || [], hidden) + '</div>';

    var el = $('side-' + seat);
    el.innerHTML = h;
    el.classList.toggle('acting', acting);
  }

  function chosenProb(st) {
    for (var i = 0; i < (st.topActions || []).length; i++) if (st.topActions[i].chosen) return st.topActions[i].prob;
    return null;
  }

  function renderMid(st) {
    var b = st.board;
    var over = st.promptType === 'Terminal';
    var turn = b.turn === 0 ? 'setup' : 'T' + b.turn;
    var cp = chosenProb(st);
    var h = '<div class="tb" title="turn">' + turn + '</div>';
    h += '<div class="act">';
    h += '<div class="prompt">' + (over ? '<span>game over</span>' : seatHTML(st.seat) + '<span>' + esc(st.promptType) + ' · ' + esc(st.promptContext) + '</span><span>' + st.nLegal + ' legal</span>' + (st.nLegal <= 1 ? '<span class="forced">forced</span>' : '')) + '</div>';
    h += '<div class="chosen' + (over ? ' over' : '') + '">' + fmtLabel(st.chosenLabel) + (cp != null && !over ? '<span class="pr">p ' + pct(cp, cp < 0.995 && cp > 0.005 ? 0 : 1) + '</span>' : '') + '</div>';
    h += '</div><div class="flags">';
    if (b.stadium && b.stadium.name) {
      var stArt = artOf(b.stadium.name);
      var stZoom = stArt ? ' data-zoom="' + esc(stArt.lg || stArt.sm) + '" data-zname="' + esc(b.stadium.name) + '"' : '';
      h += '<span class="flag stad"' + stZoom + '>' + esc(b.stadium.name) + '</span>';
    }
    if (b.turn > 0) {
      h += '<span class="flag' + (b.supporterPlayed ? ' used' : '') + '" title="supporter played this turn">supporter</span>';
      h += '<span class="flag' + (b.energyAttached ? ' used' : '') + '" title="energy attached this turn">energy</span>';
      h += '<span class="flag' + (b.retreated ? ' used' : '') + '" title="retreated this turn">retreat</span>';
    }
    $('mid').innerHTML = h + '</div>';
  }

  /* ---------- drawer ---------- */
  function renderPolicy(st) {
    var acts = (st.topActions || []).slice(0, 6);
    $('pol-meta').innerHTML = st.promptType === 'Terminal' ? 'final' : '<b>' + st.nLegal + '</b> legal · top ' + acts.length;
    if (!acts.length) { $('pol').innerHTML = '<li class="empty">no decision at this step</li>'; return; }
    $('pol').innerHTML = acts.map(function (a) {
      var p = Math.max(0, Math.min(1, a.prob || 0));
      var t = plainLabel(a.label);
      return '<li class="' + (a.chosen ? 'ch' : '') + '"><span class="lb" title="' + esc(t) + '">' + fmtLabel(a.label) + '</span><span class="pv">' + pct(p, p > 0 && p < 0.01 ? 1 : 0) + '</span><span class="bar"><i style="width:' + (p * 100).toFixed(1) + '%"></i></span></li>';
    }).join('');
  }

  function renderValue(st) {
    var over = st.promptType === 'Terminal';
    var h = 'P0 <b>' + pct(st.vP0) + '</b>';
    if (!over && (st.seat === 0 || st.seat === 1)) h += ' · ' + GLYPH[st.seat] + ' P' + st.seat + ' self <b>' + pct(st.vSeat) + '</b>';
    if (over) h += ' · final';
    $('v-read').innerHTML = h;
  }

  var WP = { w: 0, h: 150, ml: 30, mr: 6, mt: 14, mb: 4 };
  function wpX(i) { var n = Math.max(1, S.steps.length - 1); return WP.ml + (i / n) * (WP.w - WP.ml - WP.mr); }
  function wpY(v) { return WP.mt + (1 - v) * (WP.h - WP.mt - WP.mb); }

  function renderCurve() {
    var box = $('wp');
    if (!S.steps.length || !box.clientWidth) return;
    WP.w = box.clientWidth; WP.h = box.clientHeight || 150;
    var x0 = WP.ml, x1 = WP.w - WP.mr, y50 = wpY(0.5);
    var s = '<svg viewBox="0 0 ' + WP.w + ' ' + WP.h + '" aria-hidden="true">';
    s += '<rect class="zone0" x="' + x0 + '" y="' + wpY(1) + '" width="' + (x1 - x0) + '" height="' + (y50 - wpY(1)) + '"/>';
    s += '<rect class="zone1" x="' + x0 + '" y="' + y50 + '" width="' + (x1 - x0) + '" height="' + (wpY(0) - y50) + '"/>';
    [0, 0.25, 0.75, 1].forEach(function (v) { s += '<line class="grid" x1="' + x0 + '" x2="' + x1 + '" y1="' + wpY(v) + '" y2="' + wpY(v) + '"/>'; });
    s += '<line class="par" x1="' + x0 + '" x2="' + x1 + '" y1="' + y50 + '" y2="' + y50 + '"/>';
    [[1, '100%'], [0.5, '50%'], [0, '0%']].forEach(function (a) { s += '<text class="ax" x="' + (x0 - 5) + '" y="' + (wpY(a[0]) + 3.5) + '" text-anchor="end">' + a[1] + '</text>'; });
    // turn ticks
    var lastT = -1, lastLX = -99;
    S.steps.forEach(function (st, i) {
      var t = st.board.turn;
      if (t !== lastT && t > 0) {
        var x = wpX(i);
        s += '<line class="tt" x1="' + x + '" x2="' + x + '" y1="' + WP.mt + '" y2="' + wpY(0) + '"/>';
        if (x - lastLX > 22) { s += '<text class="tl" x="' + (x + 2) + '" y="' + (WP.mt - 4) + '">T' + t + '</text>'; lastLX = x; }
      }
      lastT = t;
    });
    s += '<text class="zl0" x="' + (x0 + 4) + '" y="' + (wpY(1) + 11) + '">● P0 favored</text>';
    s += '<text class="zl1" x="' + (x0 + 4) + '" y="' + (wpY(0) - 4) + '">■ P1 favored</text>';
    var d = S.steps.map(function (st, i) { return (i ? 'L' : 'M') + wpX(i).toFixed(1) + ' ' + wpY(st.vP0).toFixed(1); }).join('');
    s += '<path class="ln" d="' + d + '"/>';
    s += '<line class="hov" id="wp-hov" x1="0" x2="0" y1="' + WP.mt + '" y2="' + wpY(0) + '" visibility="hidden"/>';
    s += '<g id="wp-cur"></g></svg><div class="wp-tip" id="wp-tip" hidden></div>';
    box.innerHTML = s;
    renderCursor();
  }
  function renderCursor() {
    var g = document.getElementById('wp-cur');
    if (!g) return;
    var idx = S.vis[S.vi];
    if (idx == null) { g.innerHTML = ''; return; }
    var x = wpX(idx), y = wpY(S.steps[idx].vP0);
    g.innerHTML = '<line class="cur" x1="' + x + '" x2="' + x + '" y1="' + WP.mt + '" y2="' + wpY(0) + '"/><circle class="curd" cx="' + x + '" cy="' + y + '" r="4"/>';
  }
  function curveIndexAt(clientX) {
    var r = $('wp').getBoundingClientRect();
    var n = S.steps.length - 1;
    var t = (clientX - r.left - WP.ml) / (WP.w - WP.ml - WP.mr);
    return Math.max(0, Math.min(n, Math.round(t * n)));
  }
  function nearestVis(idx) {
    var best = 0, bd = Infinity;
    for (var i = 0; i < S.vis.length; i++) {
      var d = Math.abs(S.vis[i] - idx);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /* ---------- move log ---------- */
  function buildLog() {
    var prevT = null;
    $('log').innerHTML = S.vis.map(function (idx, vi) {
      var st = S.steps[idx], t = st.board.turn;
      var cp = chosenProb(st);
      var cls = t !== prevT && vi > 0 ? 'tstart' : '';
      prevT = t;
      return '<li data-vi="' + vi + '" class="' + cls + '"><span class="t">' + (t === 0 ? 'set' : 'T' + t) + '</span>' +
        (st.seat >= 0 ? seatHTML(st.seat) : '<span class="seat">end</span>') +
        '<span class="l" title="' + esc(plainLabel(st.chosenLabel)) + '">' + fmtLabel(st.chosenLabel) + '</span>' +
        '<span class="p">' + (cp != null && st.promptType !== 'Terminal' ? pct(cp) : '') + '</span></li>';
    }).join('');
    var forced = S.steps.length - S.vis.length;
    $('log-meta').textContent = S.vis.length + ' shown' + (S.skip && forced ? ' · ' + forced + ' forced hidden' : '');
  }
  function syncLog() {
    var log = $('log');
    var prev = log.querySelector('li.on');
    if (prev) prev.classList.remove('on');
    var li = log.querySelector('li[data-vi="' + S.vi + '"]');
    if (!li) return;
    li.classList.add('on');
    if (log.offsetParent !== null) {
      var top = li.offsetTop - log.clientHeight / 2 + li.offsetHeight / 2;
      log.scrollTop = Math.max(0, top);
    }
  }

  /* ---------- step navigation ---------- */
  function computeVis() {
    var last = S.steps.length - 1;
    S.vis = [];
    S.steps.forEach(function (st, i) {
      if (!S.skip || st.nLegal > 1 || i === last || st.promptType === 'Terminal') S.vis.push(i);
    });
    var sc = $('scrub');
    sc.max = String(Math.max(0, S.vis.length - 1));
  }

  function render() {
    var idx = S.vis[S.vi];
    var st = S.steps[idx];
    if (!st) return;
    var prevIdx = S.lastIdx;
    var adjacent = prevIdx >= 0 && idx > prevIdx && idx - prevIdx <= 3;
    var hits = adjacent ? hitMap(S.steps[prevIdx].board, st.board) : {};
    renderSide(1, st, hits);
    renderMid(st);
    renderSide(0, st, hits);
    renderPolicy(st);
    renderValue(st);
    renderCursor();
    syncLog();
    $('scrub').value = String(S.vi);
    $('pos').textContent = 'step ' + (idx + 1) + ' / ' + S.steps.length;
    S.lastIdx = idx;
    writeHash();
  }

  function go(vi) {
    if (!S.vis.length) return;
    S.vi = Math.max(0, Math.min(S.vis.length - 1, vi));
    render();
  }
  function nextTurn() {
    var cur = S.steps[S.vis[S.vi]].board.turn;
    for (var i = S.vi + 1; i < S.vis.length; i++) {
      if (S.steps[S.vis[i]].board.turn > cur) return go(i);
    }
    go(S.vis.length - 1);
  }

  function setPlaying(on) {
    S.playing = on;
    clearTimeout(S.timer);
    var b = $('b-play');
    b.textContent = on ? '⏸ pause' : '▶ play';
    b.setAttribute('aria-label', on ? 'pause' : 'play');
    if (on) {
      if (S.vi >= S.vis.length - 1) go(0);
      tick();
    }
  }
  function tick() {
    S.timer = setTimeout(function () {
      if (!S.playing) return;
      if (S.vi >= S.vis.length - 1) { setPlaying(false); return; }
      go(S.vi + 1);
      tick();
    }, S.speed);
  }

  /* ---------- hash deep links: #<match-id>/<step> ---------- */
  var hashTimer = null;
  function writeHash() {
    clearTimeout(hashTimer);
    hashTimer = setTimeout(function () {
      if (!S.match) return;
      var h = '#' + S.match.id + '/' + (S.vis[S.vi] + 1);
      if (location.hash !== h) { try { history.replaceState(null, '', h); } catch (e) { /* file:// or sandboxed */ } }
    }, 150);
  }
  function readHash() {
    var m = /^#([a-z0-9-]+)(?:\/(\d+))?$/.exec(location.hash || '');
    return m ? { id: m[1], step: m[2] ? parseInt(m[2], 10) - 1 : null } : {};
  }

  /* ---------- match loading ---------- */
  function matchSummary(mm, data) {
    var w = mm.winner;
    var fp = mm.finalPrizes || ['?', '?'];
    return '<b>' + esc(mm.title) + '</b>' +
      '<span>' + seatHTML(0) + ' ' + esc(mm.deck0Name) + ' <span class="sep">vs</span> ' + seatHTML(1) + ' ' + esc(mm.deck1Name) + '</span>' +
      (w === 0 || w === 1 ? '<span class="pill s' + w + '">' + GLYPH[w] + ' P' + w + ' wins</span>' : '<span class="pill">no result</span>') +
      '<span>' + mm.turns + ' turns · ' + mm.decisions + ' decisions · prizes left ' + fp[0] + '–' + fp[1] + ' · seed ' + mm.seed + (data && data.censored ? ' · censored' : '') + '</span>';
  }

  function loadMatch(id, stepIdx) {
    var mm = null;
    S.manifest.matches.forEach(function (m) { if (m.id === id) mm = m; });
    if (!mm) mm = S.manifest.matches[0];
    $('match').value = mm.id;
    setPlaying(false);
    var token = ++S.loadToken;
    $('match-sum').innerHTML = matchSummary(mm) + '<span class="muted">loading…</span>';
    var p = S.cache[mm.id] ? Promise.resolve(S.cache[mm.id]) : fetch(mm.file).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
    p.then(function (data) {
      if (token !== S.loadToken) return;
      S.cache[mm.id] = data;
      S.match = { id: mm.id, title: mm.title, deck0Name: data.deck0Name || mm.deck0Name, deck1Name: data.deck1Name || mm.deck1Name };
      S.steps = data.steps || [];
      S.kinds = buildKinds(S.steps);
      S.lastIdx = -1;
      $('match-sum').innerHTML = matchSummary(mm, data);
      computeVis();
      buildLog();
      renderCurve();
      S.vi = stepIdx != null ? nearestVis(stepIdx) : 0;
      render();
    }).catch(function (err) {
      if (token !== S.loadToken) return;
      $('match-sum').innerHTML = matchSummary(mm) + '<span>could not load this replay (' + esc(err.message) + ')</span>';
    });
  }

  function fillSelect() {
    $('match').innerHTML = S.manifest.matches.map(function (m) {
      var w = m.winner === 0 || m.winner === 1 ? GLYPH[m.winner] + ' P' + m.winner + ' wins' : 'no result';
      var fp = m.finalPrizes || ['?', '?'];
      return '<option value="' + esc(m.id) + '">' + esc(m.title) + ' — ' + m.turns + ' turns · ' + w + ' · prizes left ' + fp[0] + '–' + fp[1] + '</option>';
    }).join('');
  }

  /* ---------- toggles ---------- */
  function setToggle(id, on) { $(id).setAttribute('aria-pressed', on ? 'true' : 'false'); }
  function setDrawer(on) {
    S.drawer = on;
    setToggle('tg-drawer', on);
    $('main').classList.toggle('no-drawer', !on);
    if (on) { renderCurve(); syncLog(); }
  }
  var THEMES = ['system', 'light', 'dark'];
  var THEME_GLYPH = { system: '◐', light: '○', dark: '●' };
  function applyTheme(t) {
    if (THEMES.indexOf(t) < 0) t = 'system';
    if (t === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    var b = $('tg-theme');
    b.textContent = THEME_GLYPH[t];
    b.setAttribute('aria-label', 'theme: ' + t);
    b.title = 'theme: ' + t;
    return t;
  }

  function bind() {
    $('b-first').onclick = function () { setPlaying(false); go(0); };
    $('b-prev').onclick = function () { setPlaying(false); go(S.vi - 1); };
    $('b-next').onclick = function () { setPlaying(false); go(S.vi + 1); };
    $('b-turn').onclick = function () { setPlaying(false); nextTurn(); };
    $('b-end').onclick = function () { setPlaying(false); go(S.vis.length - 1); };
    $('b-play').onclick = function () { setPlaying(!S.playing); };
    $('speed').onchange = function () { S.speed = parseInt(this.value, 10) || 800; store('speed', String(S.speed)); if (S.playing) { clearTimeout(S.timer); tick(); } };
    $('scrub').oninput = function () { setPlaying(false); go(parseInt(this.value, 10) || 0); };
    $('match').onchange = function () { loadMatch(this.value, null); };

    $('tg-skip').onclick = function () {
      var cur = S.vis[S.vi];
      S.skip = !S.skip; setToggle('tg-skip', S.skip);
      if (!S.steps.length) return;
      computeVis(); buildLog();
      S.vi = nearestVis(cur);
      render();
    };
    $('tg-hands').onclick = function () {
      S.hands = !S.hands; setToggle('tg-hands', S.hands);
      if (S.steps.length) { S.lastIdx = -1; render(); }
    };
    $('tg-drawer').onclick = function () { setDrawer(!S.drawer); };
    var theme = applyTheme(store('theme') || 'system');
    $('tg-theme').onclick = function () {
      theme = applyTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]);
      store('theme', theme);
    };

    $('log').onclick = function (e) {
      var li = e.target.closest ? e.target.closest('li[data-vi]') : null;
      if (li) { setPlaying(false); go(parseInt(li.getAttribute('data-vi'), 10)); }
    };

    var wp = $('wp');
    wp.addEventListener('pointermove', function (e) {
      if (!S.steps.length) return;
      var i = curveIndexAt(e.clientX), x = wpX(i);
      var hov = document.getElementById('wp-hov'), tip = document.getElementById('wp-tip');
      if (hov) { hov.setAttribute('x1', x); hov.setAttribute('x2', x); hov.setAttribute('visibility', 'visible'); }
      if (tip) {
        var st = S.steps[i];
        tip.hidden = false;
        tip.style.left = Math.max(40, Math.min(WP.w - 40, x)) + 'px';
        tip.textContent = (st.board.turn ? 'T' + st.board.turn : 'setup') + ' · step ' + (i + 1) + ' · P0 ' + pct(st.vP0);
      }
    });
    wp.addEventListener('pointerleave', function () {
      var hov = document.getElementById('wp-hov'), tip = document.getElementById('wp-tip');
      if (hov) hov.setAttribute('visibility', 'hidden');
      if (tip) tip.hidden = true;
    });
    wp.addEventListener('click', function (e) {
      if (!S.steps.length) return;
      setPlaying(false);
      go(nearestVis(curveIndexAt(e.clientX)));
    });

    document.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'INPUT' && e.target.type !== 'range')) return;
      if (!S.vis.length) return;
      var k = e.key;
      if (k === ' ' || k === 'Spacebar') {
        if (tag === 'BUTTON') return; /* native button activation */
        e.preventDefault(); setPlaying(!S.playing);
      } else if (k === 'ArrowRight') { e.preventDefault(); setPlaying(false); go(S.vi + 1); }
      else if (k === 'ArrowLeft') { e.preventDefault(); setPlaying(false); go(S.vi - 1); }
      else if (k === 't' || k === 'T') { setPlaying(false); nextTurn(); }
      else if (k === 'd' || k === 'D') { setDrawer(!S.drawer); }
      else if (k === 'Home') { e.preventDefault(); setPlaying(false); go(0); }
      else if (k === 'End') { e.preventDefault(); setPlaying(false); go(S.vis.length - 1); }
    });

    var tbl = $('table'), zm = $('zoom');
    if (tbl && zm) {
      var hideZoom = function () { zm.hidden = true; };
      tbl.addEventListener('pointerover', function (e) {
        if (e.pointerType === 'touch') return;
        var el = e.target.closest ? e.target.closest('[data-zoom]') : null;
        if (!el) return;
        var src = el.getAttribute('data-zoom'), nm = el.getAttribute('data-zname') || '';
        if (!src) return;
        zm.innerHTML = '<img src="' + esc(src) + '" alt="' + esc(nm) + '" referrerpolicy="no-referrer">';
        zm.hidden = false;
      });
      tbl.addEventListener('pointerout', function (e) {
        var el = e.target.closest ? e.target.closest('[data-zoom]') : null;
        if (el && (!e.relatedTarget || !el.contains(e.relatedTarget))) hideZoom();
      });
      tbl.addEventListener('pointerleave', hideZoom);
    }

    var rt = null;
    var onResize = function () { clearTimeout(rt); rt = setTimeout(function () { renderCurve(); }, 80); };
    if (window.ResizeObserver) new ResizeObserver(onResize).observe(wp);
    else window.addEventListener('resize', onResize);

    window.addEventListener('hashchange', function () {
      var h = readHash();
      if (!h.id) return;
      if (!S.match || h.id !== S.match.id) loadMatch(h.id, h.step);
      else if (h.step != null && h.step !== S.vis[S.vi]) go(nearestVis(h.step));
    });
  }

  function init() {
    var sp = parseInt(store('speed'), 10);
    if (sp === 400 || sp === 800 || sp === 1400) { S.speed = sp; $('speed').value = String(sp); }
    var wide = window.matchMedia ? window.matchMedia('(min-width: 1101px)').matches : true;
    bind();
    setDrawer(wide);
    $('mid').innerHTML = '<div class="loading">loading replays…</div>';
    Promise.all([
      fetch('/replays/manifest.json').then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      }),
      fetch('/replays/card-art.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
    ]).then(function (res) {
      var man = res[0];
      S.art = res[1] || {};
      S.manifest = man;
      fillSelect();
      var h = readHash();
      loadMatch(h.id || man.matches[0].id, h.step);
    }).catch(function (err) {
      $('mid').innerHTML = '<div class="loading">could not load the replay manifest (' + esc(err.message) + ')</div>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
