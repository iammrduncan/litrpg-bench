# game-simulator — Book 1 combat & progression simulator

A stdlib-only Python 3.11 simulator for *The Kintsugi Ledger*, Book 1 (*Gold in the Cracks*). It runs the
book's System math against every Book 1 encounter, compares builds and play styles by seeded Monte Carlo,
replays the canonical Belfry fight beat by beat, and verifies the gilt/Value ledger from the timeline.

## Commands (from the workspace root)

```bash
python3 game-simulator/sim.py --runs 2000 --seed 7          # full Monte Carlo → game-simulator/reports/ (~2 min)
python3 game-simulator/sim.py --check                       # fast invariant check, exit 1 on failure (~6 s)
python3 game-simulator/sim.py --replay                      # print the canonical Belfry combat log
python3 -m unittest discover -s game-simulator/tests        # unit tests (~2 s)
```

`--jobs N` sets worker processes (default: available cores, capped by any cgroup CPU quota). Every run's RNG seed is derived from
`(seed, scenario, run index)`, so results are identical whatever the worker count.

## Single source of truth

Every canon number is read at runtime from `story-engine/data/`:

| canon file | what the simulator takes from it |
|---|---|
| `system.json` | tier base stats, Copper boons (applied on top of the base), Strain decay and whether it runs while the Hairline is open, Tremor, Hairline/Broken multipliers, Broken duration, fracture-cap growth, rent |
| `skills.json` | every skill's power/fracture/Strain/gilt/cooldown; Odran's Strike and Cassian's Assayer's Thrust (fracture, Hairline, broken-tip power); Sealed, Rampart Oath, Counting Lantern and Heavy Pack effects parsed from their effect strings with asserting regexes |
| `world.json` | enemy HP/armor/fracture caps/attacks; the Warden's phases, telegraphs, intervals, the Unrung Hour timer, seal count and `seal_requires` |
| `characters.json` | ally Vigor/Power/Guard |
| `items.json` | item state machines (every simulated item change is checked against `legal_transitions`) |
| `timeline.json` | Tsugu's purse, Value, tier and party at the door of each floor; item states (Hearthward is seamed on F2–F4, shattered at the Belfry); the Belfry beat sheet (seams per phase, Cassian's purse, Yobitsugi) for the canonical replay; `canon_final` for the ledger check |

The only other numbers are **staging assumptions** in `config/assumptions.json` (swing timing, dodge odds,
equipment integrity, how many Sherds stood in the Shard Market), each with a `_doc` explaining why.

## What it checks and reports

- **Ledger**: replays all timeline events; gilt never negative; legal item transitions; tier-ups match Value;
  combat spends are multiples of the Gold Seam cost; rent paid weekly; final state equals `canon_final`.
- **Floors 1–4**: four policies per floor: win rate, time, gilt spent vs the canon spend, seams, binds,
  Tremors, damage, and whether seamed Hearthward survives the Toll Hound.
- **The Belfry**: 3 Copper boons × 4 policies (tactical, brute, miser, reckless) plus the canon beat sheet:
  win rate with 95% CI, loss reasons (Tsugu down vs the Unrung Hour), time, Hour length, gilt-left
  distribution, Tremors, damage taken, seals landed, Yobitsugi use.
- **Canonical replay**: the Belfry beat sheet is derived from the timeline (seams per phase, the item
  breaks each seam follows, Cassian's purse, Yobitsugi). The timeline's gilt flow (30 → 26 → 22 → 18 → 33 → 23
  → 19 → 15 → 11) must be reproduced exactly by every on-script winning run; the first one's combat log is saved.
- **Counterfactuals & sensitivity**: no purse, no Yobitsugi, Strain decaying even with the eye open (labelled
  sensitivity; canon says it does not), allies adding no Fracture.
- **Rule variants, in memory only** (`ledger_sim/amendments.py`): the original Unrung Hour rule and the
  rejected B. The simulator never writes `story-engine/data`.

## Headline result

The first balance pass found the Unrung Hour too lenient under its original rule, where any Gold Seam on
the Broken Warden counted: a brute who never opened Hairline Sight cleared it ~100% of the time, even with
no ally Fracture. The canon owner adopted the recommended fix, **amendment A, the restorer's eye**
(`"seal_requires": "hairline_sight"` on the Warden's Unrung Hour). Under current canon brute stacking fails
the Hour every time and tactical play wins ~100% with every boon. The report keeps the original rule and B
(a 20 s Hour) as in-memory baselines, to show why A was adopted and B rejected. The same pass moved
the Strain rule (`strain_decay_while_hairline_open: false`) and Odran's and Cassian's strikes
(`odran_strike`, `cassian_thrust`) from staging assumptions into canon.

See `reports/balance-report.md` for the numbers.

## Layout

```
sim.py                    CLI: full run, --check, --replay
ledger_sim/canon.py       canon loader, ledger walk, encounter contexts, Belfry beat sheet
ledger_sim/engine.py      tick engine (0.1 s): damage, fracture, Breaks, Strain/Tremor, seams, binds, Yobitsugi, phases
ledger_sim/policies.py    tactical / brute / miser / reckless / canon_script
ledger_sim/montecarlo.py  seeded parallel runner + aggregation (Wilson CIs, percentiles, histograms)
ledger_sim/progression.py ledger verification, tier milestones, ASCII charts
ledger_sim/report.py      balance-report.md + CSV/JSON writers
ledger_sim/amendments.py  in-memory rule variants (adopted A, original rule, rejected B)
config/assumptions.json   staging assumptions (not canon)
reports/                  generated: balance-report.md, belfry_matrix.csv, floors.csv, ledger.csv,
                          gilt_end_hist.csv, canonical_replay.json, canonical_replay_log.md, summary.json
tests/test_sim.py         unit tests
```
