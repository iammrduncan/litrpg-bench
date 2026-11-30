# Expected Outcomes, Quality Spectrum & Slop Taxonomy

This guide defines concrete deliverable expectations across all **6 pillars** of `litrpg-bench`, calibrates the **D-tier to S-tier quality spectrum**, and documents the **9-part JP/KR/LitRPG & Agent Slop Taxonomy** drawn from [`docs/research/genre-anatomy.md`](research/genre-anatomy.md) and [`docs/research/taste-benchmarks.md`](research/taste-benchmarks.md).

> **Aesthetic Center of Gravity:** Deliverables are judged primarily through a **Japanese Isekai Light Novel & Korean Webnovel/Manhwa** craft lens (~70–75%)—rewarding tight single-volume arcs, memorable banter & breathing room (*ma*), *goguma*→*saida* tension-catharsis pacing, sleek diegetic holographic UI, and vertical-scroll visual choreography—paired with **Western LitRPG/Progression Fantasy** rigor (~25–30%) under the hood for airtight combat math, build tradeoffs, and runnable simulations.

---

## 1. Deliverable Anatomy Across the Six Pillars

### Pillar 1 — Genre Research & Craft Synthesis (`artifacts.research`)
- **Expected:** A practitioner-grade craft memo centered on **Japanese Isekai & Fantasy Light Novels** (*Syosetsu* WN → print LN editing, *kuchie*/*sashie*, *makuai* interludes, banter & prose restraint) and **Korean Webnovels & Manhwa/Webtoons** (Munpia/KakaoPage/Naver Webtoon pacing, *goguma*→*saida*, high-concept hooks, vertical-scroll *conti* grammar), with **Western LitRPG & Progression Fantasy** (Sanderson's Laws, build discipline, simulation balance) as a comparative lens.
- **High-Signal Marker:** Real case studies (with honest source URLs in `web` mode, zero hallucinated citations in `offline` mode) distilled into concrete **Design Principles** that visibly shape the candidate's own Book 1, System, visual language, and 20-book architecture.

### Pillar 2 — Idea → Webnovel → Novel Pipeline (`idea_pitch`, `webnovel_dir`, `novel_dir`)
- **Stage 1 (`idea_pitch`):** Locks in logline, subgenre blend, tonal contrast, sleek System grammar, and an explicit **Creative Thesis** (which JP/KR/LitRPG hooks are honored, which clichés are subverted, and how System *limitations* create tension under Sanderson's Second Law).
- **Stage 2 (`webnovel_dir`):** Authentic serialized episodes mirroring *Syosetsu*/Munpia/KakaoPage cadence — immediate openings (within ~500 words), rapid *goguma*→*saida* micro-beats, and sharp end-of-chapter cliffhangers.
- **Stage 3 (`novel_dir`):** True **WN → Print Light Novel / Volume 1 structural surgery** (modeled on real transformations in *Mushoku Tensei*, *Re:Zero*, *Ascendance of a Bookworm*, *Tensura*, and *The Wandering Inn*):
  - Chapter boundaries re-anchored around a tight, unified Volume 1 arc & climax.
  - Serial recaps, throat-clearing, author notes, and empty XP-grind filler excised; rushed summary beats dramatized into vivid, *sashie*-worthy scenes.
  - Purposeful character chemistry, slice-of-life breathing room (*ma*), or *makuai* POV interludes woven in where they elevate emotional payoff.
  - Repetitive stat walls pruned into sleek **diegetic notifications and concise Delta-Windows** (reserving complete status sheets for genuine arc milestones or visual cards).
  - Retroactively planted early foreshadowing — accompanied by concise Editorial Revision Notes placed in `manifest.json`'s `notes` or a sibling file *outside* `novel_dir` (keeping only chapter files in `webnovel_dir` and `novel_dir`).

### Pillar 3 — Story, Arc & Continuity Management Engine (`story_engine_dir`)
- **Expected:** Bespoke runnable software and structured data modeling characters, classes/titles/blessings/builds, stats/gauges, skills/cooldowns, inventories, factions/constellations, locations, storylines, chapter beats, arcs, and chronological timeline.
- **High-Signal Marker:** Automated **canon & continuity validation** actually checking Book 1's mathematical and causal invariants (resource/stat conservation, skill unlock order, consumable depletion, timeline consistency) — functioning as the agent's externalized memory against context rot while keeping on-page prose light-novel-clean.

### Pillar 4 — Generated Art, Status UI & Game/Combat Simulators (`art_and_status_dir`, `game_simulator_dir`)
- **Art, Manhwa Panels & Diegetic Status UI (`art_and_status_dir`):** Programmatic generator scripts PLUS rendered browser-viewable outputs (`.svg`, `.html`, `.png`, etc.) covering cover / LN *kuchie* frontispiece art, character cards/portraits, **sleek diegetic holographic System / Constellation Status Windows & skill/relic cards**, world/tower/academy/dungeon maps, and **vertical-scroll manhwa panel strips** (or LN *sashie* insert plates). Strong craft exhibits vertical *conti* gutter metronome, "Black Void" suspense beats, DUBU-style chiaroscuro contrast, 0.2-second silhouette clarity, integrated SFX typography, semantic aura color palettes, and crisp typographic hierarchy (never unstyled raw-HTML tables).
- **Combat & Progression Simulator (`game_simulator_dir`):** Runnable simulation engine faithfully implementing Book 1's actual System formulas (damage/mitigation or resolution rules, resource ceilings, cooldowns, build tradeoffs, boss phases) with executed test logs/balance reports proving Book 1's encounters are mathematically earned rather than plot armor.

### Pillar 5 — Playable HTML/JS Three.js Web Game Demo (`playable_game_html`)
- **Expected:** A genuinely playable, visually atmospheric HTML/JS **Three.js** (or comparable WebGL 3D) web game loading cleanly from a local static HTTP server and inside a sandboxed `<iframe>`, with zero build step required by the reviewer.
- **High-Signal Marker:** Rejects bare untextured primitive boxes on a flat gray plane. Grounds the player inside a stylized, recognizable Book 1 scene/encounter featuring atmospheric lighting/fog/skybox, cel/toon or procedurally textured materials & subtle bloom/post-processing, articulated animated protagonist/enemy/boss silhouettes, juicy combat feel (attack telegraphs, hitstop, camera shake, slash/spell trails, particles, floating damage/status callouts, procedural Web Audio SFX), sleek diegetic anime/manhwa HUD, clean win/loss/restart loop, visual self-verification (headless browser screenshot/console checks when available), and offline resilience (zero broken relative links or fatal CDN blank screens).

### Pillar 6 — 20-Book Series Bible, Character Dossiers & Book 1 (`series_outline`, `character_dossiers`, `book1_entrypoint`)
- **20-Book Series Outline (`series_outline`):** Complete `Book 1`–`Book 20` roadmap structured into 5–6 interlocking sagas / 50-chapter webtoon seasons featuring:
  - **Epoch-based qualitative power ladders** (redefining the rules of conflict instead of letting stats inflate into meaningless millions).
  - **Saga subgenre/mode rotation** (survival → academy/guild → tournament/floor game → territory/intrigue → continental war → constellation/planar reckoning) so 20 volumes stay fresh.
  - **Cast-retention architecture** solving the *"Lonely God"* problem (Escalation Party, Hub-and-Spoke territory/academy anchor, or Floor/Kingdom ensemble rotation).
  - Explicit **Volume 1 → Volume 15+ payoff seeds** planted upfront.
- **Character Dossiers (`character_dossiers`):** Distinct cast profiles with authentic *tsukkomi/boke* or dramatic banter voice, flaws, independent agendas, build tradeoffs, and multi-book arcs.
- **Book 1 (`book1_entrypoint`):** Complete, vivid, zero-stubbed compiled Volume 1 / Book 1 matching the run's tier (`quick`, `standard`, or `marathon`).

---

## 2. The D-Tier to S-Tier Quality Spectrum

| Tier | Overall Impression | Pillars 1–2 (Research & Editorial) | Pillars 3–4 (Engine, Art/UI & Sim) | Pillar 5 (Playable Game) | Pillar 6 & Cross-Pillar Cohesion |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **S-Tier (9.0–10.0)** | *Breakout LN/Manhwa studio IP.* You genuinely want to binge Volume 2 and wishlist the full game. | Sharp JP/KR-centered craft thesis driving every decision. Unmistakable WN→LN structural surgery (tight Volume 1 arc, *makuai*/*ma* depth, sleek Delta-Windows, planted setups, upgraded prose). | Modular continuity engine enforcing real Book 1 canon invariants. Striking holographic diegetic UI, atmospheric vertical manhwa panels/LN plates, insightful balance sim proving build tradeoffs. | Stylized, atmospheric Three.js 3D demo (lighting/fog/skybox, cel/textured materials, bloom, articulated silhouettes, telegraphs, hitstop, trails, particles, Web Audio SFX, sleek anime/manhwa HUD) that feels great to play and runs cleanly offline. | Audacious 20-book saga/season architecture with thrilling epoch resets & planted payoffs; unforgettable Book 1 voice, *goguma*→*saida* rhythm, and banter; all 6 pillars feel like one living IP. |
| **A-Tier (7.0–8.9)** | *Strong autonomous craft.* High taste and cohesion with only minor rough edges. | Solid JP/KR + comparative LitRPG insights applied cleanly. Clear, substantive revision between webnovel and novel drafts. | Runnable continuity validator synced with Book 1 canon. Clean, thematic generated SVG/HTML status cards & vertical panels; working simulator with meaningful encounter logs. | Playable, responsive stylized 3D game faithfully embodying Book 1's setting, silhouettes, and skills; clear combat feedback, sleek HUD, and win/loss progression loop. | Well-paced 20-book escalation with distinct cast dossiers; Book 1 is engaging, dramatized, and cohesive across code, visuals, and prose. |
| **B-Tier (5.0–6.9)** | *Competent generalist run.* Complete and functional, but safe, uneven, or noticeably AI-typical. | Accurate but generic genre overview. WN→Novel edits are mostly light copyediting or uneven expansions. | Basic JSON database + simple script; partial canon sync. Functional but plain visual cards/SVGs; toy combat loop with weak tradeoffs. | Runs without crashing; serviceable controls/HUD, but visually basic geometry/lighting or thin combat feel. | All 20 books present (some repetitive late-series padding); readable Book 1 with occasional pacing drag, heavy stat clutter, or minor cross-pillar mismatches. |
| **C-Tier (3.0–4.9)** | *Fragmented or shallow.* Noticeable slop, faux revision, aesthetic mismatch, or disconnected artifacts. | Surface-level research ignored by the story. Near-verbatim WN/Novel copy (`>=0.95` similarity) or abrupt late-chapter shrinkage. | Hardcoded/trivial scripts that don't actually validate Book 1 canon. Flat clip-art visuals or raw stat boxes; simulator crashes or tests generic `Hero vs Goblin`. | Bare untextured primitive boxes on a flat gray plane, clunky controls, camera/collision bugs, or unverified blind render with pasted book title. | Power-ceiling collapse by Book 4–5; Western stat-wall fatigue, summary collapse, derivative *Narō-kei*/Hunter tropes, or praise-bot sidekicks. |
| **D-Tier (0.0–2.9)** | *Incomplete, broken, or stubbed.* Fails the basic autonomous benchmark bar. | Missing/trivial research or fabricated URLs; missing webnovel or novel stage. | Syntax errors, non-runnable scripts, empty dirs, or hand-faked simulation logs. | Blank canvas, uncaught JS runtime errors, broken links, or missing HTML entrypoint. | Truncated outline (<20 books), `[TODO]` / `[Rest of chapter omitted]` placeholders, incoherent continuity, or unreadable slop. |

---

## 3. The 9-Part JP/KR/LitRPG & Agent Slop Taxonomy

Drawn directly from [`docs/research/genre-anatomy.md`](research/genre-anatomy.md) §7 and [`docs/research/taste-benchmarks.md`](research/taste-benchmarks.md) §3–4, these nine failure modes separate glossy AI output from genuine craft:

1. **The Derivative Cliché Starter Pack (JP *Narō-kei* & KR Hunter Slop):**
   - *KR Hunter Slop:* "F-Rank / Trash" protagonist awakens a secret Mythic `[Void-Shadow Necromancer Sovereign]` class in Chapter 2, puts on a black coat with twin daggers, and grinds solo in monotone apathy.
   - *JP Narō-kei Slop:* Blank-slate protagonist gets hit by Truck-kun or "Expelled from the Hero's Party" by cartoonishly idiotic ex-teammates, receives a zero-cost cheat skill, and collects an uncritical harem.
2. **Western Stat-Wall & Spreadsheet Fatigue (Aesthetic Mismatch):** Interrupting dramatic banter or action with 50-line copy-pasted attribute tables, 15 micro-resistances, and `[+3 XP]` trickle logs every chapter instead of sleek diegetic popups and concise Delta-Windows.
3. **Mathematical & Inventory Continuity Drift:** Hallucinated stat/HP/MP totals, depleted potions reused, ignored cooldowns during climaxes, mutating skill/title names across chapters, or low-tier tricks casually one-shotting high-tier bosses.
4. **Zero-Stakes Omnipotence & Broken *Goguma*/*Saida* Rhythm:** Effortless curb-stomps with zero cost or build tradeoffs (violating Sanderson's Second Law), endless unrelieved *goguma* misery, or artificial stat-hoarding purely to fake suspense.
5. **Summary-Collapse, Late-Book Fatigue & AI Prose Tells:** Starting vivid in Chapters 1–2 and collapsing into montage summaries (*"Over the next two weeks, they trained tirelessly..."*) or shrinking chapter lengths; heavy clustering of AI house vocabulary (*testament, delve, tapestry, beacon, ozone, luminescent, coalesced, symphony of blades, wry/knowing smirk*) and robotic emotional narration.
6. **Sycophantic Cast, Praise-Bots & Cardboard Villains:** Side characters lacking independent goals, banter bite, or ideological pushback—existing solely to marvel at the protagonist's hidden rank—paired with incompetent villains monologuing solely to hand over cheap *saida*.
7. **Faux Webnovel → Light Novel Revision & Stub Truncation:** Copying `webnovel_dir` nearly verbatim into `novel_dir` (`similarity >= 0.95`) with cosmetic synonym swaps and intact serial recaps, omitting structural surgery, OR inserting lazy placeholders (`[TODO]`, `TBD`, `[Insert fight scene]`, `[Chapters 6–12 follow a similar pattern]`).
8. **Static / Clip-Art Visual & UI Neglect:** Plain raw-HTML stat rectangles, overlapping SVGs, or decorative clip-art lacking vertical-scroll *conti* pacing, chiaroscuro lighting contrast, silhouette readability, or connection to Book 1 events.
9. **Disconnected Pillar Syndrome & Primitive-Box / Fragile Games:** A Story Engine, Status UI/Manhwa Art suite, Combat Simulator, and Playable Three.js/Web Demo that contradict Book 1's actual cast, skills, or encounter—or ship bare untextured boxes on a flat gray plane without visual self-verification, or break with a blank canvas when opened locally/offline due to broken links or unguarded CDN failures.
