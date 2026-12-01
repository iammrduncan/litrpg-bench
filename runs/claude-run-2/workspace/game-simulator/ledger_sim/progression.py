"""Book 1 progression: the gilt ledger and the Value/tier curve, replayed from timeline.json."""
from __future__ import annotations

import csv
from pathlib import Path


def verify_ledger(canon):
    """Replay the timeline and compare with canon_final. Returns (rows, state, problems)."""
    rows, state, problems = canon.walk_ledger()
    final = canon.canon_final["tsugu"]
    if state["gilt"] != final["gilt"]:
        problems.append(f"final gilt {state['gilt']} != canon_final {final['gilt']}")
    if state["value"] != final["value"]:
        problems.append(f"final value {state['value']} != canon_final {final['value']}")
    if state["tier"] != final["tier"]:
        problems.append(f"final tier {state['tier']} != canon_final {final['tier']}")
    if state["debts"] != final.get("debts", {}):
        problems.append(f"open debts {state['debts']} != canon_final {final.get('debts', {})}")
    # every combat Gold Seam / Yobitsugi spend must equal the skill's canonical cost
    seam = int(canon.skills["gold_seam"]["gilt"])
    yobi = int(canon.skills["yobitsugi"]["gilt"])
    for ev in canon.events:
        g = ev.get("gilt")
        if g is None or g >= 0:
            continue
        if ev["type"] == "combat" and -g % seam != 0:
            problems.append(f"{ev['id']}: combat spend {g} is not a multiple of the Gold Seam cost {seam}")
        if ev["type"] == "skill_unlock" and "yobitsugi" in ev.get("unlocks", []) and -g != yobi:
            problems.append(f"{ev['id']}: Yobitsugi spend {g} != {yobi}")
    # rent: one week (14 grains) must be paid for every 7 days elapsed, give or take a day's grace
    rent = canon.rent_per_week
    paid_days = [ev["day"] for ev in canon.events if ev["type"] == "rent"]
    last_day = max(ev["day"] for ev in canon.events)
    weeks_due = last_day // 7
    if len(paid_days) < weeks_due:
        problems.append(f"rent: {len(paid_days)} payments for {weeks_due} elapsed weeks")
    for ev in canon.events:
        if ev["type"] == "rent" and ev.get("gilt") != -rent:
            problems.append(f"{ev['id']}: rent payment {ev.get('gilt')} != {-rent}")
    return rows, state, problems


def tier_milestones(rows):
    out = []
    prev = None
    for r in rows:
        if r.tier != prev:
            out.append((r.tier, r.day, r.event, r.value))
            prev = r.tier
    return out


def spending_breakdown(canon):
    """Where Book 1's gilt went, by kind of event."""
    buckets = {}
    for ev in canon.events:
        g = ev.get("gilt")
        if not g:
            continue
        kind = ev["type"]
        if kind == "combat":
            kind = "combat seams"
        elif kind == "skill_unlock":
            kind = "yobitsugi"
        buckets.setdefault(kind, 0)
        buckets[kind] += g
    return buckets


def ascii_gilt_chart(rows, width=46):
    gilt_rows = [r for r in rows if r.gilt_delta]
    top = max(r.gilt for r in gilt_rows) or 1
    lines = []
    for r in gilt_rows:
        n = max(0, round(r.gilt / top * width))
        bar = "█" * n if r.gilt else "·"
        lines.append(f"{r.event} d{r.day:<2} {r.gilt_delta:+5d} → {r.gilt:>4}  {bar}")
    return "\n".join(lines)


def ascii_value_chart(canon, rows, width=46):
    tiers = [t for t in canon.tiers if t["min_value"] <= max(r.value for r in rows) * 1.2 + 1]
    top = max(max(r.value for r in rows), max(t["min_value"] for t in tiers)) or 1
    by_day = {}
    for r in rows:
        by_day[r.day] = r
    lines = []
    marks = {t["min_value"]: t["name"] for t in tiers if t["min_value"] > 0}
    for day in range(0, max(by_day) + 1):
        if day not in by_day:
            continue
        r = by_day[day]
        n = round(r.value / top * width)
        bar = list("░" * n + " " * (width - n))
        for v, _name in marks.items():
            pos = min(width - 1, round(v / top * width))
            bar[pos] = "┃"
        lines.append(f"day {day:>2}  {r.value:>4} Marks  {''.join(bar)}  {r.tier}")
    legend = "  ".join(f"┃ {name} ≥ {v}" for v, name in sorted(marks.items()))
    return "\n".join(lines) + f"\n{'':18}{legend}"


def write_ledger_csv(rows, path: Path):
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["event", "day", "webnovel_ch", "novel_ch", "location", "type", "gilt_delta", "gilt",
                    "value_delta", "value", "tier", "note"])
        for r in rows:
            w.writerow([r.event, r.day, r.wn or "", r.novel or "", r.location, r.kind, r.gilt_delta, r.gilt,
                        r.value_delta, r.value, r.tier, r.note])
