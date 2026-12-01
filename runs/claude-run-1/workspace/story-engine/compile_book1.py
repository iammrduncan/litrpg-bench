#!/usr/bin/env python3
"""Compile the revised Volume 1 chapters (writing/novel, in chapters.json order) into writing/book1.md."""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def main():
    with open(os.path.join(HERE, "data", "chapters.json"), encoding="utf-8") as f:
        chapters = json.load(f)["novel"]
    out = ["# READ BEFORE CLIMBING", "## Volume 1 — *The Cooling-Off Period*", "",
           "*Everyone Clicked Accept, So I'm the Only One Who Read the Tower's Terms and Conditions*", "",
           "---", "", "### Contents", ""]
    for ch in chapters:
        out.append(f"- {ch['title']}")
    out += ["", "---", ""]
    for ch in chapters:
        with open(os.path.join(ROOT, ch["file"]), encoding="utf-8") as f:
            out.append(f.read().strip())
        out += ["", "---", ""]
    out.append("*End of Volume 1.*")
    path = os.path.join(ROOT, "writing", "book1.md")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")
    print(f"wrote writing/book1.md ({os.path.getsize(path):,} bytes, {len(chapters)} chapters)")


if __name__ == "__main__":
    main()
