# The Kintsugi Ledger — *Gold in the Cracks* (Vol. 1)

A Kanazawa lacquer restorer falls through the crack of her late grandfather's last bowl into Lanthorn, a city under a shattered tower where every person and object has an appraised price. Her class, **[Mender]**, appraises at **zero**. Her only power is to join broken things with gold, and it is paid for in the gold dust that also covers her rent.

This repository holds one IP across six pillars, all sharing a single canon in `story-engine/data/`.

| Pillar | Where | Start here |
|---|---|---|
| 1 · Genre research (web, cited) | `research/genre-study.md` | §7 *Design Principles* |
| 2 · Pitch → web serial → light novel | `writing/idea-pitch.md`, `writing/webnovel/`, `writing/novel/`, `writing/revision-notes.md` | Read web Ep 5 beside novel ch 4 |
| 3 · Continuity engine | `story-engine/` | `python3 story-engine/cli.py validate` |
| 4a · Art, manhwa & diegetic System UI | `art-and-status/` | `art-and-status/out/index.html` |
| 4b · Combat / progression simulator | `game-simulator/` | `game-simulator/reports/balance-report.md` |
| 5 · Playable Three.js demo | `game/index.html` | serve the repo root and open `/game/` |
| 6 · 20-book outline, dossiers, Book 1 | `writing/series-outline-20-books.md`, `writing/character-dossiers.md`, `writing/book1.md` | `writing/book1.md` |

## Verify everything

```bash
python3 story-engine/cli.py validate                       # canon: ledger, items, skills, timeline, both manuscripts
python3 -m unittest discover -s story-engine/tests         # engine regression + mutation tests
node art-and-status/generate.mjs && node art-and-status/verify.mjs   # regenerate art + text-fit/visual checks
python3 game-simulator/sim.py --check                      # simulator invariants (fast)
python3 game-simulator/sim.py --runs 2000 --seed 7         # full Monte Carlo balance report
node game/tests/check-static.mjs                           # game: import map, assets, canon numbers
python3 -m http.server 8000   # then open http://localhost:8000/game/
```

`manifest.json` lists the exact `self_test_commands`.

## How the pillars bind together

- **One ledger.** Every grain of gilt and every Mark Tsugu gains or spends is an event in `story-engine/data/timeline.json`. Both manuscripts print those changes as Delta-Windows (`〔Gilt −4 → 17〕`), and the engine checks their arithmetic, order, and chapter placement against the timeline.
- **One rulebook.** Skill costs, tier stats, enemy phases and the Warden's *Unrung Hour* live in `system.json`, `skills.json` and `world.json`. The simulator, art generators and game all read those files and copy none of the numbers.
- **One climax.** The novel's ch 10, the manhwa strip, the simulator's Belfry scenario and the playable demo all stage the same fight: Tsugu enters the Belfry with 30 grains, and Cassian's 15 arrive in the Unrung Hour. She then spends 10 on *Yobitsugi* and seals the crack three times, and the Warden yields as an Heirloom.
