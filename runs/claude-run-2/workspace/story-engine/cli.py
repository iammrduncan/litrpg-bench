#!/usr/bin/env python3
"""Kintsugi continuity engine CLI.

  python3 story-engine/cli.py validate          # run every canon check; exit 1 on any failure
  python3 story-engine/cli.py report            # validate + write story-engine/reports/continuity-report.md
  python3 story-engine/cli.py ledger            # Tsugu's gilt/value ledger, event by event
  python3 story-engine/cli.py state --chapter novel:07   # world state at the end of a chapter
  python3 story-engine/cli.py query character odran      # look up any character / item / skill / location / enemy
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from kintsugi.canon import ENGINE_DIR, WORKSPACE, Canon  # noqa: E402
from kintsugi.prose import check_combat_math, check_manuscript, revision_metrics  # noqa: E402
from kintsugi.replay import Finding, replay  # noqa: E402


def outline_checks(canon: Canon) -> list[Finding]:
    out = []
    path = WORKSPACE / "writing" / "series-outline-20-books.md"
    if not path.exists():
        return [Finding("outline:present", False, str(path))]
    text = path.read_text(encoding="utf-8")
    books = sorted({int(n) for n in re.findall(r"Book\s+(\d{1,2})\b", text) if 1 <= int(n) <= 20})
    out.append(Finding("outline:books-1-20", books == list(range(1, 21)), f"books mentioned: {len(books)}/20"))
    for seed in canon.meta["seeds"]:
        # the seed id must appear in the outline on a line that also names its payoff book
        lines = [ln for ln in text.splitlines() if re.search(rf"\b{seed['id']}\b", ln)]
        ok = any(re.search(rf"\b(?:Book|B)\s*{seed['payoff_book']}\b", ln) for ln in lines)
        out.append(Finding("outline:seed-payoff-mapped", ok, f"{seed['id']} → Book {seed['payoff_book']}"))
    return out


def dossier_checks(canon: Canon) -> list[Finding]:
    path = WORKSPACE / "writing" / "character-dossiers.md"
    if not path.exists():
        return [Finding("dossiers:present", False, str(path))]
    text = path.read_text(encoding="utf-8")
    out = []
    for cid, ch in canon.characters.items():
        out.append(Finding("dossiers:character-covered", ch["name"].split(" (")[0] in text or ch["aliases"][0] in text, ch["name"]))
    return out


def run_all(canon: Canon):
    snapshots, findings = replay(canon)
    manuscripts = {}
    for kind in ("webnovel", "novel"):
        stats, f = check_manuscript(canon, kind)
        manuscripts[kind] = stats
        findings += f
        findings += check_combat_math(canon, kind)
    rev, f = revision_metrics(canon)
    findings += f
    findings += outline_checks(canon)
    findings += dossier_checks(canon)
    return snapshots, findings, manuscripts, rev


def summarize(findings: list[Finding]) -> tuple[Counter, list[Finding]]:
    by_check = Counter()
    failures = []
    for f in findings:
        by_check[(f.check, f.ok)] += 1
        if not f.ok:
            failures.append(f)
    return by_check, failures


def cmd_validate(args) -> int:
    canon = Canon.load()
    snapshots, findings, manuscripts, rev = run_all(canon)
    by_check, failures = summarize(findings)
    checks = sorted({c for c, _ in by_check})
    print("KINTSUGI CONTINUITY ENGINE — canon validation")
    print("=" * 64)
    for c in checks:
        p, f = by_check[(c, True)], by_check[(c, False)]
        print(f"  {'✔' if f == 0 else '✘'} {c:<40} {p:>4} pass  {f:>3} fail")
    print("-" * 64)
    for kind, st in manuscripts.items():
        print(f"  {kind:<9} {st['chapters']:>2} chapters  {st['words']:>6} words  full-status windows: {st['full_status_windows']}")
    if rev:
        print(f"  revision  verbatim-sentence ratio {rev['novel_verbatim_ratio']:.1%}; Appraisal blocks {rev['webnovel_system_blocks']} → {rev['novel_system_blocks']}")
    print("=" * 64)
    total = len(findings)
    if failures:
        print(f"FAILED: {len(failures)} of {total} assertions")
        for f in failures[:40]:
            print("   ", f)
        return 1
    print(f"ALL {total} CANON ASSERTIONS PASS — final state: {snapshots[-1]['gilt']} grains, {snapshots[-1]['value']} Marks, tier {snapshots[-1]['tier']}")
    return 0


def cmd_ledger(args) -> int:
    canon = Canon.load()
    snapshots, _ = replay(canon)
    evs = {e["id"]: e for e in canon.events}
    print(f"{'event':<5} {'day':>3} {'wn':>3} {'nv':>3}  {'Δgilt':>6} {'gilt':>5}  {'Δval':>5} {'value':>5} {'tier':<8} note")
    for s in snapshots:
        e = evs[s["event"]]
        note = e.get("deed") or e.get("note", "")
        print(f"{s['event']:<5} {s['day']:>3} {str(s['wn'] or '—'):>3} {str(s['novel']):>3}  {e.get('gilt', 0):>+6} {s['gilt']:>5}  {e.get('value', 0):>+5} {s['value']:>5} {s['tier']:<8} {note[:60]}")
    return 0


def cmd_state(args) -> int:
    canon = Canon.load()
    snapshots, _ = replay(canon)
    kind, stem = args.chapter.split(":")
    key = "wn" if kind.startswith("w") else "novel"
    chosen = None
    for s in snapshots:
        if s[key] is not None and s[key] <= stem:
            chosen = s
    if not chosen:
        print("no events at or before that chapter")
        return 1
    print(json.dumps(chosen, indent=2, ensure_ascii=False))
    return 0


def cmd_query(args) -> int:
    canon = Canon.load()
    tables = {
        "character": canon.characters, "skill": canon.skills, "item": canon.item_defs,
        "location": canon.locations, "enemy": canon.enemies,
    }
    table = tables[args.kind]
    if args.id not in table:
        print(f"unknown {args.kind}: {args.id}. Known: {', '.join(table)}")
        return 1
    print(json.dumps(table[args.id], indent=2, ensure_ascii=False))
    related = [e for e in canon.events if args.id in json.dumps(e)]
    if related:
        print(f"\nAppears in {len(related)} timeline events:")
        for e in related:
            print(f"  {e['id']} day {e['day']:>2} novel ch {e['novel']} — {e.get('deed') or e.get('note') or e['type']}")
    return 0


def cmd_report(args) -> int:
    canon = Canon.load()
    snapshots, findings, manuscripts, rev = run_all(canon)
    by_check, failures = summarize(findings)
    out = ENGINE_DIR / "reports"
    out.mkdir(exist_ok=True)
    evs = {e["id"]: e for e in canon.events}
    lines = ["# Continuity Report — *Gold in the Cracks* (The Kintsugi Ledger, Vol. 1)", "",
             f"Generated by `python3 story-engine/cli.py report`. **{len(findings) - len(failures)} / {len(findings)} assertions pass.**", "",
             "## Check summary", "", "| Check | Pass | Fail |", "|---|---:|---:|"]
    for c in sorted({c for c, _ in by_check}):
        lines.append(f"| `{c}` | {by_check[(c, True)]} | {by_check[(c, False)]} |")
    lines += ["", "## Manuscripts", "", "| Manuscript | Chapters | Words | Full STATUS windows |", "|---|---:|---:|---:|"]
    for kind, st in manuscripts.items():
        lines.append(f"| {kind} | {st['chapters']} | {st['words']} | {st['full_status_windows']} |")
    if rev:
        lines += ["", "## Revision metrics (webnovel → novel)", ""]
        lines += [f"- **{k}**: {v}" for k, v in rev.items()]
    lines += ["", "## Ledger (Tsugu)", "", "| Event | Day | WN | Novel | Δ Gilt | Gilt | Δ Value | Value | Tier | Note |", "|---|---:|---:|---:|---:|---:|---:|---:|---|---|"]
    for s in snapshots:
        e = evs[s["event"]]
        lines.append(f"| {s['event']} | {s['day']} | {s['wn'] or '—'} | {s['novel']} | {e.get('gilt', 0):+d} | {s['gilt']} | {e.get('value', 0):+d} | {s['value']} | {s['tier']} | {(e.get('deed') or e.get('note', ''))[:70]} |")
    lines += ["", "## Item states at end of Book 1", ""]
    for k, v in snapshots[-1]["items"].items():
        lines.append(f"- `{k}`: **{v}**")
    if failures:
        lines += ["", "## Failures", ""] + [f"- {f}" for f in failures]
    (out / "continuity-report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    (out / "snapshots.json").write_text(json.dumps(snapshots, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"wrote {out / 'continuity-report.md'} and snapshots.json")
    return cmd_validate(args)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("validate")
    sub.add_parser("report")
    sub.add_parser("ledger")
    s = sub.add_parser("state")
    s.add_argument("--chapter", required=True, help="e.g. novel:07 or webnovel:05")
    q = sub.add_parser("query")
    q.add_argument("kind", choices=["character", "skill", "item", "location", "enemy"])
    q.add_argument("id")
    args = ap.parse_args(argv)
    return {"validate": cmd_validate, "report": cmd_report, "ledger": cmd_ledger, "state": cmd_state, "query": cmd_query}[args.cmd](args)


if __name__ == "__main__":
    sys.exit(main())
