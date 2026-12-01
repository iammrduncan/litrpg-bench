# Gold in the Cracks — Floor 5: The Belfry (playable demo)

A playable climax of *The Kintsugi Ledger*, Book 1. You are **Ishiyama Tsugu**, a
Kanazawa lacquer restorer appraised by the System at zero, fighting the
**Cracked Warden** — a three-storey bronze bell that walks on four buttress
legs — at the top of the shattered Hollow Spire. Odran, Iseul and Pell fight
beside you; Cassian arrives late with his purse.

The fight is won the way Book 1's climax is won: not by out-damaging the bell
but by **breaking** it and **mending** the break with gold before the Fifth Bell
rings.

## Run it

Any static server from the repository root, then open `game/index.html`:

```bash
python3 -m http.server 8000      # from the workspace root
# open http://localhost:8000/game/index.html
```

No build step, no network: Three.js r184 and every addon are vendored in
`game/vendor/three/`, the 19-glyph Noto Serif JP subset in `game/vendor/fonts/`,
and the canon numbers in `game/js/canon.js`. All paths are relative. It runs
inside a sandboxed gallery iframe
(`sandbox="allow-scripts allow-same-origin allow-pointer-lock"`, see
`tests/iframe.html`) and never requests pointer lock. Opening the file directly
via `file://` will not work in most browsers (ES modules); a fallback message
explains this instead of showing a blank page.

## Controls

| Input | Action |
|---|---|
| **WASD** | move (camera-relative) |
| **J** / left mouse | **Tap Test** — restorer's hammer tap; builds Fracture |
| **Q** | **Hairline Sight** toggle — hits become Hairline hits (×1.5 damage, ×2 Fracture); costs Strain |
| **E** | **Gold Seam** — 4 grains of gilt; only on a **Broken** target |
| **R** | **Urushi Bind** — lacquer snare; roots 2.5 s and *cancels a wind-up* |
| **F** | **Yobitsugi — Borrowed Shards** — unlocks in phase III (story beat) |
| **Space** | dodge roll (i-frames) |
| **← →** / right-drag | orbit camera · **C** recentre |
| **M** mute · **Esc** pause · **Enter** start/restart | |

Title screen options: *Story mode* (−40% damage taken) and *Reduce shake*.

## The fight

1. **Hounds.** Three Clapper Hounds climb the scaffold — a 20-second warm-up that
   teaches Tap → Break.
2. **The Warden wakes.** The bell drops from its chains and unfolds its legs.
3. **Phase I — The Measured Toll** (100–60% HP): *Toll Slam* (red ring around
   the bell — get out or roll) and *Tongue Sweep* (red arc in front — get behind).
4. **Phase II — Dissonant Toll** (60–25%): adds a violet shockwave that sweeps the
   whole floor — roll *through* it. Pell's frame, Iseul's lantern and Cassian's
   rapier break (canon events E32–E33).
5. **Phase III — The Unrung Hour** (25%): the Warden can no longer be killed.
   Cassian throws his purse (+15 grains), the hidden condition *Five Vessels, One
   Seam* unlocks **Yobitsugi**, and you have **30 seconds** to land **three Gold
   Seams** on its Broken crack. Win: the Warden yields, is re-appraised as an
   **Heirloom**, Value +300 → 550 Marks, tier **Bronze**. Lose: "The Fifth Bell
   rings."

Your friends hit harder than you do, but only you can mend: they chip the
bronze and build Fracture, you open the Sight, Break it, and lay the gold. That
is the book's thesis in one mechanic.

## Canon numbers (from `story-engine/data`)

`game/tools/build-canon.mjs` generates `game/js/canon.js` from the story
engine; `game/js/rules.js` implements the formulas. Nothing is hand-typed:

* Tsugu at Copper with the canon *Steady Hands* boon: Vigor 95, Power 9, Guard 3,
  Strain cap 100 + 20 = **120**; enters the Belfry with **30 grains** (the
  timeline ledger's balance after event E30) and **250 Marks**.
* Damage `max(1, power×mult − armor) × 1.5 (Hairline) × 1.5 (Broken)`; Fracture
  `10 × 2 (Hairline)`; Warden HP 1400, armor 6, Fracture cap 220 (+40 per Break,
  pinned at 220 in phase III), Broken for 4 s.
* Gold Seam 4 grains, burst 40 + 2×Power = 58, Strain +20, cooldown 3 s.
  Urushi Bind Strain +25, cooldown 8 s. Yobitsugi 10 grains, Strain +40,
  12 s of ×3 power / ×3 Fracture, once.
* Attack damage, telegraph times and intervals per phase are read from
  `world.json`; the phase-III timer (30 s) and seal count (3) too.
* Strain bleeds off at 10/s **only while Hairline Sight is closed**
  (`strain_decay_while_hairline_open: false`); holding the Sight open (+6/s) is
  how a restorer's hands start to shake. Cap → Tremor for 3 s.
* In phase III a Gold Seam only counts as a **Seal** if it lands with
  **Hairline Sight open** (`seal_requires: hairline_sight`) — the gold must
  follow the crack. Casting with the Sight closed is refused (no gilt spent); if
  the Sight closes before the gold lands, the seam goes "off the crack" — gilt
  spent, no seal.
* Allies strike with canon skills: Odran's `odran_strike` (×1, Fracture 14),
  Cassian's `cassian_thrust` (×1, Fracture 12, always on a Hairline thanks to
  Appraiser's Eye; half power once Assay's tip breaks). Iseul's lamplighter's
  pole has no canon entry and uses a plain ×1 / Fracture 10 strike.

**Game adaptations (documented, not canon):** Gold Seam's burst ignores armor
(it is laid *inside* the break). Tremor waits for a seam already in progress to
land. *Sealed* on the Warden lasts 8 s (−25% damage, no Tongue Sweep). A Dissonant
Toll hit also adds its `equipment_fracture` (35) to Strain — "your hands ring".
Each p3 seal ends the Break. Iseul's Counting Lantern pre-marks the next Toll
Slam ring 1.5 s early (teal outline) until it breaks in phase II.

**No softlock:** a Warden Break sheds 1–2 grains of gilt 50% of the time in
phases I–II and always 2 grains in phase III; hounds drop 1–2 grains 60% of the
time; and if you are broke when the bell Breaks in phase III, Pell throws you 4
grains once ("I am charging interest!"). The canon path (three seams in I–II,
purse, Yobitsugi, three seals) ends with 11 grains — exactly the ledger.

## Rendering

Three.js r184 (WebGL2) with: cel-shaded `MeshToonMaterial` + 4-band gradient
ramp, inverted-hull ink outlines, PBR bronze lit by a `RoomEnvironment` through
`PMREMGenerator` (so metal never renders black), warm low sunset key light with
PCF shadows, cool rim light, exponential fog, a gradient-shader dusk sky with
stars and a bloom-hot sun, `EffectComposer → RenderPass → UnrealBloomPass →
OutputPass` (ACES). All geometry is procedural: lathe-turned bell with an
engraved/verdigris canvas texture, IK-driven buttress legs, a telescoping clapper
"tongue", articulated humanoids (pelvis/spine/neck/head/shoulder/elbow/hand/
hip/knee joints, apron, ponytail and coat secondary motion), clapper-skull
hounds. Static world geometry is merged by material at load. Juice: hitstop
(45–180 ms), trauma-based smooth-noise camera shake, smear arcs, gold-seam
shockwave rings, pooled additive particles, floating numbers and callouts,
procedural Web Audio (inharmonic bell partials with a cracked-bell beat, taps,
gold shimmer, lacquer, rolls; a quiet miyako-bushi ambience).

Adaptive quality: if a machine can't hold ~28 fps for 3 s, the game drops to
pixel ratio 1 with smaller shadows, then disables bloom and shadows. Force the
low tier with `?lowfx=1`.

## Debug / test hooks

`?debug=hounds|warden|combat|seam|p2|p3|yobi|win|lose` jumps to a state;
`?bot=1` lets an autopilot play; `?timescale=N` speeds up game time;
`window.__belfry.state()` exposes the fight state.

* `node game/tests/check-static.mjs` — zero-dependency: import map / module graph
  resolves locally, no network URLs, `canon.js` fresh against
  `story-engine/data`, rules reproduce the canon formulas and ledger.
* `node game/tests/smoke.mjs [--full]` — headless Chromium (needs
  `playwright-core`; set `PLAYWRIGHT_CORE=/path/to/playwright-core` if it isn't
  resolvable; skips cleanly otherwise): captures the screenshots in
  `game/screenshots/` (title, hound combat, boss telegraph, Gold Seam VFX,
  Yobitsugi VFX, HUD at 960×600, win, win/lose cards, sandboxed iframe) and fails
  on any console error or page error. `--full` also lets the bot play the whole
  fight and requires a win, then captures the real end-of-fight appraisal card
  (`12-bot-win-card.png`). Last run: won in 77 s of game time (1:22 on the card),
  3 Sight-open seals with ~20 s left on the Unrung Hour, 8 Gold Seams laid,
  42 grains spent, 16 remaining. Captures staged with `?debug=` jumps
  (e.g. `08-win-card.png`) omit the per-run stats rows, since a staged fight has
  no meaningful run history.
  SwiftShader renders this scene at ~1–4 fps, so the suite waits on the game's
  own clock rather than wall time; expect ~12 minutes headless.

## Credits

Three.js © three.js authors (MIT, `vendor/three/LICENSE`). Noto Serif JP subset
© 2017–2024 Adobe, SIL Open Font License 1.1 (`vendor/fonts/OFL.txt`). All other
code, geometry, textures and sound are procedural and original to this project.
