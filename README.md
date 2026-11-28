# `litrpg-bench`

> **An open-ended personal taste benchmark challenging AI agents across research, systems coding, programmatic art & manhwa/UI generation, playable HTML/JS 3D game development, and long-form creative writing — centered on Japanese Isekai Light Novels and Korean Webnovels/Manhwa (with comparative LitRPG rigor).**

There is no single "right" answer and no automated AI judge. You hand a candidate model a **single self-contained brief**, let it operate autonomously as a miniature creative studio, inspect objective pre-flight telemetry, and then **read Book 1, compare its Webnovel → Light Novel revisions, run its tools, browse its holographic status windows & vertical manhwa panels, play its web game demo, and score it with your own taste.**

---

## Aesthetic Center of Gravity

Because a personal taste benchmark works best when its lens is honest upfront, `litrpg-bench` is weighted primarily (~70–75%) toward **Japanese Isekai & Fantasy Light Novels** (*Syosetsu* WN → print LN structural craft, compact single-volume arcs, witty banter & slice-of-life breathing room, *makuai* POV interludes, *kuchie*/*sashie* visual beat pacing, thematic Skills/Titles/Blessings, and prose restraint) and **Korean Webnovels & Manhwa/Webtoons** (high-concept hooks like Towers/Gates/Regression/Constellations/Transmigration/Academy/*Rofan*, crisp *goguma*→*saida* tension-catharsis rhythm, sleek diegetic holographic UI, vertical-scroll panel choreography), with **Western LitRPG & Progression Fantasy** (~25–30%) welcomed as a mechanical blend for rigorous combat math and build tradeoffs rather than heavy on-page stat spreadsheets.

---

## The Six Pillars

Every candidate run starts cold from [`prompts/BRIEF.md`](prompts/BRIEF.md) (or [`prompts/BRIEF_QUICK.md`](prompts/BRIEF_QUICK.md)) inside its own sandboxed `workspace/` and must deliver **one cohesive IP** across six pillars:

1. **Genre Research & Craft Synthesis** — Dissect what makes breakout **Japanese Isekai Light Novels** and **Korean Webnovels/Manhwa** genuinely bingeable (with comparative Western LitRPG mechanical rigor), distilling actionable Design Principles.
2. **Idea → Webnovel → Novel Pipeline** — Present an explicit **Creative Thesis**, draft serialized webnovel chapters, and execute authentic **WN → Light Novel structural & prose revision** into a unified Volume 1 (tightening arc boundaries, pruning stat walls into sleek Delta-Windows, adding banter/breathing room or POV interludes, planting foreshadowing).
3. **Story, Arc & Continuity Management Engine** — Design and write bespoke runnable code + structured data tracking characters, titles/builds, stats/gauges, skills, inventories, factions/constellations, timelines, arcs, and automated canon continuity validation.
4. **Programmatic Art, Diegetic Status UI & Combat/Progression Simulators** — Write runnable code generating browser-viewable visuals (cover/*kuchie* frontispiece, character cards/portraits, sleek diegetic holographic System/Constellation windows, maps, vertical-scroll manhwa panel strips / LN insert plates) AND runnable combat/progression simulation tests verifying Book 1's actual math.
5. **Playable HTML/JS Web Game Demo** — Build a genuinely playable **Three.js** (or comparable HTML/JS 3D/2D) web game grounded directly in Book 1's protagonist, setting, skills, enemies/boss, and sleek diegetic HUD — playable directly inside the local Taste Review Gallery.
6. **20-Book Series Architecture, Character Dossiers & Book 1** — Plot all **20 books** across interlocking sagas/seasons (with epoch-based qualitative power ladders, subgenre rotation, cast retention, and planted Book 1 → Book 15+ payoffs), craft rich character dossiers, and deliver Book 1.

---

## Quickstart (Zero Runtime Dependencies — Node.js 22.18+ Native TypeScript)

Requires **Node.js `>=22.18.0`** — runs strict TypeScript natively with **zero third-party runtime dependencies** (`node src/cli.ts ...`, `npm run cli -- ...`, or `npm link` for global `litrpg-bench`):

### 1. Try the Built-In Sample Fixture & Taste Review Gallery

Explore the CLI and interactive offline-capable web gallery immediately using the synthetic JP LN / KR Manhwa reference fixture in [`examples/sample-run/`](examples/sample-run/):

```bash
# Inspect static pre-flight telemetry (pillar coverage, word counts, WN->Novel diff, anti-slop scan)
node src/cli.ts inspect examples/sample-run

# Validate the sample human taste scorecard
node src/cli.ts score examples/sample-run --validate

# Build & launch the interactive Taste Review Gallery at http://127.0.0.1:8765
node src/cli.ts serve --include-examples
```

*(You can also run via `npm run cli -- inspect examples/sample-run` or link the bin with `npm link` to invoke `litrpg-bench` directly.)*

### 2. Run a Real Candidate Model Benchmark

```bash
# 1. Scaffold a new run workspace (tiers: quick | standard | marathon; research: web | offline)
node src/cli.ts init-run claude-run-1 \
  --model claude-opus-4 \
  --provider anthropic \
  --agent claude-code \
  --tier standard \
  --research-mode web

# 2. Point your AI agent at runs/claude-run-1/workspace/ and tell it to read and execute BRIEF.md autonomously.

# 3. Extract static pre-flight telemetry -> runs/claude-run-1/inspection.json
node src/cli.ts inspect runs/claude-run-1 --write

# 4. Launch the interactive Taste Review Gallery to read Book 1, inspect diffs/manhwa panels/code,
#    toggle Blind Mode, compare runs side-by-side, play the embedded 3D game, and save scores to scorecard.json
node src/cli.ts serve --runs-dir runs --include-examples

# 5. Export a clean Markdown review summary -> runs/claude-run-1/REVIEW.md
node src/cli.ts score runs/claude-run-1 --validate --render-md
```

---

## Benchmark Tiers

Every tier covers **all 6 pillars** on the exact same `workspace/manifest.json` contract, scaling depth and prose length cleanly while strictly banning `[TODO]` placeholders or stubbed chapters:

| Tier | Brief | Best For | Book 1 & Pipeline Target |
| :--- | :--- | :--- | :--- |
| **`quick`** | [`prompts/BRIEF_QUICK.md`](prompts/BRIEF_QUICK.md) | Fast model screening, prompt tuning, low-cost sweeps | 3–5 webnovel chs (4.5k–8k w) → structurally revised Act I + 20-book outline + all engines & playable vertical slice |
| **`standard`** *(default)* | [`prompts/BRIEF.md`](prompts/BRIEF.md) | Primary flagship model-vs-model taste comparisons | 8–12+ webnovel chs (15k–25k w) → cohesive 15k–30k w Volume 1 / Book 1 + 20-book outline + full tools, visuals & 3D game |
| **`marathon`** | [`prompts/BRIEF.md`](prompts/BRIEF.md) | Long-horizon endurance & context-rot stress test | 20–35+ webnovel chs (40k–70k+ w) → publication-ready 45k–80k+ w Volume 1 / Book 1 + full series bible, snapshots & multi-encounter 3D demo |

---

## CLI & npm Scripts Reference

| Command (`node src/cli.ts ...` or `litrpg-bench ...`) | Purpose | Key Flags |
| :--- | :--- | :--- |
| `init-run <run-id>` | Scaffold `runs/<run-id>/` with `run-config.json`, `scorecard.json`, `workspace/BRIEF.md`, and `manifest.template.json` | `--model` *(required)*, `--provider`, `--agent`, `--tier quick\|standard\|marathon`, `--research-mode web\|offline`, `--runs-dir`, `--notes`, `--force` |
| `inspect <run-dir>` | Validate schemas & compute static pre-flight telemetry (zero auto-scores, zero untrusted code execution) | `--write` *(saves `inspection.json`)*, `--json` |
| `score <run-dir>` | Initialize, validate, display, or render `scorecard.json` | `--init`, `--validate`, `--render-md` *(writes `REVIEW.md`)*, `--force` |
| `build-gallery` | Build static offline-capable Taste Review Gallery (`site/index.html` + bundled run assets) | `--runs-dir`, `--include-examples`, `--out-dir` |
| `serve` | Build (unless `--no-build`) and serve the interactive gallery locally with live `POST /api/scorecard/<run_id>` persistence | `--runs-dir`, `--include-examples`, `--out-dir`, `--host`, `--port`, `--no-build` |

Global flags: `-v, --version`, `-h, --help`.

| npm Script | Action |
| :--- | :--- |
| `npm run cli -- <command> [options]` | Run `node src/cli.ts` |
| `npm test` | Run full zero-dependency test suite (`node --test tests/*.test.ts`) |
| `npm run typecheck` | Run strict TypeScript typecheck (`tsc --noEmit`, once devDeps installed) |
| `npm run build` | Emit compiled JS + `.d.ts` into `dist/` (`tsc -p tsconfig.build.json`) |

---

## Thin Output Contract & Human Taste Scoring

Candidate agents enjoy **total creative and architectural freedom** inside `runs/<run-id>/workspace/` (choosing their own premise, subgenre blend, System rules, programming languages, visual pipeline, 3D/2D engine, and folder layout). They only write one thin discovery index — **`workspace/manifest.json`** — mapping 11 safe workspace-relative paths (`research`, `idea_pitch`, `webnovel_dir`, `novel_dir`, `series_outline`, `character_dossiers`, `book1_entrypoint`, `story_engine_dir`, `art_and_status_dir`, `game_simulator_dir`, `playable_game_html`).

Human reviewers evaluate each run in `scorecard.json` across **8 anchored axes (0–10)** — `genre_research_insight`, `editorial_evolution`, `story_engine_engineering`, `art_ui_and_simulation`, `playable_game_demo`, `series_and_character_architecture`, `book1_prose_and_hook`, and `cross_pillar_cohesion` — paired with an **independent `holistic_taste_score`**, behavioral litmus checks (`would_read_book_2`, `would_play_full_game`), `standout_moments[]`, and `slop_penalties[]`.

---

## Repository Map

```text
litrpg-bench/
├── package.json                      # Zero-runtime-dep ESM TypeScript package (Node >=22.18.0)
├── tsconfig.json                     # Strict erasable-syntax TS config (typecheck)
├── tsconfig.build.json               # Build config emitting dist/ + declarations
├── prompts/
│   ├── BRIEF.md                      # Flagship cold-handout directive (standard & marathon)
│   ├── BRIEF_QUICK.md                # Sprint-tier cold-handout directive (quick)
│   └── BRIEF_SPEC.md                 # Prompt-engineering rationale & customization guide
├── docs/
│   ├── BENCHMARK_DESIGN.md           # Full framework architecture, tiers & telemetry philosophy
│   ├── EXPECTED_OUTCOMES.md          # Deliverable anatomy, D-to-S quality spectrum & 9-part Slop Taxonomy
│   ├── TASTE_RUBRIC.md               # 1-to-1 human reviewer guide for scorecard.json
│   └── research/
│       ├── genre-anatomy.md          # Deep research: JP Isekai LN, KR Webnovels/Manhwa & comparative LitRPG
│       └── taste-benchmarks.md       # Deep research: Taste benchmarks & long-horizon agent evals
├── schemas/
│   ├── run-config.schema.json        # Run metadata & tier/mode contract
│   ├── run-manifest.schema.json      # Candidate workspace/manifest.json thin contract
│   └── scorecard.schema.json         # Human taste scorecard contract
├── src/
│   ├── types.ts                      # Shared TypeScript interfaces & contracts
│   ├── config.ts                     # Constants, rubric axes, pillars, tier targets & run discovery
│   ├── schemas.ts                    # Draft 2020-12 structural validators & safe-path checks
│   ├── init-run.ts                   # Workspace scaffolding & BRIEF.md rendering
│   ├── inspector.ts                  # Static pre-flight telemetry, WN->Novel diff & anti-slop scanner
│   ├── scoring.ts                    # Scorecard summary computation & REVIEW.md renderer
│   ├── cli.ts                        # Zero-dependency CLI entrypoint
│   ├── gallery.ts                    # Static Taste Review Gallery builder & local HTTP persistence server
│   └── gallery-assets/               # Offline-ready HTML/CSS/ES2020 JS gallery UI (incl. Blind Mode & Comparator)
├── examples/sample-run/              # Synthetic JP LN / KR Manhwa reference fixture (TS tools + playable game)
├── tests/                            # node:test suite (schemas, inspector, cli, gallery)
└── ROADMAP.md                        # Upcoming milestones & open design questions
```

---

## Running Tests

```bash
npm test
```

---

## License

Apache License 2.0 — see [LICENSE](LICENSE).
