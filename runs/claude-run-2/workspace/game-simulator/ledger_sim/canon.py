"""Canon loader.

Nothing in this module invents a number. System constants come straight from
``story-engine/data/*.json``; the handful of effects that canon states only in
prose ("-25% damage", "for 4s", "1.5s early", "recovers 1 shard") are parsed
out of those strings with asserting regexes, so editing canon flows straight
into the simulator and a reworded effect fails loudly instead of silently.
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import NamedTuple

SIM_DIR = Path(__file__).resolve().parents[1]
WORKSPACE = SIM_DIR.parent
DATA_DIR = WORKSPACE / "story-engine" / "data"
ASSUMPTIONS_PATH = SIM_DIR / "config" / "assumptions.json"

#: item states that count as a "broken vessel" for the Yobitsugi condition
VESSEL_STATES = ("broken", "broken_seam", "shattered", "carried")
#: item states in which a bonded arm still holds its skill
BONDED_STATES = ("intact", "seamed")

BELFRY = "f5_belfry"


def _load(path: Path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def _parse_number(pattern: str, text: str, what: str) -> float:
    m = re.search(pattern, text)
    if not m:
        raise ValueError(f"canon parse failed for {what}: /{pattern}/ not found in {text!r}")
    return float(m.group(1))


class LedgerRow(NamedTuple):
    event: str
    day: int
    wn: str | None
    novel: str | None
    location: str
    kind: str
    gilt_delta: int
    gilt: int
    value_delta: int
    value: int
    tier: str
    note: str


class Canon:
    """Read-only view of Book 1 canon plus simulator assumptions."""

    def __init__(self, data_dir: Path | str = DATA_DIR, assumptions_path: Path | str = ASSUMPTIONS_PATH,
                 amendment: str | None = None):
        data_dir = Path(data_dir)
        self.data_dir = data_dir
        self.system = _load(data_dir / "system.json")
        self.skills = {s["id"]: s for s in _load(data_dir / "skills.json")["skills"]}
        world = _load(data_dir / "world.json")
        self.enemies = {e["id"]: e for e in world["enemies"]}
        self.locations = {loc["id"]: loc for loc in world["locations"]}
        self.characters = {c["id"]: c for c in _load(data_dir / "characters.json")["characters"]}
        items = _load(data_dir / "items.json")
        self.items = {i["id"]: i for i in items["items"]}
        self.item_transitions = items["legal_transitions"]
        timeline = _load(data_dir / "timeline.json")
        self.events = timeline["events"]
        self.canon_final = timeline["canon_final"]
        self.assume = _load(Path(assumptions_path))
        self.amendment = amendment
        if amendment:  # in-memory only: story-engine/data is never written
            from .amendments import AMENDMENTS
            AMENDMENTS[amendment]["patch"](self)

        combat = self.system["combat"]
        self.strain_decay = float(combat["strain_decay_per_sec"])
        self.tremor_seconds = float(combat["tremor_seconds"])
        self.hairline_damage_mult = float(combat["hairline_damage_mult"])
        self.hairline_fracture_mult = float(combat["hairline_fracture_mult"])
        self.broken_damage_mult = float(combat["broken_damage_mult"])
        self.broken_seconds = float(combat["broken_seconds"])
        self.fracture_cap_growth = float(combat["fracture_cap_growth_per_break"])
        self.strain_decay_while_open = bool(combat.get("strain_decay_while_hairline_open", False))
        self.rent_per_week = int(self.system["currency"]["rent_per_week"])

        self.tiers = sorted((t for t in self.system["tiers"] if t.get("min_value") is not None),
                            key=lambda t: t["min_value"])
        self.tier_rank = {t["id"]: i for i, t in enumerate(self.tiers)}
        self.boons = {b["id"]: b for b in self.system["boons_at_copper"]}
        self.canon_boon = next(b["id"] for b in self.system["boons_at_copper"] if b.get("canon_choice"))

        gs = self.skills["gold_seam"]
        self.sealed_damage_mult = 1.0 - _parse_number(r"-(\d+(?:\.\d+)?)% damage", gs["sealed_effect"],
                                                      "Sealed damage reduction") / 100.0
        ro = self.skills["rampart_oath"]
        self.rampart_reduction = _parse_number(r"(\d+(?:\.\d+)?)% damage reduction", ro["effect"],
                                               "Rampart Oath reduction") / 100.0
        self.rampart_seconds = _parse_number(r"for (\d+(?:\.\d+)?)s", ro["effect"], "Rampart Oath duration")
        cl = self.skills["counting_lantern"]
        self.lantern_warning = _parse_number(r"telegraph (\d+(?:\.\d+)?)s early", cl["effect"],
                                             "Counting Lantern warning")
        hp = self.skills["heavy_pack"]
        self.shards_per_break = int(_parse_number(r"recovers (\d+) shard", hp["effect"], "Heavy Pack shards"))

        # Which party member carries which item (Odran→Hearthward, Pell→pack frame, ...)
        self.item_of_owner = {}
        for iid, it in self.items.items():
            owner = it.get("owner")
            if owner and owner != "tsugu" and owner not in self.item_of_owner:
                self.item_of_owner[owner] = iid

    # ------------------------------------------------------------------ tiers
    def tier_for_value(self, value: float) -> dict:
        best = self.tiers[0]
        for t in self.tiers:
            if value >= t["min_value"]:
                best = t
        return best

    def tier(self, tier_id: str) -> dict:
        for t in self.tiers:
            if t["id"] == tier_id:
                return t
        raise KeyError(tier_id)

    # ----------------------------------------------------------------- ledger
    def _transition_ok(self, old, new) -> bool:
        if old == new:
            return True
        if old is None:
            return new in ("intact", "carried")
        return new in self.item_transitions.get(old, [])

    def walk_ledger(self, stop_before: str | None = None):
        """Replay the canonical timeline.

        Returns ``(rows, state, problems)``. ``state`` is Tsugu's ledger state
        (gilt, value, tier, debts, item states) after the walk; if
        ``stop_before`` names an event id, the walk stops just before it.
        """
        tsugu = self.characters["tsugu"]
        gilt = int(tsugu.get("start_gilt", 0))
        value = int(tsugu.get("start_value", 0))
        debts: dict[str, int] = {}
        items = {iid: it.get("initial") for iid, it in self.items.items()}
        tier = self.tier_for_value(value)["id"]
        rows: list[LedgerRow] = []
        problems: list[str] = []
        for ev in self.events:
            if stop_before is not None and ev["id"] == stop_before:
                break
            g = int(ev.get("gilt", 0) or 0)
            v = int(ev.get("value", 0) or 0)
            gilt += g
            value += v
            if gilt < 0:
                problems.append(f"{ev['id']}: gilt balance negative ({gilt})")
            debt = ev.get("debt")
            if debt:
                debts[debt["to"]] = debts.get(debt["to"], 0) + int(debt["amount"])
                if debts[debt["to"]] == 0:
                    del debts[debt["to"]]
                elif debts[debt["to"]] < 0:
                    problems.append(f"{ev['id']}: over-repaid {debt['to']} ({debts[debt['to']]})")
            for iid, new in (ev.get("items") or {}).items():
                old = items.get(iid)
                if not self._transition_ok(old, new):
                    problems.append(f"{ev['id']}: illegal item transition {iid}: {old} -> {new}")
                items[iid] = new
            tier = self.tier_for_value(value)["id"]
            if ev.get("tier_up") and ev["tier_up"] != tier:
                problems.append(f"{ev['id']}: declares tier_up {ev['tier_up']} but value {value} is {tier}")
            rows.append(LedgerRow(ev["id"], ev["day"], ev.get("wn"), ev.get("novel"), ev["location"],
                                  ev["type"], g, gilt, v, value, tier,
                                  ev.get("deed") or ev.get("note", "")))
        state = {"gilt": gilt, "value": value, "tier": tier, "debts": debts, "items": items}
        return rows, state, problems

    # ------------------------------------------------------------- encounters
    def encounter_context(self, location: str) -> dict:
        """Everything the timeline says about the moment Tsugu walks into ``location``."""
        loc_events = [e for e in self.events if e["location"] == location]
        if not loc_events:
            raise KeyError(f"no timeline events at {location}")
        _, state, _ = self.walk_ledger(stop_before=loc_events[0]["id"])
        first_present = set(loc_events[0]["present"])
        party: list[str] = []
        late: dict[str, str] = {}
        for e in loc_events:
            for cid in e["present"]:
                if cid == "tsugu" or cid in party:
                    continue
                party.append(cid)
                if cid not in first_present:
                    late[cid] = e["id"]
        return {
            "location": location,
            "gilt": state["gilt"],
            "value": state["value"],
            "tier": state["tier"],
            "items": dict(state["items"]),
            "party": party,
            "late": late,
            "events": loc_events,
            "day": loc_events[0]["day"],
        }

    def ally_strike(self, skill_id: str) -> dict:
        """An ally's basic strike, read from skills.json (power_mult, fracture, Hairline, broken-arm power)."""
        sk = self.skills[skill_id]
        note = sk.get("note", "")
        if re.search(r"land on a Hairline", note):
            hairline = True
        elif re.search(r"[Cc]annot see Hairlines", note):
            hairline = False
        else:
            raise ValueError(f"{skill_id}: cannot tell from its note whether the strike lands on Hairlines: {note!r}")
        m = re.search(r"[Bb]roken [a-z ]*?: power x(\d+(?:\.\d+)?)", note)
        return {
            "skill": skill_id,
            "power_mult": float(sk["power_mult"]),
            "fracture": float(sk["fracture"]),
            "hairline": hairline,
            "broken_power_mult": float(m.group(1)) if m else 1.0,
        }

    def warden_timed_phase(self) -> dict:
        """The Warden's timed phase (the Unrung Hour) as canon defines it."""
        for ph in self.enemies["cracked_warden"]["phases"]:
            if ph.get("timer_seconds"):
                return ph
        raise KeyError("no timed phase on the Cracked Warden")

    def belfry_script(self) -> dict:
        """Derive the canonical Belfry beat sheet (seams per phase, gift, Yobitsugi) from the timeline."""
        evs = [e for e in self.events if e["location"] == BELFRY]
        phases = [e.get("phase") for e in evs]
        nxt = None
        for i in range(len(evs) - 1, -1, -1):  # untagged events inherit the next tagged phase
            if phases[i] is None:
                phases[i] = nxt
            else:
                nxt = phases[i]
        seam_cost = int(self.skills["gold_seam"]["gilt"])
        yobi_cost = int(self.skills["yobitsugi"]["gilt"])
        seams: dict[str, int] = {}
        gift = None
        yobi_phase = None
        deltas = []
        for e, ph in zip(evs, phases):
            g = e.get("gilt")
            if g is None:
                continue
            deltas.append({"event": e["id"], "phase": ph, "gilt": int(g), "type": e["type"],
                           "items": dict(e.get("items") or {})})
            if e["type"] == "combat":
                if "gold_seam" not in e.get("skill_uses", []) or -int(g) != seam_cost:
                    raise ValueError(f"{e['id']}: Belfry combat spend {g} is not a Gold Seam ({seam_cost})")
                seams[ph] = seams.get(ph, 0) + 1
            elif e["type"] == "gift":
                gift = {"event": e["id"], "phase": ph, "amount": int(g)}
            elif e["type"] == "skill_unlock" and "yobitsugi" in e.get("unlocks", []):
                if -int(g) != yobi_cost:
                    raise ValueError(f"{e['id']}: Yobitsugi spend {g} != skill cost {yobi_cost}")
                yobi_phase = ph
            else:
                raise ValueError(f"{e['id']}: unexpected gilt event at the Belfry ({e['type']})")
        ctx = self.encounter_context(BELFRY)
        trace = [ctx["gilt"]]
        for d in deltas:
            trace.append(trace[-1] + d["gilt"])
        return {
            "entry_gilt": ctx["gilt"],
            "seams_by_phase": seams,
            "pre_p3_seams": sum(n for ph, n in seams.items() if ph != "p3"),
            "gift": gift,
            "yobi_phase": yobi_phase,
            "deltas": deltas,
            "expected_trace": trace,
        }
