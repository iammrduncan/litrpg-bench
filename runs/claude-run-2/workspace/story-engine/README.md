# Kintsugi Continuity Engine

Single source of truth for *The Kintsugi Ledger*. Every other pillar — prose, simulator, art, game — reads its numbers from `data/`, and this engine proves the prose agrees with them.

```
python3 story-engine/cli.py validate                 # all canon assertions; exit 1 on any failure
python3 story-engine/cli.py report                   # + writes reports/continuity-report.md and snapshots.json
python3 story-engine/cli.py ledger                   # Tsugu's gilt / Value ledger, event by event
python3 story-engine/cli.py state --chapter novel:08 # replayed world state at the end of a chapter
python3 story-engine/cli.py query item hearthward    # look up any character / skill / item / location / enemy
python3 -m unittest discover -s story-engine/tests   # regression + mutation tests
python3 story-engine/tools/compile_book1.py --check  # writing/book1.md is in sync with writing/novel/
```

Python 3.11, standard library only.

## Data (`data/`)

| File | Contents |
|---|---|
| `system.json` | Tiers (base stats), Copper boons, combat constants, rent |
| `skills.json` | Every skill: costs, cooldowns, unlock rules, owners, bonded items |
| `characters.json` | Cast with ids, ages, classes, voices, aliases |
| `world.json` | Locations/floors, factions, Assessors, enemies & Warden phases |
| `items.json` | Items and the legal state machine (`intact → cracked → seamed → shattered → joined …`) |
| `timeline.json` | 43 canonical Book 1 events: day, chapter in each manuscript, location, who is present, gilt/Value deltas, skill uses, item transitions, unlocks |
| `seeds_and_chapters.json` | Chapter lists, introduction order, and 12 foreshadowing seeds with payoff books |

## What is validated

**Replay (`kintsugi/replay.py`)** — replays the timeline into state snapshots and checks:
gilt never negative · loans/repayments match ledger · rent paid on schedule (week 1 free, one day's grace) · Gold Seam combat spend is a multiple of the skill's price · item mends cost their catalogue price · Value only rises from named appraised deeds · tier changes are declared exactly when thresholds are crossed and unlock the right skills · skills used only after unlock · bonded skills (Rampart Oath, Counting Lantern) only while their item is intact · item state transitions legal (a seamed thing can shatter but never be re-seamed; only *yobitsugi* can join shards, and only with exactly five broken vessels) · Floor ≥2 requires Copper · enemies native to their floor · timeline monotonic · no deceased character on stage · final state equals `canon_final`.

**Prose (`kintsugi/prose.py`)** — reads both manuscripts and checks:
every Delta-Window (`Gilt −4 → 17`, `Value +20 → 32`) is arithmetically correct against the running balance · the sequence of deltas equals the canonical event sequence *and* each falls in the chapter the timeline assigns · characters are not named before their introduction chapter · no placeholder/stub markers · chapter directories contain only `NN.md` chapter files · the novel uses ≤2 full STATUS windows · every seed keyword is physically planted in its chapter.

**Revision (`revision_metrics`)** — measures webnovel→novel surgery: verbatim sentence overlap (<35% required; actual ~2.6%), author's notes and recaps removed, full Appraisal blocks reduced.

**Cross-pillar** — the 20-book outline maps every seed ID to its payoff book; dossiers cover every canon character.

The mutation tests in `tests/` corrupt a copy of canon (overspend, wrong seam price, skill before unlock, Rampart after shatter, illegal re-mend, time travel, missing rent, four-vessel yobitsugi, a dead man on stage, a prose/canon mismatch) and assert each is caught.
