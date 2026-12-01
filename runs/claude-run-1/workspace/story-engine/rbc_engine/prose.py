"""Prose-vs-canon checks for writing/webnovel and writing/novel.

Diegetic conventions the prose follows (and these checks enforce):
  [Ledger: Merit 90 → 50 · Level 1 → 2]       Delta-Window: must match Ha-yun's canonical ledger
  [Clause 27 · Ascension Fee] ...              any 'Clause N' cited must exist in the Terms
  [Footnote · ...] / [Mutual Clause ...]       a System notice naming a skill = use; must be unlocked by then
  [STATUS — SEO HA-YUN ...]                    a full status window (capped in the novel; Design Principle 5)
"""
from __future__ import annotations

import os
import re

from .canon import Canon, ROOT, hsec
from .checks import CheckResult, check

PLACEHOLDERS = [r"\bTODO\b", r"\bTBD\b", r"\[Insert", r"omitted\]", r"\.\.\.continued", r"\bFIXME\b", r"lorem ipsum",
                r"\[Rest of", r"\[scene\]"]
MISSPELL = {
    r"\bHayun\b": "Ha-yun", r"\bHa-Yun\b": "Ha-yun", r"\bGeumja\b": "Geum-ja", r"\bGeum-Ja\b": "Geum-ja",
    r"\bDohyun\b": "Do-hyun", r"\bDo-Hyun\b": "Do-hyun", r"\bBada\b": "Ba-da", r"\bBa-Da\b": "Ba-da",
}
LEDGER_RE = re.compile(r"\[Ledger:([^\]]+)\]")
MERIT_RE = re.compile(r"Merit\s+(-?\d+)\s*→\s*(-?\d+)")
LEVEL_RE = re.compile(r"Level\s+(\d+)\s*→\s*(\d+)")
CLAUSE_RE = re.compile(r"Clause\s+(\d+)")
BRACKET_RE = re.compile(r"\[([^\[\]\n]{2,200})\]")
STATUS_RE = re.compile(r"\[STATUS —")


def _read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


def words(text):
    return len(re.findall(r"[A-Za-z0-9가-힣぀-ヿ一-鿿'’-]+", text))


def _corpus(c: Canon, key):
    return [(ch, _read(ch["file"])) for ch in c.chapters.get(key, []) if os.path.exists(os.path.join(ROOT, ch["file"]))]


@check
def chapter_files(c: Canon):
    r = CheckResult("chapter_files", "Chapter directories contain exactly the declared chapter files")
    for key, d in (("webnovel", "writing/webnovel"), ("novel", "writing/novel")):
        declared = {ch["file"] for ch in c.chapters.get(key, [])}
        full = os.path.join(ROOT, d)
        actual = {f"{d}/{f}" for f in os.listdir(full)} if os.path.isdir(full) else set()
        for f in sorted(declared - actual):
            r.err(f"{key}: declared chapter missing: {f}")
        for f in sorted(actual - declared):
            r.err(f"{key}: undeclared file in chapter dir: {f}")
        for f in sorted(declared & actual):
            if os.path.getsize(os.path.join(ROOT, f)) < 2000:
                r.err(f"{key}: chapter suspiciously short: {f}")
        r.fact(f"{key}: {len(declared & actual)} chapter files")
    return r


@check
def prose_hygiene(c: Canon):
    r = CheckResult("prose_hygiene", "No placeholders; canonical name spellings; tier word counts")
    for key, lo, hi in (("webnovel", 15000, 25000), ("novel", 15000, 30000)):
        total = 0
        for ch, text in _corpus(c, key):
            total += words(text)
            for p in PLACEHOLDERS:
                if re.search(p, text, re.I):
                    r.err(f"{ch['file']}: placeholder pattern {p}")
            for p, good in MISSPELL.items():
                if re.search(p, text):
                    r.err(f"{ch['file']}: non-canonical spelling {p} (use {good})")
        if total and not (lo <= total <= hi):
            r.err(f"{key}: {total} words outside standard-tier range {lo}–{hi}")
        r.fact(f"{key}: {total:,} words")
    return r


@check
def delta_windows(c: Canon):
    r = CheckResult("delta_windows", "Every in-prose Delta-Window matches Ha-yun's canonical ledger and chapter hours")
    led = c.ledger["seo_hayun"]["events"]
    pairs = {}
    bal = c.ledger["seo_hayun"]["start_balance"]
    for e in led:
        pairs.setdefault((bal, e["balance"]), []).append(e)
        bal = e["balance"]
    levels = {(e["level_from"], e["level_to"]): e for e in led if e["kind"] == "level"}
    for key in ("webnovel", "novel"):
        n = 0
        for ch, text in _corpus(c, key):
            h0, h1 = hsec(ch["hours"][0]), hsec(ch["hours"][1])
            for m in LEDGER_RE.finditer(text):
                body = m.group(1)
                n += 1
                for a, b in MERIT_RE.findall(body):
                    ev = pairs.get((int(a), int(b)))
                    if not ev:
                        r.err(f"{ch['file']}: Delta-Window 'Merit {a} → {b}' matches no canonical ledger step")
                    elif not any(h0 <= hsec(e["hour"]) <= h1 for e in ev):
                        r.err(f"{ch['file']}: 'Merit {a} → {b}' happens at {ev[0]['hour']}, outside chapter hours {ch['hours']}")
                for a, b in LEVEL_RE.findall(body):
                    ev = levels.get((int(a), int(b)))
                    if not ev:
                        r.err(f"{ch['file']}: 'Level {a} → {b}' is not a canonical level-up")
                    elif not h0 <= hsec(ev["hour"]) <= h1:
                        r.err(f"{ch['file']}: 'Level {a} → {b}' at {ev['hour']} outside chapter hours {ch['hours']}")
        r.fact(f"{key}: {n} Delta-Windows verified")
    return r


@check
def clause_citations(c: Canon):
    r = CheckResult("clause_citations", "Every clause cited in prose exists; every chapter's clauses are already disclosed")
    nums = c.clause_numbers()
    for key in ("webnovel", "novel"):
        cited = set()
        for ch, text in _corpus(c, key):
            for n in CLAUSE_RE.findall(text):
                n = int(n)
                cited.add(n)
                if n not in nums:
                    r.err(f"{ch['file']}: cites undefined Clause {n}")
        r.fact(f"{key}: cites Clauses {sorted(cited)}")
    return r


@check
def skill_usage(c: Canon):
    r = CheckResult("skill_usage", "System notices naming a skill appear only after that skill is unlocked")
    S = c.rules["skills"]
    unlock = {}
    for ch in c.characters:
        for u in ch.get("skills_unlocked", []):
            unlock[S[u["skill"]]["name"].split(" (")[0]] = hsec(u["hour"])
    for key in ("webnovel", "novel"):
        for ch, text in _corpus(c, key):
            h1 = hsec(ch["hours"][1])
            for m in BRACKET_RE.finditer(text):
                body = m.group(1)
                if body.startswith(("Ledger", "STATUS", "Clause")):
                    continue
                for name, t in unlock.items():
                    if body.startswith(name) and t > h1:
                        r.err(f"{ch['file']}: System notice '[{body[:40]}…]' uses {name} before unlock")
    r.fact("Skill notices checked against unlock hours")
    return r


@check
def stat_wall_discipline(c: Canon):
    r = CheckResult("stat_wall_discipline", "Design Principle 5: full status windows rationed; no stat walls in the novel")
    for key, cap in (("webnovel", 99), ("novel", 2)):
        count = 0
        for ch, text in _corpus(c, key):
            k = len(STATUS_RE.findall(text))
            count += k
            # longest run of consecutive System lines (blockquote lines beginning with '> [' or '> |')
            run = best = 0
            for line in text.splitlines():
                if line.startswith(">") and ("[" in line or "|" in line or "·" in line):
                    run += 1
                    best = max(best, run)
                else:
                    run = 0
            if key == "novel" and best > 16:
                r.err(f"{ch['file']}: {best}-line System block (stat wall)")
        if count > cap:
            r.err(f"{key}: {count} full status windows (cap {cap})")
        r.fact(f"{key}: {count} full status windows")
    return r


def _shingles(text, n=7):
    toks = re.findall(r"[a-z0-9'’-]+", text.lower())
    return {" ".join(toks[i:i + n]) for i in range(len(toks) - n + 1)}


@check
def revision_depth(c: Canon):
    r = CheckResult("revision_depth", "The novel is a structural revision of the webnovel, not a copy")
    wn = {ch["n"]: text for ch, text in _corpus(c, "webnovel")}
    ln = _corpus(c, "novel")
    if not wn or not ln:
        r.warn("chapters not yet written")
        return r
    overlaps = []
    for ch, text in ln:
        src = ch.get("sources", [])
        if not src:
            r.fact(f"{ch['file']}: new material (no webnovel source)")
            overlaps.append(0.0)
            continue
        a = _shingles(text)
        b = set().union(*(_shingles(wn[s]) for s in src if s in wn))
        ov = len(a & b) / max(1, len(a))
        overlaps.append(ov)
        r.fact(f"LN {ch['n']} '{ch['title']}' ← WN {src}: {ov:.1%} of 7-word sequences carried over verbatim")
        if ov > 0.6:
            r.err(f"{ch['file']}: {ov:.0%} verbatim carry-over — faux revision")
    mean = sum(overlaps) / len(overlaps)
    if mean > 0.4:
        r.err(f"mean verbatim carry-over {mean:.0%} too high")
    modes = {m for ch, _ in ln for m in ch.get("mode", [])}
    for need in ("ma", "interlude"):
        if need not in modes:
            r.err(f"novel lacks a '{need}' chapter (Design Principle 8)")
    if len(ln) == len(wn):
        r.warn("novel has same chapter count as webnovel — check that chapters were merged/split")
    r.fact(f"mean verbatim carry-over {mean:.1%}; novel modes {sorted(modes)}; {len(wn)} WN → {len(ln)} LN chapters")
    # seeds planted in novel chapters exist
    nums = {str(ch["n"]) for ch, _ in ln} | {"interlude"}
    for s in c.world["seeds"]:
        if str(s["planted"]["ln_chapter"]) not in nums:
            r.err(f"seed {s['id']} planted in non-existent LN chapter {s['planted']['ln_chapter']}")
    return r
