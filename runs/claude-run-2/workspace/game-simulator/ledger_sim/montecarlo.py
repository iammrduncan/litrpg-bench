"""Deterministic, seeded Monte Carlo over scenarios (parallel-safe).

Every run's RNG seed is derived from ``(base_seed, scenario key, run index)``
with SHA-256, so results are identical regardless of worker count or order.
"""
from __future__ import annotations

import hashlib
import math
import os
import random
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

from .canon import Canon
from .engine import Battle
from .policies import make_policy

_CANONS: dict = {}


def get_canon(amendment=None):
    c = _CANONS.get(amendment)
    if c is None:
        c = Canon(amendment=amendment)
        _CANONS[amendment] = c
    return c


def run_seed(base_seed, key, i):
    digest = hashlib.sha256(f"{base_seed}|{key}|{i}".encode()).digest()
    return int.from_bytes(digest[:8], "big")


def run_one(scn, base_seed, i, record=False):
    c = get_canon(scn.get("amendment"))
    rng = random.Random(run_seed(base_seed, scn["key"], i))
    b = Battle(c, scn["location"], make_policy(scn["policy"], c), rng, build=scn.get("build"),
               record=record, **scn.get("options", {}))
    r = b.run()
    r["seed_index"] = i
    if record:
        r["log"] = b.log
    return r


def _work(args):
    scn, base_seed, lo, hi = args
    return scn["key"], lo, [run_one(scn, base_seed, i) for i in range(lo, hi)]


def default_jobs():
    """Worker count: available cores, capped by a cgroup CPU quota when one is set."""
    n = len(os.sched_getaffinity(0)) if hasattr(os, "sched_getaffinity") else (os.cpu_count() or 1)
    try:
        quota, period = open("/sys/fs/cgroup/cpu.max").read().split()
        if quota != "max":
            n = min(n, max(1, math.ceil(int(quota) / int(period))))
    except (OSError, ValueError):
        pass
    return max(1, n)


def run_scenarios(scenarios, runs, base_seed, jobs=None, chunk=250):
    jobs = jobs or default_jobs()
    tasks = [(s, base_seed, lo, min(runs, lo + chunk)) for s in scenarios for lo in range(0, runs, chunk)]
    out = {s["key"]: [None] * runs for s in scenarios}
    if jobs <= 1 or len(tasks) == 1:
        results = map(_work, tasks)
        for key, lo, rs in results:
            out[key][lo:lo + len(rs)] = rs
    else:
        with ProcessPoolExecutor(max_workers=jobs) as ex:
            for key, lo, rs in ex.map(_work, tasks):
                out[key][lo:lo + len(rs)] = rs
    return out


# ---------------------------------------------------------------- statistics
def _mean(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def pct(xs, q):
    xs = sorted(x for x in xs if x is not None)
    if not xs:
        return None
    k = (len(xs) - 1) * q
    f = int(math.floor(k))
    c = min(f + 1, len(xs) - 1)
    return xs[f] + (xs[c] - xs[f]) * (k - f)


def wilson(k, n, z=1.96):
    if n == 0:
        return (0.0, 0.0)
    p = k / n
    den = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / den
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
    return (max(0.0, centre - half), min(1.0, centre + half))


def aggregate(results):
    n = len(results)
    wins = [r for r in results if r["won"]]
    broke = Counter()
    for r in results:
        seen = set()
        for _, iid, _old, new, _cause in r["item_events"]:
            if new in ("broken", "shattered") and iid not in seen:
                broke[iid] += 1
                seen.add(iid)
    hist = Counter((r["gilt_end"] // 4) * 4 for r in results)
    agg = {
        "runs": n,
        "wins": len(wins),
        "win_rate": len(wins) / n if n else 0.0,
        "win_ci95": wilson(len(wins), n),
        "reasons": dict(Counter(r["reason"] for r in results)),
        "ttk_mean": _mean([r["time"] for r in wins]),
        "ttk_p50": pct([r["time"] for r in wins], 0.5),
        "ttk_p90": pct([r["time"] for r in wins], 0.9),
        "p3_time_mean": _mean([r["p3_time"] for r in wins]),
        "p3_time_p90": pct([r["p3_time"] for r in wins], 0.9),
        "gilt_start": results[0]["gilt_start"] if results else None,
        "gilt_end_mean_win": _mean([r["gilt_end"] for r in wins]),
        "gilt_end_p10_win": pct([r["gilt_end"] for r in wins], 0.1),
        "gilt_end_p50_win": pct([r["gilt_end"] for r in wins], 0.5),
        "gilt_end_p90_win": pct([r["gilt_end"] for r in wins], 0.9),
        "gilt_spent_mean": _mean([r["gilt_spent"] for r in results]),
        "gilt_end_hist": {str(k): v for k, v in sorted(hist.items())},
        "tremors_mean": _mean([r["tremors"] for r in results]),
        "tremor_rate": sum(1 for r in results if r["tremors"]) / n if n else 0.0,
        "tsugu_dmg_mean": _mean([r["tsugu_dmg"] for r in results]),
        "tsugu_dmg_p90": pct([r["tsugu_dmg"] for r in results], 0.9),
        "tsugu_hp_end_mean_win": _mean([r["tsugu_hp"] for r in wins]),
        "party_dmg_mean": _mean([r["party_dmg"] for r in results]),
        "seals_dist": {str(k): v for k, v in sorted(Counter(r["seals"] for r in results).items())},
        "missed_seals_mean": _mean([r.get("missed_seals", 0) for r in results]),
        "seams_mean": _mean([r["seams"] for r in results]),
        "binds_mean": _mean([r["binds"] for r in results]),
        "breaks_mean": _mean([r["breaks"] for r in results]),
        "shards_mean": _mean([r["fragments"] for r in results]),
        "hairline_time_mean": _mean([r["hairline_time"] for r in results]),
        "yobi_rate": sum(1 for r in results if r["yobi_phase"]) / n if n else 0.0,
        "yobi_phase_dist": {str(k): v for k, v in Counter(r["yobi_phase"] for r in results).items()},
        "item_break_rates": {k: v / n for k, v in sorted(broke.items())},
        "allies_down_mean": _mean([len(r["allies_down"]) for r in results]),
        "purse_rate": sum(1 for r in results if r["purse"]) / n if n else 0.0,
        "strain_cap": results[0]["strain_cap"] if results else None,
        "power": results[0]["power"] if results else None,
        "seam_cost": results[0]["seam_cost"] if results else None,
    }
    return agg
