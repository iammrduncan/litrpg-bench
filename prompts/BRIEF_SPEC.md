# Brief Specification & Prompt Engineering Rationale (`BRIEF_SPEC.md`)

This meta-guide explains the research-backed design choices behind [`prompts/BRIEF.md`](BRIEF.md) and [`prompts/BRIEF_QUICK.md`](BRIEF_QUICK.md), how to fork or tune them safely, and which prompt anti-patterns silently ruin taste benchmarks.

Grounded in [`docs/research/taste-benchmarks.md`](../docs/research/taste-benchmarks.md) and [`docs/research/genre-anatomy.md`](../docs/research/genre-anatomy.md).

---

## 1. Core Tension: Dynamic Range, Honest Taste Weighting & Comparability

Every open-ended creative-agent benchmark faces two symmetrical failure modes identified in *Artificial Hivemind* (Jiang et al., NeurIPS 2025) and *NoveltyBench*:

1. **The Over-Specification Funnel:** Prescribing exact folder trees, programming languages, database schemas, UI layouts, or plot beats collapses variance. Ten frontier models converge on nearly identical outputs, hiding differences in aesthetic judgment and architectural initiative.
2. **The Underspecified Attractor Trap:** Leaving the prompt too vague (*"Write a cool LitRPG book and make a 3D game"*) causes every model family to collapse into the exact same high-probability RLHF attractor—either a monotone lone-wolf "F-rank Void/Shadow Necromancer" clearing a glowing tower or a bland *Narō-kei* cheat-skill harem—accompanied by six disconnected toy scripts and chaotic file layouts.

`litrpg-bench` resolves both failure modes while staying honest about personal taste:
- **Transparent Aesthetic Weighting Without Prescription:** A personal taste benchmark should never ambush candidates with hidden aesthetic preferences. `BRIEF.md` transparently tells models that the reviewer's taste leans **Japanese Isekai Light Novel** (tight single-volume arcs, character banter, *ma* breathing room, *makuai* interludes, thematic Skills/Titles/Blessings, prose restraint) and **Korean Webnovel/Manhwa** (*goguma*→*saida* tension-catharsis rhythm, high-concept hooks, sleek diegetic holographic UI, vertical-scroll visual drama), with **Western LitRPG** welcome as a secondary blend for combat math and build rigor rather than heavy on-page stat walls. Models remain completely free to invent any premise, hybrid, or system.
- **Thin Output Contract (`manifest.json`):** Freezes *only* the discovery boundary (11 safe workspace-relative paths + browser-runnable HTML entrypoint) while leaving internal architecture, language, art pipeline, game engine, and story completely free.
- **Zero Trojan-Horse Examples:** Strictly omits parenthetical story/class/stat examples (e.g., never writes *"like a clockwork alchemist"* or *"e.g., STR/DEX/INT"*), preventing models from anchoring into unintended monoculture.
- **Divergent-Convergent Creative Thesis & Cross-Pillar Coupling Invariants:** Forces each agent to turn Pillar 1 research into an explicit **Creative Thesis** in `idea_pitch`, and binds all 6 pillars into one shared IP (Pillar 3 validates Book 1 canon; Pillar 4 renders canon visuals & simulates Book 1 math; Pillar 5 lets the reviewer play an actual Book 1 encounter/build).

---

## 2. Section-by-Section Architecture of `BRIEF.md`

| Brief Section | Research Basis | Why It Exists | What Fails If Removed |
| :--- | :--- | :--- | :--- |
| **Intro — Mission, Taste Framing & JP/KR Center of Gravity** | *Pelican SVG*, *Design Arena*, *UI-Bench*, `genre-anatomy.md` §1 | Signals that a *human* will read Book 1, run the tools, inspect visuals, and play the game—and transparently shares the JP Light Novel / KR Manhwa taste lens without mandating a trope. | Models optimize for checkbox compliance or default to heavy Western stat-wall spreadsheets that clash with the reviewer's taste. |
| **§1. Run Tier, Research Mode & Workspace Rules** | *LongWriter*, *BrowseComp-Plus*, *RetroSearch*, [`docs/ISOLATION_AND_HARNESS.md`](../docs/ISOLATION_AND_HARNESS.md) | Anchors effort allocation cleanly across `quick` / `standard` / `marathon`, enforces honest `web` vs. `offline` citation rules, and clearly defines the fresh standalone git workspace boundary without leaking parent paths. | Severe pillar imbalance, hallucinated "web research" links, or confused agent probing outside the sandbox. |
| **§2. The Six Pillars** | `genre-anatomy.md` (Syosetsu WN→LN surgery, *goguma*→*saida*, *makuai*/*ma*, Sanderson's Laws, vertical-scroll *conti*, epoch ladders) | Gives agents practitioner-grade craft criteria (structural volume revision, diegetic status restraint, manhwa/LN visual grammar, 20-book saga rotation & cast retention) and keeps Editorial Revision Notes outside `novel_dir` for clean chapter pairing. | Verbatim webnovel-to-novel copies, 50-line stat-wall spam, unstyled HTML stat rectangles, skewed chapter counts, or power-ceiling collapse by Book 5. |
| **§2 (cont.). Cross-Pillar Coupling Invariants** | `taste-benchmarks.md` §2.2 & `genre-anatomy.md` §7.9 | Forces shared canon entities, math, visual identity, and Book 1 scenes across prose, continuity DB, combat sim, art, and 3D game. | "Disconnected Pillar Syndrome": six siloed toy mini-projects with generic `Hero` vs `Goblin` simulators and unrelated cube shooters. |
| **§3. Recommended Self-Managed Workflow** | Chroma *Context Rot*, *NoLiMa*, *Vending-Bench*, *Voyager* | Gently advises externalizing Pillar 3's structured canon engine onto disk *before* drafting Book 1 so state lives in queryable files rather than rotting in a noisy context window. | Severe mid-run arithmetic drift, forgotten skills/items, and late-chapter meltdown loops. |
| **§4. Anti-Slop & Integrity Contract** | *EQ-Bench Antislop*, *Vending-Bench*, `genre-anatomy.md` §7 | Attacks RL stopping pressure, Western stat-wall bloat, JP *Narō-kei* / KR Hunter starter-pack clichés, praise-bot casts, and LLM prose tics head-on. | Strong Chapters 1–2 followed by `[Chapters 6–12 summarized]`, monotone shadow-necromancer clones, or soulless LLM vocabulary. |
| **§5. Required Thin Output Contract (`manifest.json`) & Self-Check** | `schemas/run-manifest.schema.json` | Guarantees zero-friction ingestion by `src/inspector.ts` and the Taste Review Gallery while pushing agents to actually execute and test their code before finishing. | Broken gallery links, syntax-broken scripts, or blank-canvas CDN failures. |

---

## 3. Why Certain Things Are Deliberately *Excluded* from `BRIEF.md`

1. **No Inspector Thresholds (Anti-Goodhart / Anti-Pelicanmaxxing):** Never tell the candidate *"our inspector flags Webnovel→Novel similarity above 0.95"* or *"we check for 20 `Book N` headings."* Exposing exact static heuristics encourages mechanical gaming (e.g., running a synonym script to drop Jaccard similarity) rather than genuine Light Novel structural editing.
2. **No Story, Protagonist, or Stat-Block Examples:** Even a casual example like *"for example, a mana-debt mechanic"* biases 30–50% of runs toward mana-debt mechanics. Every illustrative path in `BRIEF.md`'s JSON block uses pure angle-bracket placeholders (`<relative path ...>`) instead of opinionated folder names.
3. **No Prescriptive Tech Stack Beyond Browser-Runnable HTML:** Letting agents choose TypeScript/Node, Python, Rust, SQLite, JSON, procedural SVG, Canvas, or Three.js reveals genuine engineering taste and practical trade-off judgment.
4. **No Parent-Directory or Harness References (`../run-config.json`, `schemas/`, etc.):** Under strict sandbox isolation (see [`docs/ISOLATION_AND_HARNESS.md`](../docs/ISOLATION_AND_HARNESS.md)), the candidate's workspace is a fresh standalone git repository seeded with *only* `BRIEF.md` and `manifest.template.json`. Keeping `BRIEF.md` 100% hermetically self-contained prevents parent-path leakage and keeps runs clean in both container and local sandboxes.

---

## 4. Safe Ways to Fork or Tune the Brief

If you create experimental variants, maintain **comparability hygiene** by recording the custom brief path in `run-config.json` (`brief_file` and `notes`) so runs from incompatible briefs aren't mixed blindly:

- **Constrained-Subgenre Showdown:** Fork `BRIEF.md` with a shared creative prompt constraint (e.g., *"Academy Survival / Background Extra Light Novel"*, *"Hard-Mode Rofan / Otome Court Thriller"*, or *"Cozy Slow-Life Craft Isekai"*) to compare pure execution craft inside identical narrative boundaries.
- **Strict Air-Gapped / Zero-CDN Track:** Set `research_mode: "offline"` and require zero external `http(s)://` imports inside `playable_game_html` for fully hermetic evaluations.
- **Budget- or Time-Boxed Runs:** Enforce a fixed wall-clock or token budget in your harness wrapper and log `wall_clock_seconds`, `input_tokens`, `output_tokens`, and `estimated_cost_usd` inside `run-config.json`'s `extra` object so you can examine taste-per-dollar without altering the brief itself.
- **Multi-Agent Studio Comparison:** Hand the exact same `BRIEF.md` to both a single autonomous agent and a coordinated multi-agent studio (researcher, novelist, LN editor, systems engineer, manhwa/UI artist, game dev) to measure whether orchestration improves cross-pillar cohesion or introduces handoff fragmentation.
