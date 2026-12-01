"""Replay the canonical timeline event-by-event, enforcing mechanical invariants.

Every check appends a Finding; nothing raises, so the report shows *all* problems.
"""
from __future__ import annotations

from dataclasses import dataclass

from .canon import Canon, TsuguState


@dataclass
class Finding:
    check: str
    ok: bool
    detail: str

    def __str__(self) -> str:  # pragma: no cover - cosmetic
        return f"[{'PASS' if self.ok else 'FAIL'}] {self.check}: {self.detail}"


def _f(findings, check, ok, detail):
    findings.append(Finding(check, bool(ok), detail))


def replay(canon: Canon) -> tuple[list[dict], list[Finding]]:
    """Return (snapshots after each event, findings)."""
    findings: list[Finding] = []
    st = TsuguState()
    start = canon.characters["tsugu"]
    st.gilt = start["start_gilt"]
    st.value = start["start_value"]
    t0 = canon.tier_for(st.value)
    st.tier, st.vigor, st.strain_cap, st.power, st.guard = t0["id"], t0["vigor"], t0["strain_cap"], t0["power"], t0["guard"]
    st.skills = [s["id"] for s in canon.skills.values() if s.get("owner") == "tsugu" and s["unlock"]["type"] == "start"]

    item_state = {i["id"]: i.get("initial") for i in canon.items["items"]}
    legal = canon.items["legal_transitions"]
    boon = next(b for b in canon.system["boons_at_copper"] if b.get("canon_choice"))
    gold_seam_cost = canon.skills["gold_seam"]["gilt"]
    snapshots: list[dict] = []
    prev_day = -1
    seen_ids = set()
    bonded_skill_active = {"rampart_oath": False, "counting_lantern": True}
    introduced: set[str] = set()

    for ev in canon.events:
        eid = ev["id"]
        _f(findings, "event-id-unique", eid not in seen_ids, eid)
        seen_ids.add(eid)

        # -- timeline causality -------------------------------------------
        _f(findings, "timeline-monotonic", ev["day"] >= prev_day, f"{eid} day {ev['day']} after day {prev_day}")
        prev_day = ev["day"]
        st.day = ev["day"]

        # -- location & presence --------------------------------------------
        loc = canon.locations.get(ev["location"])
        _f(findings, "location-exists", loc is not None, f"{eid} at {ev['location']}")
        for who in ev.get("present", []):
            ch = canon.characters.get(who)
            _f(findings, "character-exists", ch is not None, f"{eid}: {who}")
            if ch and "deceased" in ch.get("status", ""):
                _f(findings, "no-dead-on-stage", False, f"{eid}: {who} is deceased")
            introduced.add(who)
        if loc and loc.get("world") == "spire" and "tsugu" in ev.get("present", []):
            # floor licensing: Floor 1 open to Unrated; Floor N>=2 needs Copper
            need_copper = loc["floor"] >= 2
            ok = (not need_copper) or st.value >= 100
            _f(findings, "floor-licence", ok, f"{eid}: floor {loc['floor']} entered at value {st.value}")
            if "enemy" in ev:
                _f(findings, "enemy-native-to-floor", ev["enemy"] in loc.get("enemies", []), f"{eid}: {ev['enemy']} on {loc['id']}")
        if "present" in ev and "tsugu" in ev["present"]:
            st.location = ev["location"]

        # -- skills: usage only after unlock; bonded skills need intact arms --
        for sk in ev.get("skill_uses", []):
            sd = canon.skills.get(sk)
            _f(findings, "skill-exists", sd is not None, f"{eid}: {sk}")
            if not sd:
                continue
            if sd["owner"] == "tsugu":
                unlocking_now = sk in ev.get("unlocks", [])
                _f(findings, "skill-unlocked-before-use", sk in st.skills or unlocking_now, f"{eid}: {sk}")
            if sk == "rampart_oath":
                _f(findings, "bonded-skill-requires-arm", bonded_skill_active["rampart_oath"], f"{eid}: Rampart Oath while Hearthward is {item_state['hearthward']}")
            if sk == "counting_lantern":
                _f(findings, "bonded-skill-requires-arm", item_state["counting_lantern"] == "intact", f"{eid}: Counting Lantern while lantern is {item_state['counting_lantern']}")

        # -- gilt arithmetic & pricing ----------------------------------------
        g = ev.get("gilt", 0)
        if ev["type"] == "combat" and "gold_seam" in ev.get("skill_uses", []):
            _f(findings, "gold-seam-pricing", g < 0 and (-g) % gold_seam_cost == 0, f"{eid}: combat gilt {g} is a multiple of {gold_seam_cost}")
        if ev["type"] == "mend":
            for item_id in ev.get("items", {}):
                cost = canon.item_defs[item_id].get("mend_cost")
                _f(findings, "mend-pricing", cost is not None and -g == cost, f"{eid}: {item_id} mend {g} vs catalogue {cost}")
        if "yobitsugi" in ev.get("unlocks", []):
            _f(findings, "yobitsugi-pricing", -g == canon.skills["yobitsugi"]["gilt"], f"{eid}: {g}")
            need = canon.skills["yobitsugi"]["unlock"]["requires_broken_vessels"]
            vessels = ev.get("consumes_vessels", [])
            _f(findings, "yobitsugi-five-vessels", len(vessels) == need, f"{eid}: {len(vessels)} vessels")
            for v in vessels:
                state = item_state.get(v)
                _f(findings, "yobitsugi-vessels-broken", state in ("broken", "shattered", "carried", "broken_seam"), f"{eid}: {v} is {state}")
        if ev["type"] == "rent":
            _f(findings, "rent-amount", -g == canon.system["currency"]["rent_per_week"], f"{eid}: {g}")
            st.rent_paid_weeks += 1
        st.gilt += g
        _f(findings, "gilt-non-negative", st.gilt >= 0, f"{eid}: balance {st.gilt}")

        # -- debts -------------------------------------------------------------
        if "debt" in ev:
            who, amt = ev["debt"]["to"], ev["debt"]["amount"]
            st.debts[who] = st.debts.get(who, 0) + amt
            _f(findings, "debt-non-negative", st.debts[who] >= 0, f"{eid}: owes {who} {st.debts[who]}")
            if st.debts[who] == 0:
                del st.debts[who]
            if amt < 0:
                _f(findings, "repayment-matches-gilt", g == amt, f"{eid}: repaid {amt}, gilt {g}")
            else:
                _f(findings, "loan-matches-gilt", g == amt, f"{eid}: loan {amt}, gilt {g}")

        # -- rent schedule: week n (n>=2) due on day 7(n-1)+1, one day's grace --
        weeks_due = 1 + max(0, (st.day - 1) // 7)
        if st.day >= 1:
            grace_ok = st.rent_paid_weeks >= weeks_due or (st.day - (7 * (weeks_due - 1) + 1)) <= 1
            _f(findings, "rent-schedule", grace_ok, f"{eid}: day {st.day}, weeks paid {st.rent_paid_weeks}/{weeks_due}")

        # -- value & tiers -------------------------------------------------------
        if "value" in ev:
            _f(findings, "value-from-appraised-deed", ev["type"] == "appraisal" and bool(ev.get("deed")), f"{eid}: deed={ev.get('deed')}")
            _f(findings, "value-positive", ev["value"] > 0, f"{eid}: {ev['value']}")
            before = canon.tier_for(st.value)["id"]
            st.value += ev["value"]
            after = canon.tier_for(st.value)
            crossed = before != after["id"]
            _f(findings, "tier-up-declared", crossed == bool(ev.get("tier_up")), f"{eid}: {before}->{after['id']} declared={ev.get('tier_up')}")
            if crossed:
                _f(findings, "tier-up-correct", ev.get("tier_up") == after["id"], f"{eid}: {ev.get('tier_up')} vs {after['id']}")
                st.tier = after["id"]
                st.vigor, st.strain_cap, st.power, st.guard = after["vigor"], after["strain_cap"], after["power"], after["guard"]
                if st.tier != "unrated":
                    st.strain_cap += boon["effect"].get("strain_cap", 0)
                    st.power += boon["effect"].get("power", 0)
                for sk in canon.skills.values():
                    if sk["owner"] == "tsugu" and sk["unlock"] == {"type": "tier", "tier": after["id"]}:
                        _f(findings, "tier-unlock-declared", sk["id"] in ev.get("unlocks", []), f"{eid}: {sk['id']}")
        for sk in ev.get("unlocks", []):
            sd = canon.skills[sk]
            if sd["unlock"]["type"] == "tier":
                req = canon.tier_for(st.value)
                order = [t["id"] for t in canon.tiers]
                _f(findings, "unlock-tier-reached", order.index(req["id"]) >= order.index(sd["unlock"]["tier"]), f"{eid}: {sk}")
            if sk not in st.skills:
                st.skills.append(sk)

        # -- item state machines ----------------------------------------------
        for item_id, new_state in ev.get("items", {}).items():
            old = item_state.get(item_id)
            if old is None:
                ok = new_state in ("intact", "carried")
            else:
                ok = new_state in legal.get(old, [])
            _f(findings, "item-transition-legal", ok, f"{eid}: {item_id} {old} -> {new_state}")
            item_state[item_id] = new_state
        if ev.get("restores_skill") == "rampart_oath":
            bonded_skill_active["rampart_oath"] = item_state["hearthward"] == "seamed"
        if ev.get("loses_skill") == "rampart_oath":
            bonded_skill_active["rampart_oath"] = False
            _f(findings, "skill-loss-has-cause", item_state["hearthward"] == "shattered", f"{eid}")

        st.items = dict(item_state)
        snap = st.snapshot()
        snap["event"] = eid
        snap["wn"], snap["novel"] = ev.get("wn"), ev.get("novel")
        snapshots.append(snap)

    # -- end-of-book canon ---------------------------------------------------
    final = canon.timeline["canon_final"]["tsugu"]
    _f(findings, "final-gilt", st.gilt == final["gilt"], f"{st.gilt} vs canon {final['gilt']}")
    _f(findings, "final-value", st.value == final["value"], f"{st.value} vs canon {final['value']}")
    _f(findings, "final-tier", st.tier == final["tier"], f"{st.tier} vs canon {final['tier']}")
    _f(findings, "final-debts-cleared", st.debts == final["debts"], f"{st.debts}")
    return snapshots, findings
