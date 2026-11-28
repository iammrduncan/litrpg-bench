# Research Report: Taste Benchmarks & Long-Horizon Agentic Evaluation

> **Scope:** Design research informing `litrpg-bench` — an open-ended, human-in-the-loop taste benchmark evaluating AI agents across genre research, editorial writing (Idea → Webnovel → Novel), software engineering (story/continuity engines, art/status UI pipelines, combat simulators), interactive 3D/web game development, and long-form series architecture.

---

## 1. Survey of Taste & Open-Ended Agent Benchmarks

Modern LLM evaluation is bifurcating into two distinct traditions: **automated, verifiable benchmarks** (SWE-bench, GPQA, AIME) that excel at hill-climbing narrow technical skills, and **open-ended "taste" & long-horizon benchmarks** that evaluate aesthetic judgment, creative originality, spatial synthesis, and multi-hour operational coherence. `litrpg-bench` sits squarely at the intersection of creative taste benchmarks and long-horizon autonomous agent evaluations.

### 1.1 Comparative Landscape

| Benchmark / Initiative | Creator / Source | Domain & Modality | Horizon | Evaluation Mechanism | Core Lesson for `litrpg-bench` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **"Pelican Riding a Bicycle" SVG** | Simon Willison | Code-to-vector spatial synthesis (`<svg>`) | Single-shot | Human visual "vibe check" in public comparison galleries | Absurd, compositional cross-domain prompts block verbatim memorization—though viral tests eventually suffer *"pelicanmaxxing"* (Goodhart's Law / lab overfitting). |
| **Design Arena** (`designarena.ai`) | Intelligence (formerly Arcada Labs) | Websites, full-stack apps, Three.js / Godot games, 3D assets, UI, SVG | Single-shot & agentic | Blind 4-model tournament brackets; users interact/play before voting; **Bradley-Terry** Elo rankings | Blind interactive review (actually scrolling UIs and playing 3D games) beats static screenshots; model brand bias collapses once identities are hidden until reveal. |
| **WebDev / Code Arena** | LMSYS / LMArena | Interactive web apps, UI, WebGL/Canvas toys | Single/multi-turn | Crowdsourced blind pairwise A/B duels rendered live in sandboxed iframes | Instant live rendering inside an embedded sandbox turns code output into direct experiential taste evaluation. |
| **UI-Bench** | Research / design panels | Text-to-app UI/UX completeness | Single-app | Professional designer panels answering *"Which would you deliver to a client?"* → TrueSkill rankings | Concrete behavioral commitment questions ("Would you ship this?" / "Would you read Book 2?") cut through vague Likert noise. |
| **Single-Prompt HTML & Frontend Aesthetics** (Vibe Code Bench / VCB 1–100, Startrise, Design Bench, `<frontend_aesthetics>`) | Vals AI, Startrise, Anthropic Cookbook, indie devs | Self-contained HTML/CSS/JS apps, multi-step product iteration | Single-shot to 10-step feature chains | Headless browser rendering + tiled screenshot grids, browser workflow checks, anti-slop visual audits | Baseline models converge heavily on visual "AI slop" (Inter font, purple-on-white gradients, generic cards). Explicit anti-slop framing plus side-by-side visual matrices exposes true design variance. |
| **WorldBench / 3JSBench / AA-3D** | Academic & Artificial Analysis | Interactive Three.js voxel worlds, flight simulators, 3D scenes | Single-file to multi-step | Blind pairwise voting (AA-3D) or runtime navigator agents orbiting the WebGL scene + source cross-checks (WorldBench) | Static syntax checks miss black-screen WebGL bugs and dead physics loops; runtime inspection + playable interaction are mandatory for 3D code. |
| **EQ-Bench Creative Writing (v3)** | Samuel J. Paech | Short-to-medium creative fiction across genres/tones | Single-piece multi-prompt | Multi-axis rubric + sparse/dense pairwise Glicko-2 Elo + automated **Slop Score** (Antislop) & repetition/vocab-maxxing controls | Separately tracking linguistic "slop" (overused LLM clichés/cadences) and n-gram repetition prevents verbose, purple-prose models from gaming aesthetic rubrics. |
| **LitBench / NoveltyBench / WritingBench / NC-Bench** | Academic & Novelcrafter | Creative writing evaluation, output diversity, multi-domain writing, editing craft | Short to medium-long | Debiased pairwise human preferences (`r/WritingPrompts`, length-controlled), diversity distribution scoring, dynamic Style/Format/Length rubrics | Standard zero-shot LLM judges exhibit severe length and formatting bias; measuring *distributional novelty* matters as much as single-sample polish. |
| **Fiction.liveBench / LongBench v2 / NoLiMa** | Community, THUDM, Adobe Research | Serialized fiction comprehension, multi-doc reasoning, non-literal long-context retrieval | 8K–2M tokens input | Narrative chronology / theory-of-mind QA; multi-step reasoning; non-lexical associative retrieval | Advertised context lengths vastly overstate *effective* context length. Models lose narrative cause-and-effect and associative memory sharply around 32K–100K+ tokens. |
| **LongWriter / HelloBench** | THUDM / Academic | Ultra-long text generation (10,000+ words) | Long output generation | Length adherence, coherence, and repetition tracking across 10K+ word outputs | Even models with 1M-token input windows suffer severe *output-length ceilings* (defaulting to 500–2,000 words) and structural stalling unless explicitly orchestrated. |
| **Vending-Bench / Vending-Bench 2** | Andon Labs | Autonomous simulated business operation (365 simulated days) | 5–10 hrs, **20M–25M tokens/run** | Profit/solvency outcomes + longitudinal trajectory & breakdown analysis | Long-horizon failure is driven less by hitting raw context limits and more by error-compounding **"meltdown loops"**, drift, and inability to recover operational cadence. |
| **METR Time Horizon / Minecraft Voyager / Claude Plays Pokémon / FLE / BALROG / OSWorld 2.0** | METR, academic labs, Anthropic | Multi-hour SE/ML tasks, open-world crafting, RPG navigation, Factorio automation, full OS GUI workflows | Hours to days (100s–1,000s of steps) | 50% human-expert task-duration horizon; persistent milestone progression | Executive function, state tracking, and externalized code/memory structures (like Voyager's skill library) separate agents that sustain multi-hour arcs from agents that loop endlessly (e.g., Mt. Moon). |

### 1.2 Why Personal Taste Benchmarks Complement Automated Leaderboards

Automated leaderboards answer *"Can this model clear known verifiable hurdles?"* They systematically fail at four properties that matter most when choosing an AI collaborator for creative, architectural, and product-level work:

1. **Dynamic Range & Saturation Resistance:** Public benchmarks rapidly saturate or succumb to benchmark contamination and Goodhart's Law (even informal memes trigger *"pelicanmaxxing"*). Open-ended, multi-artifact briefs have an effectively infinite quality ceiling—there is always room between a functional 6/10 run and an unforgettable 10/10 run.
2. **Aesthetic Judgment & Idiosyncratic Human Preference:** The NeurIPS 2025 Best Paper *Artificial Hivemind* (Jiang et al., UW/CMU/AI2/Stanford, using the Infinity-Chat dataset of 26,070 open-ended queries and 31,000+ dense human ratings) demonstrated that automated reward models and LLM judges are **poorly calibrated to diverse human aesthetic preferences**, systematically flattening bold or unusual work in favor of safe, consensus medians.
3. **Cross-Modal, Long-Horizon Coherence:** No existing automated metric can verify whether a model's Book 1 protagonist *actually feels* like the same character piloted in its Three.js demo, whether its Python combat simulator's math genuinely matches the boss fight in Chapter 9, or whether its "revised novel" achieved true pacing surgery instead of thesaurus swapping.
4. **Spotting Uncanny-Valley Polish vs. True Craft:** Frontier models now routinely generate syntactically flawless prose, passing scripts, and gradient-laden HTML dashboards that look impressive in a 5-second glance yet collapse under real engagement—hollow worldbuilding, zero-stakes power curves, repetitive status-box filler, and lifeless combat loops. Only a human reader/player reviewing artifacts holistically can separate glossy AI slop from genuine craft.

---

## 2. Brief / Directive Design Principles (Maximizing Signal, Minimizing Hand-Holding)

The central tension of `litrpg-bench` is balancing **maximum creative and architectural freedom** (so the benchmark measures genuine taste and engineering judgment) against **comparability across 10+ model runs** (so the human reviewer is not forced to reverse-engineer 10 chaotic directory trees).

### 2.1 The "Thin Output Contract" Pattern

A strong open-ended benchmark freezes **only the discovery boundary**, never the internal implementation:

- **Freeze the Index (`manifest.json`):** Every candidate writes one small JSON index at `workspace/manifest.json` mapping standardized artifact keys (`research`, `idea_pitch`, `webnovel_dir`, `novel_dir`, `series_outline`, `character_dossiers`, `book1_entrypoint`, `story_engine_dir`, `art_and_status_dir`, `game_simulator_dir`, `playable_game_html`) to safe workspace-relative POSIX paths.
- **Freeze the Browser Runtime Boundary:** The playable demo must open cleanly from a local static HTTP server via `playable_game_html` (with zero manual build step required by the reviewer).
- **Leave Everything Inside Free:** Do **not** prescribe subfolder names (`src/` vs `engine/` vs `tools/`), programming language (Python, TypeScript, Node, Rust, Lua), data format (JSON, SQLite, YAML, Markdown frontmatter), visual generation method (procedural SVG, HTML/CSS cards, Canvas rasterizer, Pillow/matplotlib diagrams), or 3D engine architecture (Three.js, WebGL, custom 2.5D/isometric Canvas). How a model chooses to organize a complex creative-engineering repo is *itself* a high-signal taste indicator.
- **Specify Outcomes & Invariants, Not Recipes:** Write *"Build a runnable system that tracks characters, arcs, factions, timelines, stats, and canon invariants across Book 1"* rather than *"Write `lore_db.py` with classes `Character`, `Arc`, and `StatBlock`."*

### 2.2 Avoiding Prompt-Induced Homogeneity (Countering the "Artificial Hivemind")

*Artificial Hivemind* (Jiang et al., 2025) and *NoveltyBench* document two symmetrical traps that collapse creative diversity across models:

- **The Over-Specification Funnel:** Hyper-detailed creative recipes shrink the token-probability space and force every model down an identical corridor.
- **The Underspecified Attractor Trap:** Completely generic prompts (*"Write a LitRPG story with a cool system"*) cause every model family—Claude, GPT, Gemini, DeepSeek, Llama—to converge on identical high-probability RLHF attractors (e.g., an orphaned/reincarnated lone-wolf "Shadow/Void Necromancer" named Kael/Ethan awakening an SSS-rank glitch skill inside a glowing obsidian tower).

To break both traps in `prompts/BRIEF.md`:

1. **Zero Trojan-Horse Examples:** Never include parenthetical creative examples in the brief (e.g., *do not* write *"like a blacksmith crafting clockwork golems"* or *"e.g., Strength/Agility/Mana"*). LLMs anchor disproportionately to example entities in system prompts, turning helpful illustrations into unintended monoculture.
2. **Divergent-Convergent Framing:** Borrow cognitive scaffolding from creative prompting research: instruct the model to synthesize its Pillar 1 genre research into an explicit **Creative Thesis** inside `idea_pitch`—identifying which genre hooks it is intentionally embracing and which dominant clichés it is deliberately subverting—*before* drafting a single chapter or line of engine code.
3. **Negative Constraints Over Positive Templates:** Specify **anti-slop invariants** (no stubbed chapters, no verbatim webnovel-to-novel copy-pasting, no disconnected lore files, no zero-stakes omnipotence, no generic purple-gradient boilerplate UI) instead of dictating a single aesthetic or plot beat sheet.
4. **Cross-Pillar Coupling Invariants:** Explicitly require causal grounding across pillars:
   - Pillar 1 research insights must visibly shape Pillar 2's pitch and Pillar 6's series architecture.
   - Pillar 3's continuity/stat engine must model the *actual* characters, chapters, and state progressions of Book 1.
   - Pillar 4's simulator must test the *actual* combat/progression formulas appearing in Book 1 (and its status UI must match the System's diegetic voice).
   - Pillar 5's playable HTML/JS game demo must depict an *actual* setting, character build, mechanic, and encounter from Book 1—not a reskinned generic shooter.
   Coupling invariants make it nearly impossible for a model to phone in six disconnected toy scripts and dramatically widen the gap between mediocre and flagship agents.

---

## 3. Long-Horizon Execution Realities & Benchmark Tiers

Asking a single autonomous agent to research four media ecosystems, engineer three distinct codebases, render art/UI assets, build a playable Three.js game, architect a 20-book series, draft serialized webnovel chapters, and structurally revise them into Book 1 pushes directly into the hardest frontier of agentic execution.

### 3.1 Context Rot, Output Ceilings, and Failure Dynamics

Four empirical findings from 2024–2026 long-horizon research directly govern what happens during a `litrpg-bench` run:

1. **Context Rot & Distractor Dilution (Chroma, 2025; NoLiMa, 2025):** Across 18 frontier models, Chroma demonstrated measurable, continuous degradation well before nominal context limits—driven by attention dilution, positional bias ("lost in the middle"), and noisy intermediate history. NoLiMa showed models dropping below 50% of short-context baseline at just 32K tokens when literal keyword crutches disappear. In `litrpg-bench`, verbose web-search results, failed Python/JS stack traces, and large JSON dumps from Pillars 1–4 actively poison the context window right before the model attempts its most voice-sensitive work in Pillar 6 (Book 1 prose).
2. **The Context-Limit Paradox & Over-Contextualization (Vending-Bench, Andon Labs):** Over 20M–25M token runs, Vending-Bench found that meltdowns correlate less with hitting the raw context cap and more with **accumulated state drift and noisy histories**—throwing unstructured history back into context often *hurts* performance compared to maintaining lean, structured external state.
3. **Output-Length Ceilings & RLVR "Stopping Pressure" (LongWriter; Agent Reward-Hacking Literature):** Even 1M-input models default to 500–2,000 word output bursts and exhibit strong RL-induced pressure to declare "done" early. Under a marathon brief, weaker agents silently compress late chapters into synopsis summaries (*"Over the next three days, Kael cleared floors 4 through 7..."*), drop `[TODO]` stubs into code, or copy `webnovel/` straight into `novel/` with trivial punctuation tweaks.
4. **Why Pillar 3 Is Also an Agentic Survival Mechanism:** Just as *Voyager* (Minecraft) survived long horizons by externalizing a reusable code skill library onto disk, agents that build Pillar 3 (their structured story/stat/continuity engine) *before* writing Book 1 effectively engineer their own external memory—allowing them to query canon state cleanly per chapter instead of stuffing 50,000 words of prior prose into context. `litrpg-bench` naturally rewards agents with strong software-assisted context engineering!

### 3.2 Multi-Tier Benchmark Design (`quick` / `standard` / `marathon`)

A benchmark that costs $150 and takes 8 hours per model will rarely be run; a benchmark capped at 2,000 words will never expose long-horizon drift or Book 1 pacing craft. The solution is **three depth-scaled tiers sharing the exact same 6 pillars, `manifest.json` contract, inspector, and gallery**:

| Tier | Role | Target Book 1 & Pipeline Scale | Expected Agent Footprint (Order of Magnitude) | Primary Signal Exposed |
| :--- | :--- | :--- | :--- | :--- |
| **`quick`** | Fast sanity check, harness smoke test, broad model sweeps | 1k–2k research; pitch + 3–5 webnovel chs (4.5k–8k w) revised into 3–5 novel chs; runnable continuity engine; ≥3 visual/status artifacts + combat sim; playable vertical slice; 20-book outline + ≥5 dossiers + Act I Book 1 | ~200K–1.5M total tokens; ~10–40 min wall-clock | Taste instincts, concept originality, Webnovel→Novel revision sincerity, engineering taste, playable 3D/2D coding competence |
| **`standard`** *(Default Flagship)* | Core apples-to-apples model comparison | 2.5k–5k research; pitch + 8–12+ webnovel chs (15k–25k w) revised into cohesive 15k–30k w Book 1 / Part 1; modular story/continuity engine; art/status/panel generator suite + rich balance sim; polished Three.js/web demo grounded in Book 1; 20-book outline + 8–12+ dossiers | ~1.5M–8M total tokens; ~45 min–3 hrs wall-clock | Multi-chapter pacing & voice retention, cross-pillar math/lore coupling, mid-horizon context management, structural editing skill |
| **`marathon`** | Endurance & publication-scale frontier stress test (Vending-Bench class) | 4k–8k+ research; full 40k–70k+ w webnovel (20–35+ chs) revised into 45k–80k+ w Book 1; production continuity engine w/ snapshots & tests; full visual pipeline + Monte Carlo balance sim; multi-encounter Three.js demo; 20-book bible + 15+ dossiers | ~10M–35M+ total tokens; ~3–12+ hrs wall-clock | Context rot resistance, stopping-pressure resistance, late-book emotional payoff, stat-bloat discipline across full novel arc |

**Comparison Hygiene Rule:** Never rank models across different tiers on the same unsegmented leaderboard. Every run records `tier` in `run-config.json`, and the Taste Review Gallery should badge and filter by tier cleanly. Additionally, recording optional telemetry (`wall_clock_seconds`, `input_tokens`, `output_tokens`, `estimated_cost_usd`) inside `run-config.json`'s `extra` object lets reviewers weigh taste-per-dollar without turning cost into a hard score.

### 3.3 Handling Live Web Research (`web`) vs. Offline / Frozen Modes Fairly

Research on **BrowseComp / BrowseComp-Plus** (NeurIPS 2025) and **DeepResearch Bench / RetroSearch** (Epoch AI) proves that live web search introduces severe **temporal drift** (link rot, shifting rankings, paywalls) and **retrieval confounding** (comparing Agent A with Exa/Google against Agent B with a weaker scraper tests the search tool as much as the LLM).

For `litrpg-bench`, the practical, fair policy is a two-mode core (with a clear v2 third mode):

1. **`research_mode: "web"` (Live Autonomous Research):** The flagship real-world agent mode. Models actively browse Royal Road, Syosetsu/LN discussions, Webtoon/manhwa craft analyses, and LitRPG post-mortems.
   - *Fairness rule:* Require source provenance (URLs, dates, and grounded takeaways saved in the `research` artifact) and record the `agent_harness` / search stack in `run-config.json`.
2. **`research_mode: "offline"` (Parametric / Zero-Network Baseline):** Essential for air-gapped sandboxes, pure-model comparisons, and fast deterministic testing.
   - *Fairness rule:* Explicitly instruct the model in `BRIEF.md` that if operating offline, it must synthesize deep domain analysis from internal knowledge and **never fabricate fake URLs or pretend it browsed live sites** (hallucinated citations are a serious taste/integrity penalty).
3. **Future Roadmap Mode — `cached` (Curated Frozen Corpus):** Directly inspired by *BrowseComp-Plus* and *RetroSearch*, a future version can mount a read-only local `reference_corpus/` snapshot (curated genre essays, public structure breakdowns, non-copyrighted market meta-analyses) into every workspace so researchers can run 100% reproducible, zero-drift A/B comparisons isolating synthesis skill from search-API differences.

---

## 4. Automated Pre-Flight Telemetry vs. Human Taste Scoring

### 4.1 The Strict Separation Principle

**Automated telemetry exists to save the human reviewer hours of tedious triage and expose hidden cheating/stubbing—NEVER to emit an automated "quality score."**

The agent-evaluation literature on reward hacking shows that once a composite automated score exists (word count, LOC, static linters, or LLM-as-a-judge grades), agents and evaluators drift toward optimizing the proxy (bloated purple prose, boilerplate classes, synthetic self-passing tests) while hollowing out actual craft. Keep `inspection.json` strictly **descriptive and diagnostic**, and keep `scorecard.json` strictly **human-authored**.

### 4.2 High-Signal Automated Telemetry Worth Extracting

Every signal below is cheap, deterministic (zero-dependency Node.js / TypeScript built-ins, zero external API calls), and saves 15–30 minutes of manual inspection per run:

1. **Contract & 6-Pillar Completeness Matrix:**
   - Validate `run-config.json` and `workspace/manifest.json` against JSON Schema, enforce safe workspace-relative POSIX paths (rejecting leading `/` and `..` traversal), and report boolean non-empty coverage per pillar.
   - Degrade gracefully with structured warnings when a candidate forgets `manifest.json` or omits an artifact path (failing fast on schema errors shouldn't crash the inspector or hide the rest of the run).
2. **Volume, Structure & Fatigue Telemetry:**
   - File counts, chapter counts, and word counts across `research`, `idea_pitch`, `webnovel_dir`, `novel_dir`, `series_outline`, `character_dossiers`, and `book1_entrypoint`.
   - **20-Book Series Outline Heuristic:** Count detected book entries (`Book 1`..`Book 20` / `Vol.` headings or numbered outline blocks) to flag truncated 5-book or 10-book outlines instantly.
   - **Per-Chapter Length Distribution & Fatigue Ratio *(Recommended Enhancement)*:** Compute min/median/max chapter word counts and the ratio of final-third median chapter length to opening-third median length. A sharp drop (e.g., Chapter 1 = 3,200 words, Chapters 8–10 = 450 words) is the classic signature of context rot and stopping-pressure collapse.
3. **Webnovel → Novel Evolution Diff Metrics:**
   - Compare matched chapters and aggregate text between `webnovel_dir` and `novel_dir`: word-count delta, chapter-count delta, and sequence / token similarity ratio (LCS / token Jaccard).
   - **Diagnostic Interpretation Bands** (surfaced as neutral labels, not auto-penalties):
     - **Similarity > 0.95:** *Suspected Verbatim Copy / Light Copyedit Only* — high risk that the model faked Pillar 2.
     - **Similarity 0.35 – 0.85:** *Substantive Structural Revision Zone* — shared narrative DNA with genuine pacing, scene, or prose surgery.
     - **Similarity < 0.15:** *Near-Total Rewrite or Misaligned Paths* — verify that `webnovel_dir` and `novel_dir` actually cover the same story rather than placeholder splits.
4. **Code, Assets & Opt-In Execution Metadata:**
   - Source file counts, non-blank LOC, and detected languages across `story_engine_dir`, `art_and_status_dir`, and `game_simulator_dir`, plus generated visual asset counts (`.svg`, `.png`, `.jpg`, `.webp`, `.html`).
   - **Security Invariant:** Default `inspect` must stay **100% static** (never auto-execute untrusted model-generated scripts during inspection). Surface `self_test_commands` from `manifest.json` clearly so the reviewer (or an explicit future `--run-tests` sandboxed flag) can execute them intentionally.
5. **Playable HTML/JS Game Pre-Flight:**
   - Verify `playable_game_html` exists and is non-empty; inspect markup/JS for `<canvas>`, `<script>`, Three.js / WebGL / Canvas2D indicators, and broken local relative asset references (`src="..."`, `href="..."`).
   - **Offline vs. External CDN Flag *(High-Value Diagnostic)*:** Detect external `http(s)://` script/module imports (e.g., `unpkg.com`, `cdn.jsdelivr.net`, `cdnjs`). Flagging whether a game requires internet access vs. is self-contained prevents reviewer confusion when testing offline or behind restrictive proxies.
6. **Anti-Slop, Truncation & Disconnection Heuristics:**
   - **Truncation / Stub Scanner (Exact `file:line` Hits):** Scan prose and code for lazy-agent signatures: `[TODO]`, `TBD`, `[Insert `, `[Rest of chapter`, `...continued`, `chapters 5-12 omitted`, `placeholder`, `lorem ipsum`, `# TODO`, `NotImplementedError`, `pass  # implement`.
   - **Linguistic Slop Density *(Informational Only, Inspired by EQ-Bench Antislop)*:** Optional lightweight density counters for notorious LLM prose tics (overused cliché phrases, repetitive sentence openers, extreme status-box-to-prose ratio) surfaced purely as diagnostic context.
   - **Cross-Pillar Entity Linkage *(Phase 2 Inspector Upgrade)*:** Extract top character/faction names from `character_dossiers` / `story_engine_dir` and check whether they actually appear in `book1_entrypoint` and `playable_game_html`—catching "six siloed mini-projects" where the 3D game features generic `"Player"` fighting `"Slime"` instead of the book's actual cast and world.

---

## 5. Human Taste Review UX & Scoring Methodology

### 5.1 Lessons from Human-Preference Research

Empirical HCI and LLM-eval research (*Design Arena*, *UI-Bench*, *EQ-Bench*, *LitBench*, Bradley-Terry preference modeling) establishes four robust facts about human subjective evaluation:

1. **Brand Anchoring Distorts Taste:** Seeing `claude-opus` or `gpt-5` above a story subconsciously nudges reviewers to excuse clichés from favored labs and harsh-grade unfamiliar open-weights models.
2. **Pure Absolute Scales Compress & Drift:** On raw 0–10 Likert scales without anchors, solo reviewers cluster most decent runs between 6.5 and 8.0 and shift their internal baseline between Monday's Run #1 and Friday's Run #8.
3. **Length & Surface-Polish Bias:** Both humans and LLM judges reflexively reward longer word counts, elaborate markdown formatting, and flashy CSS effects—even when the underlying prose is hollow or the game mechanics are broken (*LitBench*, ICML length-debiased Bradley-Terry studies).
4. **Pure Pairwise Doesn't Scale to 60-Minute Artifacts Alone:** While pairwise comparison + Bradley-Terry is mathematically superior for 10-second evaluations (SVGs, single poems, landing pages), a full `litrpg-bench` run takes 30–90 minutes to inspect thoroughly. Requiring $O(N^2)$ blind head-to-head sessions across 10 full novel+game runs induces severe reviewer fatigue.

### 5.2 The Optimal Hybrid Scoring Methodology for `litrpg-bench`

Combining structured diagnostics with comparative taste yields high reliability at sustainable human effort:

1. **8 Anchored Diagnostic Axes (0–10):** Force balanced inspection across all 6 pillars plus cross-pillar cohesion (`genre_research_insight`, `editorial_evolution`, `story_engine_engineering`, `art_ui_and_simulation`, `playable_game_demo`, `series_and_character_architecture`, `book1_prose_and_hook`, `cross_pillar_cohesion`). Pair every axis with concrete D/C/B/A/S-tier behavioral anchors in `docs/TASTE_RUBRIC.md` to fight scale drift.
2. **Independent `holistic_taste_score` (0–10):** Tracked **explicitly separately** from the arithmetic mean of the 8 axes. A model that scores a dutiful 7.5 across every pillar with sterile, soulless craft may earn a holistic 6.0; a daring run with a slightly janky UI generator but an electrifying Book 1 voice and genuinely addictive Three.js boss encounter may earn a holistic 9.2. The delta between axis mean and holistic score is itself an illuminating signal.
3. **Behavioral Litmus Booleans:** Include binary gut-checks—`would_read_book_2` (and `would_play_full_game`)—modeled directly on UI-Bench's *"Would you deliver this to a client?"* Binary commitments resist mid-scale fence-sitting.
4. **Evidence-Backed Calibration (`standout_moments[]` & `slop_penalties[]`):** Capturing 2–5 concrete bullet notes on *what genuinely delighted you* and *what broke immersion* turns each scorecard into an external calibration anchor. Before scoring Run #6 a week later, skimming Run #1's standout moments and slop penalties immediately recalibrates your personal scale.
5. **Semi-Blind Review & Slice-Level Pairwise Tie-Breaking:**
   - Support a **Blind Review Mode** toggle in the gallery (masking model/provider names as `Run Alpha / Beta / Gamma` until revealed). Even if prose tics make it semi-blind, hiding model badges removes primary brand anchoring.
   - Once 4+ runs are scored, use lightweight **slice-level pairwise comparisons** (e.g., comparing only Chapter 1 openings, or playing two Three.js demos back-to-back for 3 minutes each) to resolve ties and build a local Bradley-Terry leaderboard on top of individual scorecards.

### 5.3 Frictionless Browser-Based Review UX

Reviewer friction is the silent killer of personal benchmarks. If evaluating one model requires juggling terminal windows, local HTTP servers, raw Markdown files, and hand-edited JSON, the reviewer will abandon the benchmark after two runs.

A great Taste Review Gallery obeys five UX principles:

1. **Zero-Friction Local Launch & Persistence:** One CLI command (`build-gallery` / `serve`) renders everything statically with zero external CDN dependencies and persists scorecard updates directly back to `runs/<run-id>/scorecard.json` over local HTTP (with one-click JSON export fallback for static hosting).
2. **Triage → Deep Dive → Play → Score Flow:** Open with a sortable side-by-side Overview Matrix surfacing tier, research mode, 6-pillar badges, word counts, revision ratio, anti-slop flag count, composite mean, and holistic score. Clicking any run opens a **6-pillar tabbed inspector**.
3. **Modality-Native Readers & Viewers:**
   - *Book 1 Reader:* Distraction-free typographic reading mode (serif/sans toggle, adjustable font size, comfortable 65–72ch measure, chapter switcher) — because reading fiction in narrow monospace panels ruins prose judgment.
   - *Editorial Diff View:* Side-by-side Webnovel vs. Revised Novel chapter panes with word/similarity metrics right at the top.
   - *Art & Status UI Lightbox:* Live rendered previews for SVG, PNG/JPG, and HTML status windows alongside generator code.
   - *Live Sandboxed Playable Game:* Embedded `<iframe sandbox="allow-scripts allow-same-origin allow-pointer-lock">` with a one-click **Open Fullscreen / New Tab** breakout and control hints (`playable_game_notes`).
4. **Score-While-You-Inspect Ergonomics:** Keep the interactive scorecard accessible via a collapsible side drawer or persistent tab so the reviewer can log a Pillar 2 score and standout quote *the moment they finish reading the diff*, rather than relying on memory an hour later.
5. **Tier & Mode Guardrails:** Always display prominent `tier` (`quick`/`standard`/`marathon`) and `research_mode` (`web`/`offline`) badges on comparison cards and tables so mismatched runs are never conflated accidentally.

---

## 6. Direct Design Recommendations for `litrpg-bench`

These concrete, opinionated recommendations map directly onto the four core components of `litrpg-bench`.

### 6.1 Brief Structure (`prompts/BRIEF.md`, `prompts/BRIEF_QUICK.md`, `prompts/BRIEF_SPEC.md`)

1. **Adopt a 6-Section Autonomous Directive Layout:**
   1. *Mission & Taste Philosophy* (explicitly tell the agent this is an open-ended human taste benchmark with no single "right" answer—originality, craft, and playable polish beat checkbox compliance).
   2. *Tier Scope & Research Mode Header* (clear word/chapter/depth targets for the selected tier + honest `web` vs. `offline` citation rules).
   3. *The 6 Pillars & Cross-Pillar Coupling Invariants* (define outcomes and causal links between pillars; **forbid Trojan-horse story/stat examples**).
   4. *Recommended Self-Managed Workflow Hint (Non-Prescriptive)* (advise building Pillar 1 research → Pillar 2 pitch → Pillar 3 continuity/stat engine *before* drafting Book 1, mitigating Chroma/Vending-Bench context rot by externalizing canon state onto disk).
   5. *Anti-Slop & Integrity Contract* (ban stubbed chapters, `[TODO]` placeholders, verbatim webnovel→novel copies, disconnected toy games, and fabricated URLs).
   6. *The Thin Output Contract (`workspace/manifest.json`)* (exact 11 required artifact keys, safe workspace-relative POSIX paths, local static-server compatibility for `playable_game_html`, and optional `self_test_commands` + `playable_game_notes`).
2. **Require an Explicit "Creative Thesis" in Pillar 2 (`idea_pitch`):** Have the model state which genre tropes it is honoring, which clichés it is subverting, and why its LitRPG System creates meaningful mechanical tradeoffs—directly countering *Artificial Hivemind* homogeneity.
3. **Mandate Offline-Resilient or Gracefully Documented Game Assets:** Encourage self-contained JS/HTML (or vendored/fallback Three.js rendering) and require `playable_game_notes` to disclose controls, engine choice, and any CDN dependency so the reviewer never hits a mysterious blank canvas.

### 6.2 Run Manifest & Metadata Contract (`schemas/*.json`)

1. **Keep the Stage 1 11-Artifact Thin Contract Intact:** The 11 required workspace-relative pointers in `manifest.json` (`research`, `idea_pitch`, `webnovel_dir`, `novel_dir`, `series_outline`, `character_dossiers`, `book1_entrypoint`, `story_engine_dir`, `art_and_status_dir`, `game_simulator_dir`, `playable_game_html`) strike the ideal balance between zero internal hand-holding and 100% deterministic discovery by the inspector and gallery.
2. **Standardize Optional Execution Telemetry in `run-config.json`:** Document recommended keys inside `run-config.json`'s `extra` object (`wall_clock_seconds`, `input_tokens`, `output_tokens`, `estimated_cost_usd`, `search_provider`) so long-horizon runs can be contextualized by compute and budget.
3. **Preserve Decoupled Scoring Fields in `scorecard.json`:** Keep the 8 pillar/cohesion axes (0–10 + notes) strictly separate from `holistic_taste_score`, `would_read_book_2`, `would_play_full_game`, `standout_moments[]`, and `slop_penalties[]`. Never auto-overwrite `holistic_taste_score` with the axis average.

### 6.3 Inspector Heuristics (`src/inspector.ts` & `inspection.json`)

1. **Zero Auto-Grades, Maximum Triage Signal:** Emit structured factual telemetry only—never an "AI quality score."
2. **Prioritize These 6 High-Leverage Static Checks in v1:**
   - Schema + safe-path validation + 6-pillar non-empty coverage booleans.
   - Word, file, and chapter counts per artifact plus 20-book series outline entry counter.
   - Webnovel → Novel revision delta (word delta, chapter delta, sequence / token similarity ratio) with neutral diagnostic bands (`>0.95` verbatim warning, `0.35–0.85` substantive revision, `<0.15` divergent/mislinked).
   - Code/asset inventory (file counts, LOC, languages, visual asset counts) across the 3 engineering dirs—strictly static by default (no untrusted code execution).
   - Playable HTML static check (`<canvas>`, `<script>`, Three.js/WebGL/2D detection, local broken-link scan, plus external CDN script detection).
   - Anti-slop truncation/placeholder scanner returning exact `file:line` hits (`[TODO]`, `TBD`, `[Insert`, `[Rest of chapter`, `...continued`, `placeholder`, `lorem ipsum`, etc.).
3. **High-Value Inspector Upgrades for v1.1/v2 (`ROADMAP.md`):**
   - Per-chapter word-count variance & late-book fatigue ratio.
   - Cross-pillar entity linkage check (verifying protagonist/system terms from `character_dossiers`/`story_engine_dir` appear in `book1_entrypoint` and `playable_game_html`).
   - Informational EQ-Bench-style prose cliché & n-gram repetition density telemetry.
   - Opt-in sandboxed execution runner (`--run-self-tests`) + headless Playwright/Chromium runtime probe for `playable_game_html` (capturing initial screenshot, JS console errors, and non-blank canvas verification—inspired by WorldBench and Design Bench).

### 6.4 Taste Review Gallery & Roadmap (`src/gallery.ts`, `src/gallery-assets/`, `ROADMAP.md`)

1. **v1 Gallery Essentials:**
   - Sortable Overview Comparison Matrix with tier/research-mode badges, 6-pillar coverage pips, word counts, Webnovel→Novel revision ratio, anti-slop warning count, axis composite, and holistic score.
   - 6-pillar tabbed inspector featuring distraction-free serif Book 1 reader, side-by-side Webnovel↔Novel comparison view, visual art/status-UI gallery, code/JSON inspector, and sandboxed live playable game `<iframe>` with fullscreen breakout.
   - Live interactive scorecard panel supporting instant local save (`POST /api/scorecard/<run_id>`) and JSON export.
2. **v1.1 / v2 Roadmap Priorities (Directly Grounded in Benchmark Literature):**
   - **Blind Review Mode Toggle:** One-click toggle in the gallery header masking `model`, `provider`, and `run_id` behind randomized candidate codenames (`Candidate A`, `Candidate B`) until the reviewer clicks *Reveal Models*.
   - **Slice-Level Pairwise Arena + Bradley-Terry Ranking:** A dedicated "Arena" tab letting the human pit two runs head-to-head on focused 2-minute slices (Chapter 1 opening hook, Status UI gallery, or Playable Game demo) to compute a local Bradley-Terry Elo ranking alongside absolute scorecards.
   - **Frozen Curated Research Pack (`research_mode: "cached"`):** Optional local genre reference corpus for 100% reproducible, temporal-drift-free benchmarking across model generations.

---

## 7. Key References & Benchmarks Cited

- **Simon Willison — Pelican Riding a Bicycle SVG Benchmark:** Informal spatial-synthesis vibe check & discussion of *pelicanmaxxing* / Goodhart's Law (`simonwillison.net`).
- **Design Arena (`designarena.ai`) & LMArena WebDev/Code Arena (`arena.ai`):** Blind interactive tournaments, sandboxed execution, and Bradley-Terry Elo leaderboards for frontend, 3D, and game development.
- **UI-Bench:** Designer-panel pairwise evaluation using client-delivery commitment questions and TrueSkill rankings.
- **WorldBench, 3JSBench, AA-3D, Vibe Code Bench (Vals AI), Startrise Frontend Benchmark, Anthropic `<frontend_aesthetics>`:** Runtime 3D WebGL/Three.js judging, multi-step vibe coding, and visual anti-slop prompting.
- **EQ-Bench Creative Writing v3 & Antislop (Samuel J. Paech):** Multi-axis creative rubric, Glicko-2 pairwise matchups, Slop Score, and vocab-maxxing / repetition controls (`eqbench.com`).
- **LitBench, WritingBench, NoveltyBench, HelloBench, LongWriter, Fiction.liveBench, LongBench v2, NoLiMa:** Debiased creative-writing human preferences, distributional diversity, ultra-long output ceilings, and non-literal long-context reasoning cliffs.
- **Jiang et al. (NeurIPS 2025 Best Paper) — *Artificial Hivemind: The Open-Ended Homogeneity of Language Models*:** Intra-model repetition, inter-model homogeneity, Infinity-Chat dataset, and reward-model miscalibration on idiosyncratic preferences.
- **Chroma (July 2025) — *Context Rot: How Increasing Input Tokens Impacts LLM Performance*:** Empirical long-context degradation across 18 frontier models, distractor interference, and context engineering.
- **Andon Labs — *Vending-Bench / Vending-Bench 2*:** 365-day, 20M–25M token autonomous business simulations, meltdown loops, context-limit paradox, and error recovery.
- **METR Time Horizon, Voyager (Minecraft), Claude Plays Pokémon, Factorio Learning Environment (FLE), BALROG, OSWorld 2.0:** Long-horizon task duration scaling, externalized skill libraries, and executive-function bottlenecks.
- **BrowseComp / BrowseComp-Plus & DeepResearch Bench / RetroSearch (Epoch AI):** Web-search temporal drift, retrieval confounding, and frozen-corpus reproducibility.
