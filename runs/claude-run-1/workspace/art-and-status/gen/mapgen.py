"""Tower cross-section map of Floors 1–3, generated from world.json + timeline.json + characters.json."""
from .common import (GOLD, GOLD_DEEP, VELLUM, VELLUM_DIM, CYAN, CRIMSON, LILAC, BRONZE, NIGHT, NIGHT2, NIGHT3, SAGE,
                     SERIF, SANS, MONO, svg_open, svg_close, text, text_block, esc, stars, bell, frame_corners, write,
                     hour_to_min)

W, H = 1440, 1340
BANDS = {3: (170, 470, "FLOOR THREE", "The Bell Court"), 2: (520, 830, "FLOOR TWO", "Night Market & Drowned Arcade"),
         1: (880, 1220, "FLOOR ONE", "The Reading Room")}


LABEL_DY = {"drowned_arcade": -74, "bell_court": -34}


def P(xy):
    x, y = xy
    return 150 + (x - 120) * 1.62, 60 + y * 1.3


def wall_x(y):
    """Tower walls taper toward the top."""
    t = (y - 120) / (1240 - 120)
    return 110 + (1 - t) * 70, 1010 - (1 - t) * 70


def build(canon):
    locs = canon.world["locations"]
    L = {l["id"]: l for l in locs}
    events = canon.timeline["events"]
    first_hour = {}
    for e in events:
        first_hour.setdefault(e["loc"], e["hour"])
    pop = canon.world["population"]
    deaths_by_floor = {}
    for e in pop["events"]:
        deaths_by_floor[e["floor"]] = deaths_by_floor.get(e["floor"], 0) + e["deaths"]

    s = [svg_open(W, H, "Map — the Tower, Floors One through Three",
                  f'<linearGradient id="mpShaft" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1A1610"/><stop offset="1" stop-color="#0B0C12"/></linearGradient>')]
    s.append(f'<rect width="{W}" height="{H}" fill="{NIGHT}"/>' + stars(W, 160, 120, 5, opacity=0.4))
    s.append(text(60, 70, "THE TOWER · FLOORS ONE THROUGH THREE", 24, GOLD, SANS, "700", extra='letter-spacing="7"'))
    s.append(text(60, 100, "Cross-section as climbed by the passengers of Train 2290, hours 00:00–73:10. Generated from story-engine/data/world.json.", 14, VELLUM_DIM, SANS))
    # tower body
    lt, rt = wall_x(130)
    lb, rb = wall_x(1240)
    s.append(f'<path d="M{lb},{1240} L{lt},{130} L{rt},{130} L{rb},{1240} Z" fill="url(#mpShaft)" stroke="{GOLD}" stroke-opacity="0.45" stroke-width="2"/>')
    # 72 bells hanging in the crown (floor 3 ceiling)
    for i in range(18):
        x = lt + 30 + i * (rt - lt - 60) / 17
        s.append(bell(x, 140 + (i % 3) * 6, 22, fill="#2A1C10", sw=1, opacity=0.7, rope=10))
    # floor bands
    for fl, (y0, y1, name, sub) in BANDS.items():
        a0, b0 = wall_x(y0)
        a1, b1 = wall_x(y1)
        s.append(f'<path d="M{a1 + 6},{y1} L{a0 + 6},{y0} L{b0 - 6},{y0} L{b1 - 6},{y1} Z" fill="{GOLD}" fill-opacity="0.03" stroke="{GOLD}" stroke-opacity="0.12"/>')
        s.append(f'<rect x="{a1 - 4}" y="{y1}" width="{b1 - a1 + 8}" height="12" fill="#1F1A12" stroke="{GOLD}" stroke-opacity="0.35"/>')
        s.append(f'<g transform="translate({a0 - 40},{(y0 + y1) / 2}) rotate(-90)">' + text(0, 0, f"{name} · {sub.upper()}", 13, GOLD, SANS, "700", "middle", 'letter-spacing="4"') + "</g>")
        if fl in deaths_by_floor:
            s.append(text(b1 - 18, y1 - 14, f"† {deaths_by_floor[fl]} lost on this floor", 12, CRIMSON, SANS, "600", "end"))
    s.append(text((lt + rt) / 2, 1290, f"Summoned {pop['summoned']} · Reached Settlement {pop['at_settlement']} · Repossessed {pop['repossessed_at_settlement']}",
                  15, VELLUM, MONO, "700", "middle"))
    # connections
    seen = set()
    for l in locs:
        for c in l["connects"]:
            key = tuple(sorted((l["id"], c)))
            if key in seen or c not in L:
                continue
            seen.add(key)
            x1, y1 = P(l["map_xy"])
            x2, y2 = P(L[c]["map_xy"])
            stair = l["floor"] != L[c]["floor"]
            mx, my = (x1 + x2) / 2 + (40 if stair else 0), (y1 + y2) / 2 - (0 if stair else 30)
            s.append(f'<path d="M{x1:.0f},{y1:.0f} Q{mx:.0f},{my:.0f} {x2:.0f},{y2:.0f}" fill="none" stroke="{GOLD if stair else VELLUM}" '
                     f'stroke-opacity="{0.75 if stair else 0.3}" stroke-width="{3 if stair else 2}" stroke-dasharray="{"10 6" if stair else "3 6"}"/>')
            if stair:
                s.append(text(mx + 8, my, "STAIR", 10, GOLD, SANS, "700", extra='letter-spacing="3" opacity="0.8"'))
    # party route (Ha-yun location log) with numbered steps
    route = canon.chars["seo_hayun"]["locations"]
    pts = [P(L[r["loc"]]["map_xy"]) for r in route]
    d = "M" + " L".join(f"{x:.0f},{y:.0f}" for x, y in pts)
    s.append(f'<path d="{d}" fill="none" stroke="{CYAN}" stroke-width="2.2" stroke-opacity="0.55" filter="url(#glowSoft)"/>')
    # nodes
    for l in locs:
        x, y = P(l["map_xy"])
        boss = l.get("boss")
        col = BRONZE if boss else (SAGE if l.get("safe") else GOLD)
        s.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="34" fill="{col}" opacity="0.18" filter="url(#bloom)"/>')
        s.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="15" fill="{NIGHT}" stroke="{col}" stroke-width="3"/>')
        if boss:
            s.append(bell(x, y - 9, 18, fill=BRONZE, sw=1))
        elif l.get("safe"):
            s.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="6" fill="{SAGE}"/><circle cx="{x:.0f}" cy="{y:.0f}" r="22" fill="none" stroke="{SAGE}" stroke-dasharray="2 4"/>')
        else:
            s.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="5" fill="{GOLD}"/>')
        right = x < 620
        y = y + LABEL_DY.get(l["id"], 0)
        tx = x + 28 if right else x - 28
        anc = "start" if right else "end"
        s.append(text(tx, y - 4, l["name"], 19, VELLUM, SERIF, "700", anc, 'filter="url(#glowSoft)"'))
        meta = f"first event {first_hour.get(l['id'], '—')}"
        if boss:
            meta += f" · {canon.rules['enemies'][boss]['name']}"
        if l.get("safe"):
            meta += " · SAFE (Clause 22)"
        s.append(text(tx, y + 16, meta, 11.5, col, MONO, "700", anc))
        lines = text_block(tx, y + 36, l["desc"], 44, 11.5, fill=VELLUM_DIM, anchor=anc)[0]
        s.append(lines)
    # route step numbers
    for k, (r, (x, y)) in enumerate(zip(route, pts)):
        s.append(f'<g transform="translate({x - 22:.0f},{y - 22:.0f})"><circle r="10" fill="{CYAN}"/>' + text(0, 4, k + 1, 11, NIGHT, SANS, "800", "middle") + "</g>")
    # encounter markers from timeline
    enc = [("E004", "Mite swarm"), ("E010", "Index Warden cleared"), ("E023", "First Stay"), ("E025", "Ledger Eel"),
           ("E030", "Charter read"), ("E044", "Rescission filed")]
    # legend / chronology column
    lx = 1080
    s.append(f'<rect x="{lx - 20}" y="150" width="{W - lx - 20}" height="1090" rx="12" fill="{NIGHT2}" stroke="{GOLD}" stroke-opacity="0.3"/>')
    s.append(text(lx, 190, "LEGEND", 14, GOLD, SANS, "700", extra='letter-spacing="5"'))
    leg = [(GOLD, "Location"), (SAGE, "Safe floor (Clause 22)"), (BRONZE, "Boss / Tower officer"), (CYAN, "Ha-yun's route (numbered)")]
    y = 224
    for col, lab in leg:
        s.append(f'<circle cx="{lx + 10}" cy="{y - 5}" r="8" fill="{NIGHT}" stroke="{col}" stroke-width="3"/>')
        s.append(text(lx + 30, y, lab, 14, VELLUM, SANS))
        y += 30
    s.append(f'<path d="M{lx},{y} h40" stroke="{GOLD}" stroke-width="3" stroke-dasharray="10 6"/>' + text(lx + 52, y + 5, "Stair between floors", 14, VELLUM, SANS))
    y += 50
    s.append(text(lx, y, "ROUTE & ENCOUNTERS", 14, GOLD, SANS, "700", extra='letter-spacing="4"'))
    y += 30
    for k, r in enumerate(route):
        s.append(f'<circle cx="{lx + 10}" cy="{y - 5}" r="10" fill="{CYAN}"/>' + text(lx + 10, y - 1, k + 1, 11, NIGHT, SANS, "800", "middle"))
        s.append(text(lx + 30, y, f"{r['hour']}  {L[r['loc']]['name']}", 13, VELLUM, MONO))
        y += 26
    y += 20
    for eid, lab in enc:
        e = canon.events[eid]
        s.append(text(lx, y, e["hour"], 13, CRIMSON if eid == "E044" else GOLD, MONO, "700"))
        s.append(text(lx + 92, y, lab, 13, VELLUM, SANS, "600"))
        y += 22
        blk, y = text_block(lx + 92, y, e["desc"], 30, 11.5, fill=VELLUM_DIM)
        s.append(blk)
        y += 10
    s.append(frame_corners(30, 30, W - 60, H - 60, GOLD, L=30))
    s.append(svg_close())
    return [write("map/tower_floors_1-3.svg", "".join(s))]
