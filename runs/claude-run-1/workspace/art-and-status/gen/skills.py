"""Skill cards (Scrivener clauses) and relic/item cards — numbers from system_rules.json and world.json."""
import math

from .common import (GOLD, GOLD_DEEP, VELLUM, VELLUM_DIM, CYAN, CRIMSON, LILAC, BRONZE, NIGHT, NIGHT2, SAGE,
                     SERIF, SANS, MONO, svg_open, svg_close, text, text_block, esc, seal, frame_corners, glass_panel,
                     write, fmt_num, stars)

W, H = 460, 700

TRIAD = {
    # Sanderson's three levers, stated per clause (Design Principle 3)
    "read_the_fine_print": ("Ink only — the cheapest clause she owns.",
                            "None; but it reveals only what is written.",
                            "Must see the target. Cannot reveal what was never drafted."),
    "footnote": ("Ink, and Liability that lingers.",
                 "Mutuality: her own next hit taken is magnified too.",
                 "One blow. The note is consumed by whoever lands first."),
    "mutual_clause": ("Heavy Ink; heavy Liability.",
                      "Binds her: she cannot strike either.",
                      "Third parties are not bound — the window belongs to her allies."),
    "strike_through": ("Ink, Liability, and a page of Blank Vellum.",
                       "Liability spike invites Default.",
                       "Voids a written mechanic. Cannot void what is not on paper."),
    "cooling_off_period": ("Her last page of vellum and six uninterrupted seconds.",
                           "A Registrar must witness — and witnessing is Breach.",
                           "Restores BOTH parties: every climber's Merit returns to the Tower."),
}


def emblem(sk, cx, cy, col):
    o = [f'<circle cx="{cx}" cy="{cy}" r="74" fill="{NIGHT}" stroke="{col}" stroke-width="2" filter="url(#glowSoft)"/>',
         f'<circle cx="{cx}" cy="{cy}" r="64" fill="none" stroke="{col}" stroke-opacity="0.3" stroke-dasharray="2 5"/>']
    if sk == "read_the_fine_print":
        for i in range(5):
            o.append(f'<path d="M{cx - 40},{cy - 26 + i * 12} H{cx + 26 - (i % 2) * 14}" stroke="{VELLUM}" stroke-opacity="0.5" stroke-width="2"/>')
        o.append(f'<circle cx="{cx + 6}" cy="{cy - 4}" r="22" fill="{col}" fill-opacity="0.15" stroke="{col}" stroke-width="3"/>')
        o.append(f'<path d="M{cx + 22},{cy + 12} L{cx + 42},{cy + 32}" stroke="{col}" stroke-width="6" stroke-linecap="round"/>')
        o.append(f'<path d="M{cx - 6},{cy - 6} H{cx + 18}" stroke="{GOLD}" stroke-width="2.4"/>')
    elif sk == "footnote":
        o.append(text(cx, cy + 30, "†", 96, col, SERIF, "700", "middle", 'filter="url(#glowSoft)"'))
        o.append(text(cx + 34, cy - 18, "1", 26, VELLUM, SERIF, "700", "middle"))
        o.append(f'<path d="M{cx - 44},{cy + 46} H{cx + 44}" stroke="{col}" stroke-opacity="0.5"/>')
    elif sk == "mutual_clause":
        o.append(f'<circle cx="{cx - 18}" cy="{cy}" r="28" fill="none" stroke="{col}" stroke-width="5"/>')
        o.append(f'<circle cx="{cx + 18}" cy="{cy}" r="28" fill="none" stroke="{GOLD}" stroke-width="5"/>')
        o.append(f'<path d="M{cx - 4},{cy - 26} A28,28 0 0 1 {cx - 4},{cy + 26}" stroke="{col}" stroke-width="5" fill="none"/>')
        o.append(text(cx, cy + 58, "STAY", 12, VELLUM, SANS, "700", "middle", 'letter-spacing="4"'))
    elif sk == "strike_through":
        for i in range(3):
            o.append(text(cx, cy - 16 + i * 22, ["LIEN", "COLLATERAL", "§ 27"][i], 15, VELLUM, SERIF, "700", "middle", 'opacity="0.7"'))
        o.append(f'<path d="M{cx - 54},{cy + 4} L{cx + 54},{cy - 14}" stroke="{col}" stroke-width="6" stroke-linecap="round" filter="url(#glow)"/>')
    elif sk == "cooling_off_period":
        for i in range(72):
            a = i / 72 * math.tau - math.pi / 2
            r1 = 50 if i % 6 == 0 else 55
            o.append(f'<line x1="{cx + r1 * math.cos(a):.1f}" y1="{cy + r1 * math.sin(a):.1f}" x2="{cx + 60 * math.cos(a):.1f}" y2="{cy + 60 * math.sin(a):.1f}" stroke="{col}" stroke-width="{1.6 if i % 6 == 0 else 0.7}"/>')
        o.append(f'<path d="M{cx},{cy} L{cx},{cy - 44}" stroke="{VELLUM}" stroke-width="3"/>')
        o.append(f'<path d="M{cx},{cy} L{cx - 7},{cy - 40}" stroke="{CRIMSON}" stroke-width="2"/>')
        o.append(text(cx, cy + 30, "72", 22, GOLD, SERIF, "700", "middle"))
    elif sk == "signet_pen":
        o.append(f'<path d="M{cx - 30},{cy + 40} L{cx + 24},{cy - 36} L{cx + 34},{cy - 28} L{cx - 20},{cy + 48} Z" fill="#1A1A1A" stroke="{col}" stroke-width="2"/>')
        o.append(f'<path d="M{cx + 24},{cy - 36} L{cx + 40},{cy - 56} L{cx + 34},{cy - 28} Z" fill="{col}"/>')
    return "".join(o)


def first_use(canon, sk):
    for u in canon.chars["seo_hayun"].get("skill_first_use", []):
        if u["skill"] == sk:
            return u["hour"]
    return None


def skill_card(canon, sk):
    R = canon.rules
    sd = R["skills"][sk]
    col = {"read_the_fine_print": CYAN, "footnote": GOLD, "mutual_clause": LILAC, "strike_through": CRIMSON,
           "cooling_off_period": GOLD}[sk]
    s = [svg_open(W, H, f"Skill card — {sd['name']}")]
    s.append(f'<rect width="{W}" height="{H}" rx="22" fill="{NIGHT}"/>' + stars(W, H, 40, len(sk) * 7, opacity=0.3))
    s.append(glass_panel(22, 22, W - 44, H - 44, col, rx=16))
    s.append(text(W / 2, 64, ("UNIQUE · " if sd["kind"] == "unique" else "CLAUSE · ") + "SCRIVENER", 12, col, SANS, "700", "middle", 'letter-spacing="5"'))
    s.append(emblem(sk, W / 2, 160, col))
    nm = sd["name"].split(" (")
    s.append(text(W / 2, 278, nm[0], 30 if len(nm[0]) < 18 else 25, VELLUM, SERIF, "700", "middle", 'filter="url(#glowSoft)"'))
    if len(nm) > 1:
        s.append(text(W / 2, 302, nm[1].rstrip(")"), 15, col, SERIF, "400", "middle", 'font-style="italic"'))
    # cost chips
    chips = [("INK", str(sd.get("ink", 0)), CYAN), ("LIABILITY", f"+{sd.get('liability', 0)}", CRIMSON),
             ("COOLDOWN", f"{fmt_num(sd.get('cooldown', 0))}s" if sd.get("cooldown") else "—", VELLUM_DIM),
             ("UNLOCK", f"LV {sd['unlock_level']}", GOLD)]
    if sk == "cooling_off_period":
        chips[2] = ("CHANNEL", f"{fmt_num(sd['channel_seconds'])}s", VELLUM_DIM)
        chips[0] = ("USES", str(sd["uses"]), CYAN)
    x = 44
    cw = (W - 88 - 18) / 4
    for lab, v, c in chips:
        s.append(f'<rect x="{x:.0f}" y="324" width="{cw:.0f}" height="58" rx="6" fill="{c}" fill-opacity="0.08" stroke="{c}" stroke-opacity="0.55"/>')
        s.append(text(x + cw / 2, 344, lab, 9.5, c, SANS, "700", "middle", 'letter-spacing="2"'))
        s.append(text(x + cw / 2, 370, v, 19, VELLUM, MONO, "700", "middle"))
        x += cw + 6
    # effect text
    blk, y = text_block(44, 414, sd.get("_text", ""), 50, 14.5, fill=VELLUM, extra='font-style="italic"')
    s.append(blk)
    # triad
    y = max(y + 6, 492)
    for lab, line, c in zip(("COST", "WEAKNESS", "LIMITATION"), TRIAD[sk], (CYAN, CRIMSON, GOLD)):
        s.append(text(44, y, lab, 10.5, c, SANS, "700", extra='letter-spacing="3"'))
        blk, y2 = text_block(140, y, line, 40, 13.5, fill=VELLUM)
        s.append(blk)
        y = y2 + 8
    tags = []
    if sd.get("mutual"):
        tags.append(("MUTUAL — BINDS CASTER", LILAC))
    if sd.get("consumes_item"):
        tags.append(("CONSUMES BLANK VELLUM", GOLD))
    if sd.get("requires_cosigner"):
        tags.append(("REQUIRES REGISTRAR", CRIMSON))
    tx = 44
    for t, c in tags:
        wpx = len(t) * 6.6 + 20
        s.append(f'<rect x="{tx:.0f}" y="{H - 92}" width="{wpx:.0f}" height="22" rx="11" fill="{c}" fill-opacity="0.14" stroke="{c}"/>')
        s.append(text(tx + wpx / 2, H - 77, t, 9.5, c, SANS, "700", "middle", 'letter-spacing="1"'))
        tx += wpx + 6
    fu = first_use(canon, sk)
    s.append(text(W / 2, H - 44, f"First invoked in Book 1 at hour {fu}" if fu else "", 11, VELLUM_DIM, MONO, "500", "middle"))
    s.append(svg_close())
    return write(f"skills/{sk}.svg", "".join(s))


def item_card(canon, iid, emb_col):
    it = canon.items[iid]
    s = [svg_open(W, H, f"Item card — {it['name']}")]
    s.append(f'<rect width="{W}" height="{H}" rx="22" fill="{NIGHT}"/>')
    s.append(glass_panel(22, 22, W - 44, H - 44, emb_col, rx=16))
    s.append(text(W / 2, 64, f"{it['kind'].upper()} · {canon.chars[it['owner']]['name'].upper()}", 11, emb_col, SANS, "700", "middle", 'letter-spacing="4"'))
    cx, cy = W / 2, 165
    s.append(f'<circle cx="{cx}" cy="{cy}" r="78" fill="{emb_col}" opacity="0.18" filter="url(#bloom)"/>')
    if iid == "blank_vellum":
        for k in range(3):
            s.append(f'<rect x="{cx - 46 + k * 8}" y="{cy - 60 + k * 6}" width="84" height="112" rx="3" fill="{VELLUM}" fill-opacity="{0.55 + k * 0.2:.2f}" stroke="{GOLD}" transform="rotate({-8 + k * 6} {cx} {cy})"/>')
        for i in range(6):
            s.append(f'<path d="M{cx - 26},{cy - 30 + i * 14} H{cx + 34}" stroke="{GOLD_DEEP}" stroke-opacity="0.5"/>')
    elif iid == "signet_pen":
        s.append(emblem("signet_pen", cx, cy, GOLD))
    elif iid == "geumja_rice_ball":
        for k, (dx, dy) in enumerate(((-40, 18), (0, -10), (40, 18))):
            px, py = cx + dx, cy + dy
            s.append(f'<path d="M{px},{py - 38} C{px + 30},{py - 20} {px + 40},{py + 22} {px + 24},{py + 30} L{px - 24},{py + 30} C{px - 40},{py + 22} {px - 30},{py - 20} {px},{py - 38} Z" fill="#F4F1E8" stroke="{SAGE}" stroke-width="2"/>')
            s.append(f'<rect x="{px - 20}" y="{py + 6}" width="40" height="24" fill="#1C2A20" stroke="{SAGE}" stroke-opacity="0.6"/>')
            s.append(f'<circle cx="{px - 6}" cy="{py - 12}" r="1.6" fill="#333"/><circle cx="{px + 8}" cy="{py - 4}" r="1.6" fill="#333"/>')
    s.append(text(W / 2, 284, it["name"], 26 if len(it["name"]) < 20 else 20, VELLUM, SERIF, "700", "middle", 'filter="url(#glowSoft)"'))
    y = 320
    if it.get("desc"):
        blk, y = text_block(44, y, it["desc"], 50, 14.5, fill=VELLUM, extra='font-style="italic"')
        s.append(blk)
    # depletion ledger
    y += 14
    s.append(text(44, y, "CANON LEDGER", 11, emb_col, SANS, "700", extra='letter-spacing="4"'))
    y += 12
    count = 0
    ev = it["events"]
    bar_x, bar_w = 44, W - 88
    for e in ev:
        count += e["delta"]
        y += 34
        dcol = SAGE if e["delta"] > 0 else CRIMSON
        s.append(text(44, y, e["hour"], 13, VELLUM_DIM, MONO, "700"))
        s.append(text(110, y, f"{'+' if e['delta'] > 0 else '−'}{abs(e['delta'])}", 14, dcol, MONO, "700"))
        note = e.get("note", "")
        s.append(text(150, y, note[:40] + ("…" if len(note) > 40 else ""), 12.5, VELLUM, SERIF))
        s.append(text(W - 44, y, f"= {count}", 14, emb_col, MONO, "700", "end"))
    # remaining pips
    y += 40
    peak = max(1, max(sum(e["delta"] for e in ev[:k + 1]) for k in range(len(ev))))
    s.append(text(44, y, "HELD AT END OF BOOK 1", 10, VELLUM_DIM, SANS, "700", extra='letter-spacing="3"'))
    for p in range(peak):
        s.append(f'<rect x="{W - 44 - (peak - p) * 22}" y="{y - 13}" width="16" height="16" rx="3" fill="{emb_col if p < count else "none"}" stroke="{emb_col}" stroke-opacity="0.6"/>')
    if iid == "blank_vellum":
        uses = [k for k, v in canon.rules["skills"].items() if v.get("consumes_item") == "blank_vellum"]
        s.append(text(W / 2, H - 50, "Consumed by: " + ", ".join(canon.rules["skills"][u]["name"] for u in uses), 11.5, GOLD, SANS, "600", "middle"))
    if iid == "geumja_rice_ball":
        rb = canon.rules["skills"]["rice_ball"]
        s.append(text(W / 2, H - 50, f"Each restores {rb['heal']} Vitality · thrown every {fmt_num(rb['cooldown'])} s at most", 11.5, SAGE, SANS, "600", "middle"))
    if iid == "signet_pen":
        a = canon.snapshot("seo_hayun", level=4)["attributes"]
        s.append(text(W / 2, H - 50, f"Basic strike power at Level 4: {fmt_num(canon.derived(a, 'scrivener_basic_power'))} — genuinely bad.", 11.5, GOLD, SANS, "600", "middle"))
    s.append(svg_close())
    return write(f"items/{iid}.svg", "".join(s))


def build(canon):
    files = [skill_card(canon, k) for k in TRIAD]
    files.append(item_card(canon, "blank_vellum", GOLD))
    files.append(item_card(canon, "signet_pen", GOLD))
    files.append(item_card(canon, "geumja_rice_ball", SAGE))
    return files
