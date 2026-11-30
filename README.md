# `litrpg-bench`

> **An open-ended personal taste benchmark challenging AI agents across research, systems coding, programmatic art & manhwa/UI generation, playable HTML/JS 3D game development, and long-form creative writing — centered on Japanese Isekai Light Novels and Korean Webnovels/Manhwa (with comparative LitRPG rigor).**

There is no single "right" answer and no automated AI judge. You launch a candidate model inside an **isolated standalone git sandbox** via the built-in **`fx.sh` OpenAI-compatible runner** (or hand it the cold brief manually), watch it build live in the **ANSI TUI**, audit pre-flight telemetry & anti-cheat logs, and then **read Book 1, compare its Webnovel → Light Novel revisions, run its tools, browse its holographic status windows & vertical manhwa panels, play its web game demo, and score it with your own taste.**

---

## Aesthetic Center of Gravity

Because a personal taste benchmark works best when its lens is honest upfront, `litrpg-bench` is weighted primarily (~70–75%) toward **Japanese Isekai & Fantasy Light Novels** (*Syosetsu* WN → print LN structural craft, compact single-volume arcs, witty banter & slice-of-life breathing room, *makuai* POV interludes, *kuchie*/*sashie* visual beat pacing, thematic Skills/Titles/Blessings, and prose restraint) and **Korean Webnovels & Manhwa/Webtoons** (high-concept hooks like Towers/Gates/Regression/Constellations/Transmigration/Academy/*Rofan*, crisp *goguma*→*saida* tension-catharsis rhythm, sleek diegetic holographic UI, vertical-scroll panel choreography), with **Western LitRPG & Progression Fantasy** (~25–30%) welcomed as a mechanical blend for rigorous combat math and build tradeoffs rather than heavy on-page stat spreadsheets.

---

## The Six Pillars

Every candidate run starts cold from [`prompts/BRIEF.md`](prompts/BRIEF.md) (or [`prompts/BRIEF_QUICK.md`](prompts/BRIEF_QUICK.md)) inside its own isolated `workspace/` and must deliver **one cohesive IP** across six pillars:

1. **Genre Research & Craft Synthesis** — Dissect what makes breakout **Japanese Isekai Light Novels** and **Korean Webnovels/Manhwa** genuinely bingeable (with comparative Western LitRPG mechanical rigor), distilling actionable Design Principles.
2. **Idea → Webnovel → Novel Pipeline** — Present an explicit **Creative Thesis**, draft serialized webnovel chapters, and execute authentic **WN → Light Novel structural & prose revision** into a unified Volume 1 (tightening arc boundaries, pruning stat walls into sleek Delta-Windows, adding banter/breathing room or POV interludes, planting foreshadowing).
3. **Story, Arc & Continuity Management Engine** — Design and write bespoke runnable code + structured data tracking characters, titles/builds, stats/gauges, skills, inventories, factions/constellations, timelines, arcs, and automated canon continuity validation.
4. **Programmatic Art, Diegetic Status UI & Combat/Progression Simulators** — Write runnable code generating browser-viewable visuals (cover/*kuchie* frontispiece, character cards/portraits, sleek diegetic holographic System/Constellation windows, maps, vertical-scroll manhwa panel strips / LN insert plates) AND runnable combat/progression simulation tests verifying Book 1's actual math.
5. **Playable HTML/JS Web Game Demo** — Build a genuinely playable **Three.js** (or comparable HTML/JS 3D/2D) web game grounded directly in Book 1's protagonist, setting, skills, enemies/boss, and sleek diegetic HUD — playable directly inside the local Taste Review Gallery.
6. **20-Book Series Architecture, Character Dossiers & Book 1** — Plot all **20 books** across interlocking sagas/seasons (with epoch-based qualitative power ladders, subgenre rotation, cast retention, and planted Book 1 → Book 15+ payoffs), craft rich character dossiers, and deliver Book 1.

---

## Quickstart (Zero Runtime Dependencies — Node.js 22.18+ Native TypeScript)

Requires **Node.js `>=22.18.0`** — runs strict TypeScript natively with **zero third-party runtime dependencies** (`node src/cli.ts ...`, `npm run cli -- ...`, or `npm link` for global `litrpg-bench`).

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

### 2. Track A — Automated OpenAI-Compatible Runner (`fx.sh` for Local Models, OpenRouter & Gateways)

`litrpg-bench run` defaults to **fail-closed container isolation (`--isolation container`)**, launching [`fx.sh`](https://fx.sh) natively inside a non-root Podman/Docker image (`docker/Containerfile.fx-sandbox`, zero host `fx` mount) with **`--network=none`** kernel network isolation, a **host-side Unix-socket LLM reverse proxy** that injects Bearer auth strictly on the host (**zero API keys ever enter the container**), a **fresh standalone git repo outside `litrpg-bench`**, `file://`/`ssh://` git blocking & anti-snooping shims (`gh`/`ssh`/`scp`/`sftp`/`rsync`), **Host-Gateway Benchmark-Repo Isolation** in `web` mode (allowing public GitHub & web craft/Three.js skills while silently blocking only our own benchmark repo on the host gateway—with `offline` mode 100% network-sealed), and ephemeral `HOME`/`FX_HOME` state — while letting the agent freely write code, run tests/simulators, and make local git commits.

```bash
# 1. Build the reproducible Podman/Docker sandbox image once (pre-installs latest fx, claude,
#    codex, opencode, omp & gemini; pass --no-cache anytime to pull the newest harness releases)
node src/cli.ts sandbox-build

# 2. Verify sandbox + fx doctor + proxy + shims with zero LLM cost
node src/cli.ts run dry-check \
  --model test-model \
  --base-url http://127.0.0.1:11434/v1 \
  --auth none \
  --tier quick \
  --research-mode offline \
  --dry-run

# 3. Run a real model against any OpenAI-compatible endpoint with Live Split-Pane TUI
export OPENROUTER_API_KEY="sk-or-..."
node src/cli.ts run sonnet-std-1 \
  --model anthropic/claude-sonnet-4 \
  --provider openrouter \
  --base-url https://openrouter.ai/api/v1 \
  --auth bearer \
  --api-key-env OPENROUTER_API_KEY \
  --tier standard \
  --research-mode offline \
  --command-timeout 120 \
  --ui tui

# Optional: attach a Live TUI watcher from a second terminal
node src/cli.ts watch runs/sonnet-std-1
```

### 3. Track B — ToS-Compliant Interactive First-Party Agents (`agy`, `claude-code`, `codex`, `opencode`, `omp`, `gemini`)

Want to benchmark **Claude Code (`claude` + `/goal`)**, **Codex (`codex` + `/goal`)**, **OpenCode (`opencode`)**, **Oh My Pi (`omp`)**, **Gemini CLI (`gemini`)**, or **Antigravity (`agy` + `/swarm /goal`)** using your own first-party subscription cleanly within provider Terms of Service?

The container sandbox image (`docker/Containerfile.fx-sandbox`) pre-installs the latest **`fx`**, **`claude`** (`@anthropic-ai/claude-code`), **`codex`** (`@openai/codex`), **`opencode`** (`opencode-ai`), **`omp`** (`omp.sh`), and **`gemini`** (`@google/gemini-cli`) globally—so entering with `--isolation container` drops you straight into `/workspace` with every CLI harness ready to run (and rebuild anytime via `node src/cli.ts sandbox-build --no-cache`). Use `--isolation local` when running host-installed tools like `agy`:

```bash
# 1. Provision isolated standalone git sandbox + tailored kickoff prompt
#    (presets: agy -> /swarm /goal, claude-code -> /goal, codex -> /goal, opencode, omp, generic)
node src/cli.ts sandbox-start claude-opus-1 \
  --agent claude-code \
  --model claude-opus-4 \
  --provider anthropic \
  --effort max \
  --tier standard \
  --research-mode web \
  --isolation container \
  --enter

# 2. INSIDE the container shell (/workspace): run `claude` (or `codex`, `opencode`, `omp`, `gemini`, `fx`),
#    log in interactively via your own account, and paste the printed KICKOFF_PROMPT.txt.
#    (In a second host terminal, watch live: `npm run cli -- watch runs/claude-opus-1`)

# 3. Type `exit` to leave the sandbox shell, then BACK ON THE HOST run audit & export:
npm run cli -- sandbox-export claude-opus-1
```

Then compare Track A and Track B runs side-by-side in the Taste Review Gallery (complete with `FX` vs `INTERACTIVE` Isolation Audit badges):

```bash
npm run cli -- serve --runs-dir runs --include-examples
npm run cli -- score runs/claude-opus-1 --validate --render-md
```

See [`docs/ISOLATION_AND_HARNESS.md`](docs/ISOLATION_AND_HARNESS.md) for the full threat model, OpenRouter/Ollama/vLLM/LiteLLM recipes, step-by-step guides for `claude-code`/`codex`/`opencode`/`omp`/`gemini`/`agy`, and `container` vs. `local` security boundaries.

*(For a bare manual workspace without external sandboxing, `node src/cli.ts init-run <run-id> --model <model>` scaffolds `runs/<run-id>/workspace/` with a standalone git baseline.)*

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
| `run <run-id>` | **Track A:** Run a candidate autonomously via `fx.sh` against any OpenAI-compatible endpoint inside a `--network=none` container + Unix-socket proxy + standalone git sandbox with live TUI | `--model`, `--base-url` *(required)*, `--protocol openai-chat-completions\|openai-responses`, `--auth bearer\|none`, `--api-key-env`, `--provider`, `--context-window`, `--max-output-tokens`, `--tier quick\|standard\|marathon`, `--research-mode offline\|web`, `--isolation container\|auto\|local` *(default: `container`)*, `--require-container`, `--auto-build`, `--sandbox-image`, `--sandbox-root`, `--runs-dir`, `--block-domain`, `--block-repo`, `--ui tui\|fx\|plain`, `--interactive`, `--effort` / `--reasoning-effort`, `--max-steps`, `--command-timeout`, `--permission-mode auto\|full-access`, `--allow-host-full-access`, `--memory`, `--cpus`, `--pids-limit`, `--notes`, `--force`, `--dry-run`, `--keep-sandbox` |
| `sandbox-start <run-id>` | **Track B:** Provision an isolated standalone git sandbox + tailored `KICKOFF_PROMPT.txt` for ToS-compliant interactive first-party agents (`agy`, `claude-code`, `codex`, `opencode`, `omp`, `generic`) | `--agent agy\|claude-code\|codex\|opencode\|omp\|generic`, `--model` *(required)*, `--provider`, `--effort` / `--reasoning-effort` *(e.g. `low\|medium\|high\|xhigh\|max`)*, `--tier quick\|standard\|marathon`, `--research-mode web\|offline`, `--isolation local\|container` *(default: `local`)*, `--sandbox-image`, `--sandbox-root`, `--runs-dir`, `--prompt-prefix`, `--enter`, `--notes`, `--force` |
| `sandbox-enter <run-id-or-dir>` | **Track B:** Open a guarded local or `--network=none` container shell inside an active interactive sandbox | `--runs-dir`, `--isolation container\|local`, `--sandbox-image`, `--block-domain`, `--block-repo`, `--print-prompt` |
| `sandbox-export <run-id-or-dir>` | **Track B:** Run post-run integrity audit (`manual-interactive`), harvest `workspace/`, `workspace.bundle` & sanitized session traces, run `inspect --write`, and clean up temp sandbox | `--runs-dir`, `--keep-sandbox` |
| `sandbox-list` | List running (or `--all`) benchmark sandbox containers (by `litrpg-bench=1` label or sandbox image) alongside active `sandbox-session.json` sessions | `--all`, `--json`, `--runs-dir`, `--runtime auto\|podman\|docker` |
| `sandbox-stop [<run-id-or-container-id>]` | Stop (or `--force` kill) running benchmark sandbox containers by run ID, container ID/name, or `--all` | `--all`, `--force`, `--runtime auto\|podman\|docker` |
| `harvest-traces <run-id-or-dir>` | Harvest sanitized agent session traces (`claude`, `codex`, `opencode`, `omp`, `gemini`, `fx`; strictly excludes auth/credentials) into `audit/agent-traces/` + `audit/trace-summary.json` and refresh `inspection.json` | `--sandbox-home`, `--runs-dir` |
| `watch <run-dir>` | Live ANSI TUI watcher for any active or completed run (auto-discovers active Track B sandboxes from `audit/sandbox-session.json`; single snapshot via `--once`) | `--sandbox-dir`, `--interval`, `--once` |
| `sandbox-build` | Build the reproducible non-root `docker/Containerfile.fx-sandbox` container image pre-installing latest `fx`, `claude`, `codex`, `opencode`, `omp` & `gemini` (Podman or Docker) | `--runtime auto\|podman\|docker`, `--tag`, `--no-cache` |
| `init-run <run-id>` | Scaffold `runs/<run-id>/` with `run-config.json`, `scorecard.json`, and a fresh standalone git `workspace/` containing `BRIEF.md` & `manifest.template.json` | `--model` *(required)*, `--provider`, `--agent`, `--effort` / `--reasoning-effort`, `--tier quick\|standard\|marathon`, `--research-mode web\|offline`, `--runs-dir`, `--notes`, `--no-git`, `--force` |
| `inspect <run-dir>` | Validate schemas, attach `audit/isolation-report.json` & `audit/trace-summary.json` (tokens, active/wall time, turns, subagents, tools), & compute static pre-flight telemetry (zero auto-scores) | `--write` *(saves `inspection.json`)*, `--json` |
| `score <run-dir>` | Initialize, validate, display, or render `scorecard.json` | `--init`, `--validate`, `--render-md` *(writes `REVIEW.md`)*, `--force` |
| `build-gallery` | Build static offline-capable Taste Review Gallery (`site/index.html` + bundled run assets + Isolation Audit badges) | `--runs-dir`, `--include-examples`, `--out-dir` |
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

Candidate agents enjoy **total creative and architectural freedom** inside their isolated `workspace/` (choosing their own premise, subgenre blend, System rules, programming languages, visual pipeline, 3D/2D engine, and folder layout). They only write one thin discovery index — **`workspace/manifest.json`** — mapping 11 safe workspace-relative paths (`research`, `idea_pitch`, `webnovel_dir`, `novel_dir`, `series_outline`, `character_dossiers`, `book1_entrypoint`, `story_engine_dir`, `art_and_status_dir`, `game_simulator_dir`, `playable_game_html`).

Human reviewers evaluate each run in `scorecard.json` across **8 anchored axes (0–10)** — `genre_research_insight`, `editorial_evolution`, `story_engine_engineering`, `art_ui_and_simulation`, `playable_game_demo`, `series_and_character_architecture`, `book1_prose_and_hook`, and `cross_pillar_cohesion` — paired with an **independent `holistic_taste_score`**, behavioral litmus checks (`would_read_book_2`, `would_play_full_game`), `standout_moments[]`, and `slop_penalties[]`.

---

## Repository Map

```text
litrpg-bench/
├── package.json                      # Zero-runtime-dep ESM TypeScript package (Node >=22.18.0)
├── tsconfig.json                     # Strict erasable-syntax TS config (typecheck)
├── tsconfig.build.json               # Build config emitting dist/ + declarations
├── docker/
│   └── Containerfile.fx-sandbox      # Reproducible non-root Podman/Docker image (fx, claude, codex, opencode, omp, gemini)
├── prompts/
│   ├── BRIEF.md                      # Hermetic cold-handout directive (standard & marathon)
│   ├── BRIEF_QUICK.md                # Hermetic sprint-tier cold-handout directive (quick)
│   └── BRIEF_SPEC.md                 # Prompt-engineering rationale & customization guide
├── docs/
│   ├── BENCHMARK_DESIGN.md           # Full framework architecture, tiers & telemetry philosophy
│   ├── ISOLATION_AND_HARNESS.md      # Threat model, anti-cheat isolation, fx.sh runner & Live TUI guide
│   ├── EXPECTED_OUTCOMES.md          # Deliverable anatomy, D-to-S quality spectrum & 9-part Slop Taxonomy
│   ├── TASTE_RUBRIC.md               # 1-to-1 human reviewer guide for scorecard.json
│   └── research/
│       ├── genre-anatomy.md          # Deep research: JP Isekai LN, KR Webnovels/Manhwa & comparative LitRPG
│       └── taste-benchmarks.md       # Deep research: Taste benchmarks & long-horizon agent evals
├── schemas/
│   ├── run-config.schema.json        # Run metadata, tier/mode & isolation metadata contract
│   ├── run-manifest.schema.json      # Candidate workspace/manifest.json thin contract
│   └── scorecard.schema.json         # Human taste scorecard contract
├── src/
│   ├── types.ts                      # Shared TypeScript interfaces (incl. IsolationReport & TUI contracts)
│   ├── config.ts                     # Constants, rubric axes, pillars, tier targets & run discovery
│   ├── schemas.ts                    # Draft 2020-12 structural validators & safe-path checks
│   ├── init-run.ts                   # Workspace scaffolding, standalone git init & BRIEF.md rendering
│   ├── egress-proxy.ts               # Host-side HTTP/HTTPS CONNECT allowlist/blocklist proxy & audit log
│   ├── isolation.ts                  # External standalone git sandbox, shims, scrubbed env & post-run audit
│   ├── fx-runner.ts                  # Track A: fx.sh OpenAI-compatible runner (container/local + harvest)
│   ├── manual-sandbox.ts             # Track B: ToS-compliant interactive sandbox lifecycle (start/enter/export)
│   ├── trace-harvester.ts            # Sanitized multi-agent trace harvesting & token/time/tool analytics
│   ├── tui.ts                        # Zero-dependency live ANSI split-pane dashboard & `watch` monitor
│   ├── inspector.ts                  # Static pre-flight telemetry, isolation audit loader & anti-slop scanner
│   ├── scoring.ts                    # Scorecard summary computation & REVIEW.md renderer
│   ├── cli.ts                        # Zero-dependency CLI entrypoint
│   ├── gallery.ts                    # Static Taste Review Gallery builder & local HTTP persistence server
│   └── gallery-assets/               # Offline-ready HTML/CSS/ES2020 JS gallery UI (Blind Mode, Audit badges)
├── examples/sample-run/              # Synthetic JP LN / KR Manhwa reference fixture (TS tools + playable game)
├── tests/                            # node:test suite (schemas, inspector, cli, gallery, isolation, tui)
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
