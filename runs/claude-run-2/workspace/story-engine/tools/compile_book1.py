#!/usr/bin/env python3
"""Compile writing/novel/NN.md into the single reading copy writing/book1.md.

Deterministic: re-running produces an identical file. `--check` exits non-zero
if book1.md is stale relative to the chapter files.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NOVEL = ROOT / "writing" / "novel"
OUT = ROOT / "writing" / "book1.md"
META = json.loads((ROOT / "story-engine" / "data" / "seeds_and_chapters.json").read_text(encoding="utf-8"))


def build() -> str:
    chapters = META["chapters"]["novel"]
    parts = [
        "# Gold in the Cracks",
        "### *The Kintsugi Ledger* · Volume One",
        "",
        "*Revised light-novel edition of the web serial \"Appraised at Zero, I'll Mend This Broken Tower With My Rent Money\" (episodes 1–10).*",
        "",
        "---",
        "",
        "## Contents",
        "",
    ]
    for ch in chapters:
        parts.append(f"- {ch['title']}")
    parts += ["", "---", ""]
    for ch in chapters:
        text = (NOVEL / f"{ch['stem']}.md").read_text(encoding="utf-8").strip()
        parts += [text, "", "---", ""]
    return "\n".join(parts).rstrip() + "\n"


def main() -> int:
    content = build()
    if "--check" in sys.argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != content:
            print("book1.md is STALE — run: python3 story-engine/tools/compile_book1.py")
            return 1
        print(f"book1.md is up to date ({len(content.split())} words)")
        return 0
    OUT.write_text(content, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)} ({len(content.split())} words, {len(META['chapters']['novel'])} chapters)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
