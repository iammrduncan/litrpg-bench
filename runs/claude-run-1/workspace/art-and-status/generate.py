#!/usr/bin/env python3
"""READ BEFORE CLIMBING — art, diegetic status UI & manhwa generator (Pillar 4a).

Regenerates every visual artifact into art-and-status/output/ from the canon in story-engine/data/,
writes output/index.html (gallery), then runs a self-check:
  * every .svg parses as XML (xml.etree)
  * every inline <svg> inside generated HTML parses as XML
  * every src/href in the HTML resolves to an existing file
  * no 'None' / 'nan' / 'TODO' leaked into rendered text

Usage:  python3 art-and-status/generate.py          (from the workspace root, or anywhere)
Stdlib only.
"""
import html
import os
import re
import shutil
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from gen.common import Canon, OUT, GOLD, VELLUM, NIGHT, SERIF, SANS, MONO, CRIMSON, LILAC, CYAN  # noqa: E402
from gen import cover, cards, status, skills, mapgen, manhwa  # noqa: E402


SECTIONS = [
    ("Cover · Kuchie frontispiece", "Volume 1 key visual: Ha-yun before the Bell Court's seventy-two bells.", ["cover_kuchie.svg"]),
    ("Cast · Character cards", "Silhouette and shape language per character; numbers from the last Book-1 snapshot.", None),
    ("Status instruments · Diegetic System UI", "The System renders status as a luminous glass contract. Full status windows appear only at milestones — these are the two in Book 1.", None),
    ("Clauses · Skill cards", "Each Scrivener clause with its cost (Ink), weakness (Liability) and limitation — Sanderson's three levers.", None),
    ("Relics · Item cards", "Consumables carry their canonical depletion ledger.", None),
    ("Map · The Tower, Floors 1–3", "Cross-section built from world.json: locations, stairs, Ha-yun's route, encounters, losses.", ["map/tower_floors_1-3.svg"]),
    ("Manhwa · The Seventy-Second Bell", "Vertical-scroll conti of the climax (E040–E046). Open the HTML for gutter timing; panels also exported as SVG.", None),
]


def build_all():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    canon = Canon()
    produced = {}
    produced["cover"] = cover.build(canon)
    produced["cards"] = cards.build(canon)
    produced["status"] = status.build(canon)
    sk = skills.build(canon)
    produced["skills"] = [f for f in sk if f.startswith("skills/")]
    produced["items"] = [f for f in sk if f.startswith("items/")]
    produced["map"] = mapgen.build(canon)
    mfiles, facts = manhwa.build(canon)
    produced["manhwa"] = mfiles
    write_gallery(produced, facts)
    return produced, facts


def write_gallery(produced, facts):
    def figs(files, cls=""):
        out = []
        for f in files:
            if f.endswith(".html"):
                continue
            label = os.path.splitext(os.path.basename(f))[0].replace("_", " ")
            out.append(f'<figure class="{cls}"><a href="{html.escape(f)}"><img src="{html.escape(f)}" alt="{html.escape(label)}" loading="lazy"></a>'
                       f'<figcaption>{html.escape(label)}</figcaption></figure>')
        return "".join(out)

    groups = [produced["cover"], [f for f in produced["cards"] if "_contact" not in f], produced["status"],
              produced["skills"], produced["items"], produced["map"],
              [f for f in produced["manhwa"] if f.endswith(".svg")]]
    body = []
    for (title, blurb, _), files in zip(SECTIONS, groups):
        cls = {"Cover": "tall", "Map ": "wide", "Manh": "strip"}.get(title[:4], "")
        extra = ""
        if title.startswith("Manhwa"):
            extra = (f'<p class="cta"><a href="manhwa/climax_vertical.html">▶ Read the vertical sequence (HTML, 800px column)</a></p>'
                     f'<p class="note">Canon check rendered on the page: Liability after the covering Stay = {facts["liability_after_stay"]} / 100; notice filed {facts["filed_at"]}.</p>')
        body.append(f'<section><h2>{html.escape(title)}</h2><p>{html.escape(blurb)}</p>{extra}<div class="grid {cls}">{figs(files, cls)}</div></section>')
    doc = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Read Before Climbing — Art & Status Gallery</title>
<style>
body{{margin:0;background:{NIGHT};color:{VELLUM};font-family:{SANS}}}
header{{padding:48px 6vw 24px;border-bottom:1px solid #E8C66A33}}
header h1{{font-family:{SERIF};color:{GOLD};letter-spacing:.14em;margin:0;font-size:34px}}
header p{{color:#C9BEA6;max-width:860px;line-height:1.6}}
section{{padding:28px 6vw}}
h2{{font-family:{SERIF};color:{GOLD};font-weight:600;letter-spacing:.06em;margin:0 0 4px}}
section>p{{color:#C9BEA6;margin:0 0 18px;max-width:900px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:18px}}
.grid.tall{{grid-template-columns:minmax(260px,420px)}}
.grid.wide{{grid-template-columns:1fr}}
.grid.strip{{grid-template-columns:repeat(auto-fill,minmax(160px,1fr))}}
figure{{margin:0;background:#0E111A;border:1px solid #E8C66A2a;border-radius:10px;padding:10px}}
figure img{{width:100%;height:auto;display:block;border-radius:6px}}
figcaption{{font-family:{MONO};font-size:12px;color:#C9BEA6;margin-top:8px;letter-spacing:.05em}}
a{{color:{GOLD}}} .cta a{{font-size:18px;font-weight:700}} .note{{font-family:{MONO};font-size:12px;color:{LILAC}}}
footer{{padding:30px 6vw 60px;color:#C9BEA6;font-size:13px}}
</style></head><body>
<header><h1>READ BEFORE CLIMBING · ART &amp; STATUS</h1>
<p>Programmatic key visuals, cast cards, diegetic System instruments, skill and relic cards, the Tower map, and a vertical manhwa sequence for Volume 1 — <em>The Cooling-Off Period</em>. Every number on these pages is computed from <code>story-engine/data/*.json</code> by <code>art-and-status/generate.py</code>.</p></header>
{''.join(body)}
<footer>Palette: gold ink on night vellum — Ink cyan, Liability crimson, Merit gold, Underwriter lilac, Bailiff bronze.</footer>
</body></html>
"""
    with open(os.path.join(OUT, "index.html"), "w", encoding="utf-8") as f:
        f.write(doc)


class LinkGrab(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if k in ("src", "href") and v and not v.startswith(("#", "http", "data:", "mailto:")):
                self.links.append(v)


def self_check():
    problems = []
    n_svg = n_inline = n_links = 0
    for dp, _, fs in os.walk(OUT):
        for fn in fs:
            p = os.path.join(dp, fn)
            rel = os.path.relpath(p, OUT)
            txt = open(p, encoding="utf-8").read()
            if os.path.getsize(p) == 0:
                problems.append(f"empty file {rel}")
            for bad in (">None<", ">nan<", "TODO", "TBD", "{", "}") if fn.endswith(".svg") else (">None<", "TODO"):
                if bad in ("{", "}"):
                    # braces only legal inside <style>; svg outputs carry none
                    if bad in re.sub(r"<style.*?</style>", "", txt, flags=re.S):
                        problems.append(f"stray '{bad}' in {rel}")
                elif bad in txt:
                    problems.append(f"'{bad}' leaked into {rel}")
            if fn.endswith(".svg"):
                try:
                    ET.fromstring(txt)
                    n_svg += 1
                except ET.ParseError as e:
                    problems.append(f"SVG parse error {rel}: {e}")
            if fn.endswith(".html"):
                for m in re.finditer(r"<svg\b.*?</svg>", txt, flags=re.S):
                    try:
                        ET.fromstring(m.group(0))
                        n_inline += 1
                    except ET.ParseError as e:
                        problems.append(f"inline SVG parse error in {rel}: {e}")
                g = LinkGrab()
                g.feed(txt)
                for link in g.links:
                    target = os.path.normpath(os.path.join(dp, link))
                    n_links += 1
                    if not os.path.exists(target):
                        problems.append(f"broken link in {rel}: {link}")
    return problems, n_svg, n_inline, n_links


def main():
    produced, facts = build_all()
    total = 0
    print("READ BEFORE CLIMBING — art & status suite")
    for k, files in produced.items():
        for f in files:
            size = os.path.getsize(os.path.join(OUT, f))
            total += size
            print(f"  [{k:7s}] output/{f}  ({size / 1024:.1f} KB)")
    print(f"  [gallery] output/index.html")
    problems, n_svg, n_inline, n_links = self_check()
    print(f"self-check: {n_svg} SVG files parsed, {n_inline} inline SVGs parsed, {n_links} links resolved, "
          f"{total / 1024:.0f} KB total; manhwa canon facts: {facts}")
    if problems:
        print("FAILED:")
        for p in problems:
            print("  -", p)
        return 1
    print("OK — all artifacts regenerated and verified.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
