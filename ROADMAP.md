# `litrpg-bench` Roadmap & Open Design Questions

This roadmap maps the concrete next milestones for evolving `litrpg-bench` beyond its zero-dependency TypeScript v1 foundation, integrating recommendations from [`docs/research/taste-benchmarks.md`](docs/research/taste-benchmarks.md) and [`docs/research/genre-anatomy.md`](docs/research/genre-anatomy.md), plus key design decisions for the repo owner to steer.

---

## Phase 1: v1 Foundation (Current Repo)
- [x] Deep practitioner genre research weighted toward JP Isekai Light Novels & KR Webnovels/Manhwa ([`docs/research/genre-anatomy.md`](docs/research/genre-anatomy.md)) and taste-benchmark research ([`docs/research/taste-benchmarks.md`](docs/research/taste-benchmarks.md))
- [x] Cold-handout candidate directives ([`prompts/BRIEF.md`](prompts/BRIEF.md), [`prompts/BRIEF_QUICK.md`](prompts/BRIEF_QUICK.md)) and prompt-design rationale ([`prompts/BRIEF_SPEC.md`](prompts/BRIEF_SPEC.md))
- [x] Thin Output Contract & Draft 2020-12 JSON Schemas ([`schemas/`](schemas/))
- [x] Zero-dependency Node 22+ native TypeScript CLI (`src/cli.ts`: `init-run`, `run`, `sandbox-start`, `sandbox-enter`, `sandbox-export`, `watch`, `sandbox-build`, `inspect`, `score`, `build-gallery`, `serve`), strict `tsconfig.json` / `tsconfig.build.json`, and `package.json` scripts
- [x] Two first-class isolated execution tracks (`docs/ISOLATION_AND_HARNESS.md`): **Track A** container-first automated `fx.sh` OpenAI-compatible runner (`--isolation container` default, `docker/Containerfile.fx-sandbox` with `--network=none`, host Unix-socket `llm.sock` zero-key-leak proxy, optional `egress.sock` blocklist proxy) and **Track B** ToS-compliant interactive first-party agent sandboxes (`src/manual-sandbox.ts`: `sandbox-start` / `sandbox-enter` / `sandbox-export` with tailored kickoff prompts for `agy` `/swarm /goal`, `claude-code` `/goal`, `codex` `/goal`, `opencode`, and `generic`), sharing fresh standalone git repos outside `litrpg-bench`, `GIT_ALLOW_PROTOCOL=none`, anti-clone shims, `watch` auto-discovery (`audit/sandbox-session.json`), and post-run `audit/isolation-report.json`
- [x] Offline-capable local Taste Review Gallery (`src/gallery.ts` + `src/gallery-assets/`: comparison matrix, Isolation & Execution-Mode Audit badges (`FX` vs `INTERACTIVE · <agent>`), Blind Mode header toggle, head-to-head Side-by-Side Run Comparator, 6-pillar tabbed inspector, side-by-side Webnovel↔Novel diff, art/status/vertical-manhwa-strip viewer, sandboxed playable game iframe, distraction-free Book 1 reader, and live `scorecard.json` persistence)
- [x] JP Light Novel / KR Manhwa-flavored synthetic reference fixture ([`examples/sample-run/`](examples/sample-run/)) with runnable TypeScript tools and `node:test` test suite (`tests/*.test.ts`)

---

## Phase 2: First Frontier Cohort & Diagnostic Inspector Upgrades
- [ ] **Execute Baseline Model Cohort (`quick` & `standard`):** Run 4–6 frontier model/harness pairs, record optional compute telemetry (`wall_clock_seconds`, `input_tokens`, `output_tokens`, `estimated_cost_usd`) inside `run-config.json`'s `extra`, and archive calibrated human `scorecard.json` reviews.
- [ ] **Per-Chapter Word Variance & Late-Book Fatigue Telemetry:** Extend `src/inspector.ts` to compute min/median/max chapter word counts and the ratio of final-third vs. opening-third chapter length — flagging Chroma-style context rot and stopping-pressure collapse automatically.
- [ ] **Cross-Pillar Entity Linkage Check:** Extract top character/skill/faction names from `character_dossiers` and `story_engine_dir` and check whether they actually appear in `book1_entrypoint`, `game_simulator_dir`, and `playable_game_html` — catching "Disconnected Pillar Syndrome" statically.
- [ ] **Informational Prose Slop & Repetition Telemetry (EQ-Bench Antislop Style):** Surface descriptive, non-scoring counters for AI house cliché density, n-gram repetition, and status-box-to-prose ratio inside `inspection.json`.
- [ ] **Opt-In Sandboxed Self-Test Execution (`inspect --run-self-tests`):** Add a strictly opt-in, timeout-bounded execution mode for `manifest.json`'s `self_test_commands` (preserving static-only safety by default) to capture pass/fail logs for Pillar 3 continuity validators and Pillar 4 combat simulators.

---

## Phase 3: Next-Gen Taste Review UX & Runtime Game Probing
- [ ] **Locked Blind Review & CLI `--blind` Mode:** Extend v1's opt-in Blind Mode header toggle with a `serve --blind` CLI flag, randomized per-session codenames (`Candidate Alpha`, `Candidate Beta`), and locked-until-scored persistence with an explicit *Reveal Models* gate — eliminating lab brand anchoring (*Design Arena* methodology).
- [ ] **Slice-Level Pairwise Taste Arena (Bradley-Terry Elo):** Add an "Arena" tab to pit two runs head-to-head on rapid 2-minute slices (Chapter 1 opening hook, Status UI / Manhwa Panel gallery, or Playable Game demo) to break ties cleanly and generate a local Bradley-Terry leaderboard alongside absolute scorecards.
- [ ] **Headless Browser Playable-Game Probe (Optional Playwright Plugin):** Inspired by *WorldBench* and *Design Bench*, optionally launch `playable_game_html` in headless Chromium to record uncaught console/page errors, verify non-blank `<canvas>` pixel variance, detect CDN timeouts, and capture crisp preview thumbnails for the Gallery overview cards.
- [ ] **Personal Axis Weight Profiles:** Allow reviewers to apply custom weighting presets (e.g., *Light Novel Prose-First*, *Manhwa Visuals & UI*, *Systems & Mechanics Nerd*, *Game-Dev First*) while keeping `holistic_taste_score` independent and unaveraged.

---

## Phase 4: Reproducible Research Modes & Multi-Agent Tracks
- [ ] **Frozen Curated Research Mode (`research_mode: "cached"`):** Inspired by *BrowseComp-Plus* and *RetroSearch*, bundle an optional read-only local `reference_corpus/` snapshot of public genre craft breakdowns so researchers can run 100% reproducible, zero-temporal-drift comparisons separating synthesis skill from search-API differences.
- [ ] **Single-Agent vs. Multi-Agent Studio Track:** Run coordinated multi-agent creative studios (researcher + novelist + LN editor + systems engineer + manhwa/UI artist + game dev) on the exact same `BRIEF.md` and `manifest.json` contract to compare single-agent coherence against multi-agent specialization.
- [ ] **Marathon Checkpointing & Cost/Taste Pareto Views:** Track multi-session overnight `marathon` runs (`extra.sessions`, wall-clock hours, estimated cost) and plot holistic taste vs. compute/cost inside the gallery.
- [ ] **Static Public Showcase Export:** Streamlined export command for publishing sanitized static galleries and human taste critiques to GitHub Pages or Cloudflare Pages.

---

## Open Design Questions for the Repo Owner

1. **Three.js Offline vs. Pinned CDN Policy (Pillar 5):** Currently `BRIEF.md` encourages self-contained/vendored JS or a built-in fallback if a CDN script is unreachable. Should `standard` runs allow pinned CDN Three.js ES modules (with fallback), or should we eventually vendor a local `three.module.min.js` inside `workspace/` for every run so all models play on identical 3D footing offline?
2. **Code-Generated Art vs. External Image Generation APIs (Pillar 4):** v1 emphasizes *agent-written code* generating art, vertical manhwa panels, and diegetic status UI (procedural SVG, HTML/CSS status cards, Canvas/WebGL renders, TypeScript/Node or Python scripts) so models compete fairly without paid image-API keys. Would you like an optional `asset_mode: "code-only" | "image-gen-enabled"` metadata field for harnesses with image-generation tools?
3. **Canonical Headline Tier:** Is `standard` (15k–30k word Volume 1 / Book 1 + full 20-book outline + all engines & playable game) your primary tier for comparing new frontier releases, or do you want `marathon` (45k–80k+ words) as the flagship benchmark?
4. **Blind Review Default:** v1 already ships an opt-in **Blind Mode** toggle in the Taste Review Gallery header — should model identities be hidden *by default* for `unreviewed` runs (gated behind an explicit Reveal action once scored), or remain opt-in?
5. **External LLM Reading Aids for Marathon Runs:** `litrpg-bench` strictly refuses automated quality scores so human taste stays sovereign. For 70k-word `marathon` runs, would you ever want a purely navigational chapter/entity index helper, or keep the entire pipeline 100% deterministic TypeScript telemetry + human reading?
