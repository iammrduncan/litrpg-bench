"""Canon loading and the replayable world-state model for The Kintsugi Ledger."""
from __future__ import annotations

import copy
import json
from dataclasses import dataclass, field
from pathlib import Path

ENGINE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ENGINE_DIR / "data"
WORKSPACE = ENGINE_DIR.parent


def load_json(name: str, data_dir: Path = DATA_DIR) -> dict:
    with open(data_dir / name, encoding="utf-8") as fh:
        return json.load(fh)


@dataclass
class Canon:
    system: dict
    skills: dict
    characters: dict
    world: dict
    items: dict
    timeline: dict
    meta: dict

    @classmethod
    def load(cls, data_dir: Path = DATA_DIR) -> "Canon":
        return cls(
            system=load_json("system.json", data_dir),
            skills={s["id"]: s for s in load_json("skills.json", data_dir)["skills"]},
            characters={c["id"]: c for c in load_json("characters.json", data_dir)["characters"]},
            world=load_json("world.json", data_dir),
            items=load_json("items.json", data_dir),
            timeline=load_json("timeline.json", data_dir),
            meta=load_json("seeds_and_chapters.json", data_dir),
        )

    # convenience ---------------------------------------------------------
    @property
    def events(self) -> list[dict]:
        return self.timeline["events"]

    @property
    def tiers(self) -> list[dict]:
        return [t for t in self.system["tiers"] if t.get("min_value") is not None]

    def tier_for(self, value: int) -> dict:
        tier = self.tiers[0]
        for t in self.tiers:
            if value >= t["min_value"]:
                tier = t
        return tier

    @property
    def locations(self) -> dict:
        return {loc["id"]: loc for loc in self.world["locations"]}

    @property
    def enemies(self) -> dict:
        return {e["id"]: e for e in self.world["enemies"]}

    @property
    def item_defs(self) -> dict:
        return {i["id"]: i for i in self.items["items"]}


@dataclass
class TsuguState:
    """Protagonist state after an event — the snapshot the engine replays."""
    day: int = 0
    gilt: int = 0
    value: int = 0
    tier: str = "unrated"
    vigor: int = 80
    strain_cap: int = 100
    power: int = 8
    guard: int = 2
    skills: list = field(default_factory=list)
    debts: dict = field(default_factory=dict)
    rent_paid_weeks: int = 1  # week 1 is free (Hesper)
    location: str = ""
    items: dict = field(default_factory=dict)
    lost_skills: dict = field(default_factory=dict)  # owner skill -> lost?

    def snapshot(self) -> dict:
        return copy.deepcopy(self.__dict__)
