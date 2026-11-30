# ditto-site

Static showcase for Ditto, an RL agent playing Pokémon TCG Live Ranked. Served at https://ditto.zarnab.dev.

- Zero build: `index.html` + `assets/`. Push to `main` to deploy (Vercel).
- Live figures hydrate in the browser from the public telemetry gist; `assets/snapshot.js` is the fallback.
- Refresh the fallback: `python tools/build_snapshot.py` (copies whitelisted display fields only).
- Experimental ledger: `assets/ledger.js`.
