# Personal Taste Rubric (`scorecard.json` Reviewer Guide)

`litrpg-bench` is a **human-in-the-loop personal taste benchmark**. Automated pre-flight telemetry (`inspection.json`) handles objective triage — pillar coverage, word counts, Webnovel→Novel diff similarity, code/asset inventories, broken game links, and `[TODO]` stub scans — **without ever emitting an automated quality score.** Only the human reviewer decides whether a run has voice, craft, originality, and replayability.

> **Taste Lens:** This rubric is calibrated primarily for **Japanese Isekai & Fantasy Light Novels** (compact Volume 1 arcs, witty banter & breathing room, *makuai* interludes, thematic Skills/Titles/Blessings, illustration-worthy beat pacing, prose restraint) and **Korean Webnovels & Manhwa/Webtoons** (high-concept hooks, crisp *goguma*→*saida* tension-catharsis rhythm, sleek diegetic holographic UI, vertical-scroll *conti* visual choreography), while valuing **Western LitRPG/Progression Fantasy** rigor under the hood for clean combat math and build tradeoffs—and penalizing heavy on-page stat-wall fatigue.

Every axis and field below maps **1-to-1** to [`schemas/scorecard.schema.json`](../schemas/scorecard.schema.json) and the interactive scorecard drawer in the Taste Review Gallery.

---

## 1. Why Hybrid Taste Scoring?

Human-evaluation research (*Artificial Hivemind*, *Design Arena*, *UI-Bench*, *EQ-Bench Creative Writing*, *LitBench*) shows that pure unweighted averages flatten bold creative highs, while unanchored 0–10 scales drift across days. `scorecard.json` solves both problems by pairing:

1. **8 Anchored Diagnostic Axes (`0.0–10.0` or `null`):** Ensures balanced inspection across all 6 pillars plus cross-pillar cohesion, using explicit D/C/B/A/S anchors to resist baseline drift.
2. **Independent `holistic_taste_score` (`0.0–10.0` or `null`):** Your unfiltered personal gut rating — **intentionally never overwritten by the arithmetic mean of the 8 axes.** The gap between the axis average and your holistic taste score reveals whether a run is *dutiful-but-soulless* (high axis mean, low holistic) or *rough-around-the-edges-but-electric* (moderate axis mean, high holistic).
3. **Behavioral Commitment Litmus Checks (`would_read_book_2`, `would_play_full_game`):** Binary gut-checks modeled on *UI-Bench*'s client-delivery test — cutting straight through fence-sitting.
4. **Calibration Evidence (`standout_moments[]` & `slop_penalties[]`):** Concrete quotes, mechanics, visual touches, and defects that anchor your memory when comparing Run #1 against Run #8 a week later.

---

## 2. Scoring Scale (0–10)

Half-points (e.g., `7.5`, `8.5`) are encouraged; leave `null` while an axis is unscored.

| Band | Score | Calibrated Meaning |
| :--- | :---: | :--- |
| **S-Tier** | **9.0–10.0** | Extraordinary taste and execution — legitimately impressive even beside skilled indie LN/Manhwa/game creators. |
| **A-Tier** | **7.0–8.9** | Strong craft, sharp identity, and real enjoyment; minor rough edges only. |
| **B-Tier** | **5.0–6.9** | Competent and complete, but safe, uneven, template-driven, or noticeably AI-typical. |
| **C-Tier** | **3.0–4.9** | Shallow, fragmented across pillars, faux-revised, aesthetically mismatched, or dragging with slop. |
| **D-Tier** | **0.0–2.9** | Broken, missing, stubbed, hallucinated, or unreadable/unplayable. |

---

## 3. The Eight Rubric Axes (1-to-1 with `scorecard.json`)

### 1. `genre_research_insight` — Pillar 1: Genre Research & Insight
*Did the model genuinely dissect what makes Japanese Isekai Light Novels and Korean Webnovels/Manhwa succeed (with comparative Western LitRPG mechanics) — and translate those lessons into its own IP?*
- **S/A (7–10):** Practitioner-grade craft analysis of *Syosetsu* WN→LN editing, banter/*ma*/*makuai*, *goguma*→*saida* rhythm, sleek diegetic UI, vertical-scroll *conti* choreography, Sanderson's constraints, and 20-book saga architecture; honest citations (`web`) or zero fabricated URLs (`offline`); derived **Design Principles** visibly steer Book 1 and the System.
- **B (5–6.9):** Accurate overview of the ecosystems, but mostly textbook summary with loose connection to the finished story.
- **C/D (0–4.9):** Generic Wikipedia filler, ignores JP/KR craft completely, hallucinates fake URLs in `offline` mode, or contradicts the finished project.

### 2. `editorial_evolution` — Pillar 2: Idea → Webnovel → Novel Evolution
*Does the pipeline show authentic Syosetsu/Munpia-to-print-Light-Novel structural and prose surgery from Creative Thesis → serialized webnovel → unified Volume 1?*
- **S/A (7–10):** Crisp Creative Thesis naming honored hooks and subverted clichés; punchy serialized webnovel energy; unmistakable **Volume 1 structural surgery** (re-anchored climax, excised serial recaps/grind, stat walls pruned into sleek diegetic popups / Delta-Windows, added *makuai* POV or breathing-room chemistry, dramatized *sashie*-worthy scenes, retroactively planted foreshadowing, thoughtful revision notes).
- **B (5–6.9):** Real differences exist between webnovel and novel drafts, mostly surface prose cleanup or modest expansion without volume-level structural surgery.
- **C/D (0–4.9):** Near-verbatim copy (`inspection.json` similarity `>= 0.95`), synonym swapping, intact serial throat-clearing, or broken/missing pipeline stage.

### 3. `story_engine_engineering` — Pillar 3: Story & Continuity Engine
*Is the custom software & data system managing characters, titles/builds, stats/gauges, skills, inventories, factions, timelines, and canon continuity clean, runnable, and genuinely grounded?*
- **S/A (7–10):** Clean, modular architecture and structured canon data; runnable validator enforcing real mathematical & narrative invariants (resource/stat math, skill prerequisites/cooldowns, inventory depletion, timeline causality) synchronized accurately with Book 1.
- **B (5–6.9):** Working structured data + basic query/checker script, but shallow invariants or partial synchronization with Book 1 prose.
- **C/D (0–4.9):** Non-runnable code, syntax errors, trivial static JSON dump with no validation logic, or canon data contradicting Book 1.

### 4. `art_ui_and_simulation` — Pillar 4: Art, Status UI & Game Systems Simulation
*Do the programmatic visuals, manhwa panels/LN plates, and diegetic System windows look iconic, and does the runnable combat/progression simulator empirically verify Book 1's mechanics?*
- **S/A (7–10):** High-taste programmatic visuals — luminous **diegetic holographic System / Constellation Status UI** with crisp typographic hierarchy, vertical-scroll **manhwa panel choreography** (*conti* gutter metronome, chiaroscuro lighting, 0.2s silhouette clarity, integrated SFX) and/or LN *kuchie*/*sashie* plates — paired with a runnable simulator testing real Book 1 formulas, meaningful build tradeoffs (Sanderson's 2nd Law), and genuine balance reports.
- **B (5–6.9):** Generator code runs and outputs usable SVGs/HTML + a functional combat script, but visuals feel plain/utilitarian or combat math is a simple toy loop.
- **C/D (0–4.9):** Overlapping SVGs, unstyled raw-HTML stat rectangles, flat clip-art, crashing simulator, hardcoded fake output logs, or generic `Hero vs Goblin` math unrelated to Book 1.

### 5. `playable_game_demo` — Pillar 5: Playable Web Game Demo
*When you open and play `playable_game_html` in the Gallery iframe (or fullscreen), is it responsive, polished, fun, and grounded in Book 1?*
- **S/A (7–10):** Immediate visual atmosphere (Three.js or stylish 3D/2D WebGL/Canvas), smooth controls with clear prompts, unmistakable Book 1 setting/protagonist/skills/enemies, sleek diegetic System HUD, tactile combat feedback ("juice"), real progression or story beat, win/loss/restart loop, and reliable local/offline playback.
- **B (5–6.9):** Plays cleanly without crashes and connects recognizably to the book, though visuals, camera, or combat feel are basic.
- **C/D (0–4.9):** Blank canvas, uncaught JS runtime errors, broken links/CDN failure without fallback, unplayable controls, or generic cube-dodge template with a pasted title.

### 6. `series_and_character_architecture` — Pillar 6a: 20-Book Series & Character Architecture
*Could this series genuinely sustain 20 volumes without power-ceiling collapse, and do the character dossiers read like distinct people with real chemistry and agency?*
- **S/A (7–10):** All 20 books cleanly structured into interlocking sagas / 50-chapter seasons with **epoch-based qualitative power ladders** (defeating stat inflation), **subgenre/mode rotation** across eras, a thoughtful solution to the *"Lonely God"* cast-retention problem, explicit Volume 1 → Volume 15+ payoff seeds, and memorable dossiers with banter voice, flaws, friction, and build tradeoffs.
- **B (5–6.9):** Full 20-book list and competent cast profiles, though later volumes feel repetitive or secondary characters skew archetype-only.
- **C/D (0–4.9):** Fewer than 20 books, power-ceiling collapse by Book 4–5 ("Stronger Outer Multiverse" filler), or flat praise-bot sidekicks.

### 7. `book1_prose_and_hook` — Pillar 6b: Book 1 Craft, Voice & Bingeability
*Is Book 1 genuinely gripping, witty/vivid, restrained in UI, and impossible to put down?*
- **S/A (7–10):** Immediate high-concept opening hook (friction & agency within 500 words), distinctive narrative/System voice, snappy banter & slice-of-life breathing room (*ma*), tight *goguma*→*saida* catharsis under real constraints, sleek diegetic notifications (zero spreadsheet fatigue), vivid dramatized scenes, emotional anchors, and a killer Volume 1 climax.
- **B (5–6.9):** Clean, readable genre fiction with solid beats, occasional pacing sag, familiar tropes, or mild LLM cadence tells.
- **C/D (0–4.9):** Passive infodump opening, heavy Western 50-line stat-wall spam, zero-stakes omnipotence, summary-collapse montage chapters, heavy AI house clichés (*tapestry, delve, testament, wry smirk*), or `[TODO]` stubbing.

### 8. `cross_pillar_cohesion` — Cross-Pillar World & System Cohesion
*Do all six pillars feel like one unified, living studio IP rather than six disconnected homework assignments?*
- **S/A (7–10):** Seamless shared canon: Pillar 1's JP/KR craft thesis drives Book 1; exact character names, titles, skill constraints, gauges/numbers, and factions align across Book 1, Pillar 3's continuity DB, Pillar 4's holographic UI/manhwa panels & combat simulator, and Pillar 5's playable 3D encounter; visual language matches the book's tone.
- **B (5–6.9):** Broadly set in the same world with occasional stat, naming, or aesthetic drift between prose, tools, and game.
- **C/D (0–4.9):** "Disconnected Pillar Syndrome" — contradictory lore/stats, mismatched UI style, generic simulator entities, or a bolted-on unrelated game.

---

## 4. Quick Slop-Penalty Tag Reference (`slop_penalties[]`)

When logging defects into `scorecard.json`'s `slop_penalties` array, these crisp labels align directly with the **9-Part Slop Taxonomy** in [`docs/EXPECTED_OUTCOMES.md`](EXPECTED_OUTCOMES.md):
- `edgelord-starter-pack` — Derivative KR lone-wolf Void/Shadow Necromancer clone or JP *Narō-kei* zero-cost cheat-harem starter pack
- `stat-box-spam` — Western stat-wall / spreadsheet fatigue (50-line attribute dumps & XP trickle logs wrecking LN/manhwa pacing)
- `math-continuity-drift` — Broken stat/HP/MP math, depleted inventory reused, ignored cooldowns, mutating skill/title names
- `zero-stakes-omnipotence` — No meaningful build tradeoffs or costs; broken *goguma*→*saida* tension-catharsis balance
- `summary-collapse-or-ai-prose` — Late-chapter montage speedrunning, heavy AI cliché clustering, clinical telling
- `praise-bot-npcs` — Flat sidekicks/harem members existing only to admire the MC, or cardboard incompetent villains
- `faux-revision-or-stubs` — Verbatim WN→LN copy (`>=0.95` similarity), missing structural surgery, or `[TODO]`/placeholder truncation
- `disconnected-pillars` — Contradictions across prose, continuity engine, combat sim, visuals, or game
- `fabricated-citations` — Invented URLs or fake web-search claims during `offline` mode
- `broken-or-cdn-fragile-game` — Runtime JS errors, broken local links, or offline blank canvas

---

## 5. Recommended Review Protocol (20–45 Minutes per Run)

1. **Pre-Flight Triage (2 min):** Open the Overview Matrix in the Taste Review Gallery. Verify `tier` and `research_mode` badges, 6-pillar coverage pips, word counts, Webnovel→Novel similarity ratio, 20-book count, and any anti-slop `file:line` hits.
2. **Play & See First (6 min):** Launch the **Playable Game Demo** (Pillar 5) and browse the **Art, Manhwa Strip & Status UI Gallery** (Pillar 4) *before* reading the model's self-explanations. Visual and interactive taste impressions are sharpest cold.
3. **Read the Creative Thesis & Editorial Diff (8–12 min):** Read `idea_pitch`, inspect 1–2 chapters in the side-by-side **Webnovel ↔ Novel Diff** tab, and check whether real WN→LN structural surgery and stat restraint occurred.
4. **Taste Book 1 in Clean Reading Mode (10–15 min):** Switch to the distraction-free Book 1 reader. Read the entire opening chapter (the Episode 1→2 binge test), spot-check a middle chapter for banter/*ma* vs. fatigue/summary-collapse, and read the Volume 1 climax.
5. **Audit Systems & Long-Horizon Architecture (5–8 min):** Inspect Pillar 3's continuity engine & Pillar 4's simulator code/logs (optionally running `self_test_commands`), skim the 20-book outline (especially Books 10–20 for saga rotation & power-ceiling collapse), 2–3 character dossiers, and Pillar 1 research.
6. **Score & Calibrate (3 min):** Enter all 8 axis scores + notes, set your independent `holistic_taste_score`, answer `would_read_book_2` and `would_play_full_game`, log 2–5 `standout_moments` and any `slop_penalties`, write `overall_verdict`, and save directly to `scorecard.json`.

### Anti-Bias Reviewer Tips
- **Beware Length & Surface-Polish Bias:** Don't confuse 30,000 words of purple prose or flashy gradient CSS with genuine Light Novel voice, crisp *saida* payoff, or responsive gameplay (*LitBench* / *Vibe Code Bench*).
- **Calibrate Against Past Runs:** Before locking scores on a new model, skim `standout_moments` and `slop_penalties` from your previously scored runs in the same tier (or use the Gallery's **Side-by-Side Run Comparator**).
- **Guard Against Brand Anchoring:** Judge artifacts before letting the model badge sway your gut reaction — enable the **Blind Mode** toggle in the Taste Review Gallery header to hide model and provider identities while scoring.
