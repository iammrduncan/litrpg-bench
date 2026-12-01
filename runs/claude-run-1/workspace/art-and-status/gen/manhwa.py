"""Vertical-scroll manhwa sequence — Book 1 climax (timeline E040–E046).

Conti grammar (research §2.4): the gutter is a metronome (short = rapid, long black = held breath),
one idea per screen, lighting carries the cut, SFX are typography that break the frame, System windows
spill past panel borders. 800px column.

Numbers on panels are canon: the Stay of Proceedings cooldown at the first filing attempt and the Liability
shown are computed by replaying the `bell_court_climax` combat sequence from timeline.json against
system_rules.json.
"""
import math
import random

from .common import (GOLD, GOLD_DEEP, VELLUM, VELLUM_DIM, CYAN, CRIMSON, LILAC, BRONZE, NIGHT, NIGHT2, SAGE,
                     SERIF, SANS, MONO, STD_DEFS, text, text_block, esc, stars, bell, seal, moth_glyph, write, fmt_num)
from . import figures as F

CW = 800


# ------------------------------------------------------------------ canon replay
def replay_climax(canon):
    seq = next(s for s in canon.timeline["combat_sequences"] if s["id"] == "bell_court_climax")
    a = canon.snapshot("seo_hayun", hour=seq["level_snapshot_hour"])["attributes"]
    R = canon.rules
    ink_max = canon.derived(a, "max_ink")
    regen = canon.derived(a, "ink_regen")
    decay = canon.derived(a, "liability_decay")
    ink, liab, t = ink_max, 0.0, 0.0
    states = []
    ready = {}
    for act in seq["actions"]:
        dt = act["t"] - t
        ink = min(ink_max, ink + regen * dt)
        liab = max(0.0, liab - decay * dt)
        t = act["t"]
        sd = R["skills"].get(act["skill"], {})
        before = liab
        cd_left = {k: max(0.0, v - t) for k, v in ready.items()}
        ink -= sd.get("ink", 0)
        liab += sd.get("liability", 0)
        if sd.get("cooldown"):
            ready[act["skill"]] = t + sd["cooldown"]
        states.append({"t": t, "skill": act["skill"], "liab_before": before, "liab": liab, "ink": ink, "cd_left": cd_left})
    return states, R["liability"]["cap"]


def clock_at(canon, t):
    h, m, s = (int(x) for x in canon.rules["enemies"]["bailiff"]["fight_clock"]["start_hour"].split(":"))
    tot = h * 3600 + m * 60 + s + int(t)
    return f"{tot // 3600:02d}:{(tot % 3600) // 60:02d}:{tot % 60:02d}"


# ------------------------------------------------------------------ panel helpers
def balloon(x, y, w, lines, tail=None, size=20, fill=VELLUM, ink="#111", shape="round"):
    h = 26 + len(lines) * size * 1.3
    rx = h / 2 if shape == "round" else 6
    o = []
    if tail:
        tx, ty = tail
        o.append(f'<path d="M{x + w * 0.35},{y + h - 4} L{tx},{ty} L{x + w * 0.55},{y + h - 4} Z" fill="{fill}" stroke="#000" stroke-width="2"/>')
    o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="#000" stroke-width="2"/>')
    if tail:
        o.append(f'<path d="M{x + w * 0.35 + 2},{y + h - 3} L{x + w * 0.55 - 2},{y + h - 3}" stroke="{fill}" stroke-width="5"/>')
    for i, ln in enumerate(lines):
        o.append(text(x + w / 2, y + 22 + size * 0.85 + i * size * 1.3, ln, size, ink, SANS, "700", "middle"))
    return "".join(o)


def caption(x, y, s, size=17, col=GOLD, w=None):
    w = w or (len(s) * size * 0.58 + 36)
    return (f'<rect x="{x}" y="{y}" width="{w:.0f}" height="{size + 22}" fill="{NIGHT}" fill-opacity="0.86" stroke="{col}" stroke-width="1.5"/>'
            + text(x + 18, y + size + 6, s, size, col, MONO, "700", extra='letter-spacing="2"'))


def sys_window(x, y, w, h, kicker, title, rows, col=GOLD):
    o = [f'<rect x="{x - 8}" y="{y - 8}" width="{w + 16}" height="{h + 16}" rx="16" fill="{col}" opacity="0.22" filter="url(#bloom)"/>',
         f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="url(#glass)" stroke="{col}" stroke-width="2"/>',
         f'<rect x="{x + 8}" y="{y + 8}" width="{w - 16}" height="{h - 16}" rx="8" fill="url(#ruled)" stroke="{col}" stroke-opacity="0.2"/>',
         text(x + 28, y + 38, kicker, 12, col, SANS, "700", extra='letter-spacing="4"'),
         text(x + 28, y + 76, title, 27, VELLUM, SERIF, "700", extra='filter="url(#glowSoft)"')]
    yy = y + 112
    for r in rows:
        o.append(text(x + 28, yy, r, 16, VELLUM, MONO, "500"))
        yy += 26
    return "".join(o)


def sfx(x, y, s, size, col, rot=0, stroke=NIGHT, sw=8, family=SANS, extra=""):
    return (f'<g transform="translate({x},{y}) rotate({rot})" filter="url(#glowSoft)">'
            f'<text font-family="{family}" font-size="{size}" font-weight="900" fill="{col}" stroke="{stroke}" stroke-width="{sw}" '
            f'paint-order="stroke" text-anchor="middle" {extra}>{esc(s)}</text></g>')


class Panel:
    def __init__(self, pid, h, bleed=0, bg=NIGHT, frame=GOLD, frame_op=0.55):
        self.pid, self.h, self.bleed, self.bg, self.frame, self.frame_op = pid, h, bleed, bg, frame, frame_op
        self.parts = []
        self.defs = ""

    def add(self, s):
        self.parts.append(s)

    def svg(self, standalone=False):
        b = self.bleed
        H = self.h + 2 * b
        pid = self.pid
        clip = f'<clipPath id="{pid}_clip"><rect x="0" y="{b}" width="{CW}" height="{self.h}"/></clipPath>'
        head = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {CW} {H}" width="{CW}" height="{H}" '
                f'style="display:block;overflow:visible" role="img" aria-label="Manhwa panel {pid}">')
        defs = f"<defs>{STD_DEFS if standalone else ''}{clip}{self.defs}</defs>"
        inner, over = [], []
        for p in self.parts:
            (over if p.startswith("<!--over-->") else inner).append(p)
        body = (f'<g clip-path="url(#{pid}_clip)"><g transform="translate(0,{b})">'
                f'<rect width="{CW}" height="{self.h}" fill="{self.bg}"/>' + "".join(inner) + "</g></g>"
                + f'<rect x="1.5" y="{b + 1.5}" width="{CW - 3}" height="{self.h - 3}" fill="none" stroke="{self.frame}" stroke-opacity="{self.frame_op}" stroke-width="3"/>'
                + f'<g transform="translate(0,{b})">' + "".join(over) + "</g>")
        return head + defs + body + "</svg>"


def OVER(s):
    """Mark content that breaks the panel frame (drawn unclipped, over the border)."""
    return "<!--over-->" + s


# ------------------------------------------------------------------ the sequence
def build_panels(canon):
    states, cap = replay_climax(canon)
    R = canon.rules
    B = R["enemies"]["bailiff"]
    fm = B["phases"][2]["mods"]
    ev = canon.events
    led = canon.ledger
    filing = next(s for s in states if s["skill"] == "cooling_off_period")
    stay = [s for s in states if s["skill"] == "mutual_clause" and s["t"] == filing["t"]][0]
    attempt = next(s for s in states if s["skill"] == "attempt_filing_uncovered")
    seq = next(s for s in canon.timeline["combat_sequences"] if s["id"] == "bell_court_climax")
    channel_end = next(a for a in seq["actions"] if a["skill"] == "cooling_off_period")["channel_until"]
    rng = random.Random(2290)
    P = []
    gut = []

    # P01 — establishing: Foreclosure. Bells quicken.
    p = Panel("p01", 640)
    p.defs = f'<radialGradient id="p01g" cx="50%" cy="78%" r="70%"><stop offset="0" stop-color="{GOLD}" stop-opacity="0.45"/><stop offset="1" stop-color="{NIGHT}" stop-opacity="0"/></radialGradient>'
    p.add(stars(CW, 640, 80, 1, opacity=0.25))
    for row, (n, sz, y0, op) in enumerate(((7, 92, 40, 1.0), (11, 60, 20, 0.6), (17, 36, 6, 0.35))):
        for i in range(n):
            x = (i + 0.5) / n * CW
            sw_ang = rng.uniform(-14, 14)
            p.add(f'<g transform="rotate({sw_ang:.1f} {x:.0f} {y0 - 30})">' + bell(x, y0 + 30 + rng.uniform(0, 30), sz, fill="#2A1C10", opacity=op, rope=60) + "</g>")
            if row == 0:
                p.add(f'<path d="M{x - 40},{y0 + 140} q40,16 80,0" stroke="{GOLD}" stroke-opacity="0.5" fill="none" stroke-width="2"/>')
    p.add(f'<rect width="{CW}" height="640" fill="url(#p01g)"/>')
    p.add(F.place(F.bailiff("rim", gavel_up=True, chains=False), 400, 640, 0.62))
    for k, (x, y, sz) in enumerate(((140, 300, 46), (640, 270, 54), (300, 220, 38), (520, 360, 60))):
        p.add(sfx(x, y, "댕", sz, GOLD, rot=rng.uniform(-12, 12), sw=5))
    p.add(caption(24, 24, f"{ev['E040']['hour']} — PHASE 3: FORECLOSURE", 17, CRIMSON))
    P.append(p); gut.append(56)

    # P02 — the rose-window clock; System window spills past the frame.
    p = Panel("p02", 440, bleed=70)
    p.add(f'<circle cx="250" cy="220" r="260" fill="{CRIMSON}" opacity="0.18" filter="url(#bloom)"/>')
    for i in range(72):
        a = i / 72 * math.tau - math.pi / 2
        r1 = 150 if i % 6 == 0 else 170
        col = CRIMSON if i >= 71 else GOLD
        p.add(f'<line x1="{250 + r1 * math.cos(a):.1f}" y1="{220 + r1 * math.sin(a):.1f}" x2="{250 + 190 * math.cos(a):.1f}" y2="{220 + 190 * math.sin(a):.1f}" stroke="{col}" stroke-width="{4 if i % 6 == 0 else 1.6}"/>')
    p.add(f'<circle cx="250" cy="220" r="60" fill="{CRIMSON}" opacity="0.7" filter="url(#glow)"/>')
    a71 = 71 / 72 * math.tau - math.pi / 2
    p.add(f'<line x1="250" y1="220" x2="{250 + 170 * math.cos(a71):.0f}" y2="{220 + 170 * math.sin(a71):.0f}" stroke="{VELLUM}" stroke-width="6" stroke-linecap="round"/>')
    p.add(OVER(sys_window(430, -40, 350, 300, "BAILIFF · PHASE 3", "FORECLOSURE",
                          [f"gavel power   ×{fm['gavel_power_mult']}", f"gavel interval ×{fm['gavel_interval_mult']}",
                           f"Collateral    +{fm['collateral_armor']} armour", f"Registrar in   {fmt_num(fm['registrar_arrives_after'])} s ?"], CRIMSON)))
    P.append(p); gut.append(36)

    # P03 — Ren pinned by Clause 7.
    p = Panel("p03", 780)
    p.defs = f'<radialGradient id="p03g" cx="40%" cy="20%" r="80%"><stop offset="0" stop-color="{CYAN}" stop-opacity="0.35"/><stop offset="1" stop-color="{NIGHT}" stop-opacity="0"/></radialGradient>'
    p.add(f'<rect width="{CW}" height="780" fill="url(#p03g)"/>')
    for i, ln in enumerate(F_wrap(canon.clauses[7]["text"], 30)):
        p.add(text(40, 120 + i * 58, ln, 44, CYAN, SERIF, "700", extra='opacity="0.08"'))
    p.add(f'<g transform="translate(560,-40) rotate(18)">' + f'<rect x="-80" y="0" width="160" height="96" rx="14" fill="#1A120C" stroke="{GOLD}" stroke-width="3"/>' + "</g>")
    for k in range(5):
        p.add(f'<path d="M{480 + k * 30},{90 + k * 8} L{430 + k * 30},{200 + k * 8}" stroke="{GOLD}" stroke-opacity="0.4" stroke-width="3"/>')
    p.add(F.place(F.ren("rim", blade_glow=True), 330, 770, 1.6))
    p.add(f'<path d="M180,770 L150,700 M470,770 L500,700" stroke="{CYAN}" stroke-width="4" opacity="0.6"/>')
    p.add(balloon(468, 440, 300, ["I can't step back.", "So don't make me."], tail=(440, 560), size=22))
    p.add(caption(24, 24, "SCHEDULE B · CLAUSE 7 — NO RETREAT", 16, CYAN))
    P.append(p); gut.append(220)

    # P04 — Wren rises in the gallery.
    p = Panel("p04", 600)
    p.defs = f'<radialGradient id="p04g" cx="62%" cy="40%" r="50%"><stop offset="0" stop-color="{LILAC}" stop-opacity="0.45"/><stop offset="1" stop-color="{NIGHT}" stop-opacity="0"/></radialGradient>'
    for row in range(7):
        for i in range(26):
            x = 20 + i * 30 + (row % 2) * 15
            y = 330 + row * 42
            p.add(f'<circle cx="{x}" cy="{y}" r="11" fill="#141820"/><rect x="{x - 14}" y="{y + 10}" width="28" height="26" rx="10" fill="#141820"/>')
    p.add(f'<rect width="{CW}" height="600" fill="url(#p04g)"/>')
    p.add(F.place(F.wren("rim", seal_burn=False), 500, 600, 1.0))
    p.add(balloon(40, 60, 330, ["Write it.", "I'll witness."], tail=(430, 170), size=24, fill="#EDE6F7"))
    p.add(caption(24, 540, f"{ev['E041']['hour']} — WREN OF THE THIRD LEDGER", 15, LILAC))
    P.append(p); gut.append(30)

    # P05 — wide strip: pen meets vellum at the lectern.
    p = Panel("p05", 300)
    p.add(f'<rect width="{CW}" height="300" fill="{NIGHT2}"/>')
    p.add(f'<path d="M120,300 L230,120 L590,120 L700,300 Z" fill="#1A140C" stroke="{GOLD}" stroke-opacity="0.6" stroke-width="2"/>')
    p.add(f'<path d="M300,180 L520,180 L540,240 L280,240 Z" fill="{VELLUM}" opacity="0.92"/>')
    p.add(f'<path d="M330,200 h120 M330,214 h160" stroke="{GOLD_DEEP}" stroke-width="2" opacity="0.6"/>')
    p.add(f'<path d="M560,60 L470,206 L478,212 L566,66 Z" fill="#111" stroke="{GOLD}" stroke-width="2"/>')
    p.add(f'<circle cx="472" cy="208" r="16" fill="{GOLD}" opacity="0.7" filter="url(#bloom)"/>')
    p.add(caption(24, 24, "THE FILING LECTERN · LAST PAGE OF VELLUM", 14, GOLD))
    P.append(p); gut.append(14)

    # P06 — BELL TOLL. First filing knocked away. SFX break the frame.
    p = Panel("p06", 720, bleed=90)
    p.defs = f'<radialGradient id="p06g" cx="30%" cy="45%" r="70%"><stop offset="0" stop-color="#FFF1C4" stop-opacity="0.9"/><stop offset="0.3" stop-color="{GOLD}" stop-opacity="0.45"/><stop offset="1" stop-color="{NIGHT}" stop-opacity="0"/></radialGradient>'
    p.add(f'<rect width="{CW}" height="720" fill="url(#p06g)"/>')
    for k in range(9):
        p.add(f'<circle cx="240" cy="320" r="{60 + k * 70}" fill="none" stroke="{GOLD}" stroke-opacity="{0.6 - k * 0.06:.2f}" stroke-width="{10 - k}"/>')
    for k in range(40):
        a = rng.uniform(0, math.tau)
        p.add(f'<line x1="{240 + 120 * math.cos(a):.0f}" y1="{320 + 120 * math.sin(a):.0f}" x2="{240 + 900 * math.cos(a):.0f}" y2="{320 + 900 * math.sin(a):.0f}" stroke="{VELLUM}" stroke-opacity="0.18" stroke-width="2"/>')
    p.add(f'<g transform="translate(560,690) rotate(28)">' + F.hayun("rim", pen_glow=False, contract=False) + "</g>")
    p.add(f'<path d="M650,180 l40,-60 l30,30 Z" fill="{VELLUM}" opacity="0.85" transform="rotate(20 680 150)"/>')
    p.add(OVER(sfx(300, 210, "댕—", 230, GOLD, rot=-8, sw=14)))
    p.add(OVER(sfx(520, 790, "DAAANG", 120, VELLUM, rot=-6, sw=12, family=SERIF)))
    p.add(OVER(caption(560, 10, f"{clock_at(canon, attempt['t'])} — BELL TOLL", 15, CRIMSON)))
    P.append(p); gut.append(320)

    # P07 — The Stay is still cooling down (computed): two seconds she does not have.
    p = Panel("p07", 420)
    mc = R["skills"]["mutual_clause"]
    left = attempt["cd_left"].get("mutual_clause", 0.0)
    p.add(f'<rect width="{CW}" height="420" fill="#07070C"/>')
    cx, cy, rr = 400, 175, 118
    frac = left / mc["cooldown"]
    ang = 2 * math.pi * (1 - frac)
    ex, ey = cx + rr * math.sin(ang), cy - rr * math.cos(ang)
    large = 1 if (1 - frac) > 0.5 else 0
    p.add(f'<circle cx="{cx}" cy="{cy}" r="{rr}" fill="#0E0D16" stroke="{LILAC}" stroke-opacity="0.25" stroke-width="16"/>')
    p.add(f'<path d="M{cx},{cy - rr} A{rr},{rr} 0 {large} 1 {ex:.1f},{ey:.1f}" fill="none" stroke="{LILAC}" stroke-width="16" stroke-linecap="round" filter="url(#glowSoft)"/>')
    p.add(text(cx, cy - 8, f"{left:.0f}s", 72, VELLUM, MONO, "700", "middle"))
    p.add(text(cx, cy + 36, "STAY OF PROCEEDINGS", 15, LILAC, SANS, "800", "middle", 'letter-spacing="4"'))
    p.add(text(cx, cy + 58, f"cooldown {mc['cooldown']:.0f}s · {mc['ink']} Ink · +{mc['liability']} Liability", 13, VELLUM_DIM, MONO, "400", "middle"))
    gx, gw = 80, 640
    p.add(f'<rect x="{gx}" y="340" width="{gw}" height="18" rx="9" fill="#000" stroke="{CRIMSON}"/>')
    p.add(f'<rect x="{gx}" y="340" width="{gw * attempt["liab_before"] / cap:.0f}" height="18" rx="9" fill="url(#crimBar)" filter="url(#glow)"/>')
    p.add(text(gx, 330, "LIABILITY", 13, CRIMSON, SANS, "800", extra='letter-spacing="5"'))
    p.add(text(gx + gw, 330, f"{attempt['liab_before']:.0f} / {cap}", 16, VELLUM, MONO, "700", "end"))
    p.add(text(gx, 392, "Wren is here. The cover is not.", 16, VELLUM, SERIF, "400", "start", 'font-style="italic"'))
    p.add(text(gx + gw, 392, f"{clock_at(canon, attempt['t'])} — she writes anyway", 14, CRIMSON, MONO, "700", "end"))
    P.append(p); gut.append(40)

    # P08 — STAY OF PROCEEDINGS. Gavel frozen mid-air; mutual bind on her own pen-hand.
    p = Panel("p08", 760, bleed=40)
    p.defs = f'<radialGradient id="p08g" cx="50%" cy="30%" r="70%"><stop offset="0" stop-color="{LILAC}" stop-opacity="0.4"/><stop offset="1" stop-color="{NIGHT}" stop-opacity="0"/></radialGradient>'
    p.add(f'<rect width="{CW}" height="760" fill="url(#p08g)"/>')
    p.add(F.place(F.bailiff("rim", gavel_up=True, chains=False), 330, 900, 0.95))
    for k in range(3):
        p.add(f'<ellipse cx="570" cy="300" rx="{110 + k * 26}" ry="{40 + k * 10}" fill="none" stroke="{LILAC}" stroke-width="3" stroke-opacity="{0.8 - k * 0.2}" transform="rotate(-36 570 300)" filter="url(#glowSoft)"/>')
    p.add(F.place(F.ren("rim", blade_glow=False), 610, 770, 0.9, flip=True))
    p.add(f'<g transform="translate(120,640)"><circle r="44" fill="none" stroke="{LILAC}" stroke-width="3" filter="url(#glowSoft)"/><circle r="10" fill="{GOLD}"/>'
          + text(0, 74, "her pen-hand, bound too", 14, LILAC, SERIF, "400", "middle", 'font-style="italic"') + "</g>")
    p.add(text(470, 120, "· · ·", 48, VELLUM, SERIF, "700", "middle", 'opacity="0.7"'))
    mc = R["skills"]["mutual_clause"]
    p.add(OVER(sys_window(40, -30, 460, 170, f"MUTUAL CLAUSE · {clock_at(canon, stay['t'])}", "Stay of Proceedings",
                          [f"Neither party may strike for {fmt_num(mc['effect']['duration'])} s.", "Third parties are not bound."], LILAC)))
    P.append(p); gut.append(60)

    # P09 — the pen writes: "the Climbers, jointly and severally" + sepia flashback inset.
    p = Panel("p09", 940)
    p.defs = (f'<linearGradient id="p09v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6EDD6"/><stop offset="1" stop-color="#E6D6B2"/></linearGradient>'
              f'<filter id="p09sep"><feColorMatrix type="matrix" values="0.39 0.77 0.19 0 0  0.35 0.69 0.17 0 0  0.27 0.53 0.13 0 0  0 0 0 1 0"/></filter>')
    p.add(f'<rect width="{CW}" height="940" fill="url(#p09v)"/>')
    p.add(f'<rect width="{CW}" height="940" fill="url(#ruled)"/>')
    lines = [("NOTICE OF RESCISSION", 34, "#2A2116", "700"),
             (f"under Clause {canon.clauses[31]['n']} (Cooling-Off), of Clause {canon.clauses[27]['n']}", 24, "#2A2116", "400"),
             ("(Ascension Fee), in part,", 24, "#2A2116", "400"),
             ("filed in the Bell Court", 24, "#2A2116", "400"),
             ("for the Climbers,", 40, GOLD_DEEP, "700"),
             ("jointly and severally.", 40, GOLD_DEEP, "700")]
    y = 130
    for ln, sz, col, wt in lines:
        p.add(text(80, y, ln, sz, col, SERIF, wt, extra='font-style="italic"' if sz >= 40 else ""))
        y += sz * 1.7
    p.add(f'<path d="M80,{y - 52} q260,10 520,-6" stroke="{GOLD}" stroke-width="5" fill="none" filter="url(#glow)"/>')
    p.add(f'<path d="M640,{y - 90} L740,{y - 250} L752,{y - 242} L652,{y - 84} Z" fill="#111" stroke="{GOLD}" stroke-width="2"/>')
    p.add(f'<circle cx="644" cy="{y - 86}" r="26" fill="{GOLD}" opacity="0.7" filter="url(#bloom)"/>')
    # sepia flashback inset: 2017 joint-and-several guarantee
    p.add(f'<g transform="translate(380,630) rotate(3)" filter="url(#p09sep)">'
          f'<rect width="360" height="250" fill="#D8C6A0" stroke="#3A2A1A" stroke-width="3"/>'
          + text(24, 44, "연대보증 계약서", 26, "#3A2A1A", SERIF, "700")
          + text(24, 74, "Joint and Several Guarantee — 2017", 15, "#3A2A1A", SERIF, "400", extra='font-style="italic"')
          + "".join(f'<path d="M24,{100 + i * 18} h{300 - (i % 3) * 40}" stroke="#3A2A1A" stroke-opacity="0.5"/>' for i in range(5))
          + text(24, 222, "Guarantor:  서재만", 20, "#3A2A1A", SERIF, "700")
          + f'<circle cx="300" cy="206" r="26" fill="none" stroke="#7A1F1F" stroke-width="3"/>' + "</g>")
    p.add(text(370, 912, "The same four words. Her father signed them once.", 17, "#3A2A1A", SERIF, "400", extra='font-style="italic"'))
    p.add(caption(24, 24, f"{clock_at(canon, stay['t'])} → {clock_at(canon, channel_end)} · SIX SECONDS", 15, GOLD_DEEP))
    P.append(p); gut.append(18)

    # P10 — the seal. THUNK. Wren's palm burns (Breach).
    p = Panel("p10", 640, bleed=80)
    p.defs = f'<radialGradient id="p10g" cx="50%" cy="58%" r="60%"><stop offset="0" stop-color="{CRIMSON}" stop-opacity="0.65"/><stop offset="1" stop-color="{NIGHT}" stop-opacity="0"/></radialGradient>'
    p.add(f'<rect width="{CW}" height="640" fill="url(#p10g)"/>')
    p.add(f'<path d="M0,520 L800,470 L800,640 L0,640 Z" fill="{VELLUM}" opacity="0.85"/>')
    p.add(f'<path d="M330,120 C320,250 330,380 360,470 L470,470 C500,380 500,250 480,120 Z" fill="#D9D2E0" stroke="#000" stroke-width="3"/>')
    for k in range(4):
        p.add(f'<path d="M{350 + k * 30},120 v-120" stroke="#3A3550" stroke-width="22"/>')
    p.add(f'<circle cx="415" cy="430" r="58" fill="none" stroke="{CRIMSON}" stroke-width="8" filter="url(#glow)"/>')
    p.add(f'<circle cx="415" cy="430" r="120" fill="{CRIMSON}" opacity="0.45" filter="url(#bloom)"/>')
    for k in range(18):
        a = k / 18 * math.tau
        p.add(f'<line x1="{415 + 140 * math.cos(a):.0f}" y1="{490 + 40 * math.sin(a):.0f}" x2="{415 + 360 * math.cos(a):.0f}" y2="{490 + 110 * math.sin(a):.0f}" stroke="{VELLUM}" stroke-width="4" stroke-opacity="0.5"/>')
    p.add(OVER(sfx(150, 160, "쾅", 210, CRIMSON, rot=-10, sw=14)))
    p.add(OVER(sfx(640, 680, "THUNK", 110, VELLUM, rot=4, sw=12, family=SERIF)))
    p.add(balloon(520, 140, 240, ["Witnessed."], tail=(470, 260), size=26, fill="#EDE6F7"))
    p.add(caption(24, 596, "NOTARIAL SEAL — USED AGAINST TOWER INTEREST: BREACH", 13, CRIMSON))
    P.append(p); gut.append(120)

    # P11 — the System notice breaks the frame.
    p = Panel("p11", 460, bleed=120, frame_op=0.35)
    p.add(f'<rect width="{CW}" height="460" fill="#000"/>')
    p.add(f'<circle cx="400" cy="230" r="300" fill="{GOLD}" opacity="0.25" filter="url(#bloom)"/>')
    p.add(OVER(sys_window(30, -90, 740, 640, f"CLAUSE {canon.clauses[31]['n']} · {canon.clauses[31]['title'].upper()}",
                          "NOTICE OF RESCISSION",
                          [f"filed           {clock_at(canon, channel_end)}",
                           "instrument      Clause 27 — Ascension Fee",
                           "parties         the Climbers, jointly and severally",
                           "witness         Wren of the Third Ledger (Registrar)",
                           "", "The parties are restored to their prior positions.",
                           "Vested attributes survive (Clause 19).",
                           "", "The Bailiff is without authority.   STATUS: INSOLVENT"], GOLD)))
    p.add(OVER(seal(660, 470, 62, "§31", CRIMSON, "FILED")))
    P.append(p); gut.append(50)

    # P12 — restitution across the gallery. Do-hyun.
    p = Panel("p12", 680)
    rest = []
    for cid, label in (("seo_hayun", "SEO HA-YUN"), ("kagami_ren", "KAGAMI REN"), ("oh_geumja", "OH GEUM-JA"), ("baek_dohyun", "BAEK DO-HYUN")):
        e = next(x for x in led[cid]["events"] if x["kind"] == "restitution")
        rest.append((label, -e["delta"], e["balance"]))
    for row in range(5):
        for i in range(18):
            x = 30 + i * 44 + (row % 2) * 22
            y = 330 + row * 66
            p.add(f'<circle cx="{x}" cy="{y}" r="14" fill="#151922"/><rect x="{x - 18}" y="{y + 12}" width="36" height="34" rx="12" fill="#151922"/>')
            if (row * 18 + i) % 3 == 0:
                p.add(text(x, y - 24, "0", 13, GOLD, MONO, "700", "middle", 'opacity="0.75"'))
    for k, (label, was, now) in enumerate(rest):
        x = 30 + k * 190
        p.add(f'<rect x="{x}" y="40" width="176" height="86" rx="10" fill="url(#glass)" stroke="{CRIMSON if label.startswith("BAEK") else GOLD}" stroke-width="1.6"/>')
        p.add(text(x + 88, 66, label, 12, VELLUM_DIM, SANS, "700", "middle", 'letter-spacing="2"'))
        p.add(text(x + 88, 104, f"{was} → {now}", 24, GOLD, MONO, "700", "middle", 'filter="url(#glowSoft)"'))
    p.add(text(400, 160, "Merit returned to the Tower · every assignment unwound", 15, VELLUM_DIM, MONO, "500", "middle"))
    p.add(F.place(F.dohyun("rim"), 640, 680, 0.95))
    p.add(balloon(330, 196, 260, ["Bad debt is", "bad debt."], tail=(600, 330), size=22))
    P.append(p); gut.append(40)

    # P13 — Ren's final cut. INSOLVENT.
    p = Panel("p13", 780, bleed=60)
    p.defs = f'<linearGradient id="p13s" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="{CYAN}" stop-opacity="0"/><stop offset="0.5" stop-color="#E9FDFF"/><stop offset="1" stop-color="{CYAN}" stop-opacity="0"/></linearGradient>'
    p.add(F.place(F.bailiff("rim", gavel_up=False, chains=False, insolvent=True), 420, 860, 0.9))
    p.add(f'<path d="M-40,800 L840,-20" stroke="url(#p13s)" stroke-width="34" filter="url(#glow)"/>')
    p.add(f'<path d="M-40,800 L840,-20" stroke="#FFFFFF" stroke-width="5"/>')
    p.add(F.place(F.ren("rim", blade_glow=True), 160, 790, 1.15))
    p.add(OVER(sfx(560, 140, "촤악", 150, CYAN, rot=-38, sw=12)))
    p.add(OVER(sfx(620, 260, "SHHK", 70, VELLUM, rot=-38, sw=8, family=SERIF)))
    p.add(f'<g transform="translate(560,560) rotate(-12)"><rect x="-150" y="-46" width="300" height="80" fill="none" stroke="{CRIMSON}" stroke-width="6"/>'
          + text(0, 16, "INSOLVENT", 46, CRIMSON, SANS, "900", "middle", 'letter-spacing="6"') + "</g>")
    p.add(caption(24, 24, f"{ev['E045']['hour']} — THE BAILIFF FALLS", 15, CYAN))
    P.append(p)
    # long black scroll with the clock descending — the held breath
    gut.append(("clock", 980))

    # P14 — the seventy-second bell did not ring.
    p = Panel("p14", 620, frame_op=0.25)
    p.defs = f'<radialGradient id="p14g" cx="50%" cy="38%" r="45%"><stop offset="0" stop-color="{GOLD}" stop-opacity="0.35"/><stop offset="1" stop-color="{NIGHT}" stop-opacity="0"/></radialGradient>'
    p.add(f'<rect width="{CW}" height="620" fill="url(#p14g)"/>')
    p.add(f'<path d="M400,0 C396,60 404,90 400,150" stroke="{GOLD}" stroke-opacity="0.6" stroke-width="2" fill="none"/>')
    p.add(bell(400, 150, 210, fill="#24190F", stroke=GOLD, sw=2))
    p.add(text(400, 520, "The seventy-second bell did not ring.", 30, VELLUM, SERIF, "400", "middle", 'font-style="italic"'))
    p.add(text(400, 566, ev["E046"]["hour"], 16, GOLD, MONO, "700", "middle", 'letter-spacing="6" opacity="0.8"'))
    P.append(p); gut.append(160)
    return P, gut, {"liability_after_stay": round(stay["liab"], 2), "liability_before_attempt": round(attempt["liab_before"], 2),
                    "stay_cooldown_at_attempt": round(attempt["cd_left"].get("mutual_clause", 0.0), 1),
                    "filed_at": clock_at(canon, channel_end)}


def F_wrap(s, n):
    from .common import wrap
    return wrap(s, n)


def build(canon):
    panels, gutters, facts = build_panels(canon)
    files = []
    for p in panels:
        files.append(write(f"manhwa/panels/{p.pid}.svg", p.svg(standalone=True)))
    # HTML vertical scroll
    h = []
    h.append(f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Read Before Climbing — The Seventy-Second Bell (vertical sequence)</title>
<style>
:root{{--night:{NIGHT};--gold:{GOLD};--vellum:{VELLUM}}}
html,body{{margin:0;background:#000;color:var(--vellum);font-family:{SANS}}}
.col{{width:min(800px,100vw);margin:0 auto;background:var(--night)}}
.col svg{{width:100%;height:auto}}
.panel{{position:relative;z-index:1}}
.panel.bleed{{z-index:2}}
.gutter{{background:#000;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:180px;color:var(--gold);font-family:{MONO};letter-spacing:.4em;font-size:14px}}
.gutter span{{opacity:.55}}
.gutter span.last{{opacity:1;color:#fff}}
header,footer{{padding:56px 40px;text-align:center}}
header h1{{font-family:{SERIF};font-size:34px;letter-spacing:.12em;color:var(--gold);margin:0 0 8px}}
header p,footer p{{color:#C9BEA6;font-size:14px;line-height:1.6;margin:6px 0}}
.kicker{{font-size:12px;letter-spacing:.5em;color:var(--gold)}}
</style></head><body><div class="col">
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>{STD_DEFS}</defs></svg>
<header><div class="kicker">READ BEFORE CLIMBING · VOL. 1 · EPISODE 47</div>
<h1>THE SEVENTY-SECOND BELL</h1>
<p>Vertical conti of the Book 1 climax (timeline E040–E046). Scroll slowly — the black gutters are part of the timing.</p></header>
""")
    for i, p in enumerate(panels):
        b = p.bleed
        # negative margins let frame-breaking content spill into the neighbouring gutters
        h.append(f'<div class="panel{" bleed" if b else ""}" style="margin:{-b}px 0">{p.svg()}</div>')
        if i < len(gutters):
            g = gutters[i]
            if isinstance(g, tuple):
                h.append('<div class="gutter" style="height:%dpx"><span>71:59:58</span><span>71:59:59</span><span class="last">72:00:00</span></div>' % g[1])
            else:
                nb = panels[i + 1].bleed if i + 1 < len(panels) else 0
                h.append(f'<div class="gutter" style="height:{g + b + nb}px"></div>')
    h.append(f"""<footer><p>Generated by <code>art-and-status/generate.py</code> from story-engine canon.
At the first filing attempt Stay of Proceedings was {facts['stay_cooldown_at_attempt']} s from ready; Liability after the covering Stay: {facts['liability_after_stay']} / {canon.rules['liability']['cap']} (replayed from <code>timeline.json › bell_court_climax</code>).
Filing: {facts['filed_at']}.</p><p class="kicker">END OF EPISODE</p></footer></div></body></html>
""")
    files.append(write("manhwa/climax_vertical.html", "".join(h)))
    return files, facts
