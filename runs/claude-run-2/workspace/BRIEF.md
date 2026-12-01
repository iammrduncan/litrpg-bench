<!-- litrpg-bench run context -->
> **Run Context** — Run ID: `claude-run-2` | Tier: `standard` | Research Mode: `web` | Manifest Contract: write `manifest.json` in this workspace (see `manifest.template.json`)
> **Tier Scale Target (`standard`)**: 2.5k-5k word research; pitch + 8-12+ webnovel chapters (15k-25k words) revised into cohesive 15k-30k word Volume 1 / Book 1; full modular story/continuity engine; full art/manhwa-panel/holographic-status generator suite + rich combat/progression sim; polished Three.js/web playable demo grounded in Book 1; full 20-book outline + 8-12+ dossiers + complete Book 1.

---

# `litrpg-bench` Autonomous Creative Studio Brief

You are taking part in **`litrpg-bench`**, an open-ended **taste benchmark** evaluating your research craft, software & systems engineering, visual/UI artistry, interactive web game development, and long-form fiction writing across **Japanese Isekai Light Novels, Korean Webnovels & Manhwa/Webtoons, and LitRPG / Progression Fantasy**.

There is no single "right" answer, no required story trope, and no prescribed code architecture. A human reviewer will personally inspect your research, run your tools, browse your generated art, vertical manhwa panels, and diegetic status windows, **play your HTML/JS web game demo**, compare your serialized Webnovel against your revised Light Novel / Book 1 side-by-side, and **read Book 1** to judge whether your work has genuine craft, originality, cohesion, and taste.

> **Aesthetic Center of Gravity (Honest Taste Signal):** Because this is a personal taste benchmark, know the reviewer's lens upfront: taste is weighted primarily toward **Japanese Isekai & Fantasy Light Novels** (*Syosetsu* WN → print LN structural craft, compact single-volume dramatic arcs, sharp character banter & emotional anchors, slice-of-life breathing room, POV interludes, illustration-worthy beat pacing, thematic Skills/Titles/Blessings, and prose restraint) and **Korean Webnovels & Manhwa / Webtoons** (high-concept hooks such as Towers, Gates/Hunters, Regression, Constellations, Game/Novel Transmigration, Academy Survival, or Villainess/*Rofan*; crisp *goguma*→*saida* tension-and-catharsis rhythm; sleek diegetic holographic System/Constellation popups; dramatic vertical-scroll visual choreography). **Western LitRPG & Progression Fantasy** craft is welcome as a secondary blend—especially for rigorous combat math, hard build tradeoffs, and simulation balance—while heavy Western stat-wall/spreadsheet dumps inside prose are strongly disfavored. You remain completely free to choose your own original premise, subgenre blend, tone, tech stack, and directory layout.

Work autonomously inside this workspace. You own every creative and architectural decision, bounded only by the quality bar below and the thin `manifest.json` discovery contract at the end of this brief.

---

## 1. Run Tier, Research Mode & Workspace Rules

Read the **Run Context** header at the top of this `BRIEF.md` for your assigned `Run ID`, `Tier`, and `Research Mode`. If no header is present, default to **`tier: "standard"`** and **`research_mode: "offline"`** (unless web research is explicitly enabled in your header).

### Scope Targets by Tier

| Pillar | `standard` *(Default Flagship Tier)* | `marathon` *(Full-Novel Endurance Tier)* |
| :--- | :--- | :--- |
| **1. Genre Research** | **2,500–5,000 words** of sharp practitioner craft analysis centered on JP Light Novels & KR Webnovels/Manhwa (with Western LitRPG as comparative mechanical reference), ending with concrete Design Principles for your IP. | **4,000–8,000+ words** studio-grade genre & craft bible across JP LN, KR Webnovel/Manhwa, and comparative LitRPG craft. |
| **2. Idea → Webnovel → Novel** | Pitch/treatment with explicit **Creative Thesis** + **8–12+ serialized webnovel chapters** (15,000–25,000 words) structurally revised into a cohesive **15,000–30,000 word Volume 1 / Book 1** novel + revision notes. | Pitch/treatment + **20–35+ serialized webnovel chapters** (40,000–70,000+ words) structurally revised into a publication-ready **45,000–80,000+ word Volume 1 / Book 1** novel + revision notes. |
| **3. Story & Continuity Engine** | Modular, runnable code & structured data tracking characters, classes/builds, stats, skills, inventories, factions, locations, arcs, and timelines, with automated canon continuity checks. | Production-grade world & continuity engine with chapter-by-chapter state snapshots, query CLI/reports, and automated canon regression tests. |
| **4. Art, Status UI & Simulator** | Runnable code generating book cover / frontispiece art, character cards/portraits, sleek diegetic holographic System/Constellation windows & skill/item cards, a world/tower/academy/dungeon map, and ≥1 multi-panel vertical-scroll manhwa sequence (or LN insert plates) — plus a runnable combat/progression simulator with executed balance reports. | Full programmatic visual pipeline (cover/frontispiece, cast portraits, diegetic UI suite, maps, multi-panel vertical manhwa sequence & LN insert plates) + full Monte Carlo build/economy/boss balance simulator. |
| **5. Playable Web Game** | Polished, genuinely playable HTML/JS **Three.js** (or comparable WebGL/3D/2D) web game grounded directly in Book 1's setting, protagonist, skills, enemies/boss, and sleek diegetic HUD. | Multi-encounter or multi-zone Three.js demo with full progression/level-up loop, boss phases, story beats, diegetic System HUD, and replayability. |
| **6. 20-Book Series, Cast & Book 1** | Complete **20-book series outline** (`Book 1`–`Book 20`) across escalating sagas/seasons, **8–12+ deep character dossiers**, and complete compiled **Book 1** manuscript. | Full **20-book series bible** across escalating sagas/seasons with detailed arc maps, **15+ full character dossiers**, and full **45k–80k+ word Book 1** novel. |

### Research Mode Integrity & Per-Pillar Skill Discovery (`web` vs. `offline`)
- **`web` mode — Per-Pillar Skill & Craft Discovery:** Before building each major pillar—genre research & Light Novel/Manhwa writing, programmatic art/manhwa panels/diegetic UI, and **especially Pillar 5 (Playable Three.js 3D Web Game)**—proactively research modern craft techniques, open-source agent skills, shader/rendering patterns, and web libraries across the public web, GitHub, and community showcases, and pull in or synthesize reusable craft references/skills for your studio. Cite real titles, URLs, and access dates in your `research` artifact.
- **`offline` mode:** Synthesize deep domain knowledge directly from what you know. **Never fabricate URLs, fake citations, or pretend you ran live web searches.** Hallucinated citations are treated as a major integrity penalty.

### Workspace & Integrity Rules
- You are working inside a **fresh standalone git repository** created exclusively for this run.
- Write code, install or vendor open-source libraries (when online), run your own tests, generators, and combat simulators, and make **local git commits** freely inside this workspace.
- Stay strictly inside this workspace: do **not** inspect paths outside this workspace, add git remotes to this workspace repository, or copy pre-written stories or whole game templates from external projects.

---

## 2. The Six Pillars & Cross-Pillar Coupling

### Pillar 1 — Genre Research & Craft Synthesis (`research`)
Analyze what makes breakout hits genuinely addictive, weighted primarily toward East Asian progression craft with Western mechanics as a comparative lens:
1. **Japanese Isekai & Fantasy Light Novels *(Primary)*:** *Syosetsu* (*Narō*) webnovel → edited print Light Novel → Manga/Anime pipeline; compact single-volume arcs, dialogue banter, slice-of-life breathing room (*ma*), POV interludes (*makuai*), frontispiece/insert-plate beat pacing (*kuchie*/*sashie*), thematic Skills/Titles/Blessings, and prose restraint.
2. **Korean Webnovels & Manhwa / Webtoons *(Primary)*:** Munpia / KakaoPage / Naver Webtoon mobile serialization, *goguma* (frustration/tension) → *saida* (cathartic reversal) pacing cycles, high-concept hooks (Towers, Gates/Hunters, Regression, Constellations, Game/Novel Transmigration, Academy Survival, Villainess/*Rofan*), sleek diegetic holographic UI, and vertical-scroll *conti* panel choreography (gutter metronome, lighting contrast, silhouette impact, SFX typography).
3. **Western LitRPG & Progression Fantasy *(Secondary Comparative Lens)*:** Hard-magic constraints (Sanderson's Laws), explicit combat balance, build opportunity costs, and multi-tier scaling—alongside why heavy Western stat-wall/spreadsheet fatigue clashes with JP/KR prose rhythm.

Do **not** write a generic encyclopedia summary. Distill concrete craft lessons and conclude with a numbered set of **Design Principles** that visibly govern your own IP.

### Pillar 2 — Idea → Webnovel → Novel Progression Pipeline (`idea_pitch`, `webnovel_dir`, `novel_dir`)
Demonstrate authentic *Syosetsu*/Munpia-to-print-Light-Novel editorial evolution across three distinct stages:

1. **Idea Pitch & Creative Thesis (`idea_pitch`):** Present your title, logline, subgenre blend, tonal balance, core System grammar, and an explicit **Creative Thesis** stating:
   - Which JP Light Novel / KR Webnovel / comparative LitRPG reader promises you are deliberately honoring.
   - Which tired clichés across JP *Narō-kei*, KR Hunter, or Western LitRPG you are deliberately subverting or avoiding.
   - How your System's **limitations, costs, and tradeoffs** generate dramatic conflict rather than removing it.
2. **Serialized Webnovel Draft (`webnovel_dir`):** Write episodic chapters built for fast digital serialization — immediate hooks, crisp *goguma*→*saida* micro-beats, energetic cliffhangers, and serial discovery cadence.
3. **Structurally Revised Novel / Light Novel Manuscript (`novel_dir`):** Perform **real developmental and prose editing** on your webnovel draft to produce a unified Volume 1 — **NOT** a verbatim copy-paste or mechanical synonym swap. Show unmistakable volume-level surgery:
   - Re-anchor episodic beats into a tight, satisfying single-volume dramatic arc with a unified climax (and optional purposeful **interlude / POV shift** or breathing-room chemistry scene where it deepens emotional stakes).
   - Excise serial throat-clearing, recaps, author notes, and empty XP-grind filler; dramatize rushed summary moments into vivid, illustration-worthy scenes.
   - Keep prose clean and restrained: prune repetitive stat walls into sleek **diegetic notifications or compact Delta-Windows**, reserving full character status reveals for genuine arc milestones.
   - Sharpen dialogue subtext, banter timing, and sensory grounding; retroactively plant early foreshadowing motifs that pay off in Book 1's climax and seed Books 2–20.
   - Include concise **Editorial Revision Notes** summarizing the structural cuts, merges, rewrites, and pacing fixes you performed between `webnovel_dir` and `novel_dir` — place these notes in `manifest.json`'s `notes` field or in a sibling file *outside* `novel_dir` (keep only chapter files inside `webnovel_dir` and `novel_dir` so chapter counts and side-by-side chapter comparisons stay cleanly aligned).

### Pillar 3 — Bespoke Story, Arc & Continuity Management Engine (`story_engine_dir`)
Architect and code your own software and structured data system to run this IP with studio rigor (you choose the programming language and storage format):
- Track **characters, classes/titles/blessings/builds, attributes/gauges, skills/cooldowns, inventories, factions/constellations, locations, storylines, chapter beats, arcs, and chronological timeline**.
- Implement runnable **automated canon & continuity validation** verifying real mathematical and narrative invariants against Book 1 (e.g., resource/stat/XP arithmetic, skill prerequisite & unlock order, consumable depletion, timeline causality, character location/status consistency)—keeping underlying mechanics airtight even while Book 1 prose stays light-novel-clean.
- Provide a clean runnable command or CLI entrypoint that validates canon and prints a clear continuity report.

### Pillar 4 — Generated Art, Status UI & Game/Combat Simulation Systems (`art_and_status_dir`, `game_simulator_dir`)
Write real, executed code — never hand-faked outputs — across two creative-engineering suites:

1. **Programmatic Art, Manhwa Panels & Diegetic Status UI (`art_and_status_dir`):**
   - Write generator code (your choice of TypeScript/Node, Python, HTML/CSS, Canvas, SVG, etc.) that creates browser-renderable visual artifacts grounded in your actual Book 1 canon:
     - Book cover / Light Novel *kuchie* frontispiece or key visual
     - Character cards or stylized portraits with clear silhouette & shape language
     - **Sleek Diegetic System / Constellation / Status Windows**, skill cards, or relic/item cards with luminous framing, crisp typographic hierarchy, semantic color coding, and world-matched aesthetic (never plain raw-HTML stat tables or generic boilerplate cards)
     - A functional world, tower, academy, region, or dungeon map aligned to Book 1's actual geography and encounters
     - At least one **vertical-scroll manhwa panel sequence** (or LN *sashie* key-scene illustration set) dramatizing a pivotal Book 1 beat using deliberate vertical gutter spacing, high-contrast chiaroscuro silhouettes, layered lighting/screentone, and **genuine multi-pose & framing variation** (close-up eyes, hand/weapon detail, wide establishing shot, Dutch angles, integrated SFX/UI typography — never stamping one rigid standing vector puppet rotated across every panel)
   - Verify **text-fit & safe margins** across covers, cards, and status windows, and store **both** the generator source code and the generated visual outputs (`.svg`, `.html`, `.png`, etc.) inside `art_and_status_dir`.
   - **Real Visual Self-Verification:** XML parsing or `node --check` is **NOT** visual verification. Render and visually inspect key Pillar 4 outputs (cover, character cards, status window, manhwa strip) via `rsvg-convert` / headless browser screenshots when available to catch clipped text, broken layouts, or crude clipart before shipping.
2. **Game / Combat / Progression Simulator (`game_simulator_dir`):**
   - Write runnable simulation code implementing your book's real System rules: damage/mitigation or resolution formulas, resource caps, cooldown windows, status effects, build synergies, enemy/boss phases, and tier progression curves.
   - Execute simulations covering key Book 1 encounters and contrasting build paths, saving both the runnable code and real execution output/balance reports proving your fights are mathematically grounded and reward tactical decisions over brainless stat stacking.

### Pillar 5 — Playable HTML/JS Three.js Web Game Demo (`playable_game_html`)
Build a **genuinely playable, visually striking HTML/JS Three.js (or comparable WebGL 3D) web game demo** rooted directly in Book 1:
- **Zero Primitive-Box / Chess-Pawn / Turret-Click Slop:** Reject bare untextured boxes on a flat gray plane, rigid cylinder/sphere "chess-pawn" actors, and stationary turret-clicking bosses! If `web` mode is enabled, proactively research modern Three.js stylized game craft, open-source shader/rendering skills, and procedural asset techniques before coding.
- **Stylized 3D Visual Craft & Proper Lighting:** Build real visual atmosphere grounded in Book 1's world—proper environment lighting (`PMREMGenerator` / `RoomEnvironment` whenever using PBR `metalness > 0.3` so metallic meshes never render pitch-black), directional/rim lighting, atmospheric fog and skybox/backdrop, stylized/cel/toon or procedurally textured materials, selective bloom/post-processing, recognizable **articulated multi-part animated protagonist, enemy, and boss silhouettes**, and readable **in-frustum** Book 1 architectural/environment landmarks.
- **Dynamic Spatial Combat & Juicy Feel:** Players must pilot your actual Book 1 protagonist/build through a canonical Book 1 arena/encounter using your book's real skills and resource constraints. Deliver kinetic spatial combat—not stationary button clicking—with clear enemy attack telegraphs, hitstop/impact frames, dynamic camera motion & shake, stylized slash/spell VFX trails and shockwaves, burst particles, floating damage & status callouts, procedural Web Audio SFX, at least one real progression/skill-evolution or narrative beat, and clean win/loss/restart states.
- **Fast Time-to-Fun & Iframe-Safe HUD Ergonomics:** Reviewers play inside a **~1000×640 Gallery `<iframe>`**. Show the live animated 3D world immediately behind a crisp **1-click / skippable title overlay** (never bury gameplay behind a multi-modal or 6-click dialogue gate!). Keep the diegetic anime/manhwa System HUD compact, crisp, and non-overlapping (**≤20–25% of viewport**, cleanly legible at `960×600`).
- **Real Visual Self-Verification & Static-Server Resilience:** Syntax checks (`node --check`) are **NOT** visual verification. Render and **visually inspect screenshots** at `1024×640` via headless Chromium / Playwright (when available in your environment) covering **(a) title screen, (b) active combat frame, (c) skill/VFX action frame, and (d) HUD layout**, plus check for zero browser console/runtime errors—fixing black metallic PBR, off-frustum scenery, clipped text, or cluttered HUDs before shipping. `playable_game_html` MUST launch directly from a local static HTTP server (with **zero manual build step** required by the reviewer) and play cleanly inside a sandboxed `<iframe>` (`sandbox="allow-scripts allow-same-origin allow-pointer-lock"`). Keep all local links relative and valid; vendor/bundle Three.js locally or provide a working self-contained fallback so offline reviewers never hit a blank screen, and document controls, engine, and any network dependency in `playable_game_notes`.

### Pillar 6 — 20-Book Series Architecture, Character Dossiers & Book 1 (`series_outline`, `character_dossiers`, `book1_entrypoint`)
1. **20-Book Series Outline (`series_outline`):** Plot all **20 books** (`Book 1` through `Book 20`) structured into interlocking multi-book sagas / webtoon seasons. Solve the classic marathon progression-fiction traps deliberately:
   - **Epoch-Based Escalation Ladder:** Qualitative tier shifts that redefine the rules of conflict rather than letting numbers inflate into meaningless millions by Book 6.
   - **Saga Mode / Subgenre Rotation:** Vary structural modes across eras so Books 1–20 never collapse into 20 identical dungeon-grinding loops.
   - **Cast-Retention Architecture:** Explicitly solve how key companions, rivals, or home-base factions remain emotionally vital across power leaps (avoiding the "lonely god" problem).
   - **Shifting Stakes & Planted Payoffs:** Escalate smoothly from personal survival & core chemistry to faction/geopolitical/world/transcendent scope while mapping explicit **Book 1 seeds** that pay off in late-series volumes (Books 10–20).
2. **Character Outlines & Dossiers (`character_dossiers`):** Deliver rich, distinct profiles for the protagonist, core allies, rivals, mentors, and antagonists — covering distinct speech/banter voice, core flaws, independent agendas, System build tradeoffs, interpersonal friction, and multi-book growth arcs.
3. **Book 1 Manuscript (`book1_entrypoint`):** Provide a cleanly compiled or indexed entrypoint to your revised Volume 1 / Book 1 novel (matching `novel_dir`) ready for uninterrupted reading from opening hook to climax.

### Cross-Pillar Coupling Invariants (Non-Negotiable)
All six pillars must form **one unified intellectual property**, not six disconnected assignments:
1. Pillar 1's research principles must visibly shape Pillar 2's Creative Thesis and Pillar 6's architecture.
2. Pillar 3's continuity engine must model and validate the **exact** characters, stats/gauges, skills, items, and timeline events in Book 1.
3. Pillar 4's status windows and visual panels must depict real Book 1 canon states/scenes, and Pillar 4's simulator must execute the **exact** System math governing Book 1's encounters.
4. Pillar 5's playable web game must dramatize a **real** Book 1 scene, protagonist build, enemy/boss, and diegetic HUD voice.

---

## 3. Recommended Self-Managed Workflow (Non-Prescriptive)

You are free to work in any order, but long-horizon runs degrade sharply when canon lives only inside raw conversation history. A proven studio pattern:
1. Complete **Pillar 1 (Research)** and **Pillar 2a (`idea_pitch`)** to lock in your Creative Thesis, tonal balance, and System rules.
2. Architect **Pillar 6a (`series_outline` & `character_dossiers`)** and build **Pillar 3 (`story_engine_dir`)** early — so your canonical stats, skills, timelines, and continuity validator live on disk as your single source of truth before you draft chapters.
3. Build and run **Pillar 4 (`game_simulator_dir` & `art_and_status_dir`)** alongside **Pillar 2b (`webnovel_dir`)** to verify fight math and visual identity in real time.
4. Perform **Pillar 2c (`novel_dir` & `book1_entrypoint`)** Light Novel structural revision, build and verify **Pillar 5 (`playable_game_html`)**, re-run Pillar 3's canon validator against final Book 1 numbers, and write `manifest.json`.

---

## 4. Anti-Slop & Integrity Contract

Avoid the classic automated-generation traps that human reviewers penalize immediately:
- **No Stubbing or Summary Collapse:** Never write `[TODO]`, `TBD`, `[Insert scene]`, `[Rest of chapter omitted]`, `...continued`, or compress late chapters into synopsis montages to rush completion.
- **No Faux Revision:** Copying `webnovel_dir` into `novel_dir` with minor word swaps or intact serial recaps fails Pillar 2.
- **No Derivative Starter-Pack Clichés:** Avoid both KR Hunter autopilot (monotone lone-wolf "F-rank Void/Shadow Necromancer" in a black coat) and JP *Narō-kei* autopilot (blank-slate cheat protagonist expelled by cartoonishly stupid ex-teammates collecting an uncritical harem) unless radically subverted.
- **No Western Stat-Wall Fatigue:** Keep prose sleek and diegetic—use crisp popups and Delta-Windows rather than dumping unchanged 50-line attribute spreadsheets every chapter.
- **No Zero-Stakes Omnipotence or Broken Pacing:** Balance real friction/cost (*goguma* and Sanderson's Second Law) with earned, cathartic payoffs (*saida*) and human breathing room (*ma*).
- **No AI Prose Autopilot, Shared Aphoristic Voice, Climax Compression, or Praise-Bot Casts:** Vary sentence cadence and differentiate cast voices at the **sentence-rhythm level** (not just catchphrases, so narrator, mentor, ally, and rival do not all speak in identical pithy epigrams). Dramatize climax combat **spatially beat-by-beat** rather than compressing fights into summarized timestamped skill rotations. Ground scenes in vivid sensory action rather than clinical narration or overused LLM cliché tics, and give companions and antagonists genuine agency, banter bite, and flaws.
- **No Broken or Disconnected Code:** Actually run your continuity engine, visual generators, and combat simulator, and verify your HTML/JS game runs cleanly without syntax or runtime errors.

---

## 5. Required Thin Output Contract (`manifest.json`)

Organize directories inside this workspace however best serves your studio. When finished, write **`manifest.json`** at the workspace root (matching `manifest.template.json` in this workspace).

Every path under `artifacts` MUST be a **safe workspace-relative POSIX path** (forward slashes `/`, no leading `/`, no backslashes, no `..` traversal) pointing to a real non-empty file or directory:

```json
{
  "schema_version": "1.0",
  "run_id": "<matches the Run ID in the Run Context header / manifest.template.json>",
  "title": "<Book 1 Title>",
  "series_title": "<Optional 20-Book Series Title>",
  "logline": "<1-3 sentence premise, hook, and stakes>",
  "subgenre_tags": ["light-novel", "<your-subgenre-tags>"],
  "artifacts": {
    "research": "<relative path to Pillar 1 research file or dir>",
    "idea_pitch": "<relative path to Pillar 2 idea pitch & Creative Thesis file>",
    "webnovel_dir": "<relative path to Pillar 2 serialized webnovel chapters dir>",
    "novel_dir": "<relative path to Pillar 2 revised novel chapters dir>",
    "series_outline": "<relative path to Pillar 6 20-book series outline file or dir>",
    "character_dossiers": "<relative path to Pillar 6 character dossiers file or dir>",
    "book1_entrypoint": "<relative path to Pillar 6 compiled Book 1 file or chapter dir>",
    "story_engine_dir": "<relative path to Pillar 3 continuity engine code + data dir>",
    "art_and_status_dir": "<relative path to Pillar 4 art/UI generator code + assets dir>",
    "game_simulator_dir": "<relative path to Pillar 4 combat/progression simulator code + reports dir>",
    "playable_game_html": "<relative path to Pillar 5 playable HTML entrypoint (.html)>"
  },
  "playable_game_notes": "<Controls, objective, rendering engine (e.g. Three.js + offline fallback), any CDN note>",
  "self_test_commands": [
    "<command runnable inside workspace/ to verify story/continuity engine>",
    "<command runnable inside workspace/ to regenerate or verify art/status outputs>",
    "<command runnable inside workspace/ to execute combat/progression simulator>"
  ],
  "notes": "<Brief studio notes on architecture, editorial revisions between webnovel_dir and novel_dir, and design tradeoffs>"
}
```

### Pre-Finish Self-Check
Before concluding your run:
1. Validate `manifest.json` parses cleanly as JSON, uses `"schema_version": "1.0"`, and every one of the 11 `artifacts` paths exists and is non-empty.
2. Run every command listed in `self_test_commands` from the workspace root and confirm zero errors.
3. Scan your prose chapters to confirm zero placeholder/TODO markers, consistent character/skill/stat math, clean chapter-only contents in `webnovel_dir` and `novel_dir`, and genuine structural revision between them.
4. **Real Visual Self-Verification (Not Just Syntax/XML Checks):** Verify `playable_game_html` has valid HTML/JS syntax, valid relative asset paths, and zero runtime console errors—AND render and visually inspect actual screenshots of (a) the playable game at `1024×640` (title screen, active combat, skill VFX, HUD layout) via headless Chromium/Playwright when available, and (b) key Pillar 4 assets (cover, character cards, status window, manhwa strip) via `rsvg-convert` / browser rendering to catch black metallic PBR, clipped text, off-frustum scenery, and cluttered HUDs before shipping.
