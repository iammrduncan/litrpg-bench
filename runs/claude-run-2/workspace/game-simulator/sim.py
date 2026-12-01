#!/usr/bin/env python3
"""The Kintsugi Ledger — Book 1 combat & progression simulator.

Usage (from the workspace root):
    python3 game-simulator/sim.py --runs 2000 --seed 7        # full Monte Carlo + reports
    python3 game-simulator/sim.py --check                      # fast invariant check (exit 1 on failure)
    python3 game-simulator/sim.py --replay                     # print the canonical Belfry replay log

All canon numbers are read from story-engine/data at runtime. Simulator-side
staging assumptions live in game-simulator/config/assumptions.json.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from ledger_sim.amendments import AMENDMENTS  # noqa: E402
from ledger_sim.canon import BELFRY, Canon  # noqa: E402
from ledger_sim.montecarlo import aggregate, get_canon, run_one, run_scenarios  # noqa: E402
from ledger_sim.progression import verify_ledger  # noqa: E402

FLOORS = ["f1_shard_market", "f2_potters_field", "f3_drowned_kiln", "f4_scaffold"]
POLICIES = ["tactical", "brute", "miser", "reckless"]
RECOMMENDED = "restorers_eye"


# ============================================================== scenarios
def canonized(canon, amendment):
    """True if applying the amendment would change nothing (it is already canon)."""
    return Canon(amendment=amendment).warden_timed_phase() == canon.warden_timed_phase()


def build_scenarios(canon):
    builds = [b["id"] for b in canon.system["boons_at_copper"]]
    cb = canon.canon_boon
    S = []
    for loc in FLOORS:
        for p in POLICIES:
            S.append({"key": f"floor/{loc}/{p}", "group": "floor", "location": loc, "policy": p, "build": cb})
    for b in builds:
        for p in POLICIES:
            S.append({"key": f"belfry/{b}/{p}", "group": "belfry", "location": BELFRY, "policy": p, "build": b})
    S.append({"key": "belfry/canon_script", "group": "canon", "location": BELFRY, "policy": "canon_script",
              "build": cb})
    S += [
        {"key": "cf/no_purse/canon_script", "group": "cf", "location": BELFRY, "policy": "canon_script",
         "build": cb, "options": {"purse": False}, "label": "Canon beat sheet, but Cassian never throws his purse"},
        {"key": "cf/no_purse/tactical", "group": "cf", "location": BELFRY, "policy": "tactical",
         "build": cb, "options": {"purse": False}, "label": "Tactical, no purse"},
        {"key": "cf/no_yobitsugi/tactical", "group": "cf", "location": BELFRY, "policy": "tactical",
         "build": cb, "options": {"yobitsugi": False}, "label": "Tactical, Yobitsugi never unlocks"},
        {"key": "cf/no_yobitsugi/canon_script", "group": "cf", "location": BELFRY, "policy": "canon_script",
         "build": cb, "options": {"yobitsugi": False}, "label": "Canon beat sheet, Yobitsugi never unlocks"},
    ]
    for p in POLICIES:
        S.append({"key": f"sens/decay_always/{p}", "group": "sens", "location": BELFRY, "policy": p, "build": cb,
                  "options": {"decay_mode": "always"}})
    for p in ("tactical", "brute"):
        S.append({"key": f"sens/no_ally_fracture/{p}", "group": "sens", "location": BELFRY, "policy": p, "build": cb,
                  "options": {"ally_fracture_scale": 0.0}})
    for a in AMENDMENTS:
        if canonized(canon, a):
            continue
        amend_builds = builds if a == RECOMMENDED else [cb]
        for b in amend_builds:
            for p in POLICIES:
                S.append({"key": f"amend/{a}/{b}/{p}", "group": "amend", "amendment": a, "location": BELFRY,
                          "policy": p, "build": b})
        if a != RECOMMENDED:
            S.append({"key": f"amend/{a}/heavy_mallet/brute", "group": "amend", "amendment": a,
                      "location": BELFRY, "policy": "brute", "build": "heavy_mallet"})
        S.append({"key": f"amend/{a}/canon_script", "group": "amend", "amendment": a, "location": BELFRY,
                  "policy": "canon_script", "build": cb})
    return S


# ============================================================== canonical replay
def on_script(r, script):
    return (r["won"] and r["purse"] and r["yobi_phase"] == script["yobi_phase"]
            and all(r["seams_by_phase"].get(ph, 0) == n for ph, n in script["seams_by_phase"].items()))


def canonical_replay(base_seed, runs, amendment=None):
    """Run the canon beat sheet; return (stats, first on-script winning run with its combat log)."""
    canon = get_canon(amendment)
    script = canon.belfry_script()
    scn = {"key": "belfry/canon_script", "location": BELFRY, "policy": "canon_script", "build": canon.canon_boon,
           "amendment": amendment}
    results = run_scenarios([scn], runs, base_seed, jobs=1)[scn["key"]]
    on = [r for r in results if on_script(r, script)]
    mismatched = [r for r in on if r["gilt_trace"] != script["expected_trace"]]
    replay = None
    for i in range(runs):
        r = run_one(scn, base_seed, i, record=True)
        if on_script(r, script):
            replay = r
            break
    stats = {
        "runs": runs,
        "wins": sum(1 for r in results if r["won"]),
        "on_script_wins": len(on),
        "trace_mismatches": len(mismatched),
        "expected_trace": script["expected_trace"],
        "script": script,
    }
    return stats, replay


# ============================================================== rules self-test
def rules_selftest(canon):
    """Hand-checkable arithmetic of the System math, computed through the engine itself."""
    import random

    from ledger_sim.engine import Battle
    from ledger_sim.policies import make_policy

    out = []
    b = Battle(canon, BELFRY, make_policy("tactical", canon), random.Random(0))
    w = b.enemies[0]
    T = b.T
    copper = canon.tier("copper")
    boon = canon.boons[canon.canon_boon]["effect"]
    exp_power = copper["power"] + boon.get("power", 0)
    exp_cap = copper["strain_cap"] + boon.get("strain_cap", 0)
    out.append(("Tsugu power at the Belfry (Copper base + boon)", T.power, exp_power))
    out.append(("Tsugu strain cap at the Belfry (Copper base + boon)", T.cap, exp_cap))
    hp0, f0 = w.hp, w.fracture
    T.hairline = True
    b._hit(w, T.power, 1.0, True, float(canon.skills["tap_test"]["fracture"]))
    exp_dmg = max(1.0, exp_power - w.armor) * canon.hairline_damage_mult
    exp_frac = canon.skills["tap_test"]["fracture"] * canon.hairline_fracture_mult
    out.append(("Hairline Tap Test damage on the Warden", round(hp0 - w.hp, 3), round(exp_dmg, 3)))
    out.append(("Hairline Tap Test fracture on the Warden", w.fracture - f0, exp_frac))
    w.fracture = w.fcap - 0.01
    b._hit(w, T.power, 1.0, False, 1.0)
    out.append(("Fracture at cap -> Broken seconds", w.broken_t, canon.broken_seconds))
    hp1 = w.hp
    gilt0 = T.gilt
    b._do_seam(w)
    sk = canon.skills["gold_seam"]
    exp_burst = (sk["burst_base"] + sk["burst_power_mult"] * exp_power) * sk.get("burst_broken_mult", 1.0)
    out.append(("Gold Seam burst on a Broken Warden (armor bypassed)", round(hp1 - w.hp, 3), round(exp_burst, 3)))
    out.append(("Gold Seam gilt cost", gilt0 - T.gilt, sk["gilt"]))
    out.append(("Warden marked Sealed after the seam", int(w.sealed), 1))
    ok = all(abs(float(a) - float(e)) < 1e-6 for _, a, e in out)
    return ok, out


# ============================================================== check mode
def check(runs, seed):
    t0 = time.time()
    failures, warnings = [], []
    canon = get_canon(None)
    print("== The Kintsugi Ledger · simulator self-check ==")

    rows, state, problems = verify_ledger(canon)
    final = canon.canon_final["tsugu"]
    print(f"[ledger] {len(rows)} events → gilt {state['gilt']} (canon {final['gilt']}), value {state['value']} "
          f"(canon {final['value']}), tier {state['tier']} (canon {final['tier']}), debts {state['debts'] or 'none'}")
    for p in problems:
        failures.append(f"ledger: {p}")

    ok, rules = rules_selftest(canon)
    for name, got, exp in rules:
        print(f"[rules] {name}: {got} (expected {exp})")
    if not ok:
        failures.append("rules self-test arithmetic mismatch")

    stats, replay = canonical_replay(seed, min(runs, 300))
    exp_trace = stats["expected_trace"]
    print(f"[replay] canon beat sheet: {stats['on_script_wins']}/{stats['runs']} on-script wins; "
          f"expected gilt trace {exp_trace}")
    if replay is None:
        failures.append("canonical replay: no on-script winning run found")
    else:
        print(f"[replay] replay seed #{replay['seed_index']}: trace {replay['gilt_trace']} → ends {replay['gilt_end']}")
        if replay["gilt_trace"] != exp_trace or replay["gilt_end"] != exp_trace[-1]:
            failures.append("canonical replay gilt trace != timeline")
    if stats["trace_mismatches"]:
        failures.append(f"{stats['trace_mismatches']} on-script wins diverged from the timeline's gilt trace")
    if stats["on_script_wins"] / stats["runs"] < 0.5:
        failures.append(f"canon beat sheet is only on-script in {stats['on_script_wins']}/{stats['runs']} runs")

    cb = canon.canon_boon
    literal_eye = canon.warden_timed_phase().get("seal_requires") == "hairline_sight"
    claim_amend = None if literal_eye else RECOMMENDED
    scns = [
        {"key": f"belfry/{cb}/tactical", "location": BELFRY, "policy": "tactical", "build": cb},
        {"key": f"belfry/{cb}/brute", "location": BELFRY, "policy": "brute", "build": cb},
        {"key": f"belfry/{cb}/miser", "location": BELFRY, "policy": "miser", "build": cb},
        {"key": "belfry/heavy_mallet/brute", "location": BELFRY, "policy": "brute", "build": "heavy_mallet"},
        {"key": "cf/no_purse/canon_script", "location": BELFRY, "policy": "canon_script", "build": cb,
         "options": {"purse": False}},
    ] + [{"key": f"floor/{loc}/tactical", "location": loc, "policy": "tactical", "build": cb} for loc in FLOORS]
    if claim_amend:
        scns += [
            {"key": f"amend/{claim_amend}/{cb}/tactical", "amendment": claim_amend, "location": BELFRY,
             "policy": "tactical", "build": cb},
            {"key": f"amend/{claim_amend}/{cb}/brute", "amendment": claim_amend, "location": BELFRY,
             "policy": "brute", "build": cb},
            {"key": f"amend/{claim_amend}/heavy_mallet/brute", "amendment": claim_amend, "location": BELFRY,
             "policy": "brute", "build": "heavy_mallet"},
        ]
    res = run_scenarios(scns, runs, seed)
    agg = {k: aggregate(v) for k, v in res.items()}
    for k, a in agg.items():
        print(f"[mc] {k:44s} win {a['win_rate']:6.1%}  losses {({r: n for r, n in a['reasons'].items() if r not in ('silenced', 'cleared')}) or '-'}")

    tac = agg[f"belfry/{cb}/tactical"]["win_rate"]
    mis = agg[f"belfry/{cb}/miser"]["win_rate"]
    if tac < 0.85:
        failures.append(f"tactical Belfry win rate {tac:.1%} < 85%")
    if mis >= tac:
        failures.append(f"miser ({mis:.1%}) should not match tactical ({tac:.1%}): pre-Hour seals must buy survival")
    npurse = agg["cf/no_purse/canon_script"]["win_rate"]
    if npurse > 0.2:
        failures.append(f"canon beat sheet without Cassian's purse still wins {npurse:.1%}: the purse is not load-bearing")
    for loc in FLOORS:
        if agg[f"floor/{loc}/tactical"]["win_rate"] < 0.95:
            failures.append(f"{loc}: tactical win rate below 95%")

    prefix = f"amend/{claim_amend}/" if claim_amend else "belfry/"
    for key in (f"{prefix}{cb}/brute", f"{prefix}heavy_mallet/brute"):
        a = agg[key]
        hour = a["reasons"].get("unrung_hour", 0)
        losses = a["runs"] - a["wins"]
        if a["win_rate"] > 0.05 or (losses and hour / losses < 0.8):
            failures.append(f"{key}: brute stacking should fail the Unrung Hour (win {a['win_rate']:.1%}, "
                            f"{hour}/{losses} losses at the Hour)")
    if claim_amend:
        lit = agg[f"belfry/{cb}/brute"]["win_rate"]
        if lit > 0.05:
            warnings.append(
                f"BALANCE WARNING: under current canon (no seal_requires on the Unrung Hour) brute stacking clears the "
                f"Hour in {lit:.1%} of runs. The design claim holds under amendment '{claim_amend}' "
                f"({AMENDMENTS[claim_amend]['json']}) — verified above.")
        tac_a = agg[f"amend/{claim_amend}/{cb}/tactical"]["win_rate"]
        if tac_a < 0.85:
            failures.append(f"recommended amendment drops tactical to {tac_a:.1%}")

    for w in warnings:
        print(w)
    print(f"[time] {time.time() - t0:.1f}s")
    if failures:
        print("CHECK FAILED:")
        for f in failures:
            print("  ✗", f)
        return 1
    print("CHECK PASSED ✓ (ledger, rules arithmetic, canonical replay, Monte Carlo invariants)")
    return 0


# ============================================================== full run
def full(runs, seed, out_dir, jobs):
    from ledger_sim.report import write_reports

    t0 = time.time()
    canon = get_canon(None)
    scenarios = build_scenarios(canon)
    print(f"Running {len(scenarios)} scenarios × {runs} runs (seed {seed}) …", flush=True)
    results = run_scenarios(scenarios, runs, seed, jobs=jobs)
    aggs = {s["key"]: {**aggregate(results[s["key"]]), "scenario": s} for s in scenarios}
    stats, replay = canonical_replay(seed, min(runs, 500))
    elapsed = time.time() - t0
    paths = write_reports(canon, scenarios, aggs, results, stats, replay, runs, seed, out_dir, elapsed)
    print(f"Done in {elapsed:.1f}s. Wrote:")
    for p in paths:
        print("  ", p)
    return 0


def rebuild(out_dir):
    """Rewrite the reports from saved aggregates (no Monte Carlo). Refuses if canon changed since the run."""
    from ledger_sim.report import fingerprint, write_reports

    canon = get_canon(None)
    summ = json.loads((out_dir / "summary.json").read_text(encoding="utf-8"))
    rep = json.loads((out_dir / "canonical_replay.json").read_text(encoding="utf-8"))
    if dict(fingerprint(canon)) != summ["canon_fingerprint"]:
        print("canon or assumptions changed since the last full run — run the full simulation instead")
        return 1
    aggs = summ["scenarios"]
    stats = dict(rep["stats"])
    stats["script"] = rep["script"]
    replay = None
    if "run" in rep:
        replay = dict(rep["run"])
        replay["log"] = [tuple(x) for x in rep["log"]]
    paths = write_reports(canon, [a["scenario"] for a in aggs.values()], aggs, None, stats, replay,
                          summ["runs_per_scenario"], summ["seed"], out_dir, summ["elapsed_seconds"])
    print("Rebuilt:", *paths, sep="\n  ")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--runs", type=int, default=None, help="Monte Carlo runs per scenario (default 2000; --check 400)")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--jobs", type=int, default=None, help="worker processes (default: all cores)")
    ap.add_argument("--out", type=Path, default=HERE / "reports")
    ap.add_argument("--check", action="store_true", help="fast invariant check; exit 1 on failure")
    ap.add_argument("--replay", action="store_true", help="print the canonical Belfry replay combat log")
    ap.add_argument("--rebuild-report", action="store_true",
                    help="rewrite reports from the last full run's saved aggregates (no simulation)")
    args = ap.parse_args(argv)
    if args.rebuild_report:
        return rebuild(args.out)
    if args.check:
        return check(args.runs or 400, args.seed)
    if args.replay:
        stats, replay = canonical_replay(args.seed, args.runs or 200)
        if replay is None:
            print("no on-script winning run found")
            return 1
        for t, line in replay["log"]:
            print(f"{t:6.1f}s  {line}")
        print(json.dumps({k: replay[k] for k in ("gilt_trace", "seals", "time", "p3_time")}, ensure_ascii=False))
        return 0
    return full(args.runs or 2000, args.seed, args.out, args.jobs)


if __name__ == "__main__":
    sys.exit(main())
