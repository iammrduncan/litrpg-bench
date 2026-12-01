"""Cover / kuchie frontispiece — READ BEFORE CLIMBING, Vol. 1: The Cooling-Off Period."""
import math
import random

from .common import (GOLD, GOLD_DEEP, VELLUM, CYAN, CRIMSON, LILAC, BRONZE, NIGHT, NIGHT2, SERIF, SANS, MONO,
                     svg_open, svg_close, text, esc, stars, bell, moth_glyph, write)
from . import figures as F

W, H = 1200, 1800


def build(canon):
    c1 = canon.clauses[1]["text"]
    c31 = canon.clauses[31]
    fee = canon.rules["ascension_fee"]
    settle = canon.rules["settlement_hour"]
    rng = random.Random(72)
    defs = f"""
<radialGradient id="cvPool" cx="48%" cy="52%" r="55%"><stop offset="0" stop-color="#FFE7A8" stop-opacity="0.85"/><stop offset="0.18" stop-color="{GOLD}" stop-opacity="0.45"/><stop offset="0.55" stop-color="{GOLD_DEEP}" stop-opacity="0.10"/><stop offset="1" stop-color="{NIGHT}" stop-opacity="0"/></radialGradient>
<linearGradient id="cvFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1A1408" stop-opacity="0"/><stop offset="1" stop-color="#000"/></linearGradient>
<linearGradient id="cvTitle" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF3C9"/><stop offset="0.55" stop-color="{GOLD}"/><stop offset="1" stop-color="{GOLD_DEEP}"/></linearGradient>
<linearGradient id="cvBand" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{VELLUM}" stop-opacity="0"/><stop offset="0.12" stop-color="{VELLUM}" stop-opacity="0.95"/><stop offset="0.88" stop-color="{VELLUM}" stop-opacity="0.95"/><stop offset="1" stop-color="{VELLUM}" stop-opacity="0"/></linearGradient>
<clipPath id="cvClip"><rect width="{W}" height="{H}"/></clipPath>"""
    s = [svg_open(W, H, "Read Before Climbing Vol. 1 — cover / kuchie frontispiece", defs)]
    s.append(f'<g clip-path="url(#cvClip)">')
    s.append(f'<rect width="{W}" height="{H}" fill="{NIGHT}"/>')
    s.append(stars(W, H, 260, 9, opacity=0.35))
    # Bell Court: concentric gallery arcs
    for i in range(7):
        ry = 120 + i * 70
        s.append(f'<ellipse cx="600" cy="1460" rx="{520 + i * 120}" ry="{ry}" fill="none" stroke="{GOLD}" stroke-opacity="{0.05 + i * 0.012:.3f}" stroke-width="2"/>')
    # 72 hanging bells, in receding rows (top of frame)
    count = 0
    for row in range(4):
        n = [9, 13, 21, 29][row]
        sz = [120, 78, 48, 30][row]
        ytop = [210, 150, 110, 80][row]
        op = [0.95, 0.7, 0.45, 0.3][row]
        for i in range(n):
            if count >= 72:
                break
            x = (i + 0.5) / n * W + rng.uniform(-8, 8)
            y = ytop + rng.uniform(-14, 30) + (abs(x - 600) / 600) * -30
            s.append(bell(x, y, sz, fill="#24190F", stroke=GOLD, sw=1.4, opacity=op, rope=y + 20))
            count += 1
    # the Bailiff, a vast ghost behind
    s.append(f'<g opacity="0.33">{F.place(F.bailiff("rim", gavel_up=True), 600, 1300, 1.55)}</g>')
    # gold light pool behind protagonist
    s.append(f'<rect width="{W}" height="{H}" fill="url(#cvPool)"/>')
    # floor
    s.append(f'<rect y="1350" width="{W}" height="450" fill="url(#cvFloor)"/>')
    # unfurling contract — floating ribbon with clause text
    ribbon = "M120,1010 C300,880 420,1080 610,930 C770,800 900,960 1100,820"
    s.append(f'<path id="cvRibbon" d="{ribbon}" fill="none" stroke="{GOLD}" stroke-opacity="0.0"/>')
    s.append(f'<path d="{ribbon}" fill="none" stroke="{VELLUM}" stroke-opacity="0.16" stroke-width="64" stroke-linecap="round" filter="url(#glowSoft)"/>')
    s.append(f'<path d="{ribbon}" fill="none" stroke="{GOLD}" stroke-opacity="0.55" stroke-width="1.4"/>')
    s.append(f'<text font-family="{SERIF}" font-size="22" fill="{GOLD}" font-style="italic" filter="url(#glowSoft)">'
             f'<textPath href="#cvRibbon" startOffset="4%">Clause 1. {esc(c1)}</textPath></text>')
    # Ren, behind her right shoulder, flipped so the blade cuts across the frame (drawn first = behind)
    s.append(F.place(F.ren("rim", blade_glow=True), 960, 1445, 1.55, flip=True))
    # Ha-yun, centre, rim-lit silhouette
    s.append(F.place(F.hayun("rim", pen_glow=True, contract=True), 540, 1440, 2.2))
    # pen-nib light burst
    s.append(f'<circle cx="{540 + 131 * 2.2:.0f}" cy="{1440 - 490 * 2.2:.0f}" r="70" fill="#FFF0C0" opacity="0.5" filter="url(#bloom)"/>')
    # moth marginalia
    s.append(moth_glyph(250, 1180, 1.4))
    s.append(f'<path d="M285,1196 C330,1220 360,1205 400,1235" stroke="{LILAC}" stroke-width="1.6" fill="none" opacity="0.8" stroke-dasharray="3 5"/>')
    # title block
    s.append(text(600, 1480, "VOLUME ONE", 22, GOLD, SANS, "700", "middle", 'letter-spacing="12" opacity="0.9"'))
    s.append(f'<rect x="0" y="1495" width="{W}" height="2" fill="url(#goldRule)"/>')
    s.append(text(600, 1588, "READ BEFORE", 92, "url(#cvTitle)", SERIF, "700", "middle", 'letter-spacing="10" filter="url(#glowSoft)"'))
    s.append(text(600, 1690, "CLIMBING", 128, "url(#cvTitle)", SERIF, "700", "middle", 'letter-spacing="22" filter="url(#glowSoft)"'))
    # subtitle band
    s.append(f'<rect x="0" y="1712" width="{W}" height="52" fill="url(#cvBand)"/>')
    s.append(text(600, 1745, "Everyone Clicked Accept, So I'm the Only One Who Read the Tower's Terms and Conditions",
                  21, "#1B1408", SERIF, "600", "middle", 'font-style="italic"'))
    s.append(text(600, 1790, "THE COOLING-OFF PERIOD", 22, GOLD, SANS, "700", "middle", 'letter-spacing="9"'))
    # vertical LN-style side text (clause 31)
    s.append(f'<g transform="translate(70,330) rotate(90)">'
             + text(0, 0, f"CLAUSE {c31['n']} · {c31['title'].upper()} · WITHIN SEVENTY-TWO HOURS", 17, GOLD, SANS, "700",
                    extra='letter-spacing="6" opacity="0.75"') + "</g>")
    s.append(f'<g transform="translate(1140,330) rotate(90)">'
             + text(0, 0, f"ASCENSION FEE {fee} MERIT · SETTLEMENT AT HOUR {settle}", 17, CRIMSON, SANS, "700",
                    extra='letter-spacing="6" opacity="0.75"') + "</g>")
    # countdown chip
    s.append(f'<g transform="translate(170,1410)"><rect x="-120" y="-26" width="240" height="44" rx="22" fill="{NIGHT}" fill-opacity="0.75" stroke="{CRIMSON}" stroke-width="1.6"/>'
             + text(0, 6, canon.events["E044"]["hour"], 26, VELLUM, MONO, "700", "middle", 'letter-spacing="4"') + "</g>")
    s.append(f'<rect width="{W}" height="{H}" filter="url(#grain)" opacity="0.9"/>')
    s.append("</g>")
    s.append(svg_close())
    return [write("cover_kuchie.svg", "".join(s))]
