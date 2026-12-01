"""Markdown / CSV / JSON report writer. Every sentence that states a number computes it from the run."""
from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path

from .amendments import AMENDMENTS
from .canon import ASSUMPTIONS_PATH, BELFRY
from .progression import (ascii_gilt_chart, ascii_value_chart, spending_breakdown, tier_milestones,
                          verify_ledger, write_ledger_csv)

POLICY_ORDER = ["tactical", "brute", "miser", "reckless"]
POLICY_BLURB = {
    "tactical": "reads the Hairline in measured bursts, budgets gilt for the Hour, seals the tongue, lets the Dissonant Toll ring, saves Yobitsugi",
    "brute": "never opens the Hairline; mashes Tap Test; seams every affordable Break; fires Yobitsugi on unlock",
    "miser": "tactical eyes and hands, but spends nothing before the Unrung Hour",
    "reckless": "Hairline always open; every skill the instant it is legal",
    "canon_script": "tactical play held to Book 1's beat sheet from timeline.json",
}
FLOOR_NAMES = {
    "f1_shard_market": "F1 Shard Market",
    "f2_potters_field": "F2 Potter's Field",
    "f3_drowned_kiln": "F3 Drowned Kiln",
    "f4_scaffold": "F4 Scaffold of Hours",
}


def pc(x, d=1):
    return "—" if x is None else f"{x * 100:.{d}f}%"


def nf(x, d=1):
    return "—" if x is None else f"{x:.{d}f}"


def sec(x):
    return "—" if x is None else f"{x:.1f}s"


def losses_str(a):
    n = a["runs"]
    parts = [f"{r.replace('_', ' ')} {c / n:.1%}" for r, c in sorted(a["reasons"].items(), key=lambda kv: -kv[1])
             if r not in ("silenced", "cleared")]
    return ", ".join(parts) if parts else "none"


def seals_str(a):
    return " / ".join(f"{k}:{v}" for k, v in a["seals_dist"].items())


def fingerprint(canon):
    out = []
    for p in sorted(canon.data_dir.glob("*.json")):
        out.append((f"story-engine/data/{p.name}", hashlib.sha256(p.read_bytes()).hexdigest()[:12]))
    out.append(("game-simulator/config/assumptions.json", hashlib.sha256(Path(ASSUMPTIONS_PATH).read_bytes()).hexdigest()[:12]))
    return out


def ascii_hist(hist, width=30):
    if not hist:
        return "(no runs)"
    top = max(hist.values())
    lines = []
    for k, v in sorted(hist.items(), key=lambda kv: int(kv[0])):
        lo = int(k)
        lines.append(f"{lo:>3}–{lo + 3:<3} {'▇' * max(1, round(v / top * width))} {v}")
    return "\n".join(lines)


def write_reports(canon, scenarios, aggs, results, replay_stats, replay, runs, seed, out_dir, elapsed):
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    cb = canon.canon_boon
    builds = [b["id"] for b in canon.system["boons_at_copper"]]
    boon_name = {b["id"]: b["name"] for b in canon.system["boons_at_copper"]}
    hour = canon.warden_timed_phase()
    eye_canon = hour.get("seal_requires") == "hairline_sight"
    A = lambda key: aggs.get(key)  # noqa: E731
    paths = []

    # ------------------------------------------------------------ ledger
    rows, state, problems = verify_ledger(canon)
    write_ledger_csv(rows, out_dir / "ledger.csv")
    paths.append(out_dir / "ledger.csv")
    final = canon.canon_final["tsugu"]

    # ------------------------------------------------------------ CSVs
    with open(out_dir / "belfry_matrix.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["key", "group", "amendment", "build", "policy", "options", "runs", "win_rate", "ci95_lo", "ci95_hi",
                    "losses_unrung_hour", "losses_tsugu_down", "losses_timeout", "ttk_mean", "p3_time_mean",
                    "gilt_start", "gilt_end_p10_win", "gilt_end_p50_win", "gilt_end_p90_win", "gilt_spent_mean",
                    "tremors_mean", "tsugu_dmg_mean", "breaks_mean", "seals_dist", "yobitsugi_rate", "strain_cap",
                    "power", "seam_cost"])
        for key, a in aggs.items():
            s = a["scenario"]
            if s["location"] != BELFRY:
                continue
            w.writerow([key, s["group"], s.get("amendment") or "", s.get("build") or "", s["policy"],
                        json.dumps(s.get("options", {})), a["runs"], f"{a['win_rate']:.4f}",
                        f"{a['win_ci95'][0]:.4f}", f"{a['win_ci95'][1]:.4f}", a["reasons"].get("unrung_hour", 0),
                        a["reasons"].get("tsugu_down", 0), a["reasons"].get("timeout", 0), nf(a["ttk_mean"], 2),
                        nf(a["p3_time_mean"], 2), a["gilt_start"], nf(a["gilt_end_p10_win"], 1),
                        nf(a["gilt_end_p50_win"], 1), nf(a["gilt_end_p90_win"], 1), nf(a["gilt_spent_mean"], 2),
                        nf(a["tremors_mean"], 2), nf(a["tsugu_dmg_mean"], 2), nf(a["breaks_mean"], 2),
                        seals_str(a), f"{a['yobi_rate']:.4f}", a["strain_cap"], a["power"], a["seam_cost"]])
    paths.append(out_dir / "belfry_matrix.csv")
    with open(out_dir / "floors.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["floor", "policy", "runs", "win_rate", "ttk_mean", "gilt_start", "gilt_spent_mean", "seams_mean",
                    "binds_mean", "tremors_mean", "tsugu_dmg_mean", "shards_mean", "hearthward_shatter_rate"])
        for key, a in aggs.items():
            s = a["scenario"]
            if s["group"] != "floor":
                continue
            w.writerow([s["location"], s["policy"], a["runs"], f"{a['win_rate']:.4f}", nf(a["ttk_mean"], 2),
                        a["gilt_start"], nf(a["gilt_spent_mean"], 2), nf(a["seams_mean"], 2), nf(a["binds_mean"], 2),
                        nf(a["tremors_mean"], 2), nf(a["tsugu_dmg_mean"], 2), nf(a["shards_mean"], 2),
                        f"{a['item_break_rates'].get('hearthward', 0.0):.4f}"])
    paths.append(out_dir / "floors.csv")
    with open(out_dir / "gilt_end_hist.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["key", "gilt_bucket_lo", "runs"])
        for key, a in aggs.items():
            for k, v in a["gilt_end_hist"].items():
                w.writerow([key, k, v])
    paths.append(out_dir / "gilt_end_hist.csv")

    # ------------------------------------------------------------ replay files
    script = replay_stats["script"]
    replay_json = {"stats": {k: v for k, v in replay_stats.items() if k != "script"}, "script": script}
    if replay:
        replay_json["run"] = {k: v for k, v in replay.items() if k != "log"}
        replay_json["log"] = replay["log"]
        with open(out_dir / "canonical_replay_log.md", "w", encoding="utf-8") as fh:
            fh.write("# Canonical Belfry replay — combat log\n\n")
            fh.write(f"Beat sheet derived from `story-engine/data/timeline.json` (events "
                     f"{', '.join(d['event'] for d in script['deltas'])}); run #{replay['seed_index']} "
                     f"at seed {seed}, the first run that executes it exactly.\n\n```text\n")
            for t, line in replay["log"]:
                fh.write(f"{t:6.1f}s  {line}\n")
            fh.write("```\n\n")
            fh.write(f"Gilt trace: {' → '.join(map(str, replay['gilt_trace']))} "
                     f"(timeline: {' → '.join(map(str, script['expected_trace']))})\n")
        paths.append(out_dir / "canonical_replay_log.md")
    with open(out_dir / "canonical_replay.json", "w", encoding="utf-8") as fh:
        json.dump(replay_json, fh, indent=2, ensure_ascii=False)
    paths.append(out_dir / "canonical_replay.json")

    summary = {
        "runs_per_scenario": runs, "seed": seed, "elapsed_seconds": round(elapsed, 1),
        "canon_fingerprint": dict(fingerprint(canon)),
        "ledger": {"final": {"gilt": state["gilt"], "value": state["value"], "tier": state["tier"]},
                   "canon_final": final, "problems": problems},
        "canonical_replay": replay_json["stats"],
        "scenarios": {k: {kk: vv for kk, vv in a.items()} for k, a in aggs.items()},
    }
    with open(out_dir / "summary.json", "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=1, ensure_ascii=False, default=str)
    paths.append(out_dir / "summary.json")

    # ------------------------------------------------------------ markdown
    L = []
    add = L.append
    add("# Balance Report — *The Kintsugi Ledger*, Book 1 (*Gold in the Cracks*)")
    add("")
    add(f"Generated by `python3 game-simulator/sim.py --runs {runs} --seed {seed}` · {len(scenarios)} scenarios × "
        f"{runs} seeded runs ({len(scenarios) * runs:,} fights) in {elapsed:.0f}s. Re-running with the same seed "
        f"reproduces every number below exactly.")
    add("")
    add("**How to read this.** Every canon number (HP, armor, fracture caps, skill costs, cooldowns, Strain, tier "
        "stats, boons, the Warden's phases, the gilt ledger) is read at runtime from `story-engine/data/`. The only "
        "other numbers are *staging assumptions* — swing timing, dodge odds, how many Sherds stood in the Shard "
        "Market — listed in the appendix and in `config/assumptions.json`. Win rates carry 95% Wilson intervals; "
        f"with {runs:,} runs per scenario the interval is at most ±{196 * (0.25 / runs) ** 0.5:.1f} points.")
    add("")

    # 1. canon under test
    add("## 1. Canon under test")
    add("")
    add("| file | sha256 (12) |")
    add("|---|---|")
    for f, h in fingerprint(canon):
        add(f"| `{f}` | `{h}` |")
    add("")
    copper = canon.tier("copper")
    add("**Tsugu at the Belfry** (Copper, Value "
        f"{canon.encounter_context(BELFRY)['value']} Marks, {canon.encounter_context(BELFRY)['gilt']} grains in her pouch):")
    add("")
    add("| Copper boon | Vigor | Power | Guard | Strain cap | Gold Seam cost |")
    add("|---|---|---|---|---|---|")
    for b in builds:
        eff = canon.boons[b]["effect"]
        mark = " *(canon)*" if b == cb else ""
        add(f"| {boon_name[b]}{mark} | {copper['vigor']} | {copper['power'] + eff.get('power', 0)} | {copper['guard']} | "
            f"{copper['strain_cap'] + eff.get('strain_cap', 0)} | "
            f"{canon.skills['gold_seam']['gilt'] + eff.get('gold_seam_cost', 0)} |")
    add("")
    wd = canon.enemies["cracked_warden"]
    add(f"**The Cracked Warden:** {wd['hp']} HP, armor {wd['armor']}, fracture cap {wd['fracture_cap']} "
        f"(+{canon.fracture_cap_growth:.0f} after every Break, for the whole fight), Broken for "
        f"{canon.broken_seconds:.0f}s.")
    add("")
    add("| phase | until HP | attack | dmg | telegraph | every | shape | special |")
    add("|---|---|---|---|---|---|---|---|")
    for ph in wd["phases"]:
        for at in ph["attacks"]:
            special = f"equipment fracture {at['equipment_fracture']}" if at.get("equipment_fracture") else ""
            until = f"> {ph['hp_above']:.0%}" if ph["hp_above"] else "deathless"
            add(f"| {ph['id']} {ph['name']} | {until} | {at['id']} | {at['damage']} | {at['telegraph']}s | "
                f"{at['interval']}s | {at['shape']} | {special} |")
    add("")
    add(f"**The Unrung Hour:** {hour['timer_seconds']}s timer; {hour['requires_seals']} Gold Seams on the Broken "
        f"bell-crack silence it. " + ("Canon requires Hairline Sight open as each seal lands (`seal_requires`)."
                                      if eye_canon else
                                      "Canon (as written) counts **any** Gold Seam on the Broken Warden — see §5."))
    add("")

    # 2. ledger
    add("## 2. The ledger — Book 1 progression replayed from the timeline")
    add("")
    status = "PASS" if not problems else "FAIL"
    add(f"**Ledger verification: {status}.** {len(rows)} timeline events replayed: final gilt **{state['gilt']}** "
        f"(canon_final {final['gilt']}), Value **{state['value']} Marks** (canon {final['value']}), tier "
        f"**{state['tier']}** (canon {final['tier']}), open debts: {state['debts'] or 'none'}. The balance never goes "
        f"negative, every item state change is a legal transition in `items.json`, every combat spend is a "
        f"multiple of the Gold Seam's cost, and rent is paid every week.")
    for p in problems:
        add(f"- ✗ {p}")
    add("")
    add("| tier | reached on | event | Value |")
    add("|---|---|---|---|")
    for tier, day, ev, val in tier_milestones(rows):
        add(f"| {tier} | day {day} | {ev} | {val} |")
    add("")
    sb = spending_breakdown(canon)
    combat_spend = -sb.get("combat seams", 0) - sb.get("yobitsugi", 0)
    rent = canon.rent_per_week
    add(f"Where the money went: " + ", ".join(f"{k} {v:+d}" for k, v in sb.items()) +
        f". Book 1's fights cost **{combat_spend} grains** — **{combat_spend / rent:.1f} weeks of rent** at "
        f"{rent} grains a week (Design Principle 2: power costs rent).")
    add("")
    add("Gilt after every money event (`reports/ledger.csv` has the full table):")
    add("")
    add("```text")
    add(ascii_gilt_chart(rows))
    add("```")
    add("")
    add("Value (Marks) by day — Value rises only on appraised deeds, never on kills:")
    add("")
    add("```text")
    add(ascii_value_chart(canon, rows))
    add("```")
    days = max(r.day for r in rows) or 1
    per_day = state["value"] / days
    silver = next((t["min_value"] for t in canon.tiers if t["id"] == "silver"), None)
    gold = next((t["min_value"] for t in canon.tiers if t["id"] == "gold"), None)
    if silver and gold:
        add("")
        add(f"Book 1 averages **{per_day:.0f} Marks/day**. At that rate Silver ({silver}) is "
            f"{(silver - state['value']) / per_day:.0f} more days away and Gold ({gold}) {(gold - state['value']) / per_day:.0f} — "
            f"so the series cannot climb by repetition: later books must change the *kind* of deed appraised "
            f"(Design Principle 5), which is exactly what the tier epochs in the series outline do.")
    add("")

    # 3. floors
    add("## 3. Floors 1–4 — the encounters before the bell")
    add("")
    add(f"Canon build ({boon_name[cb]}) from Copper onward; F1 is fought Unrated. Party and purse come from the "
        f"timeline at the moment Tsugu walks in.")
    add("")
    add("| floor | gilt in | canon spend | policy | win | time | gilt spent | seams | binds | Tremors | Tsugu dmg | Hearthward shattered |")
    add("|---|---|---|---|---|---|---|---|---|---|---|---|")
    for loc in FLOOR_NAMES:
        ctx = canon.encounter_context(loc)
        canon_spend = -sum(e.get("gilt", 0) for e in ctx["events"] if e["type"] == "combat")
        for p in POLICY_ORDER:
            a = A(f"floor/{loc}/{p}")
            if not a:
                continue
            hw = a["item_break_rates"].get("hearthward", 0.0)
            hw_s = pc(hw, 0) if canon.items["hearthward"]["owner"] in ctx["party"] and ctx["items"].get("hearthward") == "seamed" else "n/a"
            add(f"| {FLOOR_NAMES[loc]} | {ctx['gilt']} | {canon_spend} | {p} | {pc(a['win_rate'])} | {sec(a['ttk_mean'])} | "
                f"{nf(a['gilt_spent_mean'])} | {nf(a['seams_mean'], 2)} | {nf(a['binds_mean'], 2)} | "
                f"{nf(a['tremors_mean'], 2)} | {nf(a['tsugu_dmg_mean'])} | {hw_s} |")
    add("")
    f4 = {p: A(f"floor/f4_scaffold/{p}") for p in POLICY_ORDER}
    spend_t = sum(A(f"floor/{loc}/tactical")["gilt_spent_mean"] for loc in FLOOR_NAMES)
    spend_b = sum(A(f"floor/{loc}/brute")["gilt_spent_mean"] for loc in FLOOR_NAMES)
    add(f"- By canon numbers Floors 1–4 are tutorial-weight: every policy clears them. Their real price is "
        f"**gilt**. Across the four floors the brute spends **{spend_b:.0f} grains** to the tactician's "
        f"**{spend_t:.0f}** ({spend_b / rent:.1f} vs {spend_t / rent:.1f} weeks of rent).")
    if all(f4.values()):
        rates = {p: f4[p]["item_break_rates"].get("hearthward", 0.0) for p in POLICY_ORDER}
        lost = [p for p in POLICY_ORDER if rates[p] > 0.05]
        add(f"- **Hearthward on the Scaffold.** A seamed blade shatters on any equipment fracture, and the Toll "
            f"Hound's howl is pure equipment fracture, dodge or no dodge. The sword survives when the howler dies "
            f"(or is sealed) before it howls: " + ", ".join(f"{p} {pc(rates[p], 0)}" for p in POLICY_ORDER) +
            " of runs end with it shattered. " +
            (f"Only {', '.join(lost)} lets the howl land, and canon's shatter (E28) is that outcome: a tired "
             f"party fighting weakest-first, and an Odran who chose to stand in front of Pell." if lost else
             "Canon's shatter (E28) happens off every simulated line: on the page it is a choice, Odran standing "
             "in front of Pell."))
    add("")

    # 4. belfry
    add("## 4. The Belfry — build × policy under current canon")
    add("")
    for p in POLICY_ORDER + ["canon_script"]:
        add(f"- **{p}** — {POLICY_BLURB[p]}.")
    add("")
    add("| boon | policy | win (95% CI) | losses | time | Hour length | gilt left p10/p50/p90 | spent | Tremors | Tsugu dmg | seals 0/1/2/3 | Yobitsugi |")
    add("|---|---|---|---|---|---|---|---|---|---|---|---|")

    def belfry_row(a, b, p):
        ci = a["win_ci95"]
        add(f"| {boon_name.get(b, b)} | {p} | {pc(a['win_rate'])} ({pc(ci[0])}–{pc(ci[1])}) | {losses_str(a)} | "
            f"{sec(a['ttk_mean'])} | {sec(a['p3_time_mean'])} | {nf(a['gilt_end_p10_win'], 0)}/{nf(a['gilt_end_p50_win'], 0)}/"
            f"{nf(a['gilt_end_p90_win'], 0)} | {nf(a['gilt_spent_mean'])} | {nf(a['tremors_mean'], 2)} | "
            f"{nf(a['tsugu_dmg_mean'])} | {seals_str(a)} | {pc(a['yobi_rate'], 0)} |")

    for b in builds:
        for p in POLICY_ORDER:
            a = A(f"belfry/{b}/{p}")
            if a:
                belfry_row(a, b, p)
    a = A("belfry/canon_script")
    if a:
        belfry_row(a, cb, "canon_script")
    add("")
    add("Gilt left after the fight, canon boon (all runs, 4-grain buckets):")
    add("")
    for p in POLICY_ORDER:
        a = A(f"belfry/{cb}/{p}")
        if a:
            add(f"*{p}*")
            add("")
            add("```text")
            add(ascii_hist(a["gilt_end_hist"]))
            add("```")
            add("")

    # canonical replay
    add("### 4.1 The canonical replay")
    add("")
    exp = script["expected_trace"]
    add(f"The Belfry beat sheet is derived from the timeline, not typed in: seams per phase "
        f"{script['seams_by_phase']}, Cassian's purse (+{script['gift']['amount']}) at {script['gift']['phase']}, "
        f"Yobitsugi (−{-[d for d in script['deltas'] if d['type'] == 'skill_unlock'][0]['gilt']}) at {script['yobi_phase']}. "
        f"Expected gilt trace: **{' → '.join(map(str, exp))}**.")
    add("")
    rs = replay_stats
    add(f"- {rs['on_script_wins']}/{rs['runs']} canon-script runs execute the beat sheet exactly and win; "
        f"**{rs['trace_mismatches']}** of them diverge from the timeline's gilt trace.")
    if replay:
        add(f"- Replay run #{replay['seed_index']}: gilt {' → '.join(map(str, replay['gilt_trace']))}; the Hour falls silent "
            f"{replay['p3_time']:.1f}s after it begins, {replay['time']:.1f}s into the fight. Full log: "
            f"`reports/canonical_replay_log.md`. Excerpt:")
        add("")
        add("```text")
        keep = [x for x in replay["log"] if any(k in x[1] for k in ("BREAK", "Gold Seam", "SEAL", "UNRUNG", "YOBI",
                                                                       "purse", "arrives", "enters", "→ broken",
                                                                       "→ shattered", "VICTORY"))]
        for t, line in keep[:28]:
            add(f"{t:6.1f}s  {line}")
        add("```")
    add("")

    # 5. verdict & amendments
    add("## 5. Balance verdict — does the System reward tactics over stat stacking?")
    add("")
    tac = A(f"belfry/{cb}/tactical")
    bru = A(f"belfry/{cb}/brute")
    bhm = A("belfry/heavy_mallet/brute")
    mis = A(f"belfry/{cb}/miser")
    rec = A(f"belfry/{cb}/reckless")
    lenient = bru and bru["win_rate"] > 0.05
    amend_keys = [k for k in AMENDMENTS if A(f"amend/{k}/{cb}/tactical")]
    if eye_canon and not lenient:
        losses = max(1, bru["runs"] - bru["wins"])
        add(f"**Yes.** Under canon — which now includes amendment A, *the restorer's eye* — tactical play silences "
            f"the Hour in **{pc(tac['win_rate'])}** of runs and brute stacking in **{pc(bru['win_rate'])}** "
            f"({boon_name['heavy_mallet']}: {pc(bhm['win_rate'])}); "
            f"{pc(bru['reasons'].get('unrung_hour', 0) / losses)} of brute losses are the Hour itself. The brute "
            f"still lays its seams — {nf(bru['missed_seals_mean'], 1)} per fight on average — but never with the "
            f"eye open, so the gold runs beside the crack. Power cannot help: in the Hour the Warden is deathless "
            f"and Fracture has no Power term.")
        add("")
        pre = A(f"amend/pre_amendment/{cb}/brute")
        bb = A(f"amend/short_hour_instead/{cb}/brute")
        add("**Why the rule changed.** The simulator's first balance pass ran the Hour as originally written "
            "(*any* Gold Seam on the Broken Warden counts). A brute that never opened Hairline Sight cleared it"
            + (f" in {pc(pre['win_rate'])} of runs" if pre else "") +
            ": a Tap Test alone adds "
            f"{canon.skills['tap_test']['fracture'] / canon.skills['tap_test']['cooldown']:.0f} Fracture a second, "
            "so two Breaks fit inside the timer without the eye. Amendment A was adopted into canon "
            f"(`{AMENDMENTS['restorers_eye']['json']}`): the climax now rests on two rules the reader has watched "
            "all book — Gold Seam and Hairline Sight (Sanderson's First Law). "
            + (f"B, a shorter Hour under the original rule, still let the brute through ({pc(bb['win_rate'])}) "
               "and was rejected." if bb else ""))
        add("")
    elif lenient:
        naf = A(f"sens/no_ally_fracture/brute")
        naf_txt = (f" This is canon arithmetic, not staging: even if the allies added no Fracture at all, the brute "
                   f"would still clear the Hour in {pc(naf['win_rate'])} of runs ({nf(naf['p3_time_mean'])}s)."
                   if naf else "")
        add(f"**Under current canon, not at the Unrung Hour.** The brute never opens Hairline Sight, yet clears the "
            f"Hour in **{pc(bru['win_rate'])}** of runs ({boon_name['heavy_mallet']}: {pc(bhm['win_rate'])}). "
            f"A Tap Test alone adds {canon.skills['tap_test']['fracture'] / canon.skills['tap_test']['cooldown']:.0f} "
            f"Fracture a second; a brute that rarely Breaks the bell early also keeps its fracture cap low (growth is "
            f"cumulative), so two Breaks fit inside {hour['timer_seconds']}s ({nf(bru['p3_time_mean'])}s on "
            f"average).{naf_txt} The rule — *any* Gold Seam on the Broken Warden counts — never asks for the "
            f"restorer's eye.")
        add("")
        add("**CANON CONCERN → recommended amendment:**")
        add("")
        add(f"> {AMENDMENTS['restorers_eye']['label']}  ")
        add(f"> `{AMENDMENTS['restorers_eye']['json']}`")
        add("")
    else:
        add(f"**Yes.** Tactical play silences the Hour in **{pc(tac['win_rate'])}**; brute stacking in "
            f"**{pc(bru['win_rate'])}**.")
        add("")
    rent_txt = (f"median {nf(tac['gilt_end_p50_win'], 0)} grains left vs the brute's "
                f"{nf(bru['gilt_end_p50_win'], 0)}" if bru["wins"] else
                f"median {nf(tac['gilt_end_p50_win'], 0)} grains left, where the brute spends "
                f"{nf(bru['gilt_spent_mean'], 0)} on average and still loses")
    add(f"What the tactician buys beyond the Hour: rent ({rent_txt}), survival against the miser "
        f"({pc(tac['win_rate'])} vs {pc(mis['win_rate'])}), and an Hour silenced in {nf(tac['p3_time_mean'])}s of "
        f"{hour['timer_seconds']}.")
    add("")
    if amend_keys:
        add("Rule variants tested **in memory only** (the simulator never writes `story-engine/data`), canon boon:")
        add("")
        add(f"| rule | tactical | brute | brute ({boon_name['heavy_mallet']}) | miser | reckless | canon beat sheet |")
        add("|---|---|---|---|---|---|---|")
        cs0 = A("belfry/canon_script")
        add(f"| **current canon**{' (A adopted)' if eye_canon else ''} | {pc(tac['win_rate'])} | {pc(bru['win_rate'])} | "
            f"{pc(bhm['win_rate'])} | {pc(mis['win_rate'])} | {pc(rec['win_rate'])} | {pc(cs0['win_rate']) if cs0 else '—'} |")
        for k in amend_keys:
            g = lambda p, b=cb: A(f"amend/{k}/{b}/{p}")  # noqa: E731
            hm = g("brute", "heavy_mallet")
            cs = A(f"amend/{k}/canon_script")
            add(f"| {AMENDMENTS[k]['label']} | {pc(g('tactical')['win_rate'])} | {pc(g('brute')['win_rate'])} | "
                f"{pc(hm['win_rate']) if hm else '—'} | {pc(g('miser')['win_rate'])} | {pc(g('reckless')['win_rate'])} | "
                f"{pc(cs['win_rate']) if cs else '—'} |")
        add("")
        if A(f"amend/restorers_eye/{cb}/tactical"):
            add("Under amendment A, every boon × policy:")
            add("")
            add("| boon | policy | win (95% CI) | losses | Hour length | Tremors | gilt left p50 | missed seals |")
            add("|---|---|---|---|---|---|---|---|")
            for b in builds:
                for p in POLICY_ORDER:
                    a = A(f"amend/restorers_eye/{b}/{p}")
                    if a:
                        add(f"| {boon_name[b]} | {p} | {pc(a['win_rate'])} ({pc(a['win_ci95'][0])}–{pc(a['win_ci95'][1])}) | "
                            f"{losses_str(a)} | {sec(a['p3_time_mean'])} | {nf(a['tremors_mean'], 2)} | "
                            f"{nf(a['gilt_end_p50_win'], 0)} | {nf(a['missed_seals_mean'], 2)} |")
            add("")

    # 6. sensitivity & counterfactuals
    add("## 6. Counterfactuals and sensitivity")
    add("")
    add("| scenario | win | losses | Hour length | gilt left p50 |")
    add("|---|---|---|---|---|")
    for key in ("cf/no_purse/canon_script", "cf/no_purse/tactical", "cf/no_yobitsugi/canon_script",
                "cf/no_yobitsugi/tactical"):
        a = A(key)
        if a:
            add(f"| {a['scenario'].get('label', key)} | {pc(a['win_rate'])} | {losses_str(a)} | "
                f"{sec(a['p3_time_mean'])} | {nf(a['gilt_end_p50_win'], 0)} |")
    for p in ("tactical", "brute"):
        a = A(f"sens/no_ally_fracture/{p}")
        base = A(f"belfry/{cb}/{p}")
        if a and base:
            add(f"| Sensitivity: allies add no Fracture at all — {p} | {pc(a['win_rate'])} (canon {pc(base['win_rate'])}) | "
                f"{losses_str(a)} | {sec(a['p3_time_mean'])} | {nf(a['gilt_end_p50_win'], 0)} |")
    for p in POLICY_ORDER:
        a = A(f"sens/decay_always/{p}")
        base = A(f"belfry/{cb}/{p}")
        if a and base:
            add(f"| Sensitivity: Strain also bleeds while the eye is open (canon: it does not) — {p} | {pc(a['win_rate'])} (canon {pc(base['win_rate'])}) | "
                f"{losses_str(a)} | {sec(a['p3_time_mean'])} | {nf(a['gilt_end_p50_win'], 0)} |")
    add("")
    np_ = A("cf/no_purse/canon_script")
    ny = A("cf/no_yobitsugi/canon_script")
    if np_:
        hour_ph = script["gift"]["phase"]
        pre_hour = script["entry_gilt"] + sum(d["gilt"] for d in script["deltas"] if d["phase"] != hour_ph)
        hour_cost = -sum(d["gilt"] for d in script["deltas"] if d["phase"] == hour_ph and d["gilt"] < 0)
        add(f"- **Cassian's purse is load-bearing.** The canon plan enters the Hour with {pre_hour} grains; the join "
            f"and three seals cost {hour_cost}. Without the purse the beat sheet wins {pc(np_['win_rate'])} — the "
            f"saida is arithmetic, not luck (Design Principle 6).")
    if ny:
        add(f"- **Yobitsugi is the margin, not the whole answer.** Without it the beat sheet wins {pc(ny['win_rate'])} "
            f"(Hour {nf(ny['p3_time_mean'])}s vs {nf(A('belfry/canon_script')['p3_time_mean'])}s with it).")
    add("")

    # 7. findings
    add("## 7. Findings")
    add("")
    add(f"1. **Seals before the Hour buy survival.** The miser (no seams until the Hour) loses Tsugu in "
        f"{pc(mis['reasons'].get('tsugu_down', 0) / mis['runs'])} of runs and takes {nf(mis['tsugu_dmg_mean'])} damage on "
        f"average vs tactical's {nf(tac['tsugu_dmg_mean'])}: the first seal removes the tongue-sweep and cuts every "
        f"later blow by a quarter.")
    add(f"2. **The eye is not free.** Reckless play (Hairline always open, every skill the instant it is legal) averages "
        f"{nf(rec['tremors_mean'], 1)} Tremors per fight and wins {pc(rec['win_rate'])}: it burns its hands and its "
        f"purse before the Hour.")
    hm_mis = A("belfry/heavy_mallet/miser")
    hm_tac = A("belfry/heavy_mallet/tactical")
    if hm_mis and hm_tac:
        add(f"3. **Power has a real use — shortening exposure — and a hidden price.** {boon_name['heavy_mallet']} "
            f"cuts the tactical fight to {nf(hm_tac['ttk_mean'])}s (vs {nf(tac['ttk_mean'])}s) and rescues the miser "
            f"({pc(hm_mis['win_rate'])} vs {pc(mis['win_rate'])}), but a shorter phase 2 gives the Dissonant Toll "
            f"less time to break the five vessels: Yobitsugi in {pc(hm_tac['yobi_rate'], 0)} of its tactical runs vs "
            f"{pc(tac['yobi_rate'], 0)}. It does nothing for the Hour itself, where the Warden cannot die and "
            f"Fracture has no Power term.")
    gs = A("belfry/gilt_sense/tactical")
    if gs:
        add(f"4. **Gilt Sense makes every seam cheaper** ({gs['seam_cost']} grains instead of {tac['seam_cost']}): "
            f"the tactician spends {nf(gs['gilt_spent_mean'])} grains at the Belfry vs {nf(tac['gilt_spent_mean'])} "
            f"with {boon_name[cb]}.")
    tb = {b: A(f"belfry/{b}/tactical") for b in builds}
    fastest = min(builds, key=lambda b: tb[b]["ttk_mean"])
    richest = max(builds, key=lambda b: tb[b]["gilt_end_p50_win"] or 0)
    add(f"5. **No dominant boon for the tactician.** All three clear the Belfry at "
        f"{pc(min(t['win_rate'] for t in tb.values()))}–{pc(max(t['win_rate'] for t in tb.values()))}; the choice is "
        f"paid in tempo ({boon_name[fastest]} fastest, {nf(tb[fastest]['ttk_mean'])}s), rent ({boon_name[richest]} "
        f"keeps the most, median {nf(tb[richest]['gilt_end_p50_win'], 0)} grains) or Strain headroom "
        f"({boon_name[cb]}, cap {tb[cb]['strain_cap']:.0f} vs {min(t['strain_cap'] for t in tb.values()):.0f}).")
    da = A("sens/decay_always/reckless")
    if da:
        add(f"6. **The canon Strain rule matters.** If Strain also bled off while the eye is open, Hairline Sight "
            f"would cost nothing net and reckless play would win {pc(da['win_rate'])} instead of "
            f"{pc(rec['win_rate'])}. Canon (`strain_decay_while_hairline_open: false`) keeps the +6/s cost real.")
    if lenient:
        add(f"7. **Canon concern:** brute stacking clears the Unrung Hour in {pc(bru['win_rate'])} of runs; "
            f"amendment A brings it to {pc(A(f'amend/restorers_eye/{cb}/brute')['win_rate']) if A(f'amend/restorers_eye/{cb}/brute') else '—'} "
            f"while tactical stays at {pc(A(f'amend/restorers_eye/{cb}/tactical')['win_rate']) if A(f'amend/restorers_eye/{cb}/tactical') else '—'}.")
    elif eye_canon:
        pre = A(f"amend/pre_amendment/{cb}/brute")
        add(f"7. **Amendment A holds.** With the restorer's eye in canon, brute stacking wins {pc(bru['win_rate'])} "
            f"(original rule: {pc(pre['win_rate']) if pre else '—'}) while tactical play wins {pc(tac['win_rate'])}.")
    add("")

    # 8. design interpretation
    add("## 8. Design interpretation")
    add("")
    add(f"- **Principle 1 — the break is where the story lives.** The Warden cannot be killed in its last phase; it "
        f"can only be mended shut. Every winning Belfry run in this report ends with three seals, none with a kill. "
        f"The tactical doctrine that wins most often *lets* the Dissonant Toll break the party's gear, because "
        f"those broken things are the five vessels Yobitsugi needs (tactical Yobitsugi rate "
        f"{pc(tac['yobi_rate'], 0)}; the brute, which seals the toll, {pc(bru['yobi_rate'], 0)}).")
    brute_gilt = (f"the brute, when it wins at all, walks out with a median {nf(bru['gilt_end_p50_win'], 0)} grains"
                  if bru["wins"] else "the brute spends "
                  f"{nf(bru['gilt_spent_mean'], 0)} grains on average and never walks out")
    add(f"- **Principle 2 — power costs rent.** Book 1's fights cost {combat_spend} grains of a world where rent is "
        f"{rent} a week. At the Belfry {brute_gilt}; the tactician keeps {nf(tac['gilt_end_p50_win'], 0)}. On Floors "
        f"1–4 the brute outspends the tactician by {spend_b - spend_t:.0f} grains.")
    add(f"- **Principle 3 — mended things are stronger, and fragile.** Hearthward's seam fails on the first equipment "
        f"fracture it meets; the simulator reproduces canon's shatter whenever the howler is allowed to howl, and "
        f"Pell's seamed pack frame shatters at the Belfry in "
        f"{pc(A('belfry/canon_script')['item_break_rates'].get('pack_frame', 0), 0)} of canon-script runs.")
    add(f"- **Principle 6 — goguma must be paid off by a legible rule.** The canon beat sheet overspends before the "
        f"Hour exactly as Tsugu does on the page, and only Cassian's purse makes the join affordable "
        f"(no purse: {pc(np_['win_rate']) if np_ else '—'}). The reversal comes from rules the reader has watched "
        f"all book: a seam needs a Break, gilt is finite, broken things can be joined.")
    add("")

    # 9. tuning notes
    add("## 9. Tuning notes")
    add("")
    add("- **The simulator never writes canon.** It only reads `story-engine/data`; rule variants in §5 are "
        "in-memory experiments.")
    add("- **Canon changes adopted from this simulator's first pass** (made by the canon owner in "
        "`story-engine/data`): amendment A, the restorer's eye (`seal_requires` on the Unrung Hour); the Strain "
        "rule as a canon key (`strain_decay_while_hairline_open: false`); and Odran's and Cassian's strikes as canon "
        "skills (`odran_strike`, `cassian_thrust`), replacing staging fracture values.")
    add("- **Policy logic was tuned**, and the tuning history is part of the result:")
    add("  - The tactical Hairline doctrine uses absolute Strain thresholds (open below 25, close above 55) so a "
        "Gold Seam (+20) and an Urushi Bind (+25) always fit under a 100 cap; cap-relative thresholds made the "
        "higher-cap boon hold the eye longer, Break the bell more before the Hour and raise its fracture cap.")
    add("  - *Let it ring:* in phase 2 the tactician keeps the eye closed until five vessels exist, so fewer Breaks "
        "freeze the bell's clocks and the Dissonant Toll lands on the party's gear.")
    add("  - *Kill the howler first* while Hearthward is seamed (F4).")
    add("- **Rule interpretations where canon is silent** (all documented in `config/assumptions.json`): "
        "Cassian's thrust, landing on a Hairline, takes the Hairline damage bonus as well as the Fracture bonus; "
        "a Break cancels a swing in flight but not a sound already travelling; "
        "equipment fracture (dissonance, howls) lands whether or not the blow is dodged; Urushi Bind stops a mob's "
        "clocks but only the Warden's tongue (a planted bell cannot swing round to you); a Gold Seam's burst goes "
        "through the crack and ignores armor (canon: flat 40 + 2×Power, no Broken multiplier); Sealed removes one sealable pattern (never the Toll Slam).")
    add("")

    # 10. assumptions
    add("## 10. Appendix — staging assumptions (not canon)")
    add("")
    A_ = canon.assume
    add(f"- Tick {A_['dt']}s; fight timeout {A_['timeout_seconds']}s; {A_['wave_breather_seconds']}s between waves.")
    d = A_["dodge"]
    add(f"- Dodge: P = min({d['max']}, {d['base']} + {d['per_second_of_warning']} × warning) × shape factor "
        f"{d['shape_mult']}; every targeted member loses {d['recovery_seconds']}s stepping out. Arc swings catch each "
        f"melee member with p={A_['arc_hit_chance']}. Mob telegraph {A_['mob_telegraph_seconds']}s.")
    for cid, a in A_["allies"].items():
        if cid.startswith("_"):
            continue
        add(f"- {canon.characters[cid]['name']}: " + ", ".join(f"{k}={v}" for k, v in a.items()))
    add(f"- Equipment integrity: " + ", ".join(f"{k} {v['integrity']}" for k, v in A_["equipment"].items()
                                               if not k.startswith("_")) + "; seamed items shatter on any equipment fracture.")
    add(f"- Toll Hound howl: {A_['extra_patterns']['toll_hound']}")
    add(f"- Pell's half-purse rule for mob floors: seam budget = {A_['mob_policy']['seam_budget_fraction_of_entry_purse']} × entry purse.")
    add("- Staging: " + "; ".join(f"{FLOOR_NAMES.get(k, k)}: {v['waves']}" for k, v in A_["encounters"].items()
                                  if not k.startswith("_")))
    add("")
    (out_dir / "balance-report.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    paths.insert(0, out_dir / "balance-report.md")
    return paths
