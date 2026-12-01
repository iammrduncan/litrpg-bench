"""Diegetic status instruments: the System renders status as a luminous glass CONTRACT.

All numbers are computed from story-engine/data (rules formulas, snapshots, ledger)."""
from .common import (GOLD, GOLD_DEEP, VELLUM, VELLUM_DIM, CYAN, CRIMSON, LILAC, BRONZE, NIGHT, NIGHT2, SAGE,
                     SERIF, SANS, MONO, svg_open, svg_close, text, text_block, esc, seal, frame_corners, glass_panel,
                     gauge, moth_underline, moth_glyph, write, fmt_num, hour_to_min)

SKILL_ORDER = ["signet_pen", "read_the_fine_print", "footnote", "mutual_clause", "strike_through", "cooling_off_period"]


def leader_row(x, y, w, label, value, num, size=17, vcolor=VELLUM, delta=None, leader=True):
    s = text(x, y, f"{num}", size - 3, GOLD, MONO, "700")
    s += text(x + 44, y, label, size, VELLUM, SERIF)
    x1 = x + 44 + len(label) * size * 0.52 + 12
    x2 = x + w - len(str(value)) * (size + 2) * 0.62 - 14 - (50 if delta else 0)
    if leader and x2 > x1 + 10:
        s += f'<line x1="{x1:.0f}" y1="{y - 4}" x2="{x2:.0f}" y2="{y - 4}" stroke="{GOLD}" stroke-opacity="0.35" stroke-dasharray="1 5" stroke-width="1.6"/>'
    s += text(x + w, y, value, size + 2, vcolor, MONO, "700", "end")
    if delta:
        s += text(x + w - 46, y, delta, size - 4, GOLD, MONO, "700", "end", 'filter="url(#glowSoft)"')
    return s


def status_instrument(canon, cid, hour, fname, milestone=False):
    c = canon.chars[cid]
    snap = canon.snapshot(cid, hour=hour)
    a = snap["attributes"]
    prev = None
    snaps = c["snapshots"]
    i = snaps.index(snap)
    if i > 0:
        prev = snaps[i - 1]["attributes"]
    R = canon.rules
    hp = canon.derived(a, "max_hp")
    ink = canon.derived(a, "max_ink")
    regen = canon.derived(a, "ink_regen")
    decay = canon.derived(a, "liability_decay")
    pen = canon.derived(a, "scrivener_basic_power")
    cap = R["liability"]["cap"]
    merit = canon.merit_at(cid, hour)
    title = canon.title_at(cid, hour)
    uw = c.get("underwriter")
    has_uw = uw and hour_to_min(uw["from_hour"]) <= hour_to_min(hour)
    unlocked = canon.skills_unlocked(cid, hour)
    res = canon.terms["hayun_reservation"]

    W, H = 820, 1400
    s = [svg_open(W, H, f"Status instrument — {c['name']} at {hour}",
                  f'<radialGradient id="stHalo" cx="50%" cy="0%" r="80%"><stop offset="0" stop-color="{GOLD}" stop-opacity="0.22"/><stop offset="1" stop-color="{NIGHT}" stop-opacity="0"/></radialGradient>')]
    s.append(f'<rect width="{W}" height="{H}" fill="{NIGHT}"/><rect width="{W}" height="{H}" fill="url(#stHalo)"/>')
    s.append(glass_panel(40, 40, W - 80, H - 80, GOLD))
    # header
    s.append(text(W / 2, 92, "TERMS OF ASCENSION · STATUS INSTRUMENT", 14, GOLD, SANS, "700", "middle", 'letter-spacing="6"'))
    s.append(f'<rect x="80" y="106" width="{W - 160}" height="1.5" fill="url(#goldRule)"/>')
    s.append(text(W / 2, 136, f"Hour {hour} since the Effective Date" + ("  ·  ARC MILESTONE" if milestone else ""), 13, VELLUM_DIM, SANS, "500", "middle", 'letter-spacing="2"'))
    s.append(text(84, 196, c["name"].upper(), 46, VELLUM, SERIF, "700", extra='letter-spacing="3" filter="url(#glowSoft)"'))
    s.append(text(84, 226, f"{c.get('hangul', '')}  ·  Age {c['age']}  ·  Climber of Train 2290", 16, VELLUM_DIM, SERIF))
    # level medallion
    s.append(f'<g transform="translate({W - 140},182)"><circle r="54" fill="{NIGHT}" stroke="{GOLD}" stroke-width="2" filter="url(#glowSoft)"/>'
             f'<circle r="46" fill="none" stroke="{GOLD}" stroke-opacity="0.35" stroke-dasharray="2 4"/>'
             + text(0, -12, "LEVEL", 11, GOLD, SANS, "700", "middle", 'letter-spacing="3"')
             + text(0, 26, snap["level"], 44, VELLUM, SERIF, "700", "middle") + "</g>")
    y = 270
    # §1 Class / Title / Underwriter
    s.append(text(84, y, "§1  STANDING", 13, GOLD, SANS, "700", extra='letter-spacing="4"'))
    y += 34
    s.append(leader_row(84, y, W - 170, "Class", "Scrivener", "1.1"))
    y += 32
    s.append(leader_row(84, y, W - 170, "Title", title or "—", "1.2", vcolor=GOLD))
    y += 32
    if has_uw:
        s.append(leader_row(84, y, W - 170, "Underwriter", canon.chars[uw["id"]]["name"], "1.3", size=15, vcolor=LILAC))
        s.append(moth_underline(W - 86 - len(canon.chars[uw["id"]]["name"]) * 17 * 0.62, W - 86, y + 8))
    else:
        s.append(leader_row(84, y, W - 170, "Underwriter", "none — Clause 4", "1.3", vcolor=CRIMSON))
    y += 32
    if not milestone:
        blk, _ = text_block(128, y + 6, f"Reservation entered {res['entered_hour']}:58 — “{res['text']}”", 78, 14, fill=VELLUM, extra='font-style="italic"')
        s.append(blk)
        y += 56
    else:
        s.append(leader_row(84, y, W - 170, "Prior title", canon.chars[cid]["title_hist"][0]["title"], "1.4", size=15, vcolor=VELLUM_DIM))
        y += 40
    # §2 Attributes
    s.append(text(84, y, "§2  VESTED ATTRIBUTES  (Clause 19 — survive rescission)", 13, GOLD, SANS, "700", extra='letter-spacing="3"'))
    y += 34
    labels = {"might": "Might", "grace": "Grace", "wit": "Wit", "resolve": "Resolve"}
    for k_i, k in enumerate(("might", "grace", "wit", "resolve")):
        d = None
        if milestone and prev and a[k] != prev[k]:
            d = f"+{a[k] - prev[k]}"
        s.append(leader_row(84, y, W - 170, labels[k], a[k], f"2.{k_i + 1}", delta=d, leader=False))
        # pip bar
        for p in range(15):
            s.append(f'<rect x="{360 + p * 14}" y="{y - 13}" width="9" height="9" rx="2" fill="{GOLD if p < a[k] else "none"}" fill-opacity="{0.85 if p < a[k] else 0}" stroke="{GOLD}" stroke-opacity="0.3"/>')
        y += 32
    # §3 Gauges
    y += 14
    s.append(text(84, y, "§3  GAUGES", 13, GOLD, SANS, "700", extra='letter-spacing="4"'))
    y += 40
    gw = W - 170
    s.append(gauge(84, y, gw, 14, 1.0, "sageBar", "VITALITY", f"{fmt_num(hp)} / {fmt_num(hp)}", SAGE))
    y += 52
    s.append(gauge(84, y, gw, 14, 1.0, "cyanBar", "INK — the cost", f"{fmt_num(ink)} / {fmt_num(ink)}  ·  +{fmt_num(regen)}/s", CYAN))
    y += 52
    s.append(gauge(84, y, gw, 14, 0.0, "crimBar", "LIABILITY — the weakness", f"0 / {cap}  ·  −{fmt_num(decay)}/s", CRIMSON))
    s.append(text(84 + gw, y + 34, f"At {cap}: DEFAULT (Clause 29) — clauses void, stun {fmt_num(R['liability']['default']['stun_seconds'])} s, Ink garnished {fmt_num(R['liability']['default']['ink_regen_frozen_seconds'])} s", 12, CRIMSON, SANS, "500", "end", 'opacity="0.85"'))
    y += 70
    nxt = canon.level_cost(snap["level"])
    s.append(gauge(84, y, gw, 14, min(1.0, merit / nxt), "goldBar", "MERIT — consideration (Clause 12)", f"{merit}  ·  next level {nxt}", GOLD))
    y += 54
    # §4 Clauses held
    s.append(text(84, y, "§4  CLAUSES HELD", 13, GOLD, SANS, "700", extra='letter-spacing="4"'))
    y += 30
    for k_i, sk in enumerate([x for x in SKILL_ORDER if x in unlocked]):
        sd = R["skills"][sk]
        ink_c = sd.get("ink", 0)
        li = sd.get("liability", 0)
        cd = sd.get("cooldown", 0)
        bits = []
        if ink_c:
            bits.append(("INK " + str(ink_c), CYAN))
        if li:
            bits.append(("LIAB +" + str(li), CRIMSON))
        if cd:
            bits.append((f"CD {fmt_num(cd)}s", VELLUM_DIM))
        if sd.get("mutual"):
            bits.append(("MUTUAL", LILAC))
        if sd.get("consumes_item"):
            bits.append(("VELLUM ×1", GOLD))
        if sd.get("uses"):
            bits.append((f"ONCE", GOLD))
        s.append(text(84, y, f"4.{k_i + 1}", 13, GOLD, MONO, "700"))
        s.append(text(128, y, sd["name"], 17, VELLUM, SERIF, "600"))
        bx = W - 86
        for label, col in reversed(bits):
            wpx = len(label) * 7.6 + 16
            bx -= wpx
            s.append(f'<rect x="{bx:.0f}" y="{y - 15}" width="{wpx:.0f}" height="21" rx="4" fill="{col}" fill-opacity="0.12" stroke="{col}" stroke-opacity="0.6"/>')
            s.append(text(bx + wpx / 2, y, label, 11, col, MONO, "700", "middle"))
            bx -= 6
        y += 30
    # signature block (seed S01)
    yb = H - 150
    s.append(f'<line x1="84" y1="{yb}" x2="360" y2="{yb}" stroke="{VELLUM}" stroke-opacity="0.5"/>')
    s.append(text(84, yb + 22, "For the Climber: 서하윤 (with reservations)", 13, VELLUM_DIM, SERIF, extra='font-style="italic"'))
    s.append(f'<line x1="440" y1="{yb}" x2="{W - 86}" y2="{yb}" stroke="{VELLUM}" stroke-opacity="0.5" stroke-dasharray="4 6"/>')
    s.append(text(440, yb + 22, f"For the Tower: {canon.terms['signature_block']['tower'].lower()}", 13, CRIMSON, SERIF, extra='font-style="italic"'))
    s.append(seal(W - 130, H - 230, 52, "RSV" if not milestone else "LV5", CRIMSON if not milestone else GOLD_DEEP,
                  "RESERVED" if not milestone else "VESTED"))
    if milestone:
        s.append(moth_glyph(110, H - 222, 0.9))
        s.append(text(146, H - 216, "[〈The Moth Who Reads by Candlelight〉 has underlined this passage twice.]", 13, LILAC, SERIF, extra='font-style="italic"'))
    else:
        s.append(text(84, H - 216, "— somewhere far above, someone underlines a line in the margin.", 13, LILAC, SERIF, extra='font-style="italic" opacity="0.7"'))
    s.append(f'<rect width="{W}" height="{H}" filter="url(#grain)"/>')
    s.append(svg_close())
    return write(f"status/{fname}", "".join(s))


def ren_schedule_b(canon):
    c = canon.chars["kagami_ren"]
    snap = c["snapshots"][-1]
    a = snap["attributes"]
    R = canon.rules
    cl7 = canon.clauses[7]
    W, H = 820, 1100
    PAPER = "#EFE4C8"
    INKD = "#2A2116"
    s = [svg_open(W, H, "Kagami Ren — Schedule B (Oathblade), Clause 7")]
    s.append(f'<rect width="{W}" height="{H}" fill="{NIGHT}"/>')
    # luminous vellum sheet, slightly rotated, glowing edge
    s.append(f'<g transform="rotate(-1.2 410 550)">')
    s.append(f'<rect x="70" y="60" width="{W - 140}" height="{H - 120}" rx="6" fill="{GOLD}" opacity="0.35" filter="url(#bloom)"/>')
    s.append(f'<rect x="70" y="60" width="{W - 140}" height="{H - 120}" rx="6" fill="{PAPER}"/>')
    s.append(f'<rect x="70" y="60" width="{W - 140}" height="{H - 120}" rx="6" fill="url(#ruled)" opacity="0.9"/>')
    s.append(f'<rect x="88" y="78" width="{W - 176}" height="{H - 156}" rx="3" fill="none" stroke="{INKD}" stroke-opacity="0.5"/>')
    s.append(text(W / 2, 128, "SCHEDULE B", 15, INKD, SANS, "700", "middle", 'letter-spacing="8"'))
    s.append(text(W / 2, 170, "OATHBLADE", 40, INKD, SERIF, "700", "middle", 'letter-spacing="6"'))
    s.append(text(W / 2, 198, "to the Terms of Ascension — Floors One through Three", 15, INKD, SERIF, "400", "middle", 'font-style="italic"'))
    y = 250
    rows = [
        ("B.1", "Vow Edge", f"Each consecutive strike adds +{int(R['skills']['vow_edge']['engagement_bonus_per_stack'] * 100)}% (max {R['skills']['vow_edge']['engagement_max_stacks']})."),
        ("B.2", "Oathblade's Bearing", f"The Vanguard is armoured ({R['class_traits']['oathblade']['armor']}) so that B.7 may be survived."),
        ("B.4", "Unbroken Line", f"Halves damage taken for {fmt_num(R['skills']['unbroken_line']['effect']['duration'])} s; recovers in {fmt_num(R['skills']['unbroken_line']['cooldown'])} s."),
    ]
    for num, title, body in rows:
        s.append(text(120, y, num, 14, INKD, MONO, "700"))
        s.append(text(172, y, title, 19, INKD, SERIF, "700"))
        blk, _ = text_block(172, y + 24, body, 64, 15, fill=INKD)
        s.append(blk)
        y += 76
    # Clause 7 — the cage
    s.append(f'<rect x="104" y="{y - 10}" width="{W - 208}" height="210" fill="{CRIMSON}" fill-opacity="0.08" stroke="{CRIMSON}" stroke-width="2"/>')
    s.append(text(120, y + 22, "B.7", 16, CRIMSON, MONO, "700"))
    s.append(text(172, y + 22, "Engagement", 22, CRIMSON, SERIF, "700"))
    parts = cl7["text"].split(". ")
    s.append(text(172, y + 62, parts[0] + ".", 20, INKD, SERIF, "600"))
    blk, yy = text_block(172, y + 98, parts[1], 58, 18, fill=INKD)
    s.append(blk)
    # Ha-yun's gold pen annotation: underline "ten heartbeats" + margin note
    s.append(f'<path d="M408,{y + 124} q60,6 150,-2" stroke="{GOLD_DEEP}" stroke-width="3" fill="none" stroke-linecap="round"/>')
    s.append(f'<path d="M560,{y + 120} C640,{y + 90} 660,{y + 40} 690,{y + 20}" stroke="{GOLD_DEEP}" stroke-width="1.6" fill="none" stroke-dasharray="4 4"/>')
    s.append(text(600, y + 12, "ten heartbeats — HIS.", 15, GOLD_DEEP, SERIF, "700", extra='font-style="italic"'))
    s.append(text(600, y + 32, "Not the foe's. Not mine.", 14, GOLD_DEEP, SERIF, "400", extra='font-style="italic"'))
    s.append(text(172, y + 182, f"Read in full by Seo Ha-yun at {cl7['revealed_hour']}, the Drowned Arcade.", 13, INKD, SANS, "500", extra='opacity="0.7"'))
    y += 250
    # acceptance + stats
    s.append(text(120, y, "ACCEPTANCE", 13, INKD, SANS, "700", extra='letter-spacing="4"'))
    s.append(text(120, y + 30, "Accepted by tap at 00:00:0.8 — First to Accept. Not read.", 17, INKD, SERIF, "400", extra='font-style="italic"'))
    y += 70
    hp = canon.derived(a, "max_hp")
    pw = canon.derived(a, "oathblade_basic_power")
    stats = [("LEVEL", snap["level"]), ("MIGHT", a["might"]), ("GRACE", a["grace"]), ("RESOLVE", a["resolve"]),
             ("HP", fmt_num(hp)), ("EDGE", fmt_num(pw))]
    x = 120
    for lab, v in stats:
        s.append(f'<rect x="{x}" y="{y}" width="88" height="56" rx="4" fill="none" stroke="{INKD}" stroke-opacity="0.5"/>')
        s.append(text(x + 44, y + 20, lab, 10, INKD, SANS, "700", "middle", 'letter-spacing="2"'))
        s.append(text(x + 44, y + 46, v, 22, INKD, MONO, "700", "middle"))
        x += 98
    y += 100
    s.append(text(120, y, f"[〈The Lighthouse That Lost Its Sea〉 reports fog over its favourite.]", 14, "#5A4A7A", SERIF, extra='font-style="italic"'))
    s.append(seal(W - 170, H - 150, 46, "B7", CRIMSON, "NO RETREAT"))
    s.append("</g>")
    s.append(svg_close())
    return write("status/ren_schedule_b_clause7.svg", "".join(s))


def delta_windows(canon):
    led = canon.ledger["seo_hayun"]["events"]
    rows = []
    prev_bal = canon.ledger["seo_hayun"]["start_balance"]
    for e in led:
        if e["kind"] == "level":
            # pair with preceding gain into a single Delta-Window, as the prose does
            rows.append((e["hour"], f"Merit {prev_bal} → {e['balance']}", f"Level {e['level_from']} → {e['level_to']}", GOLD, e["note"]))
        elif e["kind"] in ("restitution", "ex_gratia", "underwriting"):
            tag = {"restitution": "Restitution · Clause 31", "ex_gratia": "Ex gratia · Clause 40", "underwriting": "Underwritten"}[e["kind"]]
            col = {"restitution": CRIMSON, "ex_gratia": GOLD, "underwriting": LILAC}[e["kind"]]
            rows.append((e["hour"], f"Merit {prev_bal} → {e['balance']}", tag, col, e["note"]))
        prev_bal = e["balance"]
    W = 980
    H = 120 + len(rows) * 96
    s = [svg_open(W, H, "Delta-Windows — Seo Ha-yun's ledger in prose form")]
    s.append(f'<rect width="{W}" height="{H}" fill="{NIGHT}"/>')
    s.append(text(40, 56, "DELTA-WINDOWS", 20, GOLD, SANS, "700", extra='letter-spacing="6"'))
    s.append(text(40, 82, "What the prose shows instead of a stat wall: what changed, from what, to what. Rendered from story-engine/data/ledger.json.", 14, VELLUM_DIM, SANS))
    y = 120
    for hour, a, b, col, note in rows:
        s.append(f'<g transform="translate(40,{y})">'
                 f'<rect width="{W - 80}" height="66" rx="33" fill="url(#glass)" stroke="{col}" stroke-opacity="0.7" stroke-width="1.4" filter="url(#glowSoft)"/>'
                 f'<rect x="4" y="4" width="{W - 88}" height="58" rx="29" fill="none" stroke="{col}" stroke-opacity="0.18"/>'
                 + text(34, 42, "[Ledger:", 20, col, MONO, "700")
                 + text(150, 42, a, 22, VELLUM, MONO, "700")
                 + text(400, 42, "·", 22, col, MONO, "700")
                 + text(426, 42, b, 20, col, MONO, "700")
                 + text(W - 120, 42, "]", 20, col, MONO, "700", "end")
                 + text(W - 140, 24, hour, 12, VELLUM_DIM, MONO, "500", "end")
                 + "</g>")
        s.append(text(80, y + 84, note, 12, VELLUM_DIM, SERIF, extra='font-style="italic"'))
        y += 96
    s.append(svg_close())
    return write("status/delta_windows.svg", "".join(s))


def notices(canon):
    R = canon.rules
    c27, c28, c29 = canon.clauses[27], canon.clauses[28], canon.clauses[29]
    dd = R["liability"]["default"]
    dh = canon.ledger["baek_dohyun"]["events"]
    pool = next(e for e in dh if e["kind"] == "fee_pool")
    W, H = 1000, 1260
    s = [svg_open(W, H, "System notices — Settlement, Default, Underwriter marginalia, Auditor balance")]
    s.append(f'<rect width="{W}" height="{H}" fill="{NIGHT}"/>')

    def window(x, y, w, h, col, kicker, title, body, footer=None, width_chars=78):
        out = glass_panel(x, y, w, h, col)
        out += f'<rect x="{x}" y="{y}" width="6" height="{h}" fill="{col}" opacity="0.9"/>'
        out += text(x + 32, y + 40, kicker, 12, col, SANS, "700", extra='letter-spacing="4"')
        out += text(x + 32, y + 78, title, 28, VELLUM, SERIF, "700", extra='filter="url(#glowSoft)"')
        blk, yy = text_block(x + 32, y + 114, body, width_chars, 16, fill=VELLUM)
        out += blk
        if footer:
            out += text(x + 32, y + h - 26, footer, 13, col, MONO, "700")
        return out

    s.append(window(50, 50, W - 100, 250, GOLD, f"NOTICE OF SETTLEMENT · CLAUSES {c27['n']} & {c28['n']}",
                    "Ascension Fee: 300 Merit", c27["text"] + " " + c28["text"],
                    f"POSTED 12:00 · NIGHT MARKET OF SMALL HOURS · SETTLEMENT AT HOUR {R['settlement_hour']}"))
    s.append(window(50, 340, W - 100, 270, CRIMSON, f"CLAUSE {c29['n']} · SCHEDULE {c29.get('schedule', 'S')}",
                    "DEFAULT", c29["text"] + f" Effect: stunned {fmt_num(dd['stun_seconds'])} s · Ink regeneration frozen {fmt_num(dd['ink_regen_frozen_seconds'])} s · Liability reset to {dd['liability_after_default']}.",
                    f"LIABILITY {R['liability']['cap']} / {R['liability']['cap']}"))
    # crimson gauge pinned at cap
    s.append(f'<rect x="{W - 420}" y="{340 + 230}" width="340" height="12" rx="6" fill="url(#crimBar)" filter="url(#glow)"/>')
    # Moth marginalia window
    s.append(glass_panel(50, 650, W - 100, 260, LILAC))
    s.append(text(82, 690, "UNDERWRITER MARGINALIA", 12, LILAC, SANS, "700", extra='letter-spacing="4"'))
    s.append(moth_glyph(110, 752, 1.1))
    s.append(text(160, 742, "[〈The Moth Who Reads by Candlelight〉 has underlined this passage.]", 19, LILAC, SERIF, extra='font-style="italic"'))
    c0 = canon.clauses[0]
    s.append(text(160, 800, f"Clause {c0['n']}. {c0['text']}", 22, VELLUM, SERIF, "600"))
    s.append(moth_underline(160, 760, 812, "(twice)", 772, 806))
    s.append(text(160, 852, "The Moth never speaks. It underlines, and occasionally presses a flower between the pages.", 14, VELLUM_DIM, SERIF, extra='font-style="italic"'))
    s.append(f'<path d="M820,860 q10,-24 26,-30 q-6,20 -26,30 Z M846,830 q16,4 24,22 q-18,-2 -24,-22 Z" fill="{LILAC}" opacity="0.55"/>')
    # Auditor
    s.append(window(50, 950, W - 100, 260, BRONZE, "UNDERWRITER MESSAGE · 〈THE AUDITOR OF BURNING ACCOUNTS〉",
                    "Line Two Mutual: position reviewed.",
                    "[〈The Auditor of Burning Accounts〉 notes that sentiment is not an asset class. It approves of your discipline. "
                    "It reminds you that every account it underwrites will one day be closed.]",
                    f"BALANCE: {pool['balance']} MERIT · ASSIGNED OBLIGATIONS OUTSTANDING · BALANCE NEVER ZERO"))
    s.append(svg_close())
    return write("status/system_notices.svg", "".join(s))


def build(canon):
    return [
        status_instrument(canon, "seo_hayun", "00:04", "hayun_status_0004_L1.svg", milestone=False),
        status_instrument(canon, "seo_hayun", "73:00", "hayun_status_7300_L5_milestone.svg", milestone=True),
        ren_schedule_b(canon),
        delta_windows(canon),
        notices(canon),
    ]
