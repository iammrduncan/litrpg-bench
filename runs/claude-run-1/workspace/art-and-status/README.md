# Art, Diegetic Status UI & Manhwa — *Read Before Climbing*, Vol. 1

Pillar 4a. Everything here is **generated**: `python3 art-and-status/generate.py` (stdlib only, run from anywhere)
deletes and rebuilds `art-and-status/output/`, then self-checks it.

## What it reads

All numbers, names, hours and clause text come from `story-engine/data/*.json`:

| Source | Used for |
|---|---|
| `system_rules.json` | derived-stat formulas (HP, Ink, regen, Liability decay, pen power), skill costs/cooldowns/mutuality, Default effects, Bailiff phases, class armour |
| `characters.json` | level/attribute snapshots, titles, underwriters, unlock & first-use hours |
| `ledger.json` | Merit at any hour, Delta-Windows, restitution amounts in the manhwa |
| `terms_of_ascension.json` | clause text (1, 0, 7, 27, 28, 29, 31), the reservation, the **unsigned** Tower signature block |
| `world.json` | map locations/connections/safe & boss flags, item depletion ledgers, population losses |
| `timeline.json` | event hours; the manhwa **replays `bell_court_climax`** to print the real Liability at the covering Stay and the filing time |

## Outputs (`output/`)

- `index.html` — gallery of everything below.
- `cover_kuchie.svg` — 1200×1800 frontispiece: Ha-yun rim-lit before 72 hanging bells, Ren's umbrella-blade behind her, the Bailiff as a ghost, Clause 1 written along the unfurling contract.
- `cards/*.svg` — Ha-yun, Ren, Geum-ja, Ba-da, Wren, Do-hyun, the Bailiff. Each has its own shape language (verticals / diagonal / circles / lantern / ledger column / angles / bell-cathedral), class, level, voice line and build tradeoff.
- `status/` — the two milestone **status instruments** (Ha-yun at 00:04 L1, at 73:00 L5), Ren's **Schedule B, Clause 7** with Ha-yun's gold annotation of "ten heartbeats", the **Delta-Window** strip, and the System notice set (Settlement, Default, Moth marginalia, Auditor balance).
- `skills/*.svg`, `items/*.svg` — the five Scrivener clauses with cost / weakness / limitation; Blank Vellum, Signet Pen and rice balls with canonical depletion ledgers.
- `map/tower_floors_1-3.svg` — tower cross-section with stairs, Ha-yun's numbered route, encounters and losses per floor.
- `manhwa/climax_vertical.html` — 14-panel vertical-scroll sequence of the climax (E040–E046), 800 px column; `manhwa/panels/p01–p14.svg` as standalone panels.

## Visual grammar

Gold ink on night vellum. Cyan = Ink (cost), crimson = Liability (weakness), gold = Merit / Tower writing, lilac = Underwriter marginalia, bronze = the Bailiff. Status is never a table: it is a contract with numbered sections, dotted leaders, a seal and a signature block (the Tower's half is always unsigned).

Manhwa conti: gutters set the tempo (14–60 px for quick action, 220–320 px black holds, a 980 px scroll carrying the clock from 71:59:58 to 72:00:00 before the last panel). SFX (댕— / DAAANG, 쾅 / THUNK, 촤악 / SHHK) and System windows are drawn *over* the panel border so they break the frame.

## Self-check

`generate.py` fails (exit 1) if any SVG or inline SVG doesn't parse, an HTML link doesn't resolve, a file is empty, or `None` / `TODO` leaks into output.
