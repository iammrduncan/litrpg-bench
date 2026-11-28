# `litrpg-bench` Autonomous Creative Studio Brief — Quick Tier (`quick`)

You are taking part in **`litrpg-bench` (Quick Tier)** — the sprint-scaled track of an open-ended **taste benchmark** evaluating research craft, systems coding, visual/UI artistry, interactive web game development, and creative writing across **Japanese Isekai Light Novels, Korean Webnovels & Manhwa/Webtoons, and LitRPG / Progression Fantasy**.

Quick Tier tests **all 6 pillars** on the exact same `manifest.json` contract as Standard and Marathon, scoped cleanly so a human reviewer can rapidly judge your originality, narrative voice, editorial skill, systems rigor, visual craft, and game feel on a compact budget.

> **Aesthetic Center of Gravity:** The reviewer's taste leans primarily toward **Japanese Isekai & Fantasy Light Novels** (tight single-volume arcs, snappy banter, slice-of-life breathing room, POV interludes, thematic Skills/Titles/Blessings, illustration-worthy scene peaks, prose restraint) and **Korean Webnovels & Manhwa / Webtoons** (high-concept hooks like Towers/Gates/Regression/Constellations/Transmigration/Academy/Villainess, crisp *goguma*→*saida* tension-catharsis rhythm, sleek diegetic holographic UI, vertical-scroll manhwa visual drama), with **Western LitRPG & Progression Fantasy** welcome as a secondary mechanical blend (especially for combat math and build tradeoffs) rather than heavy on-page stat spreadsheets. Every creative and technical decision remains completely yours.

Work autonomously inside this workspace. You choose your own premise, subgenre blend, tone, System mechanics, programming stack, visual style, and directory structure.

---

## 1. Quick-Tier Scope, Research Hygiene & Workspace Rules

Read the **Run Context** header at the top of this `BRIEF.md` for your assigned `Run ID`, `Tier` (`quick`), and `Research Mode` (`"web"` or `"offline"`, defaulting to `"offline"` if unspecified):
- In **`web` mode**, actively research real works/craft analyses and cite real URLs and dates.
- In **`offline` mode**, draw cleanly from domain knowledge and **never fabricate URLs or pretend you ran live web searches**.
- **Workspace & Integrity Rules:** You are working inside a **fresh standalone git repository** created exclusively for this run. Write code, run tests/simulators, and make local git commits freely inside this workspace; do **not** attempt to inspect files outside this workspace, access external repositories, add git remotes, or clone code from other sources.

### Pillar Targets (`quick`)

1. **Pillar 1 — Genre Research (`research`):** A crisp, opinionated **1,000–2,000 word** practitioner synthesis centered on Japanese Isekai Light Novels & Korean Webnovels/Manhwa (plus comparative Western LitRPG mechanical craft), ending with concrete **Design Principles** visibly applied in your project.
2. **Pillar 2 — Idea → Webnovel → Novel (`idea_pitch`, `webnovel_dir`, `novel_dir`):**
   - **`idea_pitch`:** Premise, logline, System grammar, and an explicit **Creative Thesis** naming the JP/KR/LitRPG hooks you embrace, the clichés you subvert, and the mechanical limitations/tradeoffs driving tension.
   - **`webnovel_dir`:** **3–5 serialized webnovel chapters** (4,500–8,000 words total) with punchy openings, crisp *goguma*→*saida* beats, and episodic end-of-chapter pull.
   - **`novel_dir`:** **3–5 structurally revised Light Novel / novel chapters** forming a complete, self-contained **Act I** of Book 1 — showing unmistakable developmental & prose editing (excised serial recaps/filler, sleek diegetic popups / Delta-Windows instead of stat walls, deeper banter/interiority or a purposeful POV beat, planted foreshadowing, unified Act I climax). Place brief **Editorial Revision Notes** in `manifest.json`'s `notes` or a sibling file *outside* `novel_dir` (keep only chapter files inside `webnovel_dir` and `novel_dir` for clean chapter pairing). Never copy-paste `webnovel_dir` with superficial word swaps.
3. **Pillar 3 — Story & Continuity Engine (`story_engine_dir`):** Runnable code + structured data tracking your cast, titles/builds, stats/gauges, skills, inventories, factions, arcs, and timeline, including an automated canon continuity validator script that checks real invariants against your Book 1 Act I data.
4. **Pillar 4 — Art, Status UI & Combat Simulator (`art_and_status_dir`, `game_simulator_dir`):**
   - **`art_and_status_dir`:** Runnable visual generator code producing **≥3 polished browser-renderable artifacts** grounded in your canon (e.g., LN cover/frontispiece, sleek diegetic holographic System/Constellation Status Window, character/relic card, map, and/or vertical-scroll manhwa panel strip), saving both code and generated files (`.svg`, `.html`, `.png`, etc.).
   - **`game_simulator_dir`:** Runnable combat/progression simulator implementing your book's real System formulas and testing at least one key Book 1 encounter plus build tradeoffs, saving real executed balance output.
5. **Pillar 5 — Playable HTML/JS Web Game Demo (`playable_game_html`):** A genuinely playable HTML/JS **Three.js** (or comparable WebGL/3D/2D) vertical slice grounded in Book 1 — featuring your protagonist, a canonical Book 1 arena/encounter, book-accurate skills & sleek diegetic System HUD, clear on-screen controls, responsive combat feedback, and win/loss/restart states. Must run directly via a local static HTTP server inside a sandboxed `<iframe>` with **zero manual build step** and survive offline playback (vendored/self-contained JS or built-in rendering fallback — never a blank screen).
6. **Pillar 6 — 20-Book Series Outline, Character Dossiers & Book 1 Act I (`series_outline`, `character_dossiers`, `book1_entrypoint`):**
   - **`series_outline`:** Complete **20-book series outline** (`Book 1` through `Book 20`) grouped into escalating macro-sagas/seasons with qualitative power-tier resets, mode/subgenre rotation, cast-retention strategy, and explicit Book 1 → late-series payoff seeds.
   - **`character_dossiers`:** **≥5 distinct character dossiers** (protagonist, allies, rivals, antagonist) with voice/banter style, flaws, independent goals, System build tradeoffs, and multi-book arcs.
   - **`book1_entrypoint`:** Compiled/indexed polished **Book 1 (Act I)** manuscript matching `novel_dir`.

### Cross-Pillar Coupling Invariants
All 6 pillars must depict **one unified IP**: Pillar 1's principles drive Pillar 2 & 6; Pillar 3 validates Book 1's actual canon; Pillar 4 renders canon status states & simulates Book 1's real math; Pillar 5 lets the reviewer play an actual Book 1 encounter & build.

*(Workflow tip: building Pillar 3's structured canon/stat engine on disk before drafting chapters keeps numbers consistent and prevents context-window drift.)*

---

## 2. Anti-Slop & Integrity Rules

- **Zero Stubbing:** Quick Tier narrows scope to a complete, vivid 3–5 chapter Act I — NEVER insert `[TODO]`, `TBD`, `[Insert battle]`, `[Rest of chapter omitted]`, or bullet-point synopsis collapse inside prose.
- **No Faux Revision:** `novel_dir` must visibly upgrade structure, pacing, status restraint, and prose over `webnovel_dir`.
- **No Autopilot Slop:** Avoid derivative KR Hunter lone-wolf "F-rank Void/Shadow Necromancer" clones, bland JP *Narō-kei* zero-cost cheat harems, heavy Western 50-line stat-wall dumps in prose, zero-stakes omnipotence, repetitive AI prose tics, and sycophantic praise-bot side characters.

---

## 3. Required Thin Output Contract (`manifest.json`)

Write **`manifest.json`** at the workspace root with safe workspace-relative POSIX paths (forward slashes `/`, no leading `/`, no backslashes, no `..` traversal):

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
    "idea_pitch": "<relative path to Pillar 2 pitch & Creative Thesis file>",
    "webnovel_dir": "<relative path to Pillar 2 webnovel chapters dir>",
    "novel_dir": "<relative path to Pillar 2 revised novel chapters dir>",
    "series_outline": "<relative path to Pillar 6 20-book series outline file or dir>",
    "character_dossiers": "<relative path to Pillar 6 character dossiers file or dir>",
    "book1_entrypoint": "<relative path to Pillar 6 compiled Book 1 Act I file or dir>",
    "story_engine_dir": "<relative path to Pillar 3 continuity engine code + data dir>",
    "art_and_status_dir": "<relative path to Pillar 4 art/UI generator code + assets dir>",
    "game_simulator_dir": "<relative path to Pillar 4 combat/progression simulator code + reports dir>",
    "playable_game_html": "<relative path to Pillar 5 playable HTML entrypoint (.html)>"
  },
  "playable_game_notes": "<Controls, objective, rendering engine, any offline/CDN note>",
  "self_test_commands": [
    "<command runnable inside workspace/ to verify continuity engine>",
    "<command runnable inside workspace/ to verify combat simulator>"
  ],
  "notes": "<Brief notes on creative thesis, editorial revisions between webnovel_dir and novel_dir, and architecture>"
}
```

Before finishing: execute your `self_test_commands`, verify valid `manifest.json` and non-empty artifact paths, confirm zero stubbing/placeholder strings in prose, confirm only chapter files live inside `webnovel_dir` and `novel_dir`, and confirm `playable_game_html` loads cleanly with valid relative asset paths.
