"""Build the static fallback snapshot (assets/snapshot.js) from the public tracker gist.

Only whitelisted, display-safe fields are copied. Usage:
    python tools/build_snapshot.py            # fetch from the public gist
    python tools/build_snapshot.py live.json metrics.json ditto6.json
"""
import json
import sys
import urllib.request
from pathlib import Path

GIST = "https://gist.githubusercontent.com/zarnab222-dev/5ed601b0816b7f3a5fa5ff536b476f75/raw/"
OUT = Path(__file__).resolve().parent.parent / "assets" / "snapshot.js"


def load(name, path=None):
    if path:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    with urllib.request.urlopen(GIST + name, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def pick(d, keys):
    return {k: d.get(k) for k in keys} if isinstance(d, dict) else None


def sanitize_live(l):
    e = l.get("elo_tracker") or {}
    cal = e.get("calibration") or {}
    m = l.get("match") or {}
    side = lambda s: pick(s or {}, ["prizes", "deckCount", "handCount"])
    feed = l.get("feed") or []
    return {
        "updated_utc": l.get("updated_utc"),
        "state": l.get("state"),
        "mode": l.get("mode"),
        "deck": l.get("deck"),
        "deck_sprites": [x for x in (l.get("deck_sprites") or []) if isinstance(x, str)],
        "active_model": pick(l.get("active_model") or {}, ["model_label", "checkpoint_update", "checkpoint_sha256"]),
        "opponent_archetype": l.get("opponent_archetype"),
        "win_prob": l.get("win_prob"),
        "inference_ms": feed[0].get("inference_ms") if feed else None,
        "match": {"turn": m.get("turn"), "went": m.get("went"), "you": side(m.get("you")), "opponent": side(m.get("opponent"))},
        "totals": l.get("totals"),
        "elo": {
            "current": e.get("current_elo"),
            "peak": e.get("peak_elo"),
            "peak_model": e.get("peak_elo_model"),
            "arceus_games": e.get("arceus_games"),
            "by_model": e.get("by_model") or [],
            "per_model": cal.get("per_model") or {},
            "history": [pick(h, ["n", "at", "model", "winner", "opp", "opp_elo", "elo", "elo_after", "delta", "status"]) for h in e.get("history") or []],
        },
        # Completed games only, display fields only (powers /spread offline).
        "games": [sanitize_game(g) for g in l.get("games") or [] if g.get("winner") in ("you", "opponent")],
    }


def sanitize_game(g):
    out = pick(g, ["model_label", "opponent_archetype", "winner", "went", "mode", "deck", "elo"])
    out["opponent_sprites"] = [s for s in (g.get("opponent_sprites") or []) if isinstance(s, str)][:2]
    out["bridge_quality"] = {"status": (g.get("bridge_quality") or {}).get("status")}
    return out


def sanitize_metrics(m):
    p = (m.get("ppo") or {}).get("latest") or {}
    st = m.get("status") or {}
    gpu = m.get("gpu") or {}
    return {
        "updated_utc": m.get("updated_utc"),
        "run_name": m.get("run_name"),
        "status": pick(st, ["phase", "preset", "elapsed_min", "budget_min"]),
        "gpu": pick(gpu, ["name", "util_pct"]),
        "ppo": pick(p, ["update", "total_decisions", "dec_per_s", "entropy", "approx_kl", "clip_frac", "anchor_wr", "lr"]),
    }


def sanitize_ditto6(d):
    # Ditto 6 continuation-stage status only: no traces, paths or per-update series.
    s = d.get("stage2b") or {}
    arms = []
    for a in s.get("arms") or []:
        c = a.get("cell") or {}
        latest = c.get("latest") or {}
        arms.append({
            "id": a.get("id"),
            "status": c.get("status"),
            "u": latest.get("u", c.get("updates")),
            "target_u": a.get("target_updates"),
            "dec": latest.get("dec", c.get("total_decisions")),
            "dec_s": latest.get("dec_s"),
        })
    return {"updated_utc": d.get("updated_utc"), "stage_label": s.get("stage_label"), "issue": s.get("issue"), "arms": arms}


def main():
    a = sys.argv[1:]
    live = sanitize_live(load("live.json", a[0] if a else None))
    metrics = sanitize_metrics(load("metrics.json", a[1] if len(a) > 1 else None))
    ditto6 = sanitize_ditto6(load("ditto6.json", a[2] if len(a) > 2 else None))
    body = json.dumps({"live": live, "metrics": metrics, "ditto6": ditto6}, separators=(",", ":"), ensure_ascii=False)
    OUT.write_text("window.DITTO_SNAPSHOT=" + body + ";\n", encoding="utf-8")
    print(f"wrote {OUT} ({OUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
