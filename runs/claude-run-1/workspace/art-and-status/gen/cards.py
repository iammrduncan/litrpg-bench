"""Character cards: stylized vector portraits + canon-derived class/level/build."""
import zlib
from .common import (GOLD, GOLD_DEEP, VELLUM, VELLUM_DIM, CYAN, CRIMSON, LILAC, BRONZE, NIGHT, NIGHT2, SAGE,
                     SERIF, SANS, MONO, svg_open, svg_close, text, text_block, esc, stars, seal, frame_corners,
                     moth_glyph, bell, write, fmt_num)
from . import figures as F

W, H = 640, 960

CLASS_LABEL = {"scrivener": "Scrivener", "oathblade": "Oathblade", "hearth_warden": "Hearth-Warden",
               "lamplighter": "Lamplighter", "registrar": "Registrar", "broker": "Broker"}

# Card copy (voice lines are canon dialogue from Book 1; tradeoffs paraphrase the dossiers).
COPY = {
    "seo_hayun": dict(fig=F.hayun, accent=GOLD, scale=1.12, fx=330, fy=575,
                      native="서하윤",
                      voice="I don't take gifts. I take invoices.",
                      shape="Verticals and a pen nib: coat seams, ponytail, raised pen — a person standing very straight on purpose.",
                      tradeoff="Wit-stacked: the deepest Ink pool in the Tower and the thinnest body in her party. Every clause she writes binds her too, and Liability decides how long she can keep arguing."),
    "kagami_ren": dict(fig=F.ren, accent=CYAN, scale=1.2, fx=250, fy=575,
                       native="各務 蓮",
                       voice="I can't step back. So don't make me.",
                       shape="One long diagonal — umbrella turned blade — over a stance that only goes forward.",
                       tradeoff="Highest HP and armour in the party, Engagement stacks that reward staying in. Schedule B, Clause 7: he may not retreat from an engaged foe. His greatest strength is a cage."),
    "oh_geumja": dict(fig=F.geumja, accent=SAGE, scale=1.3, fx=300, fy=575,
                      native="오금자",
                      voice="Thirty-one years I stamped forms for this country. Sit down and eat.",
                      shape="Circles: permed curls, round shoulders, ladle bowl, the red ink-pad of her district stamp.",
                      tradeoff="No offence to speak of. Six rice balls turn a losing fight into a long one — but they are made from rice, and rice costs Merit."),
    "yoon_bada": dict(fig=F.bada, accent=GOLD, scale=1.6, fx=290, fy=575,
                      native="윤바다",
                      voice="It's just a lamp. ...Why is the wall talking?",
                      shape="A small rounded hoodie under one perfect circle of light.",
                      tradeoff="Lamplighter light makes light-sensitive Tower ink legible. Useless in a fight; indispensable for reading what the Tower hid. Indentured to Line Two Mutual at 40:30."),
    "wren": dict(fig=F.wren, accent=LILAC, scale=1.05, fx=310, fy=575,
                 native="Third Ledger",
                 voice="The Registry doesn't sell. It issues.",
                 shape="Tall, narrow, ruled like a ledger column; one raised hand that carries a seal.",
                 tradeoff="Her Notarial Seal makes filings real. Using it against the Tower's interest is Breach — and she was born into the Tower's service, under a contract she never signed."),
    "baek_dohyun": dict(fig=F.dohyun, accent=CRIMSON, scale=1.3, fx=310, fy=575,
                        native="백도현",
                        voice="Bad debt is bad debt.",
                        shape="Sharp shoulders, a red tie like a pen stroke, a graph that only climbs.",
                        tradeoff="Assignment moves Merit and debt between consenting climbers. With the Auditor's backing he can save sixty people — by owning them."),
    "bailiff": dict(fig=F.bailiff, accent=BRONZE, scale=0.8, fx=300, fy=585,
                    native="Officer of Settlement",
                    voice="SEVENTY-ONE.",
                    shape="A cathedral that is also a bell; a rose window that is also a clock of seventy-two hours.",
                    tradeoff="Collects only on a valid instrument. Summons → Lien → Foreclosure. Should the instrument be rescinded, it is without authority."),
}


def _stats(canon, cid):
    c = canon.chars[cid]
    out = {}
    if c.get("snapshots"):
        snap = c["snapshots"][-1]
        a = snap["attributes"]
        out["level"] = snap["level"]
        out["hour"] = snap["hour"]
        out["attrs"] = a
        out["hp"] = canon.derived(a, "max_hp")
        out["ink"] = canon.derived(a, "max_ink")
    return out


def card(canon, cid):
    c = canon.chars[cid]
    cp = COPY[cid]
    acc = cp["accent"]
    st = _stats(canon, cid)
    s = [svg_open(W, H, f"Character card — {c['name']}",
                  f'<radialGradient id="cp_{cid}" cx="50%" cy="42%" r="55%"><stop offset="0" stop-color="{acc}" stop-opacity="0.5"/>'
                  f'<stop offset="0.6" stop-color="{acc}" stop-opacity="0.06"/><stop offset="1" stop-color="{NIGHT}" stop-opacity="0"/></radialGradient>'
                  f'<clipPath id="cl_{cid}"><rect x="28" y="28" width="{W - 56}" height="590" rx="18"/></clipPath>')]
    s.append(f'<rect width="{W}" height="{H}" rx="26" fill="{NIGHT}"/>')
    s.append(f'<rect x="10" y="10" width="{W - 20}" height="{H - 20}" rx="20" fill="none" stroke="{acc}" stroke-opacity="0.5" stroke-width="1.5"/>')
    # portrait field
    s.append(f'<g clip-path="url(#cl_{cid})"><rect x="28" y="28" width="{W - 56}" height="590" fill="{NIGHT2}"/>'
             + stars(W, 620, 70, zlib.crc32(cid.encode()) % 997, opacity=0.4)
             + f'<rect x="28" y="28" width="{W - 56}" height="590" fill="url(#cp_{cid})"/>')
    # background motif per character
    if cid == "bailiff":
        for i, x in enumerate(range(60, 600, 70)):
            s.append(bell(x, 50 + (i % 2) * 30, 40, fill="#2A1C10", opacity=0.6, rope=50))
    elif cid == "baek_dohyun":
        s.append(f'<path d="M40,560 L140,500 L220,520 L320,400 L420,430 L600,220" stroke="{CRIMSON}" stroke-opacity="0.35" stroke-width="3" fill="none"/>')
        for y in range(120, 600, 60):
            s.append(f'<path d="M28,{y} H612" stroke="{VELLUM}" stroke-opacity="0.05"/>')
    elif cid == "wren":
        for x in range(60, 600, 46):
            s.append(f'<path d="M{x},28 V618" stroke="{LILAC}" stroke-opacity="0.08"/>')
    elif cid == "kagami_ren":
        for k in range(6):
            s.append(f'<path d="M{-40 + k * 120},618 L{180 + k * 120},28" stroke="{CYAN}" stroke-opacity="0.07" stroke-width="18"/>')
    elif cid == "oh_geumja":
        for k, r in enumerate((90, 150, 210, 270)):
            s.append(f'<circle cx="320" cy="330" r="{r}" fill="none" stroke="{SAGE}" stroke-opacity="{0.12 - k * 0.02:.2f}" stroke-width="2"/>')
        s.append(f'<path d="M470,560 q20,-30 0,-60 q-20,-30 0,-60" stroke="{VELLUM}" stroke-opacity="0.12" stroke-width="3" fill="none"/>')
    elif cid == "seo_hayun":
        for x in range(70, 600, 38):
            s.append(f'<path d="M{x},28 V618" stroke="{GOLD}" stroke-opacity="0.05"/>')
        s.append(moth_glyph(540, 110, 0.9, opacity=0.6))
    s.append(F.place(cp["fig"]("color"), cp["fx"], cp["fy"], cp["scale"]))
    # floor shadow
    s.append(f'<ellipse cx="{cp["fx"]}" cy="{cp["fy"] + 4}" rx="140" ry="14" fill="#000" opacity="0.5"/>')
    s.append("</g>")
    s.append(frame_corners(28, 28, W - 56, 590, acc, L=26, sw=2.4))
    # class ribbon
    cls = CLASS_LABEL.get(c.get("class"), c.get("kind", "").replace("_", " ").title() or "Tower Officer")
    lvl = f"LV {st['level']}" if st.get("level") else "—"
    s.append(f'<rect x="28" y="580" width="{W - 56}" height="38" fill="{NIGHT}" fill-opacity="0.72"/>')
    s.append(text(46, 606, cls.upper(), 15, acc, SANS, "700", extra='letter-spacing="4"'))
    s.append(text(W - 46, 606, lvl + (f" · AT {st['hour']}" if st.get("hour") else ""), 15, VELLUM, MONO, "700", "end"))
    # name block
    s.append(text(40, 668, c["name"], 34 if len(c["name"]) < 20 else 27, VELLUM, SERIF, "700"))
    s.append(text(W - 40, 668, cp["native"], 20, acc, SERIF, "600", "end"))
    title = canon.title_at(cid, "99:00") if c.get("title_hist") else None
    uw = c.get("underwriter")
    meta = []
    if c.get("age"):
        meta.append(f"Age {c['age']}")
    if title:
        meta.append(f"Title: {title}")
    if uw:
        meta.append(f"Underwriter: {canon.chars[uw['id']]['name']}")
    if cid == "bailiff":
        b = canon.rules["enemies"]["bailiff"]
        meta.append(f"Floor {b['floor']} · {len(b['phases'])} phases · fight clock {b['fight_clock']['duration_seconds']} s")
    s.append(text(40, 696, " · ".join(meta), 13, VELLUM_DIM, SANS))
    # voice line
    s.append(f'<rect x="40" y="712" width="4" height="40" fill="{acc}"/>')
    s.append(text(56, 740, f"“{cp['voice']}”", 19, VELLUM, SERIF, "400", extra='font-style="italic"'))
    # build tradeoff
    s.append(text(40, 784, "BUILD TRADEOFF", 12, acc, SANS, "700", extra='letter-spacing="3"'))
    blk, y = text_block(40, 806, cp["tradeoff"], 70, 14, fill=VELLUM)
    s.append(blk)
    # stat glyphs
    gy = 914
    if st.get("attrs"):
        x = 40
        for k in ("might", "grace", "wit", "resolve"):
            v = st["attrs"][k]
            s.append(f'<rect x="{x}" y="{gy - 22}" width="96" height="34" rx="6" fill="#000" fill-opacity="0.35" stroke="{acc}" stroke-opacity="0.35"/>')
            s.append(text(x + 10, gy, k[:3].upper(), 11, VELLUM_DIM, SANS, "700", extra='letter-spacing="2"'))
            s.append(text(x + 86, gy + 1, v, 18, VELLUM, MONO, "700", "end"))
            x += 104
        s.append(text(W - 40, gy - 4, f"HP {fmt_num(st['hp'])}", 13, SAGE, MONO, "700", "end"))
        if c.get("class") == "scrivener":
            s.append(text(W - 40, gy + 13, f"INK {fmt_num(st['ink'])}", 13, CYAN, MONO, "700", "end"))
    else:
        b = canon.rules["enemies"]["bailiff"]
        s.append(text(40, gy, f"HP {b['hp']} · ARMOUR {b['armor']} · GAVEL {b['attacks']['gavel']['power']}/{b['attacks']['gavel']['interval']}s · TOLL {b['attacks']['bell_toll']['power']}/{b['attacks']['bell_toll']['interval']}s",
                      13, BRONZE, MONO, "700"))
    s.append(text(W / 2, H - 18, "READ BEFORE CLIMBING · VOL. 1", 10, VELLUM_DIM, SANS, "600", "middle", 'letter-spacing="4"'))
    s.append(f'<rect width="{W}" height="{H}" rx="26" filter="url(#grain)"/>')
    s.append(svg_close())
    return write(f"cards/{cid}.svg", "".join(s))


def build(canon):
    files = [card(canon, cid) for cid in COPY]
    # contact sheet
    cols = 4
    sw, sh = W * 0.5, H * 0.5
    rows = (len(COPY) + cols - 1) // cols
    sheet = [svg_open(int(cols * sw + 60), int(rows * sh + 100), "Cast contact sheet")]
    sheet.append(f'<rect width="100%" height="100%" fill="{NIGHT}"/>')
    sheet.append(text(30, 50, "CAST — READ BEFORE CLIMBING, VOL. 1", 22, GOLD, SANS, "700", extra='letter-spacing="5"'))
    for i, cid in enumerate(COPY):
        x = 30 + (i % cols) * sw
        y = 80 + (i // cols) * sh
        sheet.append(f'<image href="{cid}.svg" x="{x}" y="{y}" width="{sw - 12}" height="{sh - 12}"/>')
    sheet.append(svg_close())
    files.append(write("cards/_contact_sheet.svg", "".join(sheet)))
    return files
