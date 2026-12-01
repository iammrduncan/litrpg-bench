"""Stylized vector figures with deliberate shape language.

Each figure is drawn in local coordinates with feet at (0,0) and head near y=-H, then placed with
translate/scale. Two modes:
  * "rim"   — near-black silhouette with gold rim light (cover, manhwa chiaroscuro)
  * "color" — flat semantic palette (character cards)

Shape language (from the brief / dossiers):
  Ha-yun  verticals + pen nib      Ren     diagonal umbrella-blade, planted stance
  Geum-ja circles, ladle, stamp    Ba-da   lantern circle, small rounded hoodie
  Wren    tall narrow clerk, ledger, seal hand   Do-hyun  sharp angles, suit, rising graph
  Bailiff bell-cathedral with chains
"""
from .common import GOLD, GOLD_DEEP, VELLUM, CYAN, CRIMSON, LILAC, BRONZE, NIGHT, SAGE

SIL = "#0A0C12"


def _style(mode, fill_color, rim=GOLD, sw=2.2):
    if mode == "rim":
        return f'fill="{SIL}" stroke="{rim}" stroke-width="{sw}" stroke-opacity="0.85" stroke-linejoin="round"'
    return f'fill="{fill_color}" stroke="{NIGHT}" stroke-width="{sw * 0.8}" stroke-opacity="0.7" stroke-linejoin="round"'


def place(inner, x, y, s=1.0, flip=False):
    sx = -s if flip else s
    return f'<g transform="translate({x},{y}) scale({sx},{s})">{inner}</g>'


# ------------------------------------------------------------------ Seo Ha-yun
def hayun(mode="color", pen_glow=True, contract=True):
    S = lambda c, **k: _style(mode, c, **k)
    skin = "#E8C6A4"
    out = []
    # contract unfurling (behind, from left hand)
    if contract:
        out.append(f'<path d="M-70,-190 C-150,-210 -190,-150 -235,-175 C-250,-120 -205,-90 -150,-110 C-110,-125 -90,-160 -70,-150 Z" '
                   f'fill="{VELLUM}" fill-opacity="{0.22 if mode == "rim" else 0.9}" stroke="{GOLD}" stroke-width="1.6" filter="url(#glowSoft)"/>')
        for i in range(5):
            y0 = -178 + i * 13
            out.append(f'<path d="M{-200 + i * 6},{y0 + 8} C{-170 + i * 4},{y0} {-130},{y0 + 6} {-95},{y0 - 4}" '
                       f'stroke="{GOLD if mode == "rim" else "#6B5A3A"}" stroke-opacity="0.7" stroke-width="1.1" fill="none"/>')
    # legs
    out.append(f'<path d="M-22,-70 L-26,0 L-10,0 L-6,-70 Z" {S("#1C1F29")}/>')
    out.append(f'<path d="M8,-70 L6,0 L22,0 L22,-70 Z" {S("#1C1F29")}/>')
    out.append(f'<path d="M-30,0 h22 v-7 h-18 Z M4,0 h24 v-7 h-20 Z" {S("#111")}/>')
    # long coat: tall verticals, slight A-line
    out.append(f'<path d="M-44,-312 C-52,-250 -60,-140 -70,-38 L-8,-30 L-2,-200 L4,-30 L64,-38 C56,-140 50,-250 44,-312 C24,-322 -24,-322 -44,-312 Z" {S("#2B2F3B")}/>')
    # cardigan V + inner blouse (oat colour) — a vertical stripe
    out.append(f'<path d="M-18,-314 L0,-236 L18,-314 C10,-318 -10,-318 -18,-314 Z" {S("#C9B48F")}/>')
    out.append(f'<path d="M-6,-236 L0,-200 L6,-236 Z" {S("#C9B48F")}/>')
    # coat lapel lines (verticals)
    if mode == "color":
        out.append(f'<path d="M-18,-314 L-4,-200 M18,-314 L4,-200 M-30,-200 L-40,-40 M30,-200 L40,-40" stroke="{NIGHT}" stroke-opacity="0.35" stroke-width="1.4" fill="none"/>')
    # left arm reaching to contract
    out.append(f'<path d="M-40,-300 C-62,-260 -70,-210 -72,-160 L-60,-152 C-54,-200 -44,-250 -26,-290 Z" {S("#2B2F3B")}/>')
    out.append(f'<circle cx="-68" cy="-152" r="8" {S(skin)}/>')
    # right arm raised with pen
    out.append(f'<path d="M30,-306 C56,-330 76,-370 88,-410 L102,-404 C94,-364 72,-318 44,-290 Z" {S("#2B2F3B")}/>')
    out.append(f'<circle cx="96" cy="-414" r="8.5" {S(skin)}/>')
    # pen
    out.append(f'<path d="M92,-420 L120,-470 L126,-466 L100,-416 Z" fill="{"#1A1A1A" if mode == "color" else SIL}" stroke="{GOLD}" stroke-width="1.4"/>')
    out.append(f'<path d="M120,-470 L132,-492 L127,-468 Z" fill="{GOLD}"/>')
    if pen_glow:
        out.append(f'<circle cx="131" cy="-490" r="14" fill="{GOLD}" opacity="0.55" filter="url(#bloom)"/>')
        out.append(f'<circle cx="131" cy="-490" r="3.5" fill="#FFF6D8"/>')
    # neck + head
    out.append(f'<rect x="-8" y="-334" width="16" height="22" {S(skin)}/>')
    out.append(f'<ellipse cx="0" cy="-358" rx="23" ry="28" {S(skin)}/>')
    # hair: straight fringe, low ponytail down the back (vertical)
    out.append(f'<path d="M-25,-360 C-28,-392 -10,-392 0,-390 C14,-392 28,-388 25,-356 C20,-372 8,-378 -4,-376 C-12,-370 -20,-366 -25,-350 Z" {S("#1B1714")}/>')
    out.append(f'<path d="M-22,-350 C-34,-330 -36,-300 -32,-262 L-24,-262 C-26,-296 -24,-326 -14,-342 Z" {S("#1B1714")}/>')
    if mode == "color":
        # glasses-less, calm eyes, a small mole — simple features
        out.append(f'<path d="M-13,-358 h8 M5,-358 h8" stroke="#2A1F18" stroke-width="2.2" stroke-linecap="round"/>')
        out.append(f'<path d="M-4,-344 q4,2 8,0" stroke="#7A4A3A" stroke-width="1.6" fill="none" stroke-linecap="round"/>')
    return "".join(out)


# ------------------------------------------------------------------ Kagami Ren
def ren(mode="color", blade_glow=True):
    S = lambda c, **k: _style(mode, c, **k)
    skin = "#EBCBAA"
    out = []
    # wide planted stance (no retreat) — front leg forward, back leg braced
    out.append(f'<path d="M-6,-150 L-70,-4 L-50,0 L10,-130 Z" {S("#1D2230")}/>')
    out.append(f'<path d="M6,-150 L58,-60 L84,0 L104,-4 L78,-70 L30,-160 Z" {S("#1D2230")}/>')
    out.append(f'<path d="M-76,0 h30 v-8 h-26 Z M80,0 h30 v-8 h-28 Z" {S("#0F0F12")}/>')
    # torso leaning forward (diagonal)
    out.append(f'<path d="M-30,-300 C-40,-250 -30,-190 -16,-140 L46,-148 C52,-200 56,-250 40,-308 C14,-318 -12,-316 -30,-300 Z" {S("#232A3C")}/>')
    # jacket collar (gakuran-like stand collar) and white shirt edge
    out.append(f'<path d="M-14,-310 L6,-284 L26,-312 Z" {S("#E6E2DA")}/>')
    # arms: both hands on the umbrella-blade, held on the diagonal
    out.append(f'<path d="M-24,-292 C-50,-250 -40,-214 -10,-206 L0,-220 C-20,-228 -26,-250 -8,-284 Z" {S("#232A3C")}/>')
    out.append(f'<path d="M36,-300 C60,-266 50,-226 22,-214 L14,-228 C34,-238 40,-262 26,-292 Z" {S("#232A3C")}/>')
    out.append(f'<circle cx="2" cy="-212" r="9" {S(skin)}/><circle cx="18" cy="-220" r="9" {S(skin)}/>')
    # the umbrella-blade (Oath-steel): long diagonal from lower-left back to upper-right forward
    blade = "#C8D3E0" if mode == "color" else SIL
    out.append(f'<path d="M-6,-206 L196,-430 L204,-424 L6,-196 Z" fill="{blade}" stroke="{GOLD}" stroke-width="1.6"/>')
    out.append(f'<path d="M-6,-206 L-46,-164 C-52,-156 -46,-150 -40,-156 L0,-200 Z" fill="#3A2A20" stroke="{GOLD}" stroke-width="1.2"/>')
    # umbrella ribs ghosting along the blade
    for i in range(1, 6):
        x = -6 + i * 34
        y = -206 - i * 37.5
        out.append(f'<path d="M{x},{y} l10,6" stroke="{GOLD}" stroke-opacity="0.6" stroke-width="1"/>')
    if blade_glow:
        out.append(f'<path d="M20,-232 L196,-430" stroke="{CYAN}" stroke-width="3" opacity="0.7" filter="url(#glow)"/>')
    # neck, head, messy short hair
    out.append(f'<rect x="0" y="-334" width="14" height="24" {S(skin)}/>')
    out.append(f'<ellipse cx="10" cy="-356" rx="21" ry="25" {S(skin)}/>')
    out.append(f'<path d="M-14,-356 L-20,-376 L-8,-372 L-10,-392 L4,-380 L8,-398 L18,-382 L30,-392 L28,-372 L38,-370 L30,-354 C22,-370 4,-372 -14,-356 Z" {S("#121318")}/>')
    if mode == "color":
        out.append(f'<path d="M6,-356 l8,-2 M20,-358 l8,1" stroke="#1E1A18" stroke-width="2.4" stroke-linecap="round"/>')
        out.append(f'<path d="M12,-342 h8" stroke="#6E3E30" stroke-width="1.6" stroke-linecap="round"/>')
    return "".join(out)


# ------------------------------------------------------------------ Oh Geum-ja
def geumja(mode="color"):
    S = lambda c, **k: _style(mode, c, **k)
    skin = "#E2BC98"
    out = []
    out.append(f'<path d="M-30,-60 L-34,0 L-16,0 L-12,-60 Z M12,-60 L14,0 L32,0 L30,-60 Z" {S("#2C2A30")}/>')
    # round body: padded vest over cardigan
    out.append(f'<ellipse cx="0" cy="-150" rx="68" ry="98" {S("#7A3E4A")}/>')
    # apron (round-topped)
    out.append(f'<path d="M-44,-190 C-44,-214 44,-214 44,-190 L50,-66 C20,-52 -20,-52 -50,-66 Z" {S("#E7DCC6")}/>')
    out.append(f'<circle cx="0" cy="-130" r="14" fill="none" stroke="{GOLD_DEEP}" stroke-width="2" opacity="0.7"/>')
    # right arm with ladle raised (round bowl)
    out.append(f'<path d="M52,-206 C80,-220 98,-250 104,-276 L116,-270 C110,-238 90,-206 62,-186 Z" {S("#7A3E4A")}/>')
    out.append(f'<circle cx="110" cy="-280" r="9" {S(skin)}/>')
    out.append(f'<path d="M112,-286 L150,-364" stroke="{GOLD if mode == "rim" else "#8A8F99"}" stroke-width="5" stroke-linecap="round"/>')
    out.append(f'<path d="M136,-372 a20,14 0 1,0 34,8 Z" fill="{"#A3A9B4" if mode == "color" else SIL}" stroke="{GOLD}" stroke-width="1.6"/>')
    # left arm with district stamp
    out.append(f'<path d="M-52,-204 C-82,-180 -92,-150 -90,-120 L-76,-118 C-74,-146 -66,-170 -42,-190 Z" {S("#7A3E4A")}/>')
    out.append(f'<circle cx="-84" cy="-114" r="9" {S(skin)}/>')
    out.append(f'<rect x="-98" y="-106" width="28" height="14" rx="3" fill="{CRIMSON}" stroke="{GOLD}" stroke-width="1.2"/>')
    out.append(f'<rect x="-90" y="-124" width="12" height="20" rx="3" fill="#3A2A20" stroke="{GOLD}" stroke-width="1"/>')
    # head: round, permed curls (circles)
    out.append(f'<ellipse cx="0" cy="-272" rx="26" ry="28" {S(skin)}/>')
    curls = [(-26, -290), (-14, -304), (2, -308), (18, -302), (28, -288), (-30, -272), (30, -270)]
    for cx, cy in curls:
        out.append(f'<circle cx="{cx}" cy="{cy}" r="12" {S("#2B2526")}/>')
    if mode == "color":
        out.append(f'<path d="M-12,-272 q5,-3 10,0 M4,-272 q5,-3 10,0" stroke="#2A1F18" stroke-width="2" fill="none" stroke-linecap="round"/>')
        out.append(f'<path d="M-6,-256 q6,5 12,0" stroke="#7A4A3A" stroke-width="1.8" fill="none" stroke-linecap="round"/>')
        out.append(f'<circle cx="-16" cy="-262" r="4" fill="{CRIMSON}" opacity="0.18"/><circle cx="16" cy="-262" r="4" fill="{CRIMSON}" opacity="0.18"/>')
    return "".join(out)


# ------------------------------------------------------------------ Yoon Ba-da
def bada(mode="color", lantern_glow=True):
    S = lambda c, **k: _style(mode, c, **k)
    skin = "#EBCDB0"
    out = []
    if lantern_glow:
        out.append(f'<circle cx="74" cy="-250" r="90" fill="{GOLD}" opacity="0.32" filter="url(#bloom)"/>')
    out.append(f'<path d="M-24,-80 L-26,0 L-10,0 L-8,-80 Z M8,-80 L10,0 L26,0 L24,-80 Z" {S("#2E3A55")}/>')
    out.append(f'<path d="M-30,0 h24 v-9 h-22 Z M6,0 h26 v-9 h-24 Z" {S("#E9E9EE")}/>')
    # backpack
    out.append(f'<rect x="-62" y="-214" width="34" height="96" rx="14" {S("#3D5A7A")}/>')
    # hoodie — rounded
    out.append(f'<path d="M-40,-216 C-50,-170 -46,-110 -38,-78 L38,-78 C46,-110 50,-170 40,-216 C20,-232 -20,-232 -40,-216 Z" {S("#5E7D9E")}/>')
    out.append(f'<path d="M-18,-140 h36 v20 h-36 Z" fill="none" stroke="{NIGHT}" stroke-opacity="0.35"/>')
    # arm raising lantern
    out.append(f'<path d="M34,-210 C54,-226 64,-244 68,-262 L80,-258 C76,-232 62,-210 44,-196 Z" {S("#5E7D9E")}/>')
    out.append(f'<circle cx="74" cy="-266" r="7" {S(skin)}/>')
    out.append(f'<path d="M74,-272 V-284" stroke="{GOLD}" stroke-width="2"/>')
    out.append(f'<circle cx="74" cy="-250" r="20" fill="{GOLD}" fill-opacity="{0.85 if lantern_glow else 0.4}" stroke="{BRONZE}" stroke-width="3"/>')
    out.append(f'<path d="M62,-250 h24 M74,-262 v24" stroke="{BRONZE}" stroke-width="1.5" opacity="0.6"/>')
    # head with hood down, round
    out.append(f'<ellipse cx="0" cy="-252" rx="22" ry="24" {S(skin)}/>')
    out.append(f'<path d="M-22,-254 C-24,-284 24,-284 22,-254 C14,-268 -2,-270 -22,-254 Z" {S("#1A1A20")}/>')
    out.append(f'<path d="M-36,-230 C-30,-214 30,-214 36,-230" fill="none" stroke="{NIGHT}" stroke-opacity="0.4" stroke-width="3"/>')
    if mode == "color":
        out.append(f'<circle cx="-8" cy="-252" r="2.4" fill="#211" /><circle cx="8" cy="-252" r="2.4" fill="#211"/>')
        out.append(f'<path d="M-4,-240 q4,3 8,0" stroke="#7A4A3A" stroke-width="1.6" fill="none"/>')
    return "".join(out)


# ------------------------------------------------------------------ Wren of the Third Ledger
def wren(mode="color", seal_burn=False):
    S = lambda c, **k: _style(mode, c, **k)
    skin = "#D9D2E0"
    out = []
    # tall narrow clerk's robe
    out.append(f'<path d="M-30,-372 C-38,-280 -44,-120 -52,0 L52,0 C44,-120 38,-280 30,-372 C14,-382 -14,-382 -30,-372 Z" {S("#3A3550")}/>')
    # long ledger-ribbon stole (vertical gold band)
    out.append(f'<path d="M-8,-370 L-12,-10 L0,-20 L12,-10 L8,-370 Z" fill="{GOLD}" fill-opacity="{0.25 if mode == "rim" else 0.75}" stroke="{GOLD}" stroke-width="1"/>')
    for i in range(8):
        out.append(f'<path d="M-10,{-340 + i * 40} h20" stroke="{NIGHT}" stroke-opacity="0.4"/>')
    # high collar
    out.append(f'<path d="M-24,-380 L-18,-410 L18,-410 L24,-380 Z" {S("#2C2840")}/>')
    # ledger clasped at chest (left arm)
    out.append(f'<path d="M-28,-350 C-52,-310 -44,-270 -18,-262 L-10,-276 C-28,-286 -32,-310 -16,-338 Z" {S("#3A3550")}/>')
    out.append(f'<rect x="-36" y="-312" width="44" height="58" rx="3" transform="rotate(-8 -14 -283)" fill="{"#5B3A2A" if mode == "color" else SIL}" stroke="{GOLD}" stroke-width="1.5"/>')
    # raised seal hand (right)
    out.append(f'<path d="M26,-352 C46,-370 58,-398 62,-424 L74,-420 C72,-392 58,-358 36,-336 Z" {S("#3A3550")}/>')
    out.append(f'<path d="M58,-430 C56,-446 62,-458 68,-460 C74,-458 82,-446 80,-428 Z" {S(skin)}/>')
    sealc = CRIMSON if seal_burn else GOLD
    out.append(f'<circle cx="69" cy="-442" r="7" fill="none" stroke="{sealc}" stroke-width="2" filter="url(#glowSoft)"/>')
    if seal_burn:
        out.append(f'<circle cx="69" cy="-442" r="22" fill="{CRIMSON}" opacity="0.5" filter="url(#bloom)"/>')
    # head: long face, hair in a single long braid, quill behind ear
    out.append(f'<rect x="-7" y="-424" width="14" height="18" {S(skin)}/>')
    out.append(f'<ellipse cx="0" cy="-446" rx="19" ry="27" {S(skin)}/>')
    out.append(f'<path d="M-20,-446 C-22,-480 22,-482 20,-444 C14,-462 -8,-466 -20,-446 Z" {S("#C8C2D6")}/>')
    out.append(f'<path d="M18,-440 C30,-400 26,-330 34,-240" stroke="{"#C8C2D6" if mode == "color" else GOLD}" stroke-width="7" fill="none" stroke-linecap="round" stroke-dasharray="9 3"/>')
    out.append(f'<path d="M-18,-456 L-40,-496 L-34,-492 L-16,-458 Z" fill="{VELLUM}" opacity="0.8"/>')
    if mode == "color":
        out.append(f'<path d="M-10,-446 h7 M4,-446 h7" stroke="{LILAC}" stroke-width="2.4" stroke-linecap="round"/>')
        out.append(f'<path d="M-4,-430 h8" stroke="#6A5A70" stroke-width="1.5" stroke-linecap="round"/>')
    return "".join(out)


# ------------------------------------------------------------------ Baek Do-hyun
def dohyun(mode="color"):
    S = lambda c, **k: _style(mode, c, **k)
    skin = "#E4C3A1"
    out = []
    out.append(f'<path d="M-24,-150 L-28,0 L-10,0 L-4,-150 Z M4,-150 L10,0 L28,0 L24,-150 Z" {S("#15171E")}/>')
    out.append(f'<path d="M-32,0 h24 v-6 h-22 Z M6,0 h26 v-6 h-24 Z" {S("#050505")}/>')
    # sharp-shouldered suit jacket (angular trapezoid)
    out.append(f'<path d="M-60,-318 L60,-318 L44,-140 L-44,-140 Z" {S("#1E2230")}/>')
    out.append(f'<path d="M-16,-318 L0,-250 L16,-318 Z" {S("#E9ECF2")}/>')
    out.append(f'<path d="M-4,-310 L0,-238 L4,-310 Z" fill="{CRIMSON}"/>')
    out.append(f'<path d="M-30,-318 L-6,-226 M30,-318 L6,-226" stroke="{GOLD if mode == "rim" else "#0C0E14"}" stroke-opacity="0.6" stroke-width="2" fill="none"/>')
    # one arm cocked holding a ledger-tablet with a rising graph
    out.append(f'<path d="M50,-310 L76,-236 L48,-206 L36,-222 L54,-240 L38,-292 Z" {S("#1E2230")}/>')
    out.append(f'<rect x="-6" y="-250" width="66" height="46" rx="4" transform="rotate(-12 27 -227)" fill="{"#0C1220" if mode == "color" else SIL}" stroke="{GOLD}" stroke-width="1.5"/>')
    out.append(f'<path d="M4,-214 L18,-226 L30,-220 L44,-244 L56,-252" transform="rotate(-12 27 -227)" stroke="{GOLD}" stroke-width="2.2" fill="none" filter="url(#glowSoft)"/>')
    out.append(f'<path d="M-50,-310 L-66,-200 L-50,-196 L-38,-290 Z" {S("#1E2230")}/>')
    out.append(f'<circle cx="-58" cy="-192" r="8" {S(skin)}/>')
    # angular head, swept hair, rimless glasses
    out.append(f'<rect x="-8" y="-340" width="16" height="24" {S(skin)}/>')
    out.append(f'<path d="M-22,-360 L-20,-336 L0,-320 L20,-336 L22,-360 L16,-384 L-16,-384 Z" {S(skin)}/>')
    out.append(f'<path d="M-24,-362 L-18,-392 L24,-394 L30,-372 L10,-382 L-6,-376 Z" {S("#0F1015")}/>')
    if mode == "color":
        out.append(f'<rect x="-17" y="-364" width="13" height="8" rx="2" fill="none" stroke="#8892A6" stroke-width="1.4"/>'
                   f'<rect x="4" y="-364" width="13" height="8" rx="2" fill="none" stroke="#8892A6" stroke-width="1.4"/>'
                   f'<path d="M-4,-360 h8" stroke="#8892A6"/>')
        out.append(f'<path d="M-6,-336 q6,-2 12,1" stroke="#5E3A30" stroke-width="1.6" fill="none"/>')
    return "".join(out)


# ------------------------------------------------------------------ The Bailiff Who Counts in Bells
def bailiff(mode="color", gavel_up=True, chains=True, insolvent=False):
    """Bell-cathedral body. Height ~620."""
    bronze = BRONZE if mode == "color" else "#1A120C"
    rim = GOLD
    out = []
    # skirt-bell body (cathedral)
    out.append(f'<path d="M-90,-420 C-110,-300 -170,-160 -210,-20 L210,-20 C170,-160 110,-300 90,-420 C50,-450 -50,-450 -90,-420 Z" '
               f'fill="{bronze}" stroke="{rim}" stroke-width="2.4" stroke-opacity="0.8"/>')
    out.append(f'<rect x="-226" y="-24" width="452" height="26" rx="8" fill="{bronze}" stroke="{rim}" stroke-width="2"/>')
    # tracery: cathedral window ribs
    for x in (-120, -60, 0, 60, 120):
        out.append(f'<path d="M{x * 0.55},-400 C{x * 0.8},-300 {x * 1.2},-150 {x * 1.45},-24" stroke="{rim}" stroke-opacity="0.35" stroke-width="2" fill="none"/>')
    for y in (-330, -240, -150):
        w = 100 + (y + 420) * 0.32
        out.append(f'<path d="M{-w},{y} Q0,{y - 18} {w},{y}" stroke="{rim}" stroke-opacity="0.3" stroke-width="1.6" fill="none"/>')
    # rose window = face (a clock-dial of 72 ticks)
    face = GOLD if not insolvent else "#6B6250"
    out.append(f'<circle cx="0" cy="-470" r="64" fill="{NIGHT}" stroke="{rim}" stroke-width="3"/>')
    for i in range(72):
        import math
        a = i / 72 * math.tau - math.pi / 2
        r1, r2 = (50, 60) if i % 6 == 0 else (55, 60)
        out.append(f'<line x1="{r1 * math.cos(a):.1f}" y1="{-470 + r1 * math.sin(a):.1f}" x2="{r2 * math.cos(a):.1f}" y2="{-470 + r2 * math.sin(a):.1f}" stroke="{face}" stroke-width="{1.6 if i % 6 == 0 else 0.8}" opacity="0.9"/>')
    out.append(f'<circle cx="0" cy="-470" r="22" fill="{face}" opacity="{0.9 if not insolvent else 0.35}" filter="url(#glow)"/>')
    # crown / bell-head
    out.append(f'<path d="M-40,-534 C-36,-580 36,-580 40,-534 Z" fill="{bronze}" stroke="{rim}" stroke-width="2"/>')
    out.append(f'<rect x="-8" y="-610" width="16" height="36" rx="4" fill="{bronze}" stroke="{rim}" stroke-width="1.6"/>')
    # gavel arm
    if gavel_up:
        out.append(f'<path d="M110,-360 L230,-520 L248,-506 L130,-344 Z" fill="{bronze}" stroke="{rim}" stroke-width="2"/>')
        out.append(f'<rect x="196" y="-590" width="100" height="58" rx="10" transform="rotate(-36 246 -561)" fill="{bronze}" stroke="{rim}" stroke-width="2.4"/>')
    else:
        out.append(f'<path d="M110,-340 L250,-200 L236,-186 L100,-320 Z" fill="{bronze}" stroke="{rim}" stroke-width="2"/>')
        out.append(f'<rect x="226" y="-210" width="100" height="58" rx="10" transform="rotate(44 276 -181)" fill="{bronze}" stroke="{rim}" stroke-width="2.4"/>')
    # chains (Lien)
    if chains:
        for side in (-1, 1):
            for k in range(9):
                cx = side * (140 + k * 22)
                cy = -260 + k * 26
                out.append(f'<ellipse cx="{cx}" cy="{cy}" rx="10" ry="6" transform="rotate({side * 40} {cx} {cy})" fill="none" stroke="{rim}" stroke-width="3" opacity="0.75"/>')
    return "".join(out)
