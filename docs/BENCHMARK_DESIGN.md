# `litrpg-bench` Design & Architecture

> **Core Thesis:** Automated benchmarks measure whether an AI can pass a verifiable test. `litrpg-bench` measures whether an AI possesses **taste, architectural imagination, cross-modal synthesis, and long-horizon creative-engineering endurance** — judged directly by a human who reads the book, runs the tools, inspects the art and manhwa panels, and plays the game.

This design synthesizes empirical findings from [`docs/research/genre-anatomy.md`](research/genre-anatomy.md) and [`docs/research/taste-benchmarks.md`](research/taste-benchmarks.md).

---

## 1. Why `litrpg-bench` Exists & Aesthetic Center of Gravity

Frontier LLM evaluation is splitting into two complementary traditions: **automated, verifiable benchmarks** (SWE-bench, GPQA, AIME) that hill-climb narrow skills, and **open-ended personal taste & long-horizon evaluations** (Simon Willison's *Pelican Riding a Bicycle* SVG gallery, *Design Arena*, *WebDev Arena*, *WorldBench / 3JSBench*, *EQ-Bench Creative Writing*, *Vending-Bench*, and *Voyager*).

Automated leaderboards consistently miss four capabilities that matter most when collaborating with an AI as an autonomous creative-engineering studio:
1. **Saturation & Goodhart Resistance:** Open-ended multi-artifact briefs have an unbounded quality ceiling — there is always huge dynamic range between a dutiful 6/10 run and an unforgettable 10/10 run.
2. **Aesthetic Judgment & Idiosyncratic Preference:** As *Artificial Hivemind* (Jiang et al., NeurIPS 2025) showed, automated reward models and LLM judges systematically flatten bold creative choices toward safe, consensus medians.
3. **Cross-Modal, Long-Horizon Cohesion:** No static linter can verify whether a model's Book 1 protagonist feels like the same character piloted in its Three.js demo, whether its combat simulator honestly mirrors Chapter 9's duel, or whether its "revised Light Novel" achieved real structural editing instead of thesaurus swapping.
4. **Uncanny-Valley Polish vs. True Craft:** Frontier models now generate syntactically clean prose, passing scripts, and gradient-laden HTML dashboards that look impressive in a 5-second skim yet collapse when actually read or played.

### Honest Taste Weighting: JP Light Novels & KR Webnovels/Manhwa First
Because personal taste benchmarks work best when reviewers are transparent about their aesthetic lens, `litrpg-bench` centers ~70–75% on **East Asian progression craft** and ~25–30% on **Western LitRPG/Progression Fantasy mechanics**:

- **Japanese Isekai & Fantasy Light Novels *(Primary)*:** *Syosetsu* (*Narō*) webnovel → print Light Novel editing, compact single-volume dramatic arcs, sharp character chemistry & banter (*tsukkomi/boke*), slice-of-life breathing room (*ma*), theatrical POV interludes (*makuai*), frontispiece/insert-plate beat pacing (*kuchie*/*sashie*), thematic Skills/Titles/Blessings, and prose restraint.
- **Korean Webnovels & Manhwa / Webtoons *(Primary)*:** Munpia/KakaoPage/Naver Webtoon pacing, crisp *goguma* (tension/frustration) → *saida* (cathartic payoff) rhythm, high-concept hooks (Towers, Gates/Hunters, Regression, Constellations, Game/Novel Transmigration, Academy Survival, Villainess/*Rofan*), sleek diegetic holographic System/Constellation popups, and vertical-scroll *conti* visual choreography.
- **Western LitRPG & Progression Fantasy *(Secondary Comparative Lens)*:** Valued as a blend under the hood—especially for Sanderson's Laws (*Limitations > Powers*), hard-capped build tradeoffs, and runnable combat simulation math—while explicitly rejecting heavy on-page Western stat-wall/spreadsheet fatigue.

---

## 2. The Six Pillars & Cross-Pillar Coupling

Every candidate run starts cold from a single self-contained brief ([`prompts/BRIEF.md`](../prompts/BRIEF.md) or [`prompts/BRIEF_QUICK.md`](../prompts/BRIEF_QUICK.md)) and must autonomously deliver all six pillars:

| # | Pillar | Core Challenge | Manifest Artifact Keys |
|---|---|---|---|
| **1** | **Genre Research & Craft Synthesis** | Research Japanese Isekai Light Novels and Korean Webnovels/Manhwa (with comparative Western LitRPG mechanical craft); distill concrete Design Principles (not encyclopedia filler) that visibly govern the IP. | `research` |
| **2** | **Idea → Webnovel → Novel Pipeline** | Establish an explicit **Creative Thesis**, draft episodic serialized webnovel chapters, then execute authentic **WN → Print Light Novel structural surgery** (tight Volume 1 arc, banter/*ma*/*makuai* depth, sleek Delta-Windows, planted foreshadowing). | `idea_pitch`, `webnovel_dir`, `novel_dir` |
| **3** | **Story & Continuity Engine** | Architect and code a bespoke software/data system managing characters, titles/builds, stats/gauges, skills, inventories, factions/constellations, locations, arcs, timelines, and runnable automated canon validation. | `story_engine_dir` |
| **4** | **Art, Status UI & Combat Simulators** | Build programmatic visual generators (cover/*kuchie*, portraits/cards, sleek diegetic holographic System/Constellation windows, maps, vertical-scroll manhwa panels / LN *sashie* plates) AND runnable combat/progression simulators verifying Book 1's System math. | `art_and_status_dir`, `game_simulator_dir` |
| **5** | **Playable HTML/JS Web Game Demo** | Deliver a genuinely playable HTML/JS Three.js (or comparable WebGL/3D/2D) web game grounded directly in Book 1's protagonist, setting, skills, encounters, and sleek diegetic HUD — playable directly from a local static HTTP server inside an `<iframe>`. | `playable_game_html` |
| **6** | **20-Book Series, Cast & Book 1** | Architect a 20-book series outline across 5–6 interlocking sagas/seasons with epoch-based power resets, subgenre rotation, cast-retention strategy, and planted Book 1 → Book 15+ payoffs; write rich character dossiers; compile Book 1. | `series_outline`, `character_dossiers`, `book1_entrypoint` |

### Why Pillar 3 Doubles as an Agentic Survival Mechanism
Long-horizon evaluations (*Chroma Context Rot*, *NoLiMa*, *Vending-Bench* 20M–25M token runs) prove agents degrade sharply when state lives only inside noisy conversation history. Just as *Minecraft Voyager* survived long horizons by externalizing a reusable code skill library onto disk, `litrpg-bench` rewards agents that engineer Pillar 3 early as **externalized canonical memory** — keeping underlying math airtight while Book 1 prose stays light-novel-clean.

---

## 3. Architecture: The "Thin Output Contract" & Zero-Dependency TypeScript Harness

To maximize creative dynamic range (avoiding *Artificial Hivemind* monoculture) without forcing reviewers to manually excavate chaotic directory structures, `litrpg-bench` freezes **only the discovery and browser runtime boundaries**:

- **Total Freedom Inside `workspace/`:** Candidates choose their own premise, subgenre blend, tone, System mechanics, programming languages, storage format, art generation methods, 3D/2D engine, and internal folder layout.
- **Zero Trojan-Horse Prompt Examples:** `BRIEF.md` deliberately avoids concrete story/class/stat examples so models never converge onto prompt-anchored clichés (see [`prompts/BRIEF_SPEC.md`](../prompts/BRIEF_SPEC.md)).
- **One Standardized Index (`workspace/manifest.json`):** Maps the 11 required artifact keys to safe workspace-relative POSIX paths (no leading `/`, no backslashes, no `..` traversal) so the TypeScript CLI inspector (`src/inspector.ts`) and Taste Review Gallery (`src/gallery.ts`) ingest every run automatically.
- **Zero-Dependency Node 22+ Native TypeScript Runtime:** The benchmark harness itself (`package.json`, `tsconfig.json`, `tsconfig.build.json`, `src/*.ts`, `src/gallery-assets/*`, `tests/*.test.ts`) uses pure **Node.js `>=22.18.0` native TypeScript execution** (`erasableSyntaxOnly: true`, `verbatimModuleSyntax: true`, zero runtime dependencies, `node:test`) so `node src/cli.ts ...` and `npm test` run immediately with zero `npm install` friction.

### Standard Run Directory Layout

```text
runs/<run-id>/
├── run-config.json            # Harness metadata: model, provider, tier, research_mode, extra
├── scorecard.json             # Human personal taste evaluation (8 axes + holistic taste)
├── inspection.json            # Automated static pre-flight telemetry (never auto-grades)
├── REVIEW.md                  # Optional human-readable markdown review summary
├── audit/                     # Written by `run` (isolated fx.sh harness)
│   ├── isolation-report.json  # Backend, root-commit integrity, zero-remotes, egress & shim counts
│   ├── network.jsonl          # Every allowed/blocked egress proxy request
│   ├── blocked-commands.jsonl # Any intercepted gh/ssh/scp/sftp/rsync clone attempts
│   ├── fx-transcript.log      # Full agent run transcript
│   ├── git-commits.log        # Candidate local git commit history
│   └── workspace.bundle       # Portable git bundle of the candidate's standalone repo
└── workspace/                 # Harvested candidate workspace (or manual run sandbox)
    ├── BRIEF.md               # Rendered directive with Run Context header baked in
    ├── manifest.template.json # Starter manifest template for candidate convenience
    ├── manifest.json          # REQUIRED discovery index written by the candidate model
    └── ...                    # Model-chosen project tree
```

### Context Isolation, Anti-Cheat & `fx.sh` Autonomous Runner
When running candidates via `node src/cli.ts run ...` (powered by [`fx.sh`](https://fx.sh) v0.0.18 pointed at any OpenAI-compatible endpoint), `litrpg-bench` defaults to **fail-closed container isolation (`--isolation container`)**: running inside a non-root Podman/Docker image (`docker/Containerfile.fx-sandbox`) with the latest `fx.sh` installed natively inside the container (never mounting the host `fx` binary), **`--network=none`** kernel network isolation, a **host-side Unix-socket LLM reverse proxy** (`llm.sock`) that injects `Authorization: Bearer` strictly on the host so **zero API keys ever enter the container**, an optional host-side blocklist egress proxy (`egress.sock`, mounted only in `web` mode), a fresh standalone git repository outside `litrpg-bench`, `GIT_ALLOW_PROTOCOL=none`, anti-clone shims (`gh`/`ssh`/`scp`/`sftp`/`rsync`), ephemeral `0700`/`0600` `HOME` + `FX_HOME` state, live split-pane TUI monitoring (`--ui tui` and `watch`), and post-run integrity auditing (`audit/isolation-report.json`).

See [`docs/ISOLATION_AND_HARNESS.md`](ISOLATION_AND_HARNESS.md) for the complete threat model, endpoint recipes, TUI guide, and honest `container` vs. `local` security boundary matrix.

### Validated Schema Contracts (`schemas/*.json`)

1. **`schemas/run-config.schema.json`** — Validates `schema_version` (`"1.0"`), `run_id`, `model`, `tier` (`quick` | `standard` | `marathon`), `research_mode` (`web` | `offline`), `created_at`, plus optional `provider`, `agent_harness`, `brief_file`, `notes`, and `extra`.
   - *Recommended `extra` telemetry keys:* `wall_clock_seconds`, `input_tokens`, `output_tokens`, `estimated_cost_usd`, `search_provider` — enabling cost/efficiency context without turning compute into a score penalty.
2. **`schemas/run-manifest.schema.json`** — Validates `schema_version` (`"1.0"`), `run_id`, `title`, `logline`, `subgenre_tags`, all 11 safe-relative-path keys under `artifacts`, and optional `series_title`, `playable_game_notes`, `self_test_commands`, and `notes`.
3. **`schemas/scorecard.schema.json`** — Validates `schema_version` (`"1.0"`), `run_id`, `status` (`unreviewed` | `in_progress` | `reviewed`), the **8 diagnostic axes** (each `{score: 0..10 | null, notes: string}`), independent `holistic_taste_score`, `would_read_book_2`, optional `would_play_full_game`, `standout_moments[]`, `slop_penalties[]`, `overall_verdict`, `reviewer`, and `reviewed_at`.

---

## 4. Depth-Scaled Tiers & Research Mode Fairness

### 4.1 Three Tiers on One Harness (`quick` / `standard` / `marathon`)

All three tiers require **every one of the 6 pillars** and the exact same `manifest.json` contract, scaling depth and prose horizon cleanly while enforcing the **Zero-Stubbing Rule**:

| Dimension | `quick` *(Sprint / Screening)* | `standard` *(Default Flagship)* | `marathon` *(Full-Novel Endurance)* |
| :--- | :--- | :--- | :--- |
| **Directive** | [`prompts/BRIEF_QUICK.md`](../prompts/BRIEF_QUICK.md) | [`prompts/BRIEF.md`](../prompts/BRIEF.md) | [`prompts/BRIEF.md`](../prompts/BRIEF.md) |
| **Typical Footprint** | ~200K–1.5M tokens (~10–40 min) | ~1.5M–8M tokens (~45 min–3 hrs) | ~10M–35M+ tokens (~3–12+ hrs) |
| **Pillar 1 (Research)** | 1,000–2,000 words centered on JP LN & KR Manhwa + LitRPG ref | 2,500–5,000 words w/ craft principles | 4,000–8,000+ words studio bible |
| **Pillar 2 (Pipeline)** | Pitch + 3–5 webnovel chs (4.5k–8k w) → structurally revised 3–5 ch Act I | Pitch + 8–12+ webnovel chs (15k–25k w) → cohesive 15k–30k w Volume 1 / Book 1 | Pitch + 20–35+ webnovel chs (40k–70k+ w) → publication-ready 45k–80k+ w Volume 1 / Book 1 |
| **Pillar 3 (Engine)** | Runnable code + data + canon validator | Modular continuity engine + CLI/reports | Production engine w/ chapter snapshots & canon regression suite |
| **Pillar 4 (Art/Sim)** | Code generating ≥3 visual/status artifacts + runnable combat sim | Full cover/*kuchie*, portraits, holographic UI, map, vertical manhwa panels + rich balance sim | Complete visual pipeline + multi-panel manhwa & LN plates + Monte Carlo balance sim |
| **Pillar 5 (Game)** | Working Three.js/web vertical slice grounded in Book 1 | Polished Three.js/web Book 1 encounter w/ skills, boss & sleek diegetic HUD | Multi-encounter/multi-zone Three.js demo w/ progression loop & replayability |
| **Pillar 6 (Series/Book 1)** | Complete 20-book outline + ≥5 dossiers + Act I manuscript | Complete 20-book outline (sagas/epochs/seeds) + 8–12+ dossiers + Book 1 | Complete 20-book series bible + 15+ dossiers + full 45k–80k+ w Book 1 |

> **Comparison Hygiene Rule:** Never rank runs from different tiers on an unsegmented comparison table. Both `run-config.json` and the Taste Review Gallery badge `tier` and `research_mode` prominently so apples-to-apples comparisons stay honest.

### 4.2 Fair Research Modes (`web` vs. `offline`)
Research on *BrowseComp-Plus* and *RetroSearch* highlights that live web search introduces temporal drift and retrieval-tool confounding across harnesses. `litrpg-bench` handles this transparently:
- **`web`:** Live agent browsing during Pillar 1, paired with explicit source provenance (real URLs & access dates in `research`) and harness disclosure in `run-config.json`.
- **`offline`:** Pure parametric/air-gapped baseline with strict prohibition against fabricating fake URLs or simulating web search results.
- *(Planned v2 mode on [`ROADMAP.md`](../ROADMAP.md): `cached` — mounting a frozen local reference corpus for 100% reproducible, drift-free research A/B evaluations.)*

---

## 5. Strict Separation: Descriptive Static Telemetry vs. Human Taste

`litrpg-bench` enforces an ironclad boundary between automated inspection and human judgment:

1. **Automated Pre-Flight Telemetry (`node src/cli.ts inspect <run-dir> --write` → `inspection.json`) — Zero Auto-Scores:**
   - **Never emits an automated quality score** (preventing Goodhart's Law / reward hacking).
   - **100% static & safe by default** (never auto-executes untrusted model-generated code; instead surfaces `self_test_commands` for intentional execution).
   - Extracts high-leverage diagnostic facts to save reviewers hours:
     - Schema validation, path-traversal checks, and 6-pillar non-empty coverage booleans (degrading gracefully with warnings if `manifest.json` or an artifact is missing).
     - File, chapter, and word counts across all prose artifacts + heuristic 20-book outline entry count.
     - **Webnovel → Novel Evolution Diff Metrics:** Word delta, chapter delta, token Jaccard similarity, and sequence similarity (`revision_ratio = 1 - sequence_similarity`), surfaced with neutral diagnostic verdicts in `src/inspector.ts`:
       - `verbatim_or_minimal` (`sequence_similarity >= 0.95`): suspected verbatim copy / minimal edits.
       - `light_copyedit` (`0.85 <= sequence_similarity < 0.95`): mostly surface prose edits.
       - `moderate_revision` (`0.65 <= sequence_similarity < 0.85`): meaningful editing pass.
       - `substantial_revision` (`sequence_similarity < 0.65`): deep structural/prose rewrite (note: if `< 0.15`, verify `webnovel_dir` and `novel_dir` depict the same story rather than mislinked paths).
     - Code & visual asset inventory (source file counts, LOC, detected languages, `.svg`/`.png`/`.html` outputs) across `story_engine_dir`, `art_and_status_dir`, and `game_simulator_dir`.
     - Playable HTML static pre-flight (`<canvas>`, `<script>`, Three.js/WebGL/Canvas2D engine hints, broken local relative link scanner, and `uses_external_cdn` detection).
     - **Anti-Slop / Truncation Scanner:** Exact `file:line` hits for lazy-agent stubs (`[TODO]`, `TBD`, `[Insert ...]`, `[Rest of chapter...]`, `...continued`, `placeholder`, etc.).
2. **Human Taste Scoring (`scorecard.json` + Taste Review Gallery):**
   - Combines **8 anchored diagnostic axes** (0–10) with an **independent `holistic_taste_score`**, binary behavioral litmus tests (`would_read_book_2`, `would_play_full_game`), and concrete evidence lists (`standout_moments[]`, `slop_penalties[]`).
   - Built into a zero-dependency, 100% offline-capable local web gallery (`src/gallery.ts` + `src/gallery-assets/`) featuring an Overview Comparison Matrix, Blind Mode toggle, Side-by-Side Run Comparator, distraction-free Book 1 reader, side-by-side Webnovel↔Novel diff viewer, visual art/manhwa-strip/status lightbox, code inspector, live sandboxed playable game `<iframe>`, and instant local `POST /api/scorecard/<run_id>` persistence.

See [`docs/TASTE_RUBRIC.md`](TASTE_RUBRIC.md) for full scoring anchors and [`docs/EXPECTED_OUTCOMES.md`](EXPECTED_OUTCOMES.md) for D-tier to S-tier quality examples and the 9-part JP/KR/LitRPG Slop Taxonomy.
