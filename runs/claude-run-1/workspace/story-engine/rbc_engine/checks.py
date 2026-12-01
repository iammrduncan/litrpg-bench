"""Canon & continuity checks. Each check returns a CheckResult with a list of findings.

A finding with level 'error' fails the run; 'warn' is reported but does not fail.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass, field

from .canon import Canon, ROOT, fmt, hsec

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


@dataclass
class CheckResult:
    name: str
    title: str
    findings: list = field(default_factory=list)   # (level, message)
    facts: list = field(default_factory=list)      # informative lines

    def err(self, msg):
        self.findings.append(("error", msg))

    def warn(self, msg):
        self.findings.append(("warn", msg))

    def fact(self, msg):
        self.facts.append(msg)

    @property
    def ok(self):
        return not any(l == "error" for l, _ in self.findings)


# ------------------------------------------------------------------ 1. ledger arithmetic
@check
def ledger_arithmetic(c: Canon):
    r = CheckResult("ledger_arithmetic", "Merit ledgers: running balances, level costs, transfers, restitution")
    per = c.rules["level_cost"]["per_level_multiplier"]
    for cid, led in c.ledger.items():
        if cid.startswith("_"):
            continue
        bal = led["start_balance"]
        last_t = -1
        restituted = False
        for e in led["events"]:
            t = hsec(e["hour"])
            if t < last_t:
                r.err(f"{cid}/{e['id']}: ledger out of chronological order ({e['hour']})")
            last_t = t
            bal += e["delta"]
            if bal != e["balance"]:
                r.err(f"{cid}/{e['id']}: running balance {bal} != recorded {e['balance']}")
                bal = e["balance"]
            if bal < 0:
                r.err(f"{cid}/{e['id']}: balance went negative ({bal})")
            if e["kind"] == "level":
                n = e["level_from"]
                if e["level_to"] != n + 1:
                    r.err(f"{cid}/{e['id']}: level jump {n}->{e['level_to']} (Clause 15 allows one at a time)")
                if -e["delta"] != per * n:
                    r.err(f"{cid}/{e['id']}: level {n}->{n+1} cost {-e['delta']} != {per}*{n} (Clause 15)")
            if e["kind"] == "restitution":
                restituted = True
                if e["balance"] != 0:
                    r.err(f"{cid}/{e['id']}: restitution must return balance to 0, got {e['balance']} (Clause 31)")
                if hsec(e["hour"]) >= hsec(f"{c.rules['cooling_off_hours']}:00"):
                    r.err(f"{cid}/{e['id']}: restitution at {e['hour']} is outside the 72-hour window")
            if e["kind"] == "ex_gratia" and not restituted and cid in ("seo_hayun",):
                r.warn(f"{cid}/{e['id']}: ex gratia bounty before restitution")
        r.fact(f"{cid}: {len(led['events'])} entries, closing balance {bal}")
    # paired transfers
    for cid, led in c.ledger.items():
        for e in led["events"]:
            if e["kind"] == "transfer" and "to" in e:
                other = c.ledger.get(e["to"])
                match = [x for x in (other or {}).get("events", [])
                         if x["kind"] == "transfer" and x.get("from") == cid and x["hour"] == e["hour"] and x["delta"] == -e["delta"]]
                if not match:
                    r.err(f"{cid}/{e['id']}: transfer to {e['to']} has no matching receipt")
                else:
                    r.fact(f"transfer {cid}->{e['to']} {-e['delta']} Merit at {e['hour']} balanced")
    # the Fee goguma: no unsponsored canon climber can pay; Ha-yun cannot cover fee + levels
    fee = c.rules["ascension_fee"]
    hy = c.ledger["seo_hayun"]
    pre = [e for e in hy["events"] if hsec(e["hour"]) < hsec("71:59")]
    max_bal = max(e["balance"] for e in pre)
    if max_bal >= fee:
        r.err(f"Ha-yun's balance reached {max_bal} >= Fee {fee} before Settlement; the Fee must be out of reach (Book 1 premise)")
    r.fact(f"Ha-yun's peak pre-Settlement balance {max_bal} < Fee {fee}: the Fee is unpayable (goguma holds)")
    return r


# ------------------------------------------------------------------ 2. attributes & levels
@check
def attribute_progression(c: Canon):
    r = CheckResult("attribute_progression", "Level snapshots: +3 attribute points per level, ledger-matched level-ups, derived stats")
    pts = c.rules["attribute_points_per_level"]
    for ch in c.characters:
        snaps = ch.get("snapshots", [])
        for a, b in zip(snaps, snaps[1:]):
            dl = b["level"] - a["level"]
            dp = sum(b["attributes"].values()) - sum(a["attributes"].values())
            if dl != 1:
                r.err(f"{ch['id']}: snapshot level jump {a['level']}->{b['level']} at {b['hour']}")
            if dp != pts * dl:
                r.err(f"{ch['id']}: {a['level']}->{b['level']} spent {dp} attribute points, expected {pts*dl}")
            for k in c.rules["attributes"]:
                if b["attributes"][k] < a["attributes"][k]:
                    r.err(f"{ch['id']}: attribute {k} decreased at {b['hour']} (vested attributes never decrease, Clause 19)")
        led = c.ledger.get(ch["id"])
        if led:
            lv_events = [e for e in led["events"] if e["kind"] == "level"]
            for e in lv_events:
                s = [s for s in snaps if s["level"] == e["level_to"]]
                if not s:
                    r.err(f"{ch['id']}: ledger level-up to {e['level_to']} has no snapshot")
                elif s[0]["hour"] != e["hour"]:
                    r.err(f"{ch['id']}: level {e['level_to']} snapshot at {s[0]['hour']} but paid at {e['hour']}")
            for s in snaps[1:]:
                if not any(e["level_to"] == s["level"] for e in lv_events):
                    r.err(f"{ch['id']}: snapshot level {s['level']} at {s['hour']} was never paid for")
    # climax party matches snapshots
    pc = c.rules["party_book1_climax"]
    for cid in ("seo_hayun", "kagami_ren", "oh_geumja"):
        snap = c.snapshot_at(cid, "71:56:00")
        if snap["level"] != pc[cid]["level"] or snap["attributes"] != pc[cid]["attributes"]:
            r.err(f"{cid}: simulator party state {pc[cid]} != canon snapshot at 71:56 {snap}")
    s = c.state("seo_hayun", "71:56:00")
    r.fact(f"Ha-yun at the Bell Court: L{s['level']} HP {s['max_hp']} Ink {s['max_ink']} "
           f"(+{s['ink_regen']}/s) Liability decay {s['liability_decay']}/s")
    s = c.state("seo_hayun", "73:00")
    r.fact(f"Ha-yun at Book 1 close: L{s['level']} HP {s['max_hp']} Ink {s['max_ink']} Merit {s['merit']}")
    return r


# ------------------------------------------------------------------ 3. skills
@check
def skill_unlock_order(c: Canon):
    r = CheckResult("skill_unlock_order", "Skills: unlock level, prerequisites, first use after unlock")
    S = c.rules["skills"]
    charter_read = hsec(c.event("E030")["hour"])
    for ch in c.characters:
        unlocks = {u["skill"]: u for u in ch.get("skills_unlocked", [])}
        for sk, u in unlocks.items():
            if sk not in S:
                r.err(f"{ch['id']}: unknown skill {sk}")
                continue
            snap = c.snapshot_at(ch["id"], u["hour"])
            need = S[sk].get("unlock_level", 1)
            if snap is None or snap["level"] < need:
                r.err(f"{ch['id']}: {sk} unlocked at {u['hour']} below required level {need}")
            for pre in S[sk].get("prerequisites", []):
                if pre == "charter_read":
                    if hsec(u["hour"]) < charter_read:
                        r.err(f"{ch['id']}: {sk} unlocked before the Charter was read (E030)")
                elif pre not in unlocks or hsec(unlocks[pre]["hour"]) > hsec(u["hour"]):
                    r.err(f"{ch['id']}: {sk} unlocked before prerequisite {pre}")
            owner = S[sk].get("owner_class")
            if owner and owner != ch.get("class"):
                r.err(f"{ch['id']} ({ch.get('class')}) has {sk} owned by class {owner}")
        for fu in ch.get("skill_first_use", []):
            u = unlocks.get(fu["skill"])
            if not u:
                r.err(f"{ch['id']}: first use of {fu['skill']} which is never unlocked")
            elif hsec(fu["hour"]) < hsec(u["hour"]):
                r.err(f"{ch['id']}: {fu['skill']} used at {fu['hour']} before unlock at {u['hour']}")
        if unlocks:
            r.fact(f"{ch['id']}: " + " → ".join(f"{k}@{v['hour']}" for k, v in sorted(unlocks.items(), key=lambda kv: hsec(kv[1]['hour']))))
    return r


# ------------------------------------------------------------------ 4. timeline causality & references
@check
def timeline_causality(c: Canon):
    r = CheckResult("timeline_causality", "Timeline: causal order, valid clauses, locations, participants")
    clauses = c.clause_numbers()
    ids = c.char_ids()
    locs = c.location_ids()
    evs = {e["id"]: e for e in c.timeline["events"]}
    for e in c.timeline["events"]:
        for p in e.get("after", []):
            if p not in evs:
                r.err(f"{e['id']}: unknown prerequisite {p}")
            elif hsec(evs[p]["hour"]) > hsec(e["hour"]):
                r.err(f"{e['id']} ({e['hour']}) precedes its cause {p} ({evs[p]['hour']})")
        for n in e.get("clauses", []):
            if n not in clauses:
                r.err(f"{e['id']}: cites undefined Clause {n}")
        if e["loc"] not in locs:
            r.err(f"{e['id']}: unknown location {e['loc']}")
        for w in e["who"]:
            if w not in ids:
                r.err(f"{e['id']}: unknown participant {w}")
    # clause revealed before cited in a beat by Ha-yun
    rev = {cl["n"]: hsec(cl["revealed_hour"]) for cl in c.terms["clauses"]}
    for e in c.timeline["events"]:
        if "seo_hayun" in e["who"]:
            for n in e.get("clauses", []):
                if rev.get(n, 0) > hsec(e["hour"]):
                    r.err(f"{e['id']}: Ha-yun acts on Clause {n} at {e['hour']} before reading it ({fmt(rev[n])})")
    # Principle 1: the climax saida must cite the same clause that caused the goguma
    goguma = set(c.event("E013")["clauses"])
    saida = set(c.event("E044")["clauses"])
    if not (goguma & saida):
        r.err("Climax filing (E044) does not cite the clause that created the Fee goguma (E013)")
    else:
        r.fact(f"Design Principle 1: goguma E013 and saida E044 share Clause(s) {sorted(goguma & saida)}")
    # adjacency of travel
    adj = {l["id"]: set(l["connects"]) for l in c.world["locations"]}
    for ch in c.characters:
        locs_log = ch.get("locations", [])
        for a, b in zip(locs_log, locs_log[1:]):
            if b["loc"] != a["loc"] and b["loc"] not in adj.get(a["loc"], set()):
                r.err(f"{ch['id']}: teleport {a['loc']} -> {b['loc']} at {b['hour']} (locations not connected)")
    r.fact(f"{len(evs)} events, chronology {c.timeline['events'][0]['hour']} → {c.timeline['events'][-1]['hour']}")
    return r


@check
def presence_and_status(c: Canon):
    r = CheckResult("presence_and_status", "Characters are where events say they are; the dead stay dead")
    for e in c.timeline["events"]:
        for w in e["who"]:
            ch = c.char(w)
            if ch.get("kind") in ("underwriter", "unknown"):
                continue
            if ch.get("locations"):
                loc = c.location_at(w, e["hour"])
                if loc != e["loc"]:
                    r.err(f"{e['id']} @{e['loc']} {e['hour']}: {w} is at {loc}")
            st = c.status_at(w, e["hour"])
            if st == "dead" and e["id"] not in ("E009",):
                r.err(f"{e['id']}: {w} participates while dead")
    r.fact("All event participants located consistently; Han Gyeong-su's death at 07:40 respected")
    return r


# ------------------------------------------------------------------ 5. items & consumables
@check
def item_depletion(c: Canon):
    r = CheckResult("item_depletion", "Consumables never go negative; vellum use matches skill casts")
    for it in c.world["items"]:
        n = 0
        for e in sorted(it["events"], key=lambda e: hsec(e["hour"])):
            n += e["delta"]
            if n < 0:
                r.err(f"{it['id']}: count negative at {e['hour']}")
        r.fact(f"{it['id']}: final count {n}")
        if it["id"] == "blank_vellum" and n != 0:
            r.err("Blank Vellum must be exhausted at the climax (3 pages: two Strike-Throughs and the filing)")
    # vellum consumption in climax sequence
    seq = next(s for s in c.timeline["combat_sequences"] if s["id"] == "bell_court_climax")
    uses = [a for a in seq["actions"] if c.rules["skills"].get(a["skill"], {}).get("consumes_item") == "blank_vellum"]
    vel = next(i for i in c.world["items"] if i["id"] == "blank_vellum")
    neg = [e for e in vel["events"] if e["delta"] < 0]
    if len(uses) != len(neg):
        r.err(f"Climax sequence consumes {len(uses)} vellum but item log records {len(neg)}")
    else:
        r.fact(f"Vellum: {len(neg)} pages consumed, matching {[a['skill'] for a in uses]}")
    # rice balls thrown in fight never exceed made
    rb = next(i for i in c.world["items"] if i["id"] == "geumja_rice_ball")
    thrown = -sum(e["delta"] for e in rb["events"] if e["delta"] < 0 and "71:5" in e["hour"])
    r.fact(f"Rice balls thrown in the Bell Court: {thrown} of 6")
    return r


# ------------------------------------------------------------------ 6. population
@check
def population(c: Canon):
    r = CheckResult("population", "Population accounting: 312 summoned → survivors at Settlement")
    p = c.world["population"]
    alive = p["summoned"] - sum(e["deaths"] for e in p["events"])
    if alive != p["at_settlement"]:
        r.err(f"Summoned {p['summoned']} minus deaths = {alive}, but at_settlement = {p['at_settlement']}")
    fac = next(f for f in c.world["factions"] if f["id"] == "line_two_mutual")
    if fac["members_at_settlement"] > p["at_settlement"]:
        r.err("Line Two Mutual larger than the surviving population")
    accepted = 311
    if accepted + 1 != p["summoned"]:
        r.err("311 acceptances + 1 reservation must equal 312 summoned")
    r.fact(f"{p['summoned']} summoned, {p['summoned'] - alive} died before Settlement, {alive} at Settlement, "
           f"{p['repossessed_at_settlement']} Repossessed")
    return r


# ------------------------------------------------------------------ 7. combat replay
def replay_sequence(c: Canon, seq):
    """Replays a canonical action sequence against the gauge rules. Returns (log, errors)."""
    S = c.rules["skills"]
    snap = c.snapshot_at(seq["actor"], seq["level_snapshot_hour"])
    a = snap["attributes"]
    ink_max = c.derived(a, "max_ink")
    regen = c.derived(a, "ink_regen")
    decay = c.derived(a, "liability_decay")
    cap = c.rules["liability"]["cap"]
    ink = ink_max if seq["initial"]["ink"] == "max" else seq["initial"]["ink"]
    liab = seq["initial"]["liability"]
    t_prev = 0
    ready = {}
    vellum = None
    if seq["id"] == "bell_court_climax":
        vellum = c.item_count_at("blank_vellum", fmt(hsec(seq["start_hour"]) - 1))
    log, errors = [], []
    start = hsec(seq["start_hour"])
    dflt = c.rules["liability"]["default"]
    frozen_until = -1e9
    stunned_until = -1e9
    for act in seq["actions"]:
        dt = act["t"] - t_prev
        regen_dt = max(0.0, act["t"] - max(t_prev, frozen_until))   # Ink garnished while frozen
        ink = min(ink_max, ink + regen * regen_dt)
        liab = max(0.0, liab - decay * dt)
        if act["t"] < stunned_until:
            errors.append(f"{seq['id']} {fmt(start + act['t'])}: acts while stunned by Default")
        t_prev = act["t"]
        stamp = fmt(start + act["t"])
        sk = act["skill"]
        exp = act.get("expect", {})
        if "liability_at_least" in exp and liab < exp["liability_at_least"]:
            errors.append(f"{seq['id']} {stamp}: expected Liability ≥ {exp['liability_at_least']} ({exp.get('_why','')}), replay has {liab:.1f}")
        if "cooldown_active" in exp and act["t"] >= ready.get(exp["cooldown_active"], -1e9):
            errors.append(f"{seq['id']} {stamp}: expected {exp['cooldown_active']} on cooldown, but it is ready")
        elif "cooldown_active" in exp:
            exp_note = f"  ({exp['cooldown_active']} ready in {ready[exp['cooldown_active']] - act['t']:.0f}s)"
        if sk not in S:
            log.append(f"{stamp}  {sk:28s} Ink {ink:6.1f}  Liability {liab:5.1f}" + (exp_note if "cooldown_active" in exp else ""))
            continue
        s = S[sk]
        if act["t"] < ready.get(sk, -1e9):
            errors.append(f"{seq['id']} {stamp}: {sk} cast during cooldown (ready at +{ready[sk]:.0f}s)")
        if ink < s.get("ink", 0):
            errors.append(f"{seq['id']} {stamp}: {sk} needs {s['ink']} Ink, has {ink:.1f}")
        ink -= s.get("ink", 0)
        liab += s.get("liability", 0)
        ready[sk] = act["t"] + s.get("cooldown", 0)
        if s.get("consumes_item") == "blank_vellum" and vellum is not None:
            vellum -= 1
            if vellum < 0:
                errors.append(f"{seq['id']} {stamp}: {sk} with no vellum left")
        defaulted = False
        if liab >= cap:
            if exp.get("default"):
                defaulted = True
                liab = dflt["liability_after_default"]
                frozen_until = act["t"] + dflt["ink_regen_frozen_seconds"]
                stunned_until = act["t"] + dflt["stun_seconds"]
            else:
                errors.append(f"{seq['id']} {stamp}: {sk} pushes Liability to {liab:.1f} — DEFAULT (Clause 29) not in canon")
        elif exp.get("default"):
            errors.append(f"{seq['id']} {stamp}: canon says Default here but Liability only reaches {liab:.1f}")
        if defaulted:
            log.append(f"{stamp}  {s['name'][:28]:28s} >>> DEFAULT (Clause 29): clauses void, stun {dflt['stun_seconds']}s, Ink garnished, Liability → {liab:.0f}")
            continue
        extra = f"  vellum {vellum}" if vellum is not None and s.get("consumes_item") else ""
        log.append(f"{stamp}  {s['name'][:28]:28s} Ink {ink:6.1f}  Liability {liab:5.1f}{extra}")
        if "event" in act:
            ev = c.event(act["event"])
            when = start + act.get("channel_until", act["t"])
            if hsec(ev["hour"]) != when:
                errors.append(f"{seq['id']}: action for {act['event']} lands at {fmt(when)}, timeline says {ev['hour']}")
    return log, errors, liab


@check
def combat_replay(c: Canon):
    r = CheckResult("combat_replay", "Canonical fights replayed against Ink / Liability / cooldown / vellum rules")
    for seq in c.timeline["combat_sequences"]:
        log, errors, liab = replay_sequence(c, seq)
        for e in errors:
            r.err(e)
        peak = max(float(l.split("Liability")[1].split()[0]) for l in log if "DEFAULT" not in l)
        if any("DEFAULT" in l for l in log):
            r.fact(f"{seq['id']}: canonical Default reproduced by the rules")
        r.fact(f"{seq['id']}: {len(seq['actions'])} actions replayed, peak Liability {peak:.1f} / {c.rules['liability']['cap']}")
        for line in log:
            r.fact("    " + line)
    return r


# ------------------------------------------------------------------ 8. climax law
@check
def climax_law(c: Canon):
    r = CheckResult("climax_law", "Clause 31 conditions: before Hour 72, in the Bell Court, Registrar witness, restitution")
    filing = c.event("E044")
    t = hsec(filing["hour"])
    if t >= hsec("72:00:00"):
        r.err(f"Filing at {filing['hour']} is not 'within seventy-two hours'")
    if filing["loc"] != "bell_court":
        r.err("Clause 31 requires filing in the Bell Court")
    if "wren" not in filing["who"] or c.char("wren")["class"] != "registrar":
        r.err("Clause 31 requires a Registrar witness")
    wren_loc = c.location_at("wren", filing["hour"])
    if wren_loc != "bell_court":
        r.err(f"Wren is at {wren_loc} during the filing")
    for cid, led in c.ledger.items():
        rest = [e for e in led["events"] if e["kind"] == "restitution"]
        if len(rest) != 1:
            r.err(f"{cid}: expected exactly one restitution entry (jointly and severally), found {len(rest)}")
    cl1 = next(cl for cl in c.terms["clauses"] if cl["n"] == 1)
    if "jointly and severally" not in cl1["text"]:
        r.err("Clause 1 must define the Climbers jointly and severally — the climax depends on it")
    ph3 = c.event("E040")
    arrive = c.rules["enemies"]["bailiff"]["phases"][2]["mods"]["registrar_arrives_after"]
    if hsec(c.event("E041")["hour"]) - hsec(ph3["hour"]) != arrive:
        r.err("Wren's arrival does not match registrar_arrives_after in system rules")
    r.fact(f"Filed {filing['hour']} — {hsec('72:00:00') - t} s before the seventy-second bell")
    # simulator coupling
    res_path = os.path.join(ROOT, "game-simulator", "reports", "results.json")
    if os.path.exists(res_path):
        with open(res_path) as f:
            res = json.load(f)
        cell = res["bailiff"]["canon_wit_scrivener/tactical"]
        lo, hi = cell.get("p10_filing_clock"), cell.get("latest_filing_clock")
        if lo and hi:
            if not (hsec(lo) <= t <= hsec(hi)):
                r.err(f"Canon filing {filing['hour']} lies outside simulated tactical range {lo}–{hi}")
            else:
                r.fact(f"Canon filing lies inside the simulator's tactical distribution ({lo} p10 … {hi} latest; "
                       f"win rate {cell['win_rate']:.1%})")
        if res.get("rules_version") != c.rules["version"]:
            r.warn("Simulator report was produced from a different rules version — re-run the simulator")
    else:
        r.warn("No simulator report found; run game-simulator/sim.py to couple canon with simulation")
    return r


# ------------------------------------------------------------------ 9. seeds
@check
def seeds(c: Canon):
    r = CheckResult("seeds", "Foreshadowing seeds planted in Book 1 with late-series payoffs")
    late = [s for s in c.world["seeds"] if 10 <= s["payoff_book"] <= 20]
    if len(late) < 8:
        r.err(f"Only {len(late)} seeds pay off in Books 10–20 (Design Principle 12 wants ≥ 8)")
    for s in c.world["seeds"]:
        if not 1 < s["payoff_book"] <= 20:
            r.err(f"{s['id']}: payoff book {s['payoff_book']} out of range")
    r.fact(f"{len(c.world['seeds'])} seeds; {len(late)} pay off in Books 10–20")
    return r
