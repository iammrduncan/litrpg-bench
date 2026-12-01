"""Canon loader and query helpers.

Hours are strings 'HH:MM' or 'HH:MM:SS' measured from the Effective Date. They are converted to
integer seconds for comparison. 'HH:MM' means the start of that minute.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass

ENGINE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ENGINE_DIR, "data")
ROOT = os.path.dirname(ENGINE_DIR)


def hsec(h: str) -> int:
    parts = [int(p) for p in str(h).split(":")]
    if len(parts) == 2:
        parts.append(0)
    hh, mm, ss = parts
    return hh * 3600 + mm * 60 + ss


def fmt(sec: float) -> str:
    sec = int(round(sec))
    return f"{sec // 3600:02d}:{(sec % 3600) // 60:02d}:{sec % 60:02d}"


def _load(name):
    with open(os.path.join(DATA_DIR, name), encoding="utf-8") as f:
        return json.load(f)


@dataclass
class Canon:
    rules: dict
    terms: dict
    characters: list
    ledger: dict
    world: dict
    timeline: dict
    chapters: dict

    # ---------------------------------------------------------- lookups
    def char(self, cid):
        for c in self.characters:
            if c["id"] == cid:
                return c
        raise KeyError(cid)

    def char_ids(self):
        return {c["id"] for c in self.characters}

    def clause_numbers(self):
        return {c["n"] for c in self.terms["clauses"]}

    def location_ids(self):
        return {l["id"] for l in self.world["locations"]}

    def event(self, eid):
        for e in self.timeline["events"]:
            if e["id"] == eid:
                return e
        raise KeyError(eid)

    def derived(self, attrs, key):
        return eval(self.rules["derived"][key], {"__builtins__": {}}, dict(attrs))

    # ---------------------------------------------------------- state queries
    def snapshot_at(self, cid, hour):
        c = self.char(cid)
        t = hsec(hour)
        snaps = [s for s in c.get("snapshots", []) if hsec(s["hour"]) <= t]
        return snaps[-1] if snaps else None

    def location_at(self, cid, hour):
        c = self.char(cid)
        t = hsec(hour)
        locs = [l for l in c.get("locations", []) if hsec(l["hour"]) <= t]
        return locs[-1]["loc"] if locs else None

    def status_at(self, cid, hour):
        c = self.char(cid)
        t = hsec(hour)
        st = [s for s in c.get("status", []) if hsec(s["hour"]) <= t]
        return st[-1]["status"] if st else None

    def merit_at(self, cid, hour):
        led = self.ledger.get(cid)
        if not led:
            return None
        t = hsec(hour)
        bal = led["start_balance"]
        for e in led["events"]:
            if hsec(e["hour"]) <= t:
                bal += e["delta"]
        return bal

    def item_count_at(self, item_id, hour):
        it = next(i for i in self.world["items"] if i["id"] == item_id)
        t = hsec(hour)
        return sum(e["delta"] for e in it["events"] if hsec(e["hour"]) <= t)

    def state(self, cid, hour):
        snap = self.snapshot_at(cid, hour)
        out = {"id": cid, "hour": hour, "status": self.status_at(cid, hour), "location": self.location_at(cid, hour),
               "merit": self.merit_at(cid, hour)}
        if snap:
            a = snap["attributes"]
            out.update(level=snap["level"], attributes=a,
                       max_hp=self.derived(a, "max_hp"), max_ink=self.derived(a, "max_ink"),
                       ink_regen=self.derived(a, "ink_regen"), liability_decay=self.derived(a, "liability_decay"))
            c = self.char(cid)
            out["skills"] = [s["skill"] for s in c.get("skills_unlocked", []) if hsec(s["hour"]) <= hsec(hour)]
        return out


def load_canon() -> Canon:
    chapters_path = os.path.join(DATA_DIR, "chapters.json")
    chapters = _load("chapters.json") if os.path.exists(chapters_path) else {"webnovel": [], "novel": []}
    return Canon(
        rules=_load("system_rules.json"),
        terms=_load("terms_of_ascension.json"),
        characters=_load("characters.json")["characters"],
        ledger={k: v for k, v in _load("ledger.json").items() if not k.startswith("_")},
        world=_load("world.json"),
        timeline=_load("timeline.json"),
        chapters=chapters,
    )
