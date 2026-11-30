# ditto-site

Static showcase for Ditto, an RL agent playing Pokémon TCG Live Ranked. Served at https://ditto.zarnab.dev.

- Zero build: `index.html` + `assets/`. Push to `main` to deploy (Vercel).
- Live figures hydrate in the browser from the public telemetry gist; `assets/snapshot.js` is the fallback.
- Refresh the fallback: `python tools/build_snapshot.py` (copies whitelisted display fields only).
- Experimental ledger: `assets/ledger.js`.
- Matchup spread exporter: `/spread` (`spread.html` + `assets/spread.js`), rendered on a 2x canvas so the preview is the PNG.
  `api/sprite.js` is a CORS pass-through for sprite PNGs (the sprite CDN sends no CORS header, which would taint the canvas).
  URL params: `model` (label or `all`), `theme=dark|light`, `group=0|1`, `aspect=auto|16x9`.
