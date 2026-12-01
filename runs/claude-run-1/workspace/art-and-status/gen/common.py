"""Shared palette, canon loading and SVG helpers for the READ BEFORE CLIMBING art suite.

Everything visual is derived from story-engine/data/*.json — never hand-typed numbers.
"""
from __future__ import annotations

import json
import math
import os
import random
from xml.sax.saxutils import escape

HERE = os.path.dirname(os.path.abspath(__file__))
ART_DIR = os.path.dirname(HERE)
ROOT = os.path.dirname(ART_DIR)
DATA = os.path.join(ROOT, "story-engine", "data")
OUT = os.path.join(ART_DIR, "output")

# ------------------------------------------------------------------ palette
NIGHT = "#07080D"
NIGHT2 = "#0E111A"
NIGHT3 = "#161B28"
GOLD = "#E8C66A"
GOLD_DEEP = "#B8913A"
VELLUM = "#F3E9D2"
VELLUM_DIM = "#C9BEA6"
CYAN = "#6FD3E0"
CRIMSON = "#D2475A"
LILAC = "#B9A7E8"
BRONZE = "#A9743B"
SAGE = "#8FC79A"

SERIF = "'Iowan Old Style','Noto Serif KR','Noto Serif JP','Palatino Linotype','Times New Roman',serif"
SANS = "'Inter','Noto Sans KR','Noto Sans JP','Segoe UI',system-ui,sans-serif"
MONO = "'JetBrains Mono','IBM Plex Mono','Consolas','Menlo',monospace"


def load(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        return json.load(f)


class Canon:
    """Lazy canon bundle."""

    def __init__(self):
        self.rules = load("system_rules.json")
        self.chars = {c["id"]: c for c in load("characters.json")["characters"]}
        self.terms = load("terms_of_ascension.json")
        self.clauses = {c["n"]: c for c in self.terms["clauses"]}
        self.world = load("world.json")
        self.locs = {l["id"]: l for l in self.world["locations"]}
        self.items = {i["id"]: i for i in self.world["items"]}
        self.timeline = load("timeline.json")
        self.events = {e["id"]: e for e in self.timeline["events"]}
        self.ledger = load("ledger.json")

    # ---- derived stats from rules formulas
    def derived(self, attrs, key):
        return eval(self.rules["derived"][key], {"__builtins__": {}}, dict(attrs))

    def snapshot(self, cid, level=None, hour=None):
        snaps = self.chars[cid]["snapshots"]
        if level is not None:
            return next(s for s in snaps if s["level"] == level)
        best = snaps[0]
        for s in snaps:
            if hour_to_min(s["hour"]) <= hour_to_min(hour):
                best = s
        return best

    def merit_at(self, cid, hour):
        led = self.ledger[cid]
        bal = led["start_balance"]
        for e in led["events"]:
            if hour_to_min(e["hour"]) <= hour_to_min(hour):
                bal = e["balance"]
        return bal

    def skills_unlocked(self, cid, hour):
        return [s["skill"] for s in self.chars[cid].get("skills_unlocked", [])
                if hour_to_min(s["hour"]) <= hour_to_min(hour)]

    def title_at(self, cid, hour):
        t = None
        for h in self.chars[cid].get("title_hist", []):
            if hour_to_min(h["hour"]) <= hour_to_min(hour):
                t = h["title"]
        return t

    def level_cost(self, n):
        return self.rules["level_cost"]["per_level_multiplier"] * n


def hour_to_min(h):
    parts = [int(x) for x in h.split(":")]
    while len(parts) < 3:
        parts.append(0)
    return parts[0] * 60 + parts[1] + parts[2] / 60.0


def fmt_num(x):
    if isinstance(x, float) and not x.is_integer():
        return f"{x:.2f}".rstrip("0").rstrip(".")
    return str(int(x))


# ------------------------------------------------------------------ svg helpers
def esc(s):
    return escape(str(s), {'"': "&quot;"})


def svg_open(w, h, title, extra_defs=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
            f'role="img" aria-label="{esc(title)}">\n<title>{esc(title)}</title>\n<defs>{STD_DEFS}{extra_defs}</defs>\n')


def svg_close():
    return "</svg>\n"


STD_DEFS = f"""
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="glowSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="bloom" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="22"/></filter>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" result="n"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 0.07"/></feComponentTransfer><feComposite in2="SourceGraphic" operator="in"/></filter>
<filter id="paper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" result="t"/><feDiffuseLighting in="t" lighting-color="{VELLUM}" surfaceScale="1.3"><feDistantLight azimuth="45" elevation="60"/></feDiffuseLighting></filter>
<radialGradient id="goldPool" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="{GOLD}" stop-opacity="0.55"/><stop offset="0.45" stop-color="{GOLD_DEEP}" stop-opacity="0.16"/><stop offset="1" stop-color="{NIGHT}" stop-opacity="0"/></radialGradient>
<linearGradient id="glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B2232" stop-opacity="0.92"/><stop offset="1" stop-color="#0A0D15" stop-opacity="0.95"/></linearGradient>
<linearGradient id="goldRule" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{GOLD}" stop-opacity="0"/><stop offset="0.15" stop-color="{GOLD}"/><stop offset="0.85" stop-color="{GOLD}"/><stop offset="1" stop-color="{GOLD}" stop-opacity="0"/></linearGradient>
<linearGradient id="cyanBar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2B8E9C"/><stop offset="1" stop-color="{CYAN}"/></linearGradient>
<linearGradient id="crimBar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7E1F2E"/><stop offset="1" stop-color="{CRIMSON}"/></linearGradient>
<linearGradient id="goldBar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{GOLD_DEEP}"/><stop offset="1" stop-color="{GOLD}"/></linearGradient>
<linearGradient id="sageBar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3E7A4C"/><stop offset="1" stop-color="{SAGE}"/></linearGradient>
<pattern id="ruled" width="40" height="26" patternUnits="userSpaceOnUse"><path d="M0 25.5H40" stroke="{GOLD}" stroke-opacity="0.07" stroke-width="1"/></pattern>
"""


def text(x, y, s, size=16, fill=VELLUM, family=SERIF, weight="400", anchor="start", extra=""):
    return (f'<text x="{x}" y="{y}" font-family="{family}" font-size="{size}" fill="{fill}" '
            f'font-weight="{weight}" text-anchor="{anchor}" {extra}>{esc(s)}</text>')


def wrap(s, width_chars):
    words = str(s).split()
    lines, cur = [], ""
    for w in words:
        if len(cur) + len(w) + 1 > width_chars and cur:
            lines.append(cur)
            cur = w
        else:
            cur = (cur + " " + w).strip()
    if cur:
        lines.append(cur)
    return lines


def text_block(x, y, s, width_chars, size=15, lh=1.45, **kw):
    out = []
    for i, line in enumerate(wrap(s, width_chars)):
        out.append(text(x, y + i * size * lh, line, size=size, **kw))
    return "\n".join(out), y + len(wrap(s, width_chars)) * size * lh


def stars(w, h, n, seed, color=VELLUM, maxr=1.3, opacity=0.5):
    rng = random.Random(seed)
    return "".join(
        f'<circle cx="{rng.uniform(0, w):.1f}" cy="{rng.uniform(0, h):.1f}" r="{rng.uniform(0.3, maxr):.2f}" '
        f'fill="{color}" opacity="{rng.uniform(0.1, opacity):.2f}"/>' for _ in range(n))


def bell(cx, cy, s, fill=BRONZE, stroke=GOLD, sw=1.5, opacity=1.0, rope=0):
    """A hanging bronze bell, scale s (~height)."""
    w = s * 0.82
    d = (f"M{cx - w * 0.18:.1f},{cy:.1f} "
         f"C{cx - w * 0.22:.1f},{cy + s * 0.35:.1f} {cx - w * 0.42:.1f},{cy + s * 0.6:.1f} {cx - w * 0.5:.1f},{cy + s * 0.88:.1f} "
         f"L{cx + w * 0.5:.1f},{cy + s * 0.88:.1f} "
         f"C{cx + w * 0.42:.1f},{cy + s * 0.6:.1f} {cx + w * 0.22:.1f},{cy + s * 0.35:.1f} {cx + w * 0.18:.1f},{cy:.1f} Z")
    r = ""
    if rope:
        r = f'<line x1="{cx}" y1="{cy - rope}" x2="{cx}" y2="{cy}" stroke="{stroke}" stroke-opacity="0.35" stroke-width="1"/>'
    return (f'<g opacity="{opacity}">{r}<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" stroke-opacity="0.8"/>'
            f'<rect x="{cx - w * 0.55:.1f}" y="{cy + s * 0.86:.1f}" width="{w * 1.1:.1f}" height="{s * 0.07:.1f}" rx="{s * 0.03:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw * 0.8}" stroke-opacity="0.7"/>'
            f'<circle cx="{cx}" cy="{cy + s * 0.97:.1f}" r="{s * 0.06:.1f}" fill="{stroke}" opacity="0.8"/></g>')


def seal(cx, cy, r, label, color=CRIMSON, sub=""):
    """Wax / registry seal."""
    pts = []
    for i in range(24):
        a = i / 24 * math.tau
        rr = r * (1.0 if i % 2 == 0 else 0.92)
        pts.append(f"{cx + rr * math.cos(a):.1f},{cy + rr * math.sin(a):.1f}")
    return (f'<g filter="url(#glowSoft)"><polygon points="{" ".join(pts)}" fill="{color}" fill-opacity="0.88"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{r * 0.72}" fill="none" stroke="{VELLUM}" stroke-opacity="0.55" stroke-width="1.2"/>'
            + text(cx, cy + r * 0.12, label, size=r * 0.42, fill=VELLUM, family=SERIF, weight="700", anchor="middle")
            + (text(cx, cy + r * 0.48, sub, size=r * 0.18, fill=VELLUM, family=SANS, weight="600", anchor="middle",
                    extra='letter-spacing="1.5"') if sub else "")
            + "</g>")


def frame_corners(x, y, w, h, color=GOLD, L=18, sw=2):
    return (f'<g stroke="{color}" stroke-width="{sw}" fill="none" stroke-linecap="square">'
            f'<path d="M{x},{y + L} V{y} H{x + L}"/><path d="M{x + w - L},{y} H{x + w} V{y + L}"/>'
            f'<path d="M{x},{y + h - L} V{y + h} H{x + L}"/><path d="M{x + w - L},{y + h} H{x + w} V{y + h - L}"/></g>')


def glass_panel(x, y, w, h, accent=GOLD, rx=14):
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="url(#glass)" stroke="{accent}" stroke-opacity="0.55" stroke-width="1.4"/>'
            f'<rect x="{x + 6}" y="{y + 6}" width="{w - 12}" height="{h - 12}" rx="{rx - 4}" fill="url(#ruled)" stroke="{accent}" stroke-opacity="0.14"/>'
            + frame_corners(x - 4, y - 4, w + 8, h + 8, accent))


def gauge(x, y, w, h, frac, grad, label, value, color, size=13):
    frac = max(0.0, min(1.0, frac))
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{h / 2}" fill="#000" fill-opacity="0.45" stroke="{color}" stroke-opacity="0.35"/>'
            f'<rect x="{x}" y="{y}" width="{max(h, w * frac):.1f}" height="{h}" rx="{h / 2}" fill="url(#{grad})" filter="url(#glowSoft)"/>'
            + text(x, y - 7, label, size=size, fill=color, family=SANS, weight="700", extra='letter-spacing="2"')
            + text(x + w, y - 7, value, size=size, fill=VELLUM, family=MONO, anchor="end"))


def moth_underline(x1, x2, y, note=None, nx=None, ny=None):
    """Lilac hand-drawn underline + marginal note (the Moth's voice)."""
    mid = (x1 + x2) / 2
    s = (f'<path d="M{x1},{y} Q{mid},{y + 4} {x2},{y - 1}" stroke="{LILAC}" stroke-width="2" fill="none" '
         f'stroke-linecap="round" opacity="0.9" filter="url(#glowSoft)"/>')
    if note:
        s += text(nx if nx is not None else x2 + 12, ny if ny is not None else y + 2, note, size=13, fill=LILAC,
                  family=SERIF, extra='font-style="italic"')
    return s


def moth_glyph(cx, cy, s=1.0, color=LILAC, opacity=0.9):
    return (f'<g transform="translate({cx},{cy}) scale({s})" opacity="{opacity}" filter="url(#glowSoft)">'
            f'<path d="M0,0 C-10,-14 -28,-16 -30,-4 C-31,6 -16,10 0,2 Z" fill="{color}" fill-opacity="0.55" stroke="{color}"/>'
            f'<path d="M0,0 C10,-14 28,-16 30,-4 C31,6 16,10 0,2 Z" fill="{color}" fill-opacity="0.55" stroke="{color}"/>'
            f'<path d="M0,2 C-8,8 -16,18 -12,22 C-6,24 -2,14 0,6 Z" fill="{color}" fill-opacity="0.4"/>'
            f'<path d="M0,2 C8,8 16,18 12,22 C6,24 2,14 0,6 Z" fill="{color}" fill-opacity="0.4"/>'
            f'<line x1="0" y1="-4" x2="0" y2="12" stroke="{color}" stroke-width="2"/>'
            f'<path d="M-1,-4 Q-6,-14 -10,-16 M1,-4 Q6,-14 10,-16" stroke="{color}" fill="none"/></g>')


def write(path_rel, content):
    path = os.path.join(OUT, path_rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    return path_rel
