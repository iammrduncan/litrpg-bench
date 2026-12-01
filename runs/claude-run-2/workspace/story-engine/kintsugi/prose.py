"""Manuscript checks: the prose must agree with the canon ledger.

* Every Delta-Window line ("Gilt −4 → 17", "Value +20 → 32") is parsed.
* Each line's arithmetic must hold against the running balance.
* The sequence of deltas must equal the canonical timeline sequence, in order,
  and each delta must sit in the chapter the timeline assigns it to.
* Characters may not be named before their introduction chapter.
* Placeholder / stub markers are forbidden.
* Full STATUS windows are budgeted (Design Principle 8).
* Seeds must be physically planted (keyword present) in their planting chapter.
"""
from __future__ import annotations

import re
from pathlib import Path

from .canon import WORKSPACE, Canon
from .replay import Finding

DELTA_RE = re.compile(r"\b(Gilt|Value)\s*([+\-−])\s*(\d+)\s*→\s*(\d+)")
STATUS_RE = re.compile(r"\[\s*STATUS\s*—", re.IGNORECASE)
PLACEHOLDER_RE = re.compile(r"\[TODO\]|\bTODO\b|\bTBD\b|\[Insert|\[Rest of|\.\.\.continued|lorem ipsum", re.IGNORECASE)

MANUSCRIPTS = {
    "webnovel": WORKSPACE / "writing" / "webnovel",
    "novel": WORKSPACE / "writing" / "novel",
}


def chapter_files(kind: str) -> list[Path]:
    d = MANUSCRIPTS[kind]
    return sorted(d.glob("*.md")) if d.exists() else []


def extract_deltas(text: str) -> list[tuple[str, int, int]]:
    clean = text.replace("*", "")
    out = []
    for m in DELTA_RE.finditer(clean):
        sign = -1 if m.group(2) in "-−" else 1
        out.append((m.group(1).lower(), sign * int(m.group(3)), int(m.group(4))))
    return out


def word_count(text: str) -> int:
    return len(re.findall(r"[A-Za-z0-9'’\-]+|[぀-ヿ一-鿿]", text))


def check_manuscript(canon: Canon, kind: str) -> tuple[dict, list[Finding]]:
    findings: list[Finding] = []
    files = chapter_files(kind)
    stats = {"kind": kind, "chapters": len(files), "words": 0, "per_chapter": {}, "full_status_windows": 0}
    if not files:
        findings.append(Finding(f"{kind}:present", False, f"no chapters in {MANUSCRIPTS[kind]}"))
        return stats, findings

    # chapter-only directory contents
    d = MANUSCRIPTS[kind]
    stray = [p.name for p in d.iterdir() if not (p.suffix == ".md" and re.fullmatch(r"\d\d", p.stem))]
    findings.append(Finding(f"{kind}:chapter-only-dir", not stray, f"stray files: {stray}" if stray else "only NN.md chapter files"))

    expected_stems = [c["stem"] for c in canon.meta["chapters"][kind]]
    actual_stems = [p.stem for p in files]
    findings.append(Finding(f"{kind}:chapter-list", actual_stems == expected_stems, f"{actual_stems}"))

    # canonical delta sequence for this manuscript (with chapter assignment)
    canon_seq = []
    for ev in canon.events:
        stem = ev.get("wn" if kind == "webnovel" else "novel")
        if "gilt" in ev and ev["gilt"] != 0:
            canon_seq.append(("gilt", ev["gilt"], stem, ev["id"]))
        if "value" in ev:
            canon_seq.append(("value", ev["value"], stem, ev["id"]))

    prose_seq = []
    running = {"gilt": canon.characters["tsugu"]["start_gilt"], "value": canon.characters["tsugu"]["start_value"]}
    first_mentions = canon.meta["first_mentions"][kind]
    for p in files:
        text = p.read_text(encoding="utf-8")
        wc = word_count(text)
        stats["words"] += wc
        stats["per_chapter"][p.stem] = wc
        stats["full_status_windows"] += len(STATUS_RE.findall(text))

        ph = PLACEHOLDER_RE.findall(text)
        findings.append(Finding(f"{kind}:no-placeholders", not ph, f"{p.name}: {ph[:3]}" if ph else p.name))

        for name, stem in first_mentions.items():
            if name.startswith("_"):
                continue
            if p.stem < stem and re.search(rf"\b{re.escape(name)}\b", text):
                findings.append(Finding(f"{kind}:introduction-order", False, f"{name} named in {p.name} before ch {stem}"))

        for res, delta, new_bal in extract_deltas(text):
            ok = running[res] + delta == new_bal
            findings.append(Finding(f"{kind}:delta-arithmetic", ok,
                                    f"{p.name}: {res} {running[res]} {delta:+d} -> {new_bal}" + ("" if ok else f" (expected {running[res] + delta})")))
            running[res] = new_bal
            findings.append(Finding(f"{kind}:gilt-non-negative", new_bal >= 0 or res != "gilt", f"{p.name}: {new_bal}"))
            prose_seq.append((res, delta, p.stem))

    # sequence match
    n = max(len(canon_seq), len(prose_seq))
    mismatches = []
    for i in range(n):
        c = canon_seq[i] if i < len(canon_seq) else None
        pz = prose_seq[i] if i < len(prose_seq) else None
        if c is None or pz is None or c[0] != pz[0] or c[1] != pz[1] or c[2] != pz[2]:
            mismatches.append((i, c, pz))
    findings.append(Finding(f"{kind}:delta-sequence-matches-canon", not mismatches,
                            f"{len(prose_seq)} deltas match {len(canon_seq)} canon events" if not mismatches else f"first mismatch #{mismatches[0][0]}: canon={mismatches[0][1]} prose={mismatches[0][2]}"))

    final = canon.timeline["canon_final"]["tsugu"]
    findings.append(Finding(f"{kind}:final-balance", running["gilt"] == final["gilt"] and running["value"] == final["value"],
                            f"prose ends gilt {running['gilt']}, value {running['value']}"))

    if kind == "novel":
        findings.append(Finding("novel:status-window-budget", stats["full_status_windows"] <= 2,
                                f"{stats['full_status_windows']} full STATUS windows (budget 2: Copper and Bronze milestones)"))
        texts = {p.stem: p.read_text(encoding="utf-8") for p in files}
        for seed in canon.meta["seeds"]:
            t = texts.get(seed["planted_novel"], "")
            ok = seed["keyword"].lower() in t.lower()
            findings.append(Finding("novel:seed-planted", ok, f"{seed['id']} '{seed['keyword']}' in ch {seed['planted_novel']} → pays off Book {seed['payoff_book']}"))
    return stats, findings


SEAM_BURST_RE = re.compile(r"Seam Burst:?\s*(\d+)")
ODRAN_RE = re.compile(r"Odran\s*[·—-]+\s*[Ss]trike\]?〕?\s*(?:Damage:\s*)?(\d+)\s*·\s*Fracture\s*\+(\d+)")
CASSIAN_RE = re.compile(r"Cassian\s*[·—-]+\s*[Tt]hrust\s*[·(]\s*Hairline\)?\]?〕?\s*[—-]?\s*Fracture\s*\+(\d+)")


def check_combat_math(canon: Canon, kind: str) -> list[Finding]:
    """Numbers printed in combat windows must equal the System formulas for the tier Tsugu holds in that chapter."""
    from .replay import replay

    findings: list[Finding] = []
    snaps, _ = replay(canon)
    key = "wn" if kind == "webnovel" else "novel"
    sk = canon.skills
    seam = sk["gold_seam"]
    odran = sk["odran_strike"]
    cassian = sk["cassian_thrust"]
    warden_armor = canon.enemies["cracked_warden"]["armor"]
    odran_power = canon.characters["odran"]["power"]
    for p in chapter_files(kind):
        chapter_snaps = [s for s in snaps if s[key] == p.stem]
        if not chapter_snaps:
            continue
        power = chapter_snaps[0]["power"]  # Tsugu's power when the chapter's first canon event happens
        text = p.read_text(encoding="utf-8").replace("*", "")
        expected_burst = int(seam["burst_base"] + seam["burst_power_mult"] * power)
        for m in SEAM_BURST_RE.finditer(text):
            n = int(m.group(1))
            findings.append(Finding(f"{kind}:seam-burst-formula", n == expected_burst,
                                    f"{p.name}: printed {n}, 40 + 2×Power({power}) = {expected_burst}"))
        for m in ODRAN_RE.finditer(text):
            dmg, frac = int(m.group(1)), int(m.group(2))
            ok = frac == odran["fracture"] and dmg == max(1, odran_power - warden_armor)
            findings.append(Finding(f"{kind}:ally-strike-math", ok, f"{p.name}: Odran {dmg} dmg / +{frac} Fracture"))
        for m in CASSIAN_RE.finditer(text):
            frac = int(m.group(1))
            findings.append(Finding(f"{kind}:ally-strike-math", frac == cassian["fracture"] * 2,
                                    f"{p.name}: Cassian hairline thrust +{frac} (canon {cassian['fracture']}×2)"))
    return findings


def revision_metrics(canon: Canon) -> tuple[dict, list[Finding]]:
    """Measure how much the novel genuinely differs from the webnovel (anti faux-revision)."""
    findings: list[Finding] = []
    wn = "\n".join(p.read_text(encoding="utf-8") for p in chapter_files("webnovel"))
    nv = "\n".join(p.read_text(encoding="utf-8") for p in chapter_files("novel"))
    if not wn or not nv:
        return {}, [Finding("revision:present", False, "both manuscripts required")]

    def sentences(t):
        return {s.strip() for s in re.split(r"(?<=[.!?])\s+", t.replace("*", "")) if len(s.split()) >= 6}

    swn, snv = sentences(wn), sentences(nv)
    shared = swn & snv
    overlap = len(shared) / max(1, len(snv))
    author_notes = len(re.findall(r"^\*\*A/N:", nv, re.M))
    recaps = len(re.findall(r"^\*Previously:", nv, re.M))
    metrics = {
        "webnovel_sentences": len(swn), "novel_sentences": len(snv),
        "verbatim_shared_sentences": len(shared), "novel_verbatim_ratio": round(overlap, 3),
        "novel_author_notes": author_notes, "novel_recap_openers": recaps,
        "webnovel_status_windows": len(STATUS_RE.findall(wn)), "novel_status_windows": len(STATUS_RE.findall(nv)),
        "webnovel_system_blocks": wn.count("[THE APPRAISAL]"), "novel_system_blocks": nv.count("[THE APPRAISAL]"),
    }
    findings.append(Finding("revision:not-a-copy", overlap < 0.35, f"{overlap:.1%} of novel sentences appear verbatim in the webnovel (limit 35%)"))
    findings.append(Finding("revision:no-author-notes", author_notes == 0, f"{author_notes} A/N blocks in novel"))
    findings.append(Finding("revision:no-recaps", recaps == 0, f"{recaps} 'Previously' recaps in novel"))
    findings.append(Finding("revision:fewer-system-blocks", metrics["novel_system_blocks"] < metrics["webnovel_system_blocks"],
                            f"webnovel {metrics['webnovel_system_blocks']} → novel {metrics['novel_system_blocks']} full Appraisal blocks"))
    return metrics, findings
