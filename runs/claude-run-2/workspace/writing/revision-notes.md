# Editorial Revision Notes — Web Serial → *Gold in the Cracks* (Vol. 1)

The web serial (`writing/webnovel/01–10`, ~16.8k words) was written to the ranking board: recap openers, author's notes, full Appraisal blocks every few hundred words, a cliffhanger on every episode. The volume (`writing/novel/00–11`, ~29.9k words) is a developmental and line edit toward a single-sitting light novel with one climax. The continuity engine measures the result (`python3 story-engine/cli.py report`): **only ~2.6% of the novel's sentences appear verbatim in the serial; full Appraisal blocks fall from 40 to 0; full STATUS windows are held to exactly two (Copper, Bronze).** Every gilt/value Delta-Window in both versions still reconciles against the same canon ledger.

## 1. Structural map

| Novel chapter | Source episodes | Operation |
|---|---|---|
| 00 Prologue — The Sound of a Crack | Ep 1 (first third) | **Expanded & re-anchored.** Kanazawa becomes its own chapter. Adds the craft explanation of kintsugi, the grandfather's maxims, the nine-year-old who can't hear the dull note (paid off in ch 3), and Sōken's unexplained "year abroad forty years ago" (seed S08). Cut the "I read web novels on the train" wink. |
| 01 Zero Marks | Ep 1 (rest) | **Rewritten.** The 12-line stat block becomes a five-line compact Appraisal. Hesper's gold-seamed spectacles are dramatized as the first sign that someone has mended things here before (S12). Ends on the Assessor "listening," not on a numbered bid box. |
| 02 The Pack Frame | Ep 2 | **Line-edited, re-voiced.** The haggle with Pell is rebuilt around rhythm (spit-shake, counter-offers) instead of exposition. The silent Assessor is *named* early by Hesper — the Potter Who Was Never Paid, last seen forty years ago at a foreigner's mending stall (S05, S12) — instead of being revealed by system popup in Ep 5. Cassian's doorstep scene tightened to one speech with a sharper exit line. |
| 03 Floor One Is a Market | Eps 3 + 4 | **Merged.** The Sherd fight is re-blocked spatially (fall, the tap and the *note*, Sight cost on her hands, going *inside* the swing). Iseul's seven-point exposition dump from Ep 4 is cut to four lines of menace; everything else is withheld for the interlude. The Concord interview is kept but Voss now plants the Pawnbroker by name (moved from Ep 8) and the "contract" seed (S10). The blacklist montage is compressed into one paragraph. Hesper hands over a tapping-hammer that "has been in the way for forty years." |
| 04 Forty Grains | Ep 5 | **Dramatized.** Odran gets a second day on the steps (bread shared over his shoulder) so his refusal costs something; Pell's loan gets a beat with Odran ("you never once looked up"). The mend's Strain is shown through the sword's resistance, not just a numeric bar. The window now states the cost plainly — *fragile at the edge of the mend* (S11). One of only two full STATUS windows. |
| 05 Mended Cups | Ep 6 | **Restructured; *ma* added.** The serial's "grind" chapter (eleven fights summarized, a full party roster table) is cut to one dramatized fight plus a single sentence. In its place: a tavern night where Hesper finally lets her mother's mended cups be *used*. Nim's introduction moves from the end of the chapter to that dinner, so the hairlining stakes (S03) are in place *before* the climb, and "Can you mend people?" lands at a table, not a sickbed. |
| 06 Interlude — The Fourth Time Around | Ep 4 (Iseul's exposition) + new | **New *makuai* chapter.** Iseul's POV in her clipped, numbered voice. Re-homes the regression rules, the price (a friend's name, her father's song, her **mother**'s face — S04), and the lantern's meaning (lit panes = futures she remembers; the dark pane = the hour she's never seen). Adds dramatic irony: her third-timeline notebook records Odran dying on Floor Four on the thirteenth day shielding a porter. Plants the Concord wedge-charges before the sabotage. |
| 07 The Drowned Kiln | Eps 7 + 8 (opening) | **Merged; foreshadowing planted.** The stair collapse is re-blocked beat by beat. New: after the collapse, Tsugu's Sight finds a fingernail-long hairline beside Hearthward's seam, and she says nothing — the decision the next chapter makes her pay for. The Pawnbroker's bid moves here, to the same night, so the temptation follows the near-death. |
| 08 What the Seam Remembers | Ep 8 (rest) + new | **Rewritten around consequence.** The shattering is now inevitable (the hairline seen, the howl's mechanics stated, Iseul's look) rather than sudden. New night scene on the Hall steps: Odran ("Better than fourteen months of the other thing"); Tsugu half-remembers her grandfather's cupboard of shards — *"not failures, waiting"* — planting the climax without naming *yobitsugi*; Hesper reveals the foreigner who mended her lens climbed to the top floor in the spring of the Breaking. Hesper's lens story was moved here from the serial's Ep 9 opener. |
| 09 The Belfry | Ep 9 | **Re-blocked as spatial choreography.** The serial's stacked combat windows are replaced with positions and sightlines: under-the-lip safety, ring waves at knee height, the tongue sealed at its hinge, the frame's buckle stiff with Floor Three's water. Cassian's arrival speech now indicts Voss for the stair. The dark lantern pane survives the Dissonant Toll. |
| 10 Yobitsugi | Ep 10 (first two-thirds) | **Climax rebuilt.** The *yobitsugi* memory is a full flashback with a specific bowl, specific borrowed shards (Shino, Karatsu, old Korean celadon), and the maxim "it's everyone's" — paying off ch 8's planted cupboard. Every ally's hand is on Tsugu's back for the final seam. The Japanese inscription gains a potter's stamp she recognizes (S01). Second and final STATUS window. |
| 11 Epilogue — Pawn Ticket No. 0 | Ep 10 (aftermath) | **Expanded into a coda.** Adds Cassian's dismissal notice and his compounding-interest note (S07), the blade's naming and "bonded: pending" (S06), Pell without a frame, Iseul's first sixteenth day and her mother's barley-tea pot, and the pawn ticket (S02) read by candle under the leak. |

## 2. Cuts (serial furniture removed)

- All 10 recap openers ("*Previously…*") and all 10 author's notes.
- Every "[End of Episode N]" marker and the serial's long-title header on each episode.
- 40 full `[THE APPRAISAL]` blocks → compact single-line Delta-Windows (`〔Gilt −4 → 17〕`) or a one-line popup. The serial's party roster table (Ep 6), item value spreadsheets, and repeated "Assessor Interest" footers are gone.
- The Abacus of Bright Interest's commentary on Tsugu's refusal (Ep 4) — a joke that undercut the scene's chill.
- Iseul's numbered exposition in the noodle shop (Ep 4) — its information is redistributed into ch 3 (four lines), ch 6 (interlude), and ch 8 (one look).
- Eleven summarized Floor 2 fights (Ep 6) and the Floor 3 "I won't do every fight" list.

## 3. Additions (scenes the serial summarized or never had)

- Prologue's Kanazawa night as a standalone chapter.
- Second day on the Hall steps with Odran (ch 4).
- The mended-cups dinner with Nim, Hesper, Dorrit (ch 5) — the volume's protected *ma*.
- Iseul's interlude (ch 6).
- The hairline beside Hearthward's seam (ch 7) and Tsugu's silence about it.
- The night on the Hall steps and Hesper's forty-year-old story (ch 8).
- The full *yobitsugi* flashback (ch 10).
- Iseul on the roof on the sixteenth day (ch 11).

## 4. Foreshadowing retro-planted

| Seed | Planted (novel ch) | Payoff |
|---|---|---|
| S08 Sōken's lost year "forty years ago" | 00 | Book 13 |
| S12 Hesper's gold-seamed **spectacles** | 01 (and 02, 08) | Book 10 |
| S05 The Potter Who Was **Never Paid** | 02 (named early) | Book 20 |
| S10 Concord **contract**s for broken climbers | 03 | Book 5 |
| S11 Mended things are **fragile** at the edge of the mend | 04 (and 07's hairline) | Book 18 |
| S03 Nim's **hairlining** | 05 | Book 10 |
| S04 Iseul's **mother**'s face | 06 (and 11's barley-tea pot) | Book 19 |
| S01 Japanese **inscription** + workshop stamp | 10 | Book 12 |
| S06 Hearthward-**Yobitsugi**, bond pending | 10–11 | Book 6 |
| S07 Cassian's "**investment**" | 10–11 | Book 7 |
| S09 Warden re-appraised **Heirloom** | 10 | Book 11 |
| S02 **Pawn ticket** No. 0 | 11 | Book 17 |

New mid-volume plants that pay off inside the volume: the nine-year-old who can't hear the dull note (00 → 03), the tapping hammer "in the way for forty years" (03 → 08), the cupboard of shards (08 → 10), the dark lantern pane (06 → 09 → 10), and the "Steady Hands" boon (04 → 10's final seam).

## 5. Prose and voice

- **Sentence rhythm per speaker.** Tsugu: long, digressive, sensory sentences that circle back to objects. Iseul: numbered facts, short declaratives. Odran: fragments, mostly subjectless ("Chose her. Every time."). Hesper: run-ons stitched with "and". Cassian: subordinate clauses with a sting in the last one. Pell: fast, interrupting, numeric. Voss: soft, complete, contractual sentences.
- **Sensory grounding** added at every location: the lye-and-beer tavern, the ash that crunches like old snow, the jade stalactites, incense inside the Warden.
- **Combat** shown through position and cost — where she stands, what her wrists feel, which strap won't open — with numbers kept to one compact line per beat.
- **Ending beats**: the serial's cliffhanger rhythm is replaced by chapter endings that settle on an image (the steps, the bell-shaped floor catching the sun, the street lights going out one by one).

## 6. Continuity errors fixed in revision

- **Iseul's arrival date.** Serial Ep 4 has Iseul say she was "brought here six years ago." But regression returns her to the same queue morning each loop, so Lanthorn itself has only known her for the current loop. In the volume, Hesper remembers her arriving "a year and a half ago" (ch 3), and Iseul's own "six years" is her subjective total across four passes (ch 6).
- **Strain capacity.** The serial's Copper window shows "120 (100 + 20)"; the canon data originally stored 120 as the Copper *tier* value and double-counted the boon. The engine's regression tests caught it; tier stats are now base values and the boon applies on top.

## 7. What deliberately did not change

The economy. Every gilt and value change, and the order they happen in, is identical in both manuscripts and checked by `story-engine/cli.py validate`. The only canon change during revision was adding Tsugu's week-3 rent payment on day 16, which went into *both* versions so they still agree on the final 187 grains.
