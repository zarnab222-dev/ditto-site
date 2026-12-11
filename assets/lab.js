/* ditto 6 matchup lab. zero-build: talks to an engine (GET /api/health, /api/presets; POST /api/validate-deck,
   /api/simulate), either directly (http(s) base: ?api=, saved, or the local default) or through the same-origin
   vercel proxy /api/lab (api/lab.js), which takes the route as ?path=. a friend passphrase, when saved, rides along
   as X-Lab-Passphrase. offline or locked, it falls back to the real static /replays demo games.
   the replay stage is a port of assets/replays.js; seat colors follow the deck sitting in that seat (see lab.css). */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  /* sample decks, exact printings from the training pool (runs/pools/opponent-pool-v3-hammers.json).
     used only when the engine is offline or serves no presets. */
  var SAMPLE_PRESETS = [
    {
      "id": "nice-2026-tord-dragapult-30520",
      "name": "Tord Dragapult",
      "family": "dragapult",
      "card_count": 60,
      "decklist": "Pokémon: 22\n2 Dunsparce TEF 128\n1 Dudunsparce TEF 129\n2 Munkidori TWM 95\n4 Dreepy TWM 128\n4 Drakloak TWM 129\n3 Dragapult ex TWM 130\n1 Fezandipiti ex ASC 142\n2 Budew ASC 16\n1 Dudunsparce ex JTG 121\n1 Shaymin DRI 10\n1 Meowth ex POR 62\n\nTrainer: 30\n4 Buddy-Buddy Poffin TEF 144\n4 Lillie's Determination MEG 119\n4 Poké Pad POR 81\n4 Ultra Ball MEG 131\n3 Boss's Orders MEG 114\n3 Night Stretcher ASC 196\n2 Crispin SCR 133\n2 Risky Ruins MEG 127\n1 Dawn PFL 87\n1 Judge POR 76\n1 Rosa's Encouragement POR 84\n1 Unfair Stamp TWM 165\n\nEnergy: 8\n3 Fire Energy MEE 10\n3 Psychic Energy MEE 13\n2 Darkness Energy MEE 15\n\nTotal Cards: 60"
    },
    {
      "id": "worlds-2026-hedrick-hammerpult",
      "name": "Hedrick Hammerpult",
      "family": "dragapult-hammer",
      "card_count": 60,
      "decklist": "Pokémon: 19\n1 Dudunsparce TEF 129\n2 Munkidori TWM 95\n4 Dreepy TWM 128\n4 Drakloak TWM 129\n3 Dragapult ex TWM 130\n1 Fezandipiti ex ASC 142\n2 Budew ASC 16\n1 Dunsparce JTG 120\n1 Meowth ex POR 62\n\nTrainer: 32\n4 Buddy-Buddy Poffin TEF 144\n4 Crushing Hammer POR 71\n4 Lillie's Determination MEG 119\n4 Poké Pad POR 81\n3 Boss's Orders MEG 114\n3 Night Stretcher ASC 196\n3 Ultra Ball MEG 131\n2 Crispin SCR 133\n2 Risky Ruins MEG 127\n1 Rosa's Encouragement POR 84\n1 Special Red Card CRI 82\n1 Unfair Stamp TWM 165\n\nEnergy: 9\n3 Darkness Energy MEE 15\n3 Fire Energy MEE 10\n3 Psychic Energy MEE 13\n\nTotal Cards: 60"
    },
    {
      "id": "nice-2026-rutowicz-dragapult-dusknoir-30539",
      "name": "Dragapult Dusknoir",
      "family": "dragapult",
      "card_count": 60,
      "decklist": "Pokémon: 20\n1 Munkidori TWM 95\n4 Dreepy TWM 128\n4 Drakloak TWM 129\n3 Dragapult ex TWM 130\n2 Duskull PRE 35\n2 Dusclops PRE 36\n1 Dusknoir PRE 37\n1 Fezandipiti ex ASC 142\n1 Budew ASC 16\n1 Meowth ex POR 62\n\nTrainer: 32\n4 Buddy-Buddy Poffin TEF 144\n4 Lillie's Determination MEG 119\n4 Poké Pad POR 81\n4 Ultra Ball MEG 131\n3 Boss's Orders MEG 114\n2 Crispin SCR 133\n2 Dawn PFL 87\n2 Night Stretcher ASC 196\n2 Rare Candy MEG 125\n2 Team Rocket's Watchtower DRI 180\n1 Rosa's Encouragement POR 84\n1 Special Red Card CRI 82\n1 Unfair Stamp TWM 165\n\nEnergy: 8\n3 Fire Energy MEE 10\n3 Psychic Energy MEE 13\n2 Darkness Energy MEE 15\n\nTotal Cards: 60"
    },
    {
      "id": "lucario-cyrus-rcc47",
      "name": "Mega Lucario Hariyama",
      "family": "mega-lucario-hariyama",
      "card_count": 60,
      "decklist": "Pokémon: 15\n2 Makuhita MEG 72\n1 Hariyama MEG 73\n2 Lunatone MEG 74\n3 Solrock MEG 75\n3 Riolu MEG 76\n3 Mega Lucario ex MEG 77\n1 Meowth ex POR 62\n\nTrainer: 35\n4 Crushing Hammer POR 71\n4 Fighting Gong MEG 116\n4 Lillie's Determination MEG 119\n4 Premium Power Pro MEG 124\n3 Poké Pad POR 81\n3 Ultra Ball MEG 131\n2 Air Balloon ASC 181\n2 Boss's Orders MEG 114\n2 Gravity Mountain SSP 177\n2 Judge POR 76\n1 Night Stretcher ASC 196\n1 Switch MEG 130\n1 Team Rocket's Petrel DRI 176\n1 Unfair Stamp TWM 165\n1 Wally's Compassion MEG 132\n\nEnergy: 10\n10 Fighting Energy MEE 14\n\nTotal Cards: 60"
    },
    {
      "id": "rocket-mewtwo-ex",
      "name": "Rocket's Mewtwo ex",
      "family": "rocket-mewtwo-ex",
      "card_count": 60,
      "decklist": "Pokémon: 15\n1 Lillie's Clefairy ex JTG 56\n4 Team Rocket's Tarountula DRI 19\n4 Team Rocket's Spidops DRI 20\n2 Team Rocket's Articuno DRI 51\n2 Team Rocket's Mewtwo ex DRI 81\n2 Team Rocket's Mimikyu DRI 87\n\nTrainer: 35\n4 Lillie's Determination MEG 119\n4 Team Rocket's Transceiver DRI 178\n4 Ultra Ball MEG 131\n3 Team Rocket's Ariana DRI 171\n3 Team Rocket's Giovanni DRI 174\n2 Night Stretcher ASC 196\n2 Poké Pad POR 81\n2 Team Rocket's Factory DRI 173\n2 Team Rocket's Proton DRI 177\n1 Brave Bangle WHT 80\n1 Buddy-Buddy Poffin TEF 144\n1 Counter Gain SSP 169\n1 Energy Search POR 72\n1 Energy Switch MEG 115\n1 Lucky Helmet TWM 158\n1 Secret Box TWM 163\n1 Team Rocket's Archer DRI 170\n1 Team Rocket's Petrel DRI 176\n\nEnergy: 10\n5 Grass Energy MEE 9\n4 Team Rocket's Energy DRI 182\n1 Psychic Energy MEE 13\n\nTotal Cards: 60"
    },
    {
      "id": "grimmsnarl-froslass",
      "name": "Grimmsnarl Froslass",
      "family": "grimmsnarl-froslass",
      "card_count": 60,
      "decklist": "Pokémon: 20\n2 Froslass TWM 53\n4 Munkidori TWM 95\n1 Tatsugiri TWM 131\n2 Budew ASC 16\n1 Shaymin DRI 10\n3 Marnie's Impidimp DRI 134\n2 Marnie's Morgrem DRI 135\n2 Marnie's Grimmsnarl ex DRI 136\n1 Yveltal MEG 88\n2 Snorunt ASC 46\n\nTrainer: 31\n4 Buddy-Buddy Poffin TEF 144\n4 Lillie's Determination MEG 119\n4 Poké Pad POR 81\n4 Spikemuth Gym DRI 169\n4 Team Rocket's Petrel DRI 176\n3 Boss's Orders MEG 114\n3 Night Stretcher ASC 196\n2 Rare Candy MEG 125\n1 Air Balloon ASC 181\n1 Energy Switch MEG 115\n1 Unfair Stamp TWM 165\n\nEnergy: 9\n9 Darkness Energy MEE 15\n\nTotal Cards: 60"
    },
    {
      "id": "ns-zoroark",
      "name": "N's Zoroark",
      "family": "ns-zoroark",
      "card_count": 60,
      "decklist": "Pokémon: 17\n2 Munkidori TWM 95\n1 Pecharunt ex SFA 39\n4 N's Zorua JTG 97\n4 N's Zoroark ex JTG 98\n1 N's Reshiram JTG 116\n2 Yveltal MEG 88\n2 N's Zekrom ASC 155\n1 Meowth ex POR 62\n\nTrainer: 35\n4 Boss's Orders MEG 114\n4 Buddy-Buddy Poffin TEF 144\n4 Lillie's Determination MEG 119\n3 N's PP Up JTG 153\n3 Poké Pad POR 81\n2 Binding Mochi PRE 95\n2 Cyrano SSP 170\n2 N's Castle JTG 152\n2 Night Stretcher ASC 196\n2 Ultra Ball MEG 131\n1 Brock's Scouting JTG 146\n1 Ciphermaniac's Codebreaking TEF 145\n1 Janine's Secret Art PRE 112\n1 Special Red Card CRI 82\n1 Team Rocket's Watchtower DRI 180\n1 Tool Scrapper ASC 212\n1 Unfair Stamp TWM 165\n\nEnergy: 8\n8 Darkness Energy MEE 15\n\nTotal Cards: 60"
    },
    {
      "id": "mega-absol-box-30925",
      "name": "Mega Absol Box",
      "family": "mega-absol-box",
      "card_count": 60,
      "decklist": "Pokémon: 12\n4 Munkidori TWM 95\n1 Cornerstone Mask Ogerpon ex TWM 112\n1 Pecharunt ex SFA 39\n1 Latias ex SSP 76\n2 Mega Absol ex MEG 86\n1 Yveltal MEG 88\n2 Mega Audino ex ASC 172\n\nTrainer: 36\n4 Boss's Orders MEG 114\n4 Pokégear 3.0 SVI 186\n4 Team Rocket's Petrel DRI 176\n4 Team Rocket's Transceiver DRI 178\n3 Energy Switch MEG 115\n3 Lillie's Determination MEG 119\n3 Special Red Card CRI 82\n2 Jumbo Ice Cream PFL 91\n2 Night Stretcher ASC 196\n2 Team Rocket's Watchtower DRI 180\n1 Cyrano SSP 170\n1 Energy Search POR 72\n1 Lisia's Appeal SSP 179\n1 Precious Trolley SSP 185\n1 Xerosic's Machinations SFA 64\n\nEnergy: 12\n9 Darkness Energy MEE 15\n2 Psychic Energy MEE 13\n1 Fighting Energy MEE 14\n\nTotal Cards: 60"
    }
  ];

  var DECK_GLYPH = { A: '●', B: '■' };
  var ENERGY_KEY = {
    fire: 'R', water: 'W', grass: 'G', lightning: 'L', psychic: 'P', fighting: 'F',
    dark: 'D', darkness: 'D', metal: 'M', dragon: 'N', colorless: 'C', fairy: 'Y'
  };
  var ENERGY_LETTERS = 'RWGLPFDMNCY';
  var LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/;
  var DEFAULT_LOCAL_API = 'http://127.0.0.1:8771';
  var PROXY_API = '/api/lab';
  var PASS_KEY = 'ditto_lab_passphrase';

  /* ---------- storage ---------- */
  function store(k, v) {
    try {
      if (v === undefined) return localStorage.getItem('ditto-lab-' + k);
      if (v === null) localStorage.removeItem('ditto-lab-' + k);
      else localStorage.setItem('ditto-lab-' + k, v);
    } catch (e) { return null; }
    return null;
  }
  /* theme is shared with /replays */
  function themeStore(v) { try { if (v === undefined) return localStorage.getItem('ditto-rp-theme'); localStorage.setItem('ditto-rp-theme', v); } catch (e) { return null; } return null; }
  /* friend passphrase, sent as X-Lab-Passphrase on every engine call */
  function getPass() { try { return localStorage.getItem(PASS_KEY) || ''; } catch (e) { return ''; } }
  function setPass(v) { try { if (v) localStorage.setItem(PASS_KEY, v); else localStorage.removeItem(PASS_KEY); } catch (e) { /* private mode */ } }

  /* ---------- text helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pct(x, d) { return (x * 100).toFixed(d == null ? 0 : d) + '%'; }
  function fixed(x, d) { return x == null || !isFinite(x) ? '—' : Number(x).toFixed(d); }
  function other(L) { return L === 'A' ? 'B' : 'A'; }
  function deckTag(L, cls) { return '<span class="lb-dkm d' + L + (cls ? ' ' + cls : '') + '">' + DECK_GLYPH[L] + ' deck ' + L + '</span>'; }
  function nameOf(side) {
    var v = $('name-' + side).value.trim();
    return v || ('deck ' + side.toUpperCase());
  }
  function sideOf(L) { return L === 'A' ? 'a' : 'b'; }
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'replay'; }

  /* =====================================================================
     engine connection
     ===================================================================== */
  /* locked: the engine wants a friend passphrase we don't have (or ours was refused). lock401 keeps it locked after a 401
     even if /api/health doesn't say so, until a new passphrase is entered. */
  var E = {
    base: '', src: 'none', state: 'checking', online: false, health: null, presetsFor: null, pollTimer: null, checked: false,
    locked: false, lock401: false, authErr: '', lastErr: ''
  };

  function cleanBase(s) { return String(s || '').trim().replace(/\/+$/, ''); }
  function isAbs(b) { return /^https?:\/\//i.test(b); }
  function isLocalBase(b) { return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(b); }
  function resolveApi() {
    var q = null;
    try { q = new URLSearchParams(location.search).get('api'); } catch (e) { q = null; }
    if (q) return { url: cleanBase(q), src: '?api= query param' };
    var s = store('api');
    if (s) return { url: cleanBase(s), src: 'saved in this browser' };
    if (location.protocol === 'file:' || LOCAL_HOST.test(location.hostname)) return { url: DEFAULT_LOCAL_API, src: 'local default' };
    return { url: PROXY_API, src: 'same-origin proxy' };
  }
  /* an http(s) base is the engine itself; a bare path like /api/lab is the same-origin proxy, which takes the route as ?path= */
  function apiUrl(path) {
    if (isAbs(E.base)) return E.base + path;
    return E.base + (E.base.indexOf('?') >= 0 ? '&' : '?') + 'path=' + encodeURIComponent(path);
  }

  function retryAfterOf(r, data) {
    var h = r.headers.get('Retry-After'), s = null;
    if (h) s = /^\s*\d+\s*$/.test(h) ? parseInt(h, 10) : Math.round((Date.parse(h) - Date.now()) / 1000);
    if ((s == null || !isFinite(s)) && data) s = firstNum(data.retry_after, data.retry_after_s);
    return s != null && isFinite(s) ? Math.max(1, Math.ceil(s)) : null;
  }

  function api(path, o) {
    o = o || {};
    if (!E.base) return Promise.reject(new Error('no engine configured'));
    var ctl = new AbortController();
    var t = o.timeout ? setTimeout(function () { ctl.abort(); }, o.timeout) : null;
    if (o.signal) {
      if (o.signal.aborted) ctl.abort();
      else o.signal.addEventListener('abort', function () { ctl.abort(); }, { once: true });
    }
    var sent = getPass(), headers = {};
    if (sent) headers['X-Lab-Passphrase'] = sent;
    var init = { method: o.method || 'GET', signal: ctl.signal, mode: 'cors', cache: 'no-store', headers: headers };
    if (o.body !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(o.body); }
    return fetch(apiUrl(path), init).then(function (r) {
      return r.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = null; }
        if (!r.ok) {
          var msg = data && (data.error || data.detail || data.message);
          if (msg && typeof msg !== 'string') msg = JSON.stringify(msg);
          var err;
          if (r.status === 401) {
            onAuthFail(sent);
            err = new Error(sent ? 'wrong friend passphrase' : 'locked · enter the friend passphrase');
            err.auth = true;
          } else if (r.status === 429) {
            err = new Error('rate limited');
            err.retryAfter = retryAfterOf(r, data);
            if (err.retryAfter) err.message += ' · retry in ' + err.retryAfter + 's';
          } else {
            err = new Error(msg || ('http ' + r.status));
          }
          err.status = r.status;
          throw err;
        }
        if (data == null) throw new Error('engine sent a non-json reply');
        return data;
      });
    }, function (err) {
      if (ctl.signal.aborted && !(o.signal && o.signal.aborted)) throw new Error('timed out');
      throw err;
    }).finally(function () { clearTimeout(t); });
  }

  function setPill(state, text) {
    E.state = state;
    var p = $('eng-pill');
    p.setAttribute('data-state', state);
    $('eng-text').textContent = text;
    p.title = text;
  }

  function modelLabel(h) {
    var m = (h && h.model) || {};
    return m.label || m.checkpoint || 'unknown model';
  }

  function onAuthFail(sent) {
    if (sent !== getPass()) return; // a stale request from before the passphrase changed
    var was = E.online;
    E.lock401 = true; E.locked = true; E.online = false;
    if (sent) { setPass(''); E.authErr = 'wrong passphrase · try again'; }
    applyEngine();
    if (was) onOffline();
    if (sent) $('auth-pass').focus();
  }

  var RL = { timer: null, until: 0 };
  function clearRateLimit() { clearInterval(RL.timer); RL.timer = null; }
  function rateLimited(secs) {
    clearRateLimit();
    RL.until = Date.now() + (secs || 0) * 1000;
    var draw = function () {
      var left = secs ? Math.max(0, Math.ceil((RL.until - Date.now()) / 1000)) : null;
      if (left === 0) { clearRateLimit(); setStatus('<span class="rl">⧗ rate limit over · you can run again</span>'); return; }
      setStatus('<span class="rl">⧗ rate limited · ' + (left != null ? 'retry in ' + left + 's' : 'try again shortly') + '</span>');
    };
    draw();
    if (secs) RL.timer = setInterval(draw, 1000);
  }

  function lockComposer(on) {
    $('comp').classList.toggle('lb-locked', on);
    ['a', 'b'].forEach(function (s) {
      $('text-' + s).readOnly = on;
      $('name-' + s).readOnly = on;
      $('preset-' + s).disabled = on;
      $('clear-' + s).disabled = on;
    });
    $('swap').disabled = on;
  }

  function applyEngine() {
    var h = E.health;
    if (!E.base) {
      setPill('offline', 'no engine configured — demo mode available');
    } else if (E.locked) {
      setPill('locked', '⊘ locked · enter friend passphrase');
    } else if (!E.online) {
      setPill(E.checked ? 'offline' : 'checking', E.checked ? 'engine offline — demo mode available' : 'checking engine…');
    } else if (h.busy || h.queue_depth > 0) {
      setPill('busy', 'engine online · busy · queue ' + (h.queue_depth || 0) + ' · ' + modelLabel(h) + ' · ' + (h.device || '?'));
    } else {
      setPill('online', 'engine online · ' + modelLabel(h) + ' · ' + (h.device || '?'));
    }
    $('demo-bar').hidden = E.online || !E.checked && !!E.base;
    $('demo-msg').innerHTML = E.locked
      ? '<b>⊘ locked.</b> decklists still get a syntax and 60-card check here; without the passphrase you can still watch a saved replay.'
      : '<b>○ engine offline.</b> decklists still get a syntax and 60-card check here; to preview the rest, load a saved replay.';

    // friend passphrase
    $('auth-bar').hidden = !E.locked;
    $('auth-err').textContent = E.authErr ? '✕ ' + E.authErr : '';
    $('eng-lock').hidden = E.locked || !getPass();
    lockComposer(E.locked);

    // model line
    if (E.locked) {
      $('model-line').textContent = 'Ditto 6 · engine locked · demo replays are the static Stage 2E u900 showcase games';
    } else if (E.online) {
      var m = h.model || {};
      var sc = h.supported_cards;
      var scN = Array.isArray(sc) ? sc.length : (typeof sc === 'number' ? sc : null);
      var bits = ['Ditto 6 · ' + esc(modelLabel(h)) + (m.params_m ? ' (' + esc(fixed(m.params_m, 1)) + 'M)' : '')];
      if (m.checkpoint && m.checkpoint !== m.label) bits.push(esc(m.checkpoint));
      bits.push(esc(h.device || '?') + (h.backend ? ' · ' + esc(h.backend) : ''));
      if (scN != null) bits.push(scN + ' supported cards');
      bits.push('both seats are the same checkpoint');
      $('model-line').innerHTML = bits.join(' · ');
    } else {
      $('model-line').textContent = 'Ditto 6 · engine not connected · demo replays are the static Stage 2E u900 showcase games';
    }

    // policy modes
    var modes = (E.online && Array.isArray(h.modes)) ? h.modes.map(function (x) { return String(x).toLowerCase(); }) : [];
    var pimcOk = modes.indexOf('pimc') >= 0;
    var opt = $('mode').querySelector('option[value="pimc"]');
    opt.disabled = !pimcOk;
    opt.textContent = pimcOk ? 'pimc search' : 'pimc search · unavailable';
    if (!pimcOk && $('mode').value === 'pimc') $('mode').value = 'greedy';

    // endpoint popover
    if (document.activeElement !== $('eng-url')) $('eng-url').value = E.base;
    var note = E.base ? 'using ' + E.base + ' · ' + E.src : 'no endpoint · add ?api=http://127.0.0.1:8771 or save one here';
    if (E.locked) note += ' · locked: needs the friend passphrase';
    else if (E.base && E.checked && !E.online) {
      note += ' · unreachable: ' + (E.lastErr || 'is the engine running?');
      if (location.protocol === 'https:' && isAbs(E.base)) note += ' · from an https page it must allow cors + private network access';
    }
    $('eng-note').textContent = note;
    updateRun();
  }

  function healthLocked(h, sent) {
    if (E.lock401) return true;
    if (!h || h.auth_required !== true) return false;
    if (!sent) return true;
    if (h.authenticated === false || h.auth_ok === false) {
      if (sent === getPass()) { setPass(''); E.authErr = 'wrong passphrase · try again'; }
      return true;
    }
    return false;
  }

  function checkHealth() {
    if (!E.base) { E.online = false; E.checked = true; applyEngine(); ensureDemo().catch(function () {}); return Promise.resolve(); }
    var base = E.base, sent = getPass();
    if (!E.online) applyEngine();
    // a remote engine may be a free container waking from sleep: give it longer than a local one
    return api('/api/health', { timeout: isLocalBase(base) ? 5000 : 15000 }).then(function (h) {
      if (base !== E.base) return;
      var was = E.online;
      E.health = h;
      E.checked = true;
      E.lastErr = '';
      E.locked = healthLocked(h, sent);
      E.online = !!h && h.ok !== false && !E.locked;
      applyEngine();
      if (E.online && !was) onOnline();
      else if (!E.online && was) onOffline();
      else if (!E.online) ensureDemo().catch(function () {});
    }, function (err) {
      if (base !== E.base) return;
      E.checked = true;
      if (err && err.status === 429) { if (!R.running) rateLimited(err.retryAfter); applyEngine(); return; }
      var was = E.online;
      E.online = false; E.lastErr = (err && err.message) || '';
      if (!(err && err.auth)) E.health = null;
      applyEngine();
      if (was) onOffline();
      else ensureDemo().catch(function () {});
    });
  }

  function onOnline() {
    if (E.presetsFor !== E.base) {
      E.presetsFor = E.base;
      api('/api/presets', { timeout: 8000 }).then(function (r) {
        var list = (r && Array.isArray(r.presets)) ? r.presets : [];
        if (list.length) { PRESETS = list.map(function (p) { return normPreset(p, 'engine'); }); fillPresets(); }
      }, function () { /* keep samples */ });
    }
    ['a', 'b'].forEach(function (s) { D[s].server = null; scheduleServer(s, 0); });
  }
  function onOffline() {
    ['a', 'b'].forEach(function (s) { D[s].server = null; D[s].pending = false; renderTray(s); });
    ensureDemo().catch(function () {});
  }

  function setBase(url, src) {
    E.base = cleanBase(url); E.src = src; E.online = false; E.checked = false; E.health = null; E.presetsFor = null;
    E.locked = false; E.lock401 = false; E.authErr = ''; E.lastErr = '';
    applyEngine();
    checkHealth();
  }

  /* =====================================================================
     presets
     ===================================================================== */
  function normPreset(p, src) {
    return {
      id: String(p.id || p.name), name: p.name || p.id, family: p.family || '', decklist: p.decklist || '',
      card_count: p.card_count != null ? p.card_count : null, src: src
    };
  }
  var PRESETS = SAMPLE_PRESETS.map(function (p) { return normPreset(p, 'sample'); });

  function fillPresets() {
    var src = PRESETS.length && PRESETS[0].src === 'engine' ? 'engine presets' : 'sample decks';
    var html = '<option value="">custom / pasted</option><optgroup label="' + src + '">' + PRESETS.map(function (p) {
      return '<option value="' + esc(p.id) + '">' + esc(p.name) + (p.card_count != null && p.card_count !== 60 ? ' (' + p.card_count + ')' : '') + '</option>';
    }).join('') + '</optgroup>';
    ['a', 'b'].forEach(function (s) {
      var sel = $('preset-' + s), cur = D[s].preset;
      sel.innerHTML = html;
      sel.value = PRESETS.some(function (p) { return p.id === cur; }) ? cur : '';
    });
  }
  function presetById(id) { for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i]; return null; }

  function applyPreset(side, id) {
    var p = presetById(id);
    if (!p) return;
    D[side].preset = p.id;
    $('text-' + side).value = p.decklist;
    $('name-' + side).value = p.name;
    store('preset-' + side, p.id);
    store('name-' + side, p.name);
    onDeckInput(side, true);
  }

  /* =====================================================================
     decklist parsing (client side: syntax + counts only, never card support)
     ===================================================================== */
  var SECTION_RE = /^(pok[eé]mon|trainers?|energy|energies)\s*(?:[:\-–]\s*(\d+))?\s*:?$/i;
  var TOTAL_RE = /^total\s+cards\s*[:\-–]?\s*(\d+)\s*$/i;
  var FULL_RE = /^(\d{1,2})x?\s+(.+?)\s+([A-Z][A-Za-z0-9]{1,5}(?:-[A-Za-z0-9]{1,4})?)\s+([A-Za-z]{0,5}\d{1,4}[a-z]?)$/;
  var NAME_RE = /^(\d{1,2})x?\s+(\S.*)$/;
  var BASIC_ENERGY_RE = /^(basic\s+)?(\{[A-Z]\}|grass|fire|water|lightning|psychic|fighting|darkness|dark|metal)\s+energy$/i;

  function normSec(s) { s = s.toLowerCase(); return s.indexOf('pok') === 0 ? 'pokemon' : (s.indexOf('train') === 0 ? 'trainer' : 'energy'); }
  function normCardName(n) { return String(n).replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase(); }

  function parseDeck(text) {
    var out = { cards: [], total: 0, counts: { pokemon: 0, trainer: 0, energy: 0, unknown: 0 }, declared: {}, declaredTotal: null, errors: [], warnings: [], lines: 0 };
    var sec = null;
    String(text || '').split(/\r?\n/).forEach(function (rawLine, i) {
      var s = rawLine.replace(/ /g, ' ').trim();
      if (!s || /^(#|\/\/)/.test(s)) return;
      out.lines++;
      var m = SECTION_RE.exec(s);
      if (m) { sec = normSec(m[1]); if (m[2]) out.declared[sec] = parseInt(m[2], 10); return; }
      m = TOTAL_RE.exec(s);
      if (m) { out.declaredTotal = parseInt(m[1], 10); return; }
      s = s.replace(/^[*•]\s+/, '');
      var qty, name, set = null, number = null;
      if ((m = FULL_RE.exec(s))) { qty = +m[1]; name = m[2]; set = m[3]; number = m[4]; }
      else if ((m = NAME_RE.exec(s))) { qty = +m[1]; name = m[2]; }
      else { out.cards.push({ line: i + 1, raw: rawLine.trim(), qty: 0, status: 'parse_error', note: 'expected "<count> <card name> <set> <number>"' }); return; }
      if (!qty) { out.cards.push({ line: i + 1, raw: rawLine.trim(), qty: 0, status: 'parse_error', note: 'count must be at least 1' }); return; }
      var section = sec || (/\benergy$/i.test(name) ? 'energy' : 'unknown');
      out.cards.push({ line: i + 1, raw: rawLine.trim(), qty: qty, name: name, set: set, number: number, section: section, status: 'unchecked' });
      out.total += qty;
      out.counts[section] += qty;
    });

    if (!out.lines) return out;
    if (out.total !== 60) {
      out.errors.push(out.total < 60 ? (60 - out.total) + ' short of 60 cards' : (out.total - 60) + ' over 60 cards');
    }
    var byName = {}, order = [];
    out.cards.forEach(function (c) {
      if (c.status === 'parse_error' || BASIC_ENERGY_RE.test(c.name)) return;
      var k = normCardName(c.name);
      if (!byName[k]) { byName[k] = { name: c.name, n: 0 }; order.push(k); }
      byName[k].n += c.qty;
    });
    order.forEach(function (k) {
      if (byName[k].n > 4) out.errors.push('<b>' + esc(byName[k].name) + '</b>: ' + byName[k].n + ' copies, max 4');
    });
    var bad = out.cards.filter(function (c) { return c.status === 'parse_error'; }).length;
    if (bad) out.errors.push(bad + (bad === 1 ? ' line' : ' lines') + ' could not be read');
    ['pokemon', 'trainer', 'energy'].forEach(function (k) {
      if (out.declared[k] != null && out.declared[k] !== out.counts[k]) {
        out.warnings.push('header says ' + (k === 'pokemon' ? 'Pokémon' : k === 'trainer' ? 'Trainer' : 'Energy') + ': ' + out.declared[k] + ', lines add up to ' + out.counts[k]);
      }
    });
    if (out.declaredTotal != null && out.declaredTotal !== out.total) out.warnings.push('"Total Cards: ' + out.declaredTotal + '" but lines add up to ' + out.total);
    if (out.counts.unknown) out.warnings.push(out.counts.unknown + ' cards sit under no section header');
    return out;
  }

  /* =====================================================================
     deck state, validation trays
     ===================================================================== */
  var D = {
    a: { preset: '', client: parseDeck(''), server: null, serverFor: null, pending: false, token: 0, err: null, timer: null, sugs: [] },
    b: { preset: '', client: parseDeck(''), server: null, serverFor: null, pending: false, token: 0, err: null, timer: null, sugs: [] }
  };
  var saveTimers = {};

  function liveServer(side) {
    var d = D[side];
    return d.server && d.serverFor === $('text-' + side).value ? d.server : null;
  }

  function onDeckInput(side, fromPreset) {
    var d = D[side], text = $('text-' + side).value;
    if (!fromPreset && d.preset) {
      var p = presetById(d.preset);
      if (!p || p.decklist !== text) { d.preset = ''; $('preset-' + side).value = ''; store('preset-' + side, null); }
    }
    d.client = parseDeck(text);
    clearTimeout(saveTimers[side]);
    saveTimers[side] = setTimeout(function () { store('text-' + side, text); }, 300);
    renderTray(side);
    scheduleServer(side, fromPreset ? 0 : 450);
    updateRun();
  }

  function scheduleServer(side, delay) {
    var d = D[side];
    clearTimeout(d.timer);
    if (!E.online) { d.pending = false; renderTray(side); return; }
    var text = $('text-' + side).value;
    if (!text.trim()) { d.server = null; d.pending = false; renderTray(side); updateRun(); return; }
    if (d.serverFor === text && d.server) return;
    d.pending = true;
    renderTray(side);
    d.timer = setTimeout(function () {
      var tok = ++d.token;
      api('/api/validate-deck', { method: 'POST', body: { decklist: text }, timeout: 15000 }).then(function (r) {
        if (tok !== d.token) return;
        d.server = r; d.serverFor = text; d.err = null; d.pending = false;
        renderTray(side); updateRun();
      }, function (err) {
        if (tok !== d.token) return;
        d.server = null; d.err = err.message; d.pending = false;
        renderTray(side); updateRun();
      });
    }, delay);
  }

  function sugText(qty, s) {
    if (s == null) return null;
    if (typeof s === 'string') return { label: s, line: /^\d/.test(s) ? s : qty + ' ' + s };
    var parts = [s.name || s.resolved_name, s.set, s.number].filter(function (x) { return x != null && x !== ''; });
    if (!parts.length) return null;
    var label = parts.join(' ');
    return { label: label + (s.note ? ' · ' + s.note : ''), line: qty + ' ' + label };
  }

  function lineBtn(side, line) {
    return line ? '<button type="button" class="lb-ln" data-side="' + side + '" data-line="' + line + '" title="select this line">line ' + line + '</button> ' : '';
  }

  function renderTray(side) {
    var d = D[side], c = d.client, srv = liveServer(side);
    var empty = !c.lines;
    var total = srv && srv.total_cards != null ? srv.total_cards : c.total;
    var counts = (srv && srv.counts) || c.counts;
    var clientOk = !c.errors.length;
    var ok = !empty && total === 60 && (srv ? srv.valid !== false : clientOk);
    var countEl = $('count-' + side);
    countEl.setAttribute('data-state', empty ? 'empty' : (ok ? 'ok' : 'bad'));
    countEl.textContent = total + ' / 60' + (empty ? '' : (ok ? ' ✓' : ' ✕'));

    var split = empty ? 'paste a ptcgl export, or pick a preset' :
      'pokémon <b>' + (counts.pokemon || 0) + '</b> · trainer <b>' + (counts.trainer || 0) + '</b> · energy <b>' + (counts.energy || 0) + '</b>' +
      (!srv && c.counts.unknown ? ' · <b>' + c.counts.unknown + '</b> unsorted' : '');
    $('split-' + side).innerHTML = split;

    var srcEl = $('src-' + side), srcTxt = '', srcState = '';
    if (!empty) {
      if (d.pending) srcTxt = '◌ checking with engine…';
      else if (srv) { srcTxt = '✓ checked by engine'; srcState = 'engine'; }
      else if (E.online && d.err) srcTxt = '✕ engine check failed';
      else if (E.locked) srcTxt = '⊘ locked · syntax + count only';
      else if (!E.online) srcTxt = '○ offline · syntax + count only';
    }
    srcEl.textContent = srcTxt;
    srcEl.setAttribute('data-state', srcState);

    var items = [];
    d.sugs = [];
    function li(cls, glyph, html) { items.push('<li class="' + cls + '"><span class="g" aria-hidden="true">' + glyph + '</span><span class="msg">' + html + '</span></li>'); }

    if (!empty) {
      if (srv) {
        (srv.errors || []).forEach(function (e) { li('bad', '✕', esc(typeof e === 'string' ? e : (e.message || JSON.stringify(e)))); });
        (srv.cards || []).forEach(function (card) {
          var raw = card.raw || [card.qty, card.name, card.set, card.number].filter(Boolean).join(' ');
          if (card.status === 'unsupported') {
            var h = lineBtn(side, card.line) + '<code>' + esc(raw) + '</code> <b>not supported by the engine</b>' + (card.note ? ' · ' + esc(card.note) : '');
            var sugs = (card.suggestions || []).map(function (s) { return sugText(card.qty || 1, s); }).filter(Boolean).slice(0, 4);
            if (sugs.length) {
              h += '<span class="lb-sugs">' + sugs.map(function (s) {
                d.sugs.push({ line: card.line, text: s.line });
                return '<button type="button" class="lb-sug" data-side="' + side + '" data-sug="' + (d.sugs.length - 1) + '" title="replace line ' + esc(card.line) + ' with: ' + esc(s.line) + '">' + esc(s.label) + '</button>';
              }).join('') + '</span>';
            } else h += ' · swap it for a supported card';
            li('bad', '✕', h);
          } else if (card.status === 'parse_error') {
            li('bad', '✕', lineBtn(side, card.line) + 'could not read <code>' + esc(raw) + '</code>' + (card.note ? ' · ' + esc(card.note) : ''));
          } else if (card.status === 'reprint') {
            var to = [card.resolved_name, card.resolved_id ? '(' + card.resolved_id + ')' : ''].filter(Boolean).join(' ');
            li('warn', '⚠', lineBtn(side, card.line) + '<code>' + esc(raw) + '</code> mapped to canonical printing' + (to ? ' <b>' + esc(to) + '</b>' : '') + (card.note ? ' · ' + esc(card.note) : ''));
          }
        });
        (srv.warnings || []).forEach(function (w) { li('warn', '⚠', esc(typeof w === 'string' ? w : (w.message || JSON.stringify(w)))); });
        if (!items.length) li('ok', '✓', 'all ' + (srv.cards || []).length + ' lines recognized by the engine');
      } else {
        c.errors.forEach(function (e) { li('bad', '✕', e); });
        c.cards.forEach(function (card) {
          if (card.status === 'parse_error') li('bad', '✕', lineBtn(side, card.line) + 'could not read <code>' + esc(card.raw) + '</code> · ' + esc(card.note));
        });
        c.warnings.forEach(function (w) { li('warn', '⚠', esc(w)); });
        if (E.locked && c.cards.length) li('info', '⊘', 'card support is unchecked until you unlock the engine');
        else if (!E.online && c.cards.length) li('info', '○', 'card support is unchecked until an engine is connected');
        else if (d.err) li('warn', '⚠', 'engine check failed: ' + esc(d.err));
        else if (!items.length && !d.pending) li('ok', '✓', 'syntax and count look right');
      }
    }
    $('issues-' + side).innerHTML = items.join('');
  }

  function selectLine(side, line) {
    var ta = $('text-' + side), lines = ta.value.split('\n');
    if (line < 1 || line > lines.length) return;
    var start = 0;
    for (var i = 0; i < line - 1; i++) start += lines[i].length + 1;
    ta.focus();
    ta.setSelectionRange(start, start + lines[line - 1].length);
    var lh = parseFloat(getComputedStyle(ta).lineHeight) || 19;
    ta.scrollTop = Math.max(0, (line - 4) * lh);
  }
  function replaceLine(side, line, text) {
    var ta = $('text-' + side), lines = ta.value.split('\n');
    if (line < 1 || line > lines.length) return;
    lines[line - 1] = text;
    ta.value = lines.join('\n');
    onDeckInput(side, false);
    selectLine(side, line);
  }

  function swapDecks() {
    var ta = $('text-a').value, tb = $('text-b').value, na = $('name-a').value, nb = $('name-b').value;
    $('text-a').value = tb; $('text-b').value = ta; $('name-a').value = nb; $('name-b').value = na;
    var tmp = D.a; D.a = D.b; D.b = tmp;
    ['a', 'b'].forEach(function (s) {
      $('preset-' + s).value = D[s].preset || '';
      store('preset-' + s, D[s].preset || null);
      store('name-' + s, $('name-' + s).value);
      store('text-' + s, $('text-' + s).value);
      renderTray(s);
    });
    updateRun();
  }

  /* =====================================================================
     run controls
     ===================================================================== */
  var R = { act: '1', running: false, ctl: null, t0: 0, tick: null };

  function setAct(act) {
    R.act = act === 'spread' ? 'spread' : '1';
    $('act-1').setAttribute('aria-pressed', R.act === '1' ? 'true' : 'false');
    $('act-spread').setAttribute('aria-pressed', R.act === 'spread' ? 'true' : 'false');
    $('ngames-wrap').hidden = R.act !== 'spread';
    store('act', R.act);
    updateRun();
  }

  function deckProblem(side) {
    var L = side.toUpperCase(), c = D[side].client, srv = liveServer(side);
    if (!c.lines) return 'paste deck ' + L;
    if (c.total !== 60 && !(srv && srv.total_cards === 60)) return 'deck ' + L + ' has ' + c.total + ' / 60 cards';
    var pe = c.cards.filter(function (x) { return x.status === 'parse_error'; }).length;
    if (pe && !srv) return 'deck ' + L + ': ' + pe + (pe === 1 ? ' line' : ' lines') + ' could not be read';
    if (srv && srv.valid === false) {
      var uns = (srv.cards || []).filter(function (x) { return x.status === 'unsupported'; }).length;
      return 'deck ' + L + ': ' + (uns ? uns + ' unsupported ' + (uns === 1 ? 'card' : 'cards') + ' to swap' : 'engine says the list is not legal');
    }
    if (!srv && c.errors.length) return 'deck ' + L + ': ' + c.errors[0].replace(/<[^>]+>/g, '');
    return '';
  }

  function runBlocker() {
    if (R.running) return '';
    if (!E.base) return 'no engine configured · load a demo replay above, or set an engine endpoint';
    if (E.locked) return 'locked · enter the friend passphrase above, or load a demo replay';
    if (!E.online) return E.checked ? 'engine offline · retry from engine endpoint, or preview with a demo replay' : 'checking engine…';
    return deckProblem('a') || deckProblem('b');
  }

  function updateRun() {
    var why = runBlocker();
    var btn = $('run');
    btn.disabled = R.running || !!why;
    btn.textContent = R.running ? 'simulating…' : (R.act === '1' ? 'run matchup' : 'run matchup · ' + $('ngames').value + ' games');
    btn.setAttribute('aria-busy', R.running ? 'true' : 'false');
    if (!R.running) $('run-why').innerHTML = why ? '<span class="why">' + esc(why) + '</span>' : '';
  }

  function setStatus(html) { $('run-msg').innerHTML = html; }

  function startTimer(label) {
    R.t0 = performance.now();
    var el = $('run-timer');
    var tick = function () { el.textContent = label + ' · ' + ((performance.now() - R.t0) / 1000).toFixed(1) + ' s'; };
    tick();
    R.tick = setInterval(tick, 100);
  }
  function stopTimer() { clearInterval(R.tick); R.tick = null; return (performance.now() - R.t0) / 1000; }

  function runMatchup(e) {
    if (e) e.preventDefault();
    if (R.running || runBlocker()) return;
    var n = R.act === '1' ? 1 : parseInt($('ngames').value, 10) || 8;
    var seedRaw = $('seed').value.trim();
    var seed = seedRaw === '' ? null : Math.max(0, Math.min(2147483647, parseInt(seedRaw, 10) || 0));
    var mode = $('mode').value;
    var req = {
      deck0: $('text-a').value, deck1: $('text-b').value,
      deck0Name: nameOf('a'), deck1Name: nameOf('b'),
      seed: seed, mode: mode, n_games: n, include_replay: true
    };
    R.running = true;
    R.ctl = new AbortController();
    $('run-cancel').hidden = false;
    clearRateLimit();
    setStatus('');
    updateRun();
    startTimer('simulating ' + (n === 1 ? '1 game' : n + ' games · ' + (n / 2) + ' pairs') + ' · ' + mode);
    api('/api/simulate', { method: 'POST', body: req, timeout: 15 * 60 * 1000, signal: R.ctl.signal }).then(function (data) {
      var secs = stopTimer();
      if (data.ok === false) throw new Error(data.error || data.detail || 'engine reported a failed run');
      handleResult(data, req, secs);
    }).catch(function (err) {
      var secs = stopTimer();
      var aborted = R.ctl && R.ctl.signal.aborted;
      $('run-timer').textContent = (aborted ? 'stopped' : 'failed') + ' after ' + secs.toFixed(1) + ' s';
      if (!aborted && err && err.status === 429) rateLimited(err.retryAfter);
      else setStatus(aborted ? '<span>stopped waiting · the engine may still finish this run</span>' : '<span class="err">' + esc(err.message || String(err)) + '</span>');
    }).then(function () {
      R.running = false; R.ctl = null;
      $('run-cancel').hidden = true;
      updateRun();
      checkHealth();
    });
  }

  var LAST = null;

  function handleResult(data, req, secs) {
    LAST = { data: data, req: req };
    [['a', 'deck0_validation', req.deck0], ['b', 'deck1_validation', req.deck1]].forEach(function (x) {
      var v = data[x[1]];
      if (v && $('text-' + x[0]).value === x[2]) { D[x[0]].server = v; D[x[0]].serverFor = x[2]; renderTray(x[0]); }
    });
    var m = data.model || {};
    var meta = [data.mode || req.mode, (m.label || m.checkpoint || (typeof data.model === 'string' ? data.model : '')), data.device].filter(Boolean).map(esc);
    if (data.wall_s != null) meta.push('engine ' + fixed(data.wall_s, 1) + ' s');
    $('out-meta').innerHTML = (data.tag && data.tag !== 'simulation' ? esc(data.tag) + ' · ' : '') + meta.join(' · ');
    $('run-timer').textContent = 'done · ' + secs.toFixed(1) + ' s round trip';

    var sp = null;
    if (data.spread) {
      sp = normSpread(data.spread, data, req);
      renderSpread(sp);
    } else {
      $('spread-card').hidden = true;
      SP = null;
    }

    var rep = data.replay || null, seatDecks = null, gi = null;
    if (sp) {
      for (var i = 0; i < sp.games.length; i++) if (sp.games[i].replay) { rep = sp.games[i].replay; seatDecks = [sp.games[i].seat0, other(sp.games[i].seat0)]; gi = i; break; }
    }
    if (rep) {
      loadReplay(rep, { source: 'engine', seatDecks: seatDecks, gi: gi, nameA: req.deck0Name, nameB: req.deck1Name, mode: data.mode || req.mode });
      var w = rep.winner, sd = RP.seatDeck;
      if (!sp && (w === 0 || w === 1)) setStatus('<span>' + deckTag(sd[w]) + ' ' + esc(sd[w] === 'A' ? req.deck0Name : req.deck1Name) + ' won as P' + w + ' · ' + maxTurn(rep.steps || []) + ' turns</span>');
      else if (!sp) setStatus('<span>no winner' + (rep.censored ? ' · censored' : '') + '</span>');
    } else if (!sp) {
      setStatus('<span>the engine returned no replay</span>');
    }
    if (sp) setStatus('<span>' + sp.n + ' games · ' + sp.decided + ' decided' + (sp.censored ? ' · ' + sp.censored + ' censored' : '') + (sp.aborts ? ' · ' + sp.aborts + ' aborted' : '') + '</span>');
    $('out').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  /* =====================================================================
     paired spread
     ===================================================================== */
  var SP = null;

  function deckLetter(v) {
    if (v === 0 || v === '0' || v === 'A' || v === 'a' || v === 'deck0' || v === 'deckA') return 'A';
    if (v === 1 || v === '1' || v === 'B' || v === 'b' || v === 'deck1' || v === 'deckB') return 'B';
    return null;
  }
  function frac(x) { if (x == null || !isFinite(x)) return null; x = +x; return x > 1 ? x / 100 : x; }
  function mean(a) { var v = a.filter(function (x) { return x != null && isFinite(x); }); return v.length ? v.reduce(function (s, x) { return s + x; }, 0) / v.length : null; }

  /* assumption, documented in the reply: game.winner is a seat (as in replay json); game.winner_deck, if sent, is the deck (0/1 or A/B).
     seat-0 deck comes from seat0_deck / p0_deck / swapped, else games alternate A, B within each pair. */
  function normSpread(sp, data, req) {
    var raw = sp.games || sp.results || [];
    var games = raw.map(function (g, i) {
      var s0 = deckLetter(g.seat0_deck != null ? g.seat0_deck : (g.p0_deck != null ? g.p0_deck : g.deck_seat0));
      if (!s0 && typeof g.swapped === 'boolean') s0 = g.swapped ? 'B' : 'A';
      if (!s0) s0 = i % 2 ? 'B' : 'A';
      var wSeat = g.winner_seat != null ? g.winner_seat : g.winner;
      wSeat = wSeat === 0 || wSeat === 1 ? wSeat : null;
      var wDeck = deckLetter(g.winner_deck);
      if (!wDeck && wSeat != null) wDeck = wSeat === 0 ? s0 : other(s0);
      if (wDeck && wSeat == null) wSeat = wDeck === s0 ? 0 : 1;
      var cens = !!g.censored, ab = !!(g.aborted || g.abort || g.error);
      var rep = g.replay || null;
      return {
        i: i, pair: g.pair != null ? +g.pair : Math.floor(i / 2), seat0: s0,
        winnerSeat: cens || ab ? null : wSeat, winnerDeck: cens || ab ? null : wDeck,
        censored: cens, aborted: ab, error: g.error || null,
        turns: g.turns != null ? g.turns : (rep ? maxTurn(rep.steps || []) : null),
        decisions: g.decisions != null ? g.decisions : (rep && rep.steps ? rep.steps.length : null),
        seed: g.seed != null ? g.seed : (rep ? rep.seed : null), replay: rep
      };
    });
    // a top-level replay with no per-game replays is taken to be game 1
    if (data && data.replay && games.length && !games.some(function (g) { return g.replay; })) games[0].replay = data.replay;

    var decided = games.filter(function (g) { return g.winnerDeck; });
    var aW = decided.filter(function (g) { return g.winnerDeck === 'A'; }).length;
    var n = sp.n_games != null ? sp.n_games : games.length;
    var out = {
      nameA: req.deck0Name, nameB: req.deck1Name, mode: (data && data.mode) || req.mode,
      n: n, pairs: sp.n_pairs != null ? sp.n_pairs : Math.ceil(n / 2), games: games,
      decided: sp.n_decided != null ? sp.n_decided : decided.length,
      aWins: sp.deck0_wins != null ? sp.deck0_wins : aW,
      bWins: sp.deck1_wins != null ? sp.deck1_wins : decided.length - aW,
      censored: firstNum(sp.censored, sp.n_censored, games.filter(function (g) { return g.censored; }).length),
      aborts: firstNum(sp.aborts, sp.n_aborts, sp.aborted, games.filter(function (g) { return g.aborted; }).length),
      meanTurns: firstNum(sp.mean_turns, mean(games.map(function (g) { return g.turns; }))),
      meanDecisions: firstNum(sp.mean_decisions, mean(games.map(function (g) { return g.decisions; }))),
      wall: firstNum(sp.wall_s, data && data.wall_s)
    };
    out.wr = frac(firstNum(sp.deck0_winrate, sp.winrate, out.decided ? out.aWins / out.decided : null));
    var ci = sp.ci95 || sp.ci || (sp.ci_lo != null ? [sp.ci_lo, sp.ci_hi] : null);
    if (ci && ci.length === 2 && ci[0] != null) { out.ci = [frac(ci[0]), frac(ci[1])]; out.ciSrc = 'engine'; }
    else {
      out.ci = pairBootstrap(games, 2000);
      out.ciSrc = out.ci ? 'pair bootstrap, 2,000 resamples, in browser' : 'too few decided pairs for a ci';
    }
    out.seat = seatSplit(games, sp);
    return out;
  }
  function firstNum() { for (var i = 0; i < arguments.length; i++) { var v = arguments[i]; if (typeof v === 'number' && isFinite(v)) return v; } return null; }

  function seatSplit(games) {
    function rate(list, pred) { var d = list.filter(function (g) { return g.winnerDeck; }); return { w: d.filter(pred).length, d: d.length }; }
    return {
      aAsP0: rate(games.filter(function (g) { return g.seat0 === 'A'; }), function (g) { return g.winnerDeck === 'A'; }),
      aAsP1: rate(games.filter(function (g) { return g.seat0 === 'B'; }), function (g) { return g.winnerDeck === 'A'; }),
      p0: rate(games, function (g) { return g.winnerSeat === 0; })
    };
  }

  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  /* cluster bootstrap over seat-swapped pairs: resample pairs, win rate = deck A wins / decided games */
  function pairBootstrap(games, B) {
    var byPair = {}, keys = [];
    games.forEach(function (g) {
      if (!byPair[g.pair]) { byPair[g.pair] = { w: 0, d: 0 }; keys.push(g.pair); }
      if (g.winnerDeck) { byPair[g.pair].d++; if (g.winnerDeck === 'A') byPair[g.pair].w++; }
    });
    var P = keys.map(function (k) { return byPair[k]; }).filter(function (p) { return p.d > 0; });
    if (P.length < 2) return null;
    var rng = mulberry32(0x5eed), stats = [];
    for (var b = 0; b < B; b++) {
      var w = 0, d = 0;
      for (var k = 0; k < P.length; k++) { var p = P[Math.floor(rng() * P.length)]; w += p.w; d += p.d; }
      if (d) stats.push(w / d);
    }
    stats.sort(function (x, y) { return x - y; });
    var q = function (f) { return stats[Math.min(stats.length - 1, Math.max(0, Math.floor(f * (stats.length - 1))))]; };
    return [q(0.025), q(0.975)];
  }

  function renderSpread(sp) {
    SP = sp;
    $('spread-card').hidden = false;
    $('sp-tag').innerHTML = '<span class="tag-sim">simulation</span><span>paired seat-swapped spread · ' + esc(sp.mode || 'greedy') + '</span>';

    var A = '<span class="dA">' + DECK_GLYPH.A + ' deck A</span> ' + esc(sp.nameA);
    var head;
    if (sp.wr == null) head = 'no decided games · ' + A;
    else head = A + ' wins <span class="big">' + pct(sp.wr, 1) + '</span> ' +
      (sp.ci ? '<span class="ci">95% ci ' + pct(sp.ci[0], 1) + '–' + pct(sp.ci[1], 1) + '</span>' : '<span class="ci">no ci</span>');
    $('sp-head').innerHTML = head;
    var meta = '<b>' + sp.n + '</b> games / <b>' + sp.pairs + '</b> pairs · ' + sp.decided + ' decided · ci: ' + esc(sp.ciSrc);
    if (sp.ci && sp.ci[1] - sp.ci[0] > 0.3) meta += ' · <span class="dB">⚠ wide ci: too few games to call this matchup</span>';
    $('sp-meta').innerHTML = meta;

    // win-rate bar
    var bar = $('sp-bar');
    var wr = sp.wr;
    var h = '<div class="lb-wr-names"><span class="dA">' + DECK_GLYPH.A + ' deck A · ' + esc(sp.nameA) + '</span><span class="dB">' + esc(sp.nameB) + ' · deck B ' + DECK_GLYPH.B + '</span></div>';
    h += '<div class="lb-wr-track">';
    if (wr != null) h += '<div class="lb-wr-a' + (wr >= 0.999 ? ' full' : '') + '" style="width:' + (wr * 100).toFixed(2) + '%"></div>';
    h += '<div class="lb-wr-50" aria-hidden="true"></div>';
    if (wr != null) h += '<div class="lb-wr-pt" style="left:' + (wr * 100).toFixed(2) + '%"></div>';
    h += '</div><div class="lb-wr-cirow" aria-hidden="true">';
    if (sp.ci) h += '<div class="lb-wr-ci" style="left:' + (sp.ci[0] * 100).toFixed(2) + '%;width:' + (Math.max(0.004, sp.ci[1] - sp.ci[0]) * 100).toFixed(2) + '%"></div>';
    if (wr != null) h += '<div class="lb-wr-dot" style="left:' + (wr * 100).toFixed(2) + '%"></div>';
    h += '</div><div class="lb-wr-axis" aria-hidden="true"><span style="left:0">0%</span><span style="left:25%">25</span><span style="left:50%">50%</span><span style="left:75%">75</span><span style="left:100%">100%</span></div>';
    h += '<div class="lb-wr-key"><span><i class="ka"></i>deck A wins (solid)</span><span><i class="kb"></i>deck B wins (hatched)</span><span><i class="kci"></i>95% ci, ○ point estimate</span><span>dashed line = 50%</span></div>';
    bar.innerHTML = h;
    bar.setAttribute('aria-label', wr == null ? 'no decided games' : 'deck A ' + sp.nameA + ' wins ' + pct(wr, 1) + (sp.ci ? ', 95% confidence interval ' + pct(sp.ci[0], 1) + ' to ' + pct(sp.ci[1], 1) : '') + ', over ' + sp.decided + ' decided games');

    // stats
    function stat(k, v, flagged) { return '<div' + (flagged ? ' class="flagged"' : '') + '><dt>' + k + '</dt><dd>' + v + '</dd></div>'; }
    $('sp-stats').innerHTML = [
      stat('games', sp.n + ' <small>/ ' + sp.pairs + ' pairs</small>'),
      stat('W–L, deck A', sp.aWins + '–' + sp.bWins + ' <small>of ' + sp.decided + ' decided</small>'),
      stat('censored', sp.censored + ' <small>hit the turn cap</small>', sp.censored > 0),
      stat('aborted', sp.aborts + ' <small>engine errors</small>', sp.aborts > 0),
      stat('mean turns', fixed(sp.meanTurns, 1)),
      stat('mean decisions', fixed(sp.meanDecisions, 0)),
      stat('engine wall time', sp.wall != null ? fixed(sp.wall, 1) + ' <small>s</small>' : '—')
    ].join('');

    // seat split
    function srow(lbl, r, p0) {
      var v = r.d ? r.w / r.d : null;
      return '<div class="lb-seat-row"><span class="lbl">' + lbl + '</span><span class="v">' + (v == null ? '—' : pct(v, 0)) + '</span><span class="n">' + r.w + '/' + r.d + '</span>' +
        '<span class="bar' + (p0 ? ' p0' : '') + '"><i style="width:' + ((v || 0) * 100).toFixed(1) + '%"></i></span></div>';
    }
    $('sp-seats').innerHTML = '<h4>seat split</h4>' +
      srow(deckTag('A') + ' wins when deck A is P0', sp.seat.aAsP0) +
      srow(deckTag('A') + ' wins when deck A is P1', sp.seat.aAsP1) +
      srow('P0 seat wins, either deck', sp.seat.p0, true) +
      '<p class="lb-seat-note">P0 is a seat, not the first player: setup decides who goes first.</p>';

    // games
    $('sp-games').innerHTML = sp.games.map(function (g) {
      var win = g.censored ? '<span class="fl">censored</span>' : g.aborted ? '<span class="fl">aborted</span>' :
        g.winnerDeck ? deckTag(g.winnerDeck) + ' <span class="muted">as P' + g.winnerSeat + '</span>' : '—';
      var flags = [g.censored ? '⚠ censored' : '', g.aborted ? '✕ abort' + (g.error ? ': ' + g.error : '') : ''].filter(Boolean).join(' · ');
      return '<tr' + (g.replay ? ' data-gi="' + g.i + '"' : '') + '>' +
        '<td class="r num">' + (g.i + 1) + '</td><td class="r num">' + (g.pair + 1) + '</td>' +
        '<td>' + deckTag(g.seat0) + '</td><td>' + win + '</td>' +
        '<td class="r num">' + (g.turns != null ? g.turns : '—') + '</td><td class="r num">' + (g.decisions != null ? g.decisions : '—') + '</td>' +
        '<td><span class="fl' + (flags ? '' : ' none') + '">' + esc(flags || '—') + '</span></td>' +
        '<td class="r">' + (g.replay ? '<button type="button" class="lb-btn" data-gi="' + g.i + '">▶ view</button>' : '<span class="muted" title="the engine did not return this replay">—</span>') + '</td></tr>';
    }).join('');
    markGame(RP.gi);
  }

  function markGame(gi) {
    var rows = $('sp-games').querySelectorAll('tr');
    for (var i = 0; i < rows.length; i++) rows[i].classList.toggle('on', gi != null && rows[i].getAttribute('data-gi') === String(gi));
  }

  function openGame(gi) {
    if (!SP) return;
    var g = SP.games[gi];
    if (!g || !g.replay) return;
    loadReplay(g.replay, { source: 'engine', seatDecks: [g.seat0, other(g.seat0)], gi: gi, nameA: SP.nameA, nameB: SP.nameB, mode: SP.mode });
    $('stage').scrollIntoView({ behavior: 'auto', block: 'start' });
  }

  /* =====================================================================
     replay stage (port of assets/replays.js)
     ===================================================================== */
  var RP = {
    data: null, steps: [], vis: [], vi: 0, playing: false, timer: null, speed: 800,
    skip: true, hands: true, drawer: true, art: {}, artFold: {}, lastIdx: -1,
    seatDeck: ['A', 'B'], names: ['', ''], gi: null, source: ''
  };

  function normName(s) { return String(s == null ? '' : s).replace(/[’'`]/g, "'").trim().toLowerCase(); }
  function foldName(s) { return normName(s).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function artOf(name) {
    var k = normName(name);
    if (RP.art[k]) return RP.art[k];
    var f = foldName(name);
    return RP.artFold[f] || null;
  }
  function glyphOf(seat) { return DECK_GLYPH[RP.seatDeck[seat]] || ''; }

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
        if (o.playerIndex != null) bits.push('P' + o.playerIndex + ' ' + (glyphOf(o.playerIndex) || ''));
        if (o.energyIndex != null) bits.push('energy #' + (o.energyIndex + 1));
        if (o.area != null) bits.push('zone ' + o.area + ' · slot ' + o.index);
        return bits.join(' · ');
      } catch (e) { return s; }
    }
    var m = /^Action#(\d+)$/.exec(s);
    if (m) return 'option #' + m[1] + ' (unlabeled)';
    return s;
  }
  function fmtLabel(label) { return esc(plainLabel(label)).replace(/\{([A-Z])\}/g, function (_, L) { return pip(L, 'sm'); }); }
  function cardName(n) { return esc(n).replace(/\{([A-Z])\}/g, function (_, L) { return pip(L, 'sm'); }); }
  function seatHTML(s) { return s === 0 || s === 1 ? '<span class="seat s' + s + '">' + glyphOf(s) + ' P' + s + '</span>' : ''; }
  function maxTurn(steps) { var t = 0; steps.forEach(function (st) { var x = (st.board && st.board.turn) || 0; if (x > t) t = x; }); return t; }

  var KINDS = { pokemon: {}, tool: {}, stadium: {} };
  function buildKinds(steps) {
    steps.forEach(function (st) {
      var b = st.board; if (!b) return;
      if (b.stadium && b.stadium.name) KINDS.stadium[b.stadium.name] = 1;
      (b.players || []).forEach(function (p) {
        (p.active || []).concat(p.bench || []).forEach(function (m) {
          KINDS.pokemon[m.name] = 1;
          (m.tools || []).forEach(function (t) { KINDS.tool[t.name] = 1; });
        });
      });
    });
  }
  function kindOf(name) {
    if (/Energy/.test(name)) return 'energy';
    if (KINDS.pokemon[name]) return 'pokemon';
    if (KINDS.tool[name]) return 'tool';
    if (KINDS.stadium[name]) return 'stadium';
    return '';
  }

  function monCard(m, seat, opts) {
    opts = opts || {};
    var hp = m.hp != null ? m.hp : (m.maxHp || 0) - (m.dmg || 0);
    var max = m.maxHp || hp || 1;
    var fr = Math.max(0, Math.min(1, hp / max));
    var a = artOf(m.name);
    var zAttr = a ? ' data-zoom="' + esc(a.lg || a.sm) + '" data-zname="' + esc(m.name) + '"' : '';
    var h = '<div class="card p' + seat + (opts.active ? ' active' : '') + (a ? ' has-art' : '') + (opts.hit ? ' hit' : '') + '"' + zAttr + ' title="' + esc(m.name) + ' · hp ' + hp + '/' + max + '">';
    if (m.new) h += '<span class="newt">new</span>';
    if (m.dmg > 0) h += '<span class="dmg" title="damage">' + m.dmg + '</span>';
    var sts = opts.status && opts.status.length ? '<div class="sts">' + opts.status.map(function (s) { return '<span class="st-pill">' + esc(s) + '</span>'; }).join('') + '</div>' : '';
    var tools = m.tools && m.tools.length ? m.tools.map(function (t) { return t.name; }).join(', ') : '';
    var toolH = tools ? '<div class="tool" title="' + esc(tools) + '">' + esc(tools) + '</div>' : '';
    var hpbar = '<div class="hpbar' + (fr <= 1 / 3 ? ' low' : '') + '"><i style="width:' + (fr * 100).toFixed(1) + '%"></i></div>';
    var ens = (m.energies || []).map(function (e) { return pip(energyLetter(e)); }).join('');
    if (a) {
      h += '<div class="artbox"><img src="' + esc(a.sm) + '" alt="' + esc(m.name) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer">';
      if (ens) h += '<div class="ens">' + ens + '</div>';
      h += '</div><div class="hud">';
      h += '<div class="hpl"><span>' + esc(m.name) + '</span><span><b>' + hp + '</b><span class="mx">/' + max + '</span></span></div>';
      h += hpbar + sts + toolH + '</div>';
    } else {
      h += '<div class="nm">' + cardName(m.name) + '</div>';
      h += '<div class="hpl"><span>hp</span><span><b>' + hp + '</b><span class="mx"> / ' + max + '</span></span></div>';
      h += hpbar + sts + toolH + '<div class="ens">' + ens + '</div>';
    }
    return h + '</div>';
  }

  function handCards(hand, hidden) {
    if (!hand.length) return '<div class="hand-empty">empty hand</div>';
    if (hidden) return '<div class="hand" aria-label="' + hand.length + ' hidden cards">' + hand.map(function () { return '<div class="mc back"><span>?</span></div>'; }).join('') + '</div>';
    return '<div class="hand">' + hand.map(function (c) {
      var a = artOf(c.name);
      if (a) return '<div class="mc has-art" data-zoom="' + esc(a.lg || a.sm) + '" data-zname="' + esc(c.name) + '" title="' + esc(c.name) + '"><img src="' + esc(a.sm) + '" alt="' + esc(c.name) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>';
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
    if (!prevB || !prevB.players || !b.players) return hits;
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
    var b = st.board, p = (b.players || [])[seat] || {};
    var acting = st.seat === seat;
    var unset = b.turn === 0 && !p.prizes;
    var h = '<div class="meta">';
    h += '<div class="who"><span class="seat s' + seat + '">' + glyphOf(seat) + ' P' + seat + '</span><span class="lb-dkm s' + seat + ' d' + RP.seatDeck[seat] + '">deck ' + RP.seatDeck[seat] + '</span>' + (acting ? '<span class="acting-tag">to act</span>' : '') + '</div>';
    h += '<div class="deck">' + esc(RP.names[seat]) + '</div>';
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
    var hidden = seat === 1 && !RP.hands;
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
    var h = '<div class="tb" title="turn">' + turn + '</div><div class="act">';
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

  function renderPolicy(st) {
    var acts = (st.topActions || []).slice(0, 6);
    $('pol-meta').innerHTML = st.promptType === 'Terminal' ? 'final' : '<b>' + st.nLegal + '</b> legal · top ' + acts.length;
    if (!acts.length) { $('pol').innerHTML = '<li class="empty">no decision at this step</li>'; return; }
    $('pol').innerHTML = acts.map(function (a) {
      var p = Math.max(0, Math.min(1, a.prob || 0));
      return '<li class="' + (a.chosen ? 'ch' : '') + '"><span class="lb" title="' + esc(plainLabel(a.label)) + '">' + fmtLabel(a.label) + '</span><span class="pv">' + pct(p, p > 0 && p < 0.01 ? 1 : 0) + '</span><span class="bar"><i style="width:' + (p * 100).toFixed(1) + '%"></i></span></li>';
    }).join('');
  }

  function renderValue(st) {
    var over = st.promptType === 'Terminal';
    var h = glyphOf(0) + ' P0 <b>' + (st.vP0 != null ? pct(st.vP0) : '—') + '</b>';
    if (!over && (st.seat === 0 || st.seat === 1) && st.vSeat != null) h += ' · ' + glyphOf(st.seat) + ' P' + st.seat + ' self <b>' + pct(st.vSeat) + '</b>';
    if (over) h += ' · final';
    $('v-read').innerHTML = h;
  }

  var WP = { w: 0, h: 150, ml: 30, mr: 6, mt: 14, mb: 4 };
  function wpX(i) { var n = Math.max(1, RP.steps.length - 1); return WP.ml + (i / n) * (WP.w - WP.ml - WP.mr); }
  function wpY(v) { return WP.mt + (1 - v) * (WP.h - WP.mt - WP.mb); }
  function vOf(st) { return st.vP0 != null && isFinite(st.vP0) ? st.vP0 : 0.5; }

  function renderCurve() {
    var box = $('wp');
    if (!RP.steps.length || !box.clientWidth) return;
    WP.w = box.clientWidth; WP.h = box.clientHeight || 150;
    var x0 = WP.ml, x1 = WP.w - WP.mr, y50 = wpY(0.5);
    var s = '<svg viewBox="0 0 ' + WP.w + ' ' + WP.h + '" aria-hidden="true">';
    s += '<rect class="zone0" x="' + x0 + '" y="' + wpY(1) + '" width="' + (x1 - x0) + '" height="' + (y50 - wpY(1)) + '"/>';
    s += '<rect class="zone1" x="' + x0 + '" y="' + y50 + '" width="' + (x1 - x0) + '" height="' + (wpY(0) - y50) + '"/>';
    [0, 0.25, 0.75, 1].forEach(function (v) { s += '<line class="grid" x1="' + x0 + '" x2="' + x1 + '" y1="' + wpY(v) + '" y2="' + wpY(v) + '"/>'; });
    s += '<line class="par" x1="' + x0 + '" x2="' + x1 + '" y1="' + y50 + '" y2="' + y50 + '"/>';
    [[1, '100%'], [0.5, '50%'], [0, '0%']].forEach(function (a) { s += '<text class="ax" x="' + (x0 - 5) + '" y="' + (wpY(a[0]) + 3.5) + '" text-anchor="end">' + a[1] + '</text>'; });
    var lastT = -1, lastLX = -99;
    RP.steps.forEach(function (st, i) {
      var t = st.board.turn;
      if (t !== lastT && t > 0) {
        var x = wpX(i);
        s += '<line class="tt" x1="' + x + '" x2="' + x + '" y1="' + WP.mt + '" y2="' + wpY(0) + '"/>';
        if (x - lastLX > 22) { s += '<text class="tl" x="' + (x + 2) + '" y="' + (WP.mt - 4) + '">T' + t + '</text>'; lastLX = x; }
      }
      lastT = t;
    });
    s += '<text class="zl0" x="' + (x0 + 4) + '" y="' + (wpY(1) + 11) + '">' + glyphOf(0) + ' P0 · deck ' + RP.seatDeck[0] + ' favored</text>';
    s += '<text class="zl1" x="' + (x0 + 4) + '" y="' + (wpY(0) - 4) + '">' + glyphOf(1) + ' P1 · deck ' + RP.seatDeck[1] + ' favored</text>';
    var d = RP.steps.map(function (st, i) { return (i ? 'L' : 'M') + wpX(i).toFixed(1) + ' ' + wpY(vOf(st)).toFixed(1); }).join('');
    s += '<path class="ln" d="' + d + '"/>';
    s += '<line class="hov" id="wp-hov" x1="0" x2="0" y1="' + WP.mt + '" y2="' + wpY(0) + '" visibility="hidden"/>';
    s += '<g id="wp-cur"></g></svg><div class="wp-tip" id="wp-tip" hidden></div>';
    box.innerHTML = s;
    renderCursor();
  }
  function renderCursor() {
    var g = document.getElementById('wp-cur');
    if (!g) return;
    var idx = RP.vis[RP.vi];
    if (idx == null) { g.innerHTML = ''; return; }
    var x = wpX(idx), y = wpY(vOf(RP.steps[idx]));
    g.innerHTML = '<line class="cur" x1="' + x + '" x2="' + x + '" y1="' + WP.mt + '" y2="' + wpY(0) + '"/><circle class="curd" cx="' + x + '" cy="' + y + '" r="4"/>';
  }
  function curveIndexAt(clientX) {
    var r = $('wp').getBoundingClientRect();
    var n = RP.steps.length - 1;
    var t = (clientX - r.left - WP.ml) / (WP.w - WP.ml - WP.mr);
    return Math.max(0, Math.min(n, Math.round(t * n)));
  }
  function nearestVis(idx) {
    var best = 0, bd = Infinity;
    for (var i = 0; i < RP.vis.length; i++) { var d = Math.abs(RP.vis[i] - idx); if (d < bd) { bd = d; best = i; } }
    return best;
  }

  function buildLog() {
    var prevT = null;
    $('log').innerHTML = RP.vis.map(function (idx, vi) {
      var st = RP.steps[idx], t = st.board.turn;
      var cp = chosenProb(st);
      var cls = t !== prevT && vi > 0 ? 'tstart' : '';
      prevT = t;
      return '<li data-vi="' + vi + '" class="' + cls + '"><span class="t">' + (t === 0 ? 'set' : 'T' + t) + '</span>' +
        (st.seat >= 0 ? seatHTML(st.seat) : '<span class="seat">end</span>') +
        '<span class="l" title="' + esc(plainLabel(st.chosenLabel)) + '">' + fmtLabel(st.chosenLabel) + '</span>' +
        '<span class="p">' + (cp != null && st.promptType !== 'Terminal' ? pct(cp) : '') + '</span></li>';
    }).join('');
    var forced = RP.steps.length - RP.vis.length;
    $('log-meta').textContent = RP.vis.length + ' shown' + (RP.skip && forced ? ' · ' + forced + ' forced hidden' : '');
  }
  function syncLog() {
    var log = $('log');
    var prev = log.querySelector('li.on');
    if (prev) prev.classList.remove('on');
    var li = log.querySelector('li[data-vi="' + RP.vi + '"]');
    if (!li) return;
    li.classList.add('on');
    if (log.offsetParent !== null) log.scrollTop = Math.max(0, li.offsetTop - log.clientHeight / 2 + li.offsetHeight / 2);
  }

  function computeVis() {
    var last = RP.steps.length - 1;
    RP.vis = [];
    RP.steps.forEach(function (st, i) {
      if (!RP.skip || st.nLegal > 1 || i === last || st.promptType === 'Terminal') RP.vis.push(i);
    });
    $('scrub').max = String(Math.max(0, RP.vis.length - 1));
  }

  function render() {
    var idx = RP.vis[RP.vi];
    var st = RP.steps[idx];
    if (!st) return;
    var prevIdx = RP.lastIdx;
    var adjacent = prevIdx >= 0 && idx > prevIdx && idx - prevIdx <= 3;
    var hits = adjacent ? hitMap(RP.steps[prevIdx].board, st.board) : {};
    renderSide(1, st, hits);
    renderMid(st);
    renderSide(0, st, hits);
    renderPolicy(st);
    renderValue(st);
    renderCursor();
    syncLog();
    $('scrub').value = String(RP.vi);
    $('pos').textContent = 'step ' + (idx + 1) + ' / ' + RP.steps.length;
    RP.lastIdx = idx;
  }

  function go(vi) {
    if (!RP.vis.length) return;
    RP.vi = Math.max(0, Math.min(RP.vis.length - 1, vi));
    render();
  }
  function nextTurn() {
    var cur = RP.steps[RP.vis[RP.vi]].board.turn;
    for (var i = RP.vi + 1; i < RP.vis.length; i++) if (RP.steps[RP.vis[i]].board.turn > cur) return go(i);
    go(RP.vis.length - 1);
  }
  function setPlaying(on) {
    RP.playing = on;
    clearTimeout(RP.timer);
    var b = $('b-play');
    b.textContent = on ? '⏸ pause' : '▶ play';
    b.setAttribute('aria-label', on ? 'pause' : 'play');
    if (on) { if (RP.vi >= RP.vis.length - 1) go(0); tick(); }
  }
  function tick() {
    RP.timer = setTimeout(function () {
      if (!RP.playing) return;
      if (RP.vi >= RP.vis.length - 1) { setPlaying(false); return; }
      go(RP.vi + 1);
      tick();
    }, RP.speed);
  }

  function inferSeatDecks(data, o) {
    if (o.seatDecks && o.seatDecks[0]) return o.seatDecks;
    var s0 = deckLetter(data.seat0_deck);
    if (!s0 && typeof data.swapped === 'boolean') s0 = data.swapped ? 'B' : 'A';
    if (!s0 && o.nameA && o.nameB && o.nameA !== o.nameB) {
      if (data.deck0Name === o.nameB && data.deck1Name === o.nameA) s0 = 'B';
    }
    s0 = s0 || 'A';
    return [s0, other(s0)];
  }

  function stageSummary() {
    var d = RP.data, sd = RP.seatDeck;
    var w = d.winner;
    var steps = RP.steps, last = steps[steps.length - 1];
    var fp = last && last.board && last.board.players ? [(last.board.players[0] || {}).prizes, (last.board.players[1] || {}).prizes] : ['?', '?'];
    var src = RP.source === 'demo' ? '<span class="tag-sim">simulation</span><span class="muted">demo · static showcase replay, not your decks</span>' :
      '<span class="tag-sim">simulation</span>' + (RP.gi != null ? '<span class="muted">game ' + (RP.gi + 1) + (SP ? ' of ' + SP.n : '') + '</span>' : '');
    return src +
      '<span>' + seatHTML(0) + ' <span class="lb-dkm s0 d' + sd[0] + '">deck ' + sd[0] + '</span> ' + esc(RP.names[0]) + ' <span class="sep">vs</span> ' + seatHTML(1) + ' <span class="lb-dkm s1 d' + sd[1] + '">deck ' + sd[1] + '</span> ' + esc(RP.names[1]) + '</span>' +
      (w === 0 || w === 1 ? '<span class="pill s' + w + ' d' + sd[w] + '">' + glyphOf(w) + ' P' + w + ' · deck ' + sd[w] + ' wins</span>' : '<span class="pill">no result</span>') +
      '<span>' + maxTurn(steps) + ' turns · ' + steps.length + ' decisions · prizes left ' + (fp[0] != null ? fp[0] : '?') + '–' + (fp[1] != null ? fp[1] : '?') +
      (d.seed != null ? ' · seed ' + esc(d.seed) : '') + (d.censored ? ' · censored' : '') + (d.wall_s != null ? ' · ' + fixed(d.wall_s, 1) + ' s' : '') + '</span>';
  }

  function loadReplay(data, o) {
    o = o || {};
    if (!data) return;
    setPlaying(false);
    RP.data = data;
    RP.steps = (data && data.steps) || [];
    RP.source = o.source || 'engine';
    RP.gi = o.gi != null ? o.gi : null;
    RP.seatDeck = inferSeatDecks(data || {}, o);
    var nm = { A: o.nameA || 'deck A', B: o.nameB || 'deck B' };
    /* engine runs: name by deck letter, so a seat-swapped game can't inherit the wrong name; demos: trust the file */
    RP.names = RP.source === 'demo' || !o.nameA ? [data.deck0Name || nm[RP.seatDeck[0]], data.deck1Name || nm[RP.seatDeck[1]]] : [nm[RP.seatDeck[0]], nm[RP.seatDeck[1]]];
    $('stage').classList.toggle('swapped', RP.seatDeck[0] === 'B');
    $('stage-dl').disabled = false;
    markGame(RP.gi);
    if (!RP.steps.length) {
      $('main').hidden = true;
      $('stage-empty').hidden = false;
      $('stage-empty').textContent = 'this replay has no recorded steps.';
      $('stage-sum').innerHTML = stageSummary();
      return;
    }
    $('stage-empty').hidden = true;
    $('main').hidden = false;
    buildKinds(RP.steps);
    RP.lastIdx = -1;
    $('stage-sum').innerHTML = stageSummary();
    computeVis();
    buildLog();
    RP.vi = 0;
    requestAnimationFrame(function () { renderCurve(); render(); });
    render();
  }

  function downloadReplay() {
    if (!RP.data) return;
    var blob = new Blob([JSON.stringify(RP.data)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ditto6-lab-' + slug(RP.names[0] + '-vs-' + RP.names[1]) + (RP.data.seed != null ? '-seed' + RP.data.seed : '') + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function setToggle(id, on) { $(id).setAttribute('aria-pressed', on ? 'true' : 'false'); }
  function setDrawer(on) {
    RP.drawer = on;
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

  /* =====================================================================
     offline demo
     ===================================================================== */
  var DEMO = { manifest: null, loading: null, cache: {} };
  function ensureDemo() {
    if (DEMO.manifest || DEMO.loading) return DEMO.loading || Promise.resolve(DEMO.manifest);
    DEMO.loading = fetch('/replays/manifest.json').then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (man) {
      DEMO.manifest = man;
      $('demo-sel').innerHTML = (man.matches || []).map(function (m) {
        var w = m.winner === 0 || m.winner === 1 ? (m.winner === 0 ? '● P0' : '■ P1') + ' wins' : 'no result';
        return '<option value="' + esc(m.id) + '">' + esc(m.title) + ' — ' + m.turns + ' turns · ' + w + '</option>';
      }).join('');
      $('demo-load').disabled = false;
      return man;
    }).catch(function (err) {
      $('demo-sel').innerHTML = '<option value="">demo replays unavailable</option>';
      $('demo-load').disabled = true;
      DEMO.loading = null;
      throw err;
    });
    return DEMO.loading;
  }
  function loadDemo() {
    var id = $('demo-sel').value;
    var man = DEMO.manifest;
    if (!man || !id) return;
    var mm = (man.matches || []).filter(function (m) { return m.id === id; })[0];
    if (!mm) return;
    var btn = $('demo-load');
    btn.disabled = true;
    btn.textContent = 'loading…';
    var p = DEMO.cache[id] ? Promise.resolve(DEMO.cache[id]) : fetch(mm.file).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
    p.then(function (data) {
      DEMO.cache[id] = data;
      if (!data.deck0Name) data.deck0Name = mm.deck0Name;
      if (!data.deck1Name) data.deck1Name = mm.deck1Name;
      loadReplay(data, { source: 'demo', seatDecks: ['A', 'B'], nameA: mm.deck0Name, nameB: mm.deck1Name });
      $('out-meta').textContent = 'demo · ' + (man.model || 'Ditto 6') + ' · greedy';
      $('stage').scrollIntoView({ behavior: 'auto', block: 'start' });
    }).catch(function (err) {
      $('stage-empty').hidden = false;
      $('stage-empty').textContent = 'could not load this demo replay (' + err.message + ')';
    }).then(function () { btn.disabled = false; btn.textContent = 'load demo replay'; });
  }

  /* =====================================================================
     wiring
     ===================================================================== */
  function isTyping(t) {
    if (!t) return false;
    var tag = t.tagName || '';
    return tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && t.type !== 'range') || t.isContentEditable;
  }

  function bind() {
    // engine
    $('eng-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = cleanBase($('eng-url').value);
      if (v && !/^https?:\/\/[^\s/]+\S*$/i.test(v) && !/^\/[^\s/]\S*$/.test(v)) { $('eng-note').textContent = 'needs a full url like http://127.0.0.1:8771, or a same-origin proxy path like /api/lab'; return; }
      if (v) { store('api', v); setBase(v, 'saved in this browser'); }
      else { store('api', null); var r = resolveApi(); setBase(r.url, r.src); }
    });
    $('eng-retry').onclick = function () { E.checked = false; applyEngine(); checkHealth(); };
    $('eng-lock').onclick = function () {
      setPass(''); E.lock401 = false; E.authErr = '';
      applyEngine();
      checkHealth();
    };

    // friend passphrase: save it, then re-check health; coming back online re-fetches presets and re-validates both decks
    $('auth-bar').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = $('auth-pass').value.trim(), btn = $('auth-unlock');
      if (!v) { E.authErr = 'enter the passphrase first'; applyEngine(); $('auth-pass').focus(); return; }
      // http headers carry printable ascii only; anything else would make every fetch throw
      if (!/^[\x20-\x7e]+$/.test(v)) { E.authErr = 'passphrase has characters a header cannot carry · check for typos'; applyEngine(); $('auth-pass').focus(); return; }
      setPass(v);
      $('auth-pass').value = '';
      E.lock401 = false; E.authErr = ''; E.presetsFor = null;
      ['a', 'b'].forEach(function (s) { D[s].server = null; D[s].serverFor = null; D[s].err = null; });
      btn.disabled = true; btn.textContent = 'unlocking…';
      checkHealth().then(function () {
        btn.disabled = false; btn.textContent = 'unlock';
        if (E.locked) $('auth-pass').focus();
      });
    });
    $('eng-reset').onclick = function () { store('api', null); var r = resolveApi(); setBase(r.url, r.src); };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('eng-pop').open) { $('eng-pop').open = false; } });
    document.addEventListener('click', function (e) { var pop = $('eng-pop'); if (pop.open && !pop.contains(e.target)) pop.open = false; });

    // decks
    ['a', 'b'].forEach(function (s) {
      $('text-' + s).addEventListener('input', function () { onDeckInput(s, false); });
      $('name-' + s).addEventListener('input', function () { store('name-' + s, this.value); });
      $('preset-' + s).addEventListener('change', function () { if (this.value) applyPreset(s, this.value); else { D[s].preset = ''; store('preset-' + s, null); } });
      $('clear-' + s).onclick = function () {
        $('text-' + s).value = ''; $('name-' + s).value = ''; store('name-' + s, '');
        D[s].preset = ''; $('preset-' + s).value = ''; store('preset-' + s, null);
        onDeckInput(s, false); $('text-' + s).focus();
      };
      $('issues-' + s).addEventListener('click', function (e) {
        var ln = e.target.closest('.lb-ln');
        if (ln) { selectLine(s, parseInt(ln.getAttribute('data-line'), 10)); return; }
        var sg = e.target.closest('.lb-sug');
        if (sg) { var x = D[s].sugs[parseInt(sg.getAttribute('data-sug'), 10)]; if (x) replaceLine(s, x.line, x.text); }
      });
    });
    $('swap').onclick = swapDecks;

    // run
    $('act-1').onclick = function () { setAct('1'); };
    $('act-spread').onclick = function () { setAct('spread'); };
    $('ngames').onchange = function () { store('ngames', this.value); updateRun(); };
    $('mode').onchange = function () { store('mode', this.value); };
    $('run-form').addEventListener('submit', runMatchup);
    $('run-cancel').onclick = function () { if (R.ctl) R.ctl.abort(); };

    // spread games
    $('sp-games').addEventListener('click', function (e) {
      var tr = e.target.closest('[data-gi]');
      if (tr) openGame(parseInt(tr.getAttribute('data-gi'), 10));
    });

    // demo
    $('demo-load').onclick = loadDemo;

    // stage
    $('stage-dl').onclick = downloadReplay;
    $('b-first').onclick = function () { setPlaying(false); go(0); };
    $('b-prev').onclick = function () { setPlaying(false); go(RP.vi - 1); };
    $('b-next').onclick = function () { setPlaying(false); go(RP.vi + 1); };
    $('b-turn').onclick = function () { setPlaying(false); nextTurn(); };
    $('b-end').onclick = function () { setPlaying(false); go(RP.vis.length - 1); };
    $('b-play').onclick = function () { setPlaying(!RP.playing); };
    $('speed').onchange = function () { RP.speed = parseInt(this.value, 10) || 800; store('speed', String(RP.speed)); if (RP.playing) { clearTimeout(RP.timer); tick(); } };
    $('scrub').oninput = function () { setPlaying(false); go(parseInt(this.value, 10) || 0); };
    $('tg-skip').onclick = function () {
      var cur = RP.vis[RP.vi];
      RP.skip = !RP.skip; setToggle('tg-skip', RP.skip);
      if (!RP.steps.length) return;
      computeVis(); buildLog();
      RP.vi = nearestVis(cur);
      render();
    };
    $('tg-hands').onclick = function () {
      RP.hands = !RP.hands; setToggle('tg-hands', RP.hands);
      if (RP.steps.length) { RP.lastIdx = -1; render(); }
    };
    $('tg-drawer').onclick = function () { setDrawer(!RP.drawer); };
    var theme = applyTheme(themeStore() || 'system');
    $('tg-theme').onclick = function () { theme = applyTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]); themeStore(theme); };

    $('log').onclick = function (e) {
      var li = e.target.closest ? e.target.closest('li[data-vi]') : null;
      if (li) { setPlaying(false); go(parseInt(li.getAttribute('data-vi'), 10)); }
    };

    var wp = $('wp');
    wp.addEventListener('pointermove', function (e) {
      if (!RP.steps.length) return;
      var i = curveIndexAt(e.clientX), x = wpX(i);
      var hov = document.getElementById('wp-hov'), tip = document.getElementById('wp-tip');
      if (hov) { hov.setAttribute('x1', x); hov.setAttribute('x2', x); hov.setAttribute('visibility', 'visible'); }
      if (tip) {
        var st = RP.steps[i];
        tip.hidden = false;
        tip.style.left = Math.max(40, Math.min(WP.w - 40, x)) + 'px';
        tip.textContent = (st.board.turn ? 'T' + st.board.turn : 'setup') + ' · step ' + (i + 1) + ' · P0 ' + (st.vP0 != null ? pct(st.vP0) : '—');
      }
    });
    wp.addEventListener('pointerleave', function () {
      var hov = document.getElementById('wp-hov'), tip = document.getElementById('wp-tip');
      if (hov) hov.setAttribute('visibility', 'hidden');
      if (tip) tip.hidden = true;
    });
    wp.addEventListener('click', function (e) {
      if (!RP.steps.length) return;
      setPlaying(false);
      go(nearestVis(curveIndexAt(e.clientX)));
    });

    // shortcuts: never while typing in a decklist, name, seed or endpoint field
    document.addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(e.target)) return;
      if (!RP.vis.length || $('main').hidden) return;
      var k = e.key, tag = (e.target && e.target.tagName) || '';
      if (k === ' ' || k === 'Spacebar') {
        if (tag === 'BUTTON' || tag === 'SUMMARY' || tag === 'A') return;
        e.preventDefault(); setPlaying(!RP.playing);
      } else if (k === 'ArrowRight') { e.preventDefault(); setPlaying(false); go(RP.vi + 1); }
      else if (k === 'ArrowLeft') { e.preventDefault(); setPlaying(false); go(RP.vi - 1); }
      else if (k === 't' || k === 'T') { setPlaying(false); nextTurn(); }
      else if (k === 'd' || k === 'D') { setDrawer(!RP.drawer); }
    });

    var tbl = $('table'), zm = $('zoom');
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

    var rt = null;
    var onResize = function () { clearTimeout(rt); rt = setTimeout(renderCurve, 80); };
    if (window.ResizeObserver) new ResizeObserver(onResize).observe(wp);
    else window.addEventListener('resize', onResize);

    document.addEventListener('visibilitychange', function () { if (!document.hidden) checkHealth(); });
  }

  function restoreDecks() {
    var any = false;
    ['a', 'b'].forEach(function (s) {
      var t = store('text-' + s), n = store('name-' + s), p = store('preset-' + s);
      if (t != null && t !== '') { $('text-' + s).value = t; any = true; }
      if (n != null) $('name-' + s).value = n;
      if (p && presetById(p) && presetById(p).decklist === $('text-' + s).value) D[s].preset = p;
    });
    if (!any) {
      var defA = presetById('nice-2026-tord-dragapult-30520') || PRESETS[0];
      var defB = presetById('lucario-cyrus-rcc47') || PRESETS[1];
      if (defA) { $('text-a').value = defA.decklist; $('name-a').value = defA.name; D.a.preset = defA.id; }
      if (defB) { $('text-b').value = defB.decklist; $('name-b').value = defB.name; D.b.preset = defB.id; }
    }
    ['a', 'b'].forEach(function (s) { D[s].client = parseDeck($('text-' + s).value); renderTray(s); });
  }

  function init() {
    var sp = parseInt(store('speed'), 10);
    if (sp === 400 || sp === 800 || sp === 1400) { RP.speed = sp; $('speed').value = String(sp); }
    var ng = store('ngames');
    if (ng === '4' || ng === '8' || ng === '16') $('ngames').value = ng;
    bind();
    restoreDecks();
    fillPresets();
    setAct(store('act') === 'spread' ? 'spread' : '1');
    var wantMode = store('mode');
    setDrawer(window.matchMedia ? window.matchMedia('(min-width: 1101px)').matches : true);
    $('demo-load').disabled = true;
    $('demo-sel').innerHTML = '<option value="">loading demo replays…</option>';

    fetch('/replays/card-art.json?v=2').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (art) {
      RP.art = art || {};
      RP.artFold = {};
      Object.keys(RP.art).forEach(function (k) { RP.artFold[foldName(k)] = RP.art[k]; });
      if (RP.steps.length) { RP.lastIdx = -1; render(); }
    });

    var r = resolveApi();
    E.base = r.url; E.src = r.src;
    applyEngine();
    checkHealth().then(function () {
      if (wantMode === 'pimc' && !$('mode').querySelector('option[value="pimc"]').disabled) $('mode').value = 'pimc';
    });
    E.pollTimer = setInterval(function () { if (!document.hidden && !R.running) checkHealth(); }, 20000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
