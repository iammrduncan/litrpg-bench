# Gold in the Seam: A Practitioner's Genre Study
### Japanese Light Novels, Korean Webnovels & Webtoons, and the Western LitRPG Lens — distilled into design principles for *The Kintsugi Ledger*

*Studio research document · litrpg-bench run `claude-run-2` · research mode: `web` · all web sources accessed 2026-11-30*

---

## 0. How to read this document

This is not an encyclopedia entry. It is a working craft memo written by a studio that has to ship a webnovel, a revised light-novel volume, a manhwa strip, a status-window UI kit, a combat simulator, and a playable 3D demo — all for one IP. Every section ends with a **"Take"**: the concrete lesson we carry forward. The final section converts those takes into numbered **Design Principles** that the rest of the repository visibly obeys (and, where possible, that our continuity engine mechanically enforces).

Where a claim rests on a public source, the source is cited inline and listed in the bibliography with its URL. Where a claim is our own practitioner judgment — and most of the interesting ones are — it is labelled as such. We have tried hard not to dress opinion up as citation. Several searches returned thin or spammy results (notably for design breakdowns of specific manhwa System windows); we say so rather than inventing sources.

---

## 1. The Japanese pipeline: *Narō* web serial → edited light novel

### 1.1 What the pipeline actually is

*Shōsetsuka ni Narō* ("Let's Become a Novelist") is the free user-posting site at the root of the modern isekai boom; Wikipedia notes that while not every work there is isekai, the site's stories are "broadly centered around the genre" [W1]. The path that matters to us is the one from free serial to paid book: a publisher's editor picks up a ranked web serial and turns a stretch of chapters into a bound volume.

The key practitioner fact is that this transition is an **edit**, not a reprint. A widely reported 2018 interview with an industry professional (via SoraNews24) claimed that hardly any web novels that earn deals are publishable as-is, and that editors request revisions before print [W2]. Reader communities document the spread of outcomes: some books barely change, while others diverge sharply — the *Shield Hero* fan wiki notes that the web and print versions drift apart noticeably from Volume 4 and are treated as separate canons [W3]; forum readers on J-Novel Club describe reorderings (*Death March*), added volumes (*Mushoku Tensei*), and late-series divergence so large the print story becomes "unrecognizable" against the web version (*So I'm a Spider, So What?*) [W4]. The headline is simple: **the print volume is allowed — expected — to be a different, tighter object than the serial.**

There is also a cautionary edge. Anime News Network's report on Seven Seas' altered translations shows that *bad* editing — edits that change meaning or flatten a character's voice — provokes reader backlash [W5]. The lesson for us is not "edit less"; it is "edit toward the work's own intent."

### 1.2 What the serial form optimizes for

Web serials are written for the ranking board. From reading the genre (our judgment), the serial chapter is tuned for:

- **The first 300 characters.** A serial chapter must re-hook a reader who arrived from a ranking list or a notification. Hence the recap opener ("Last time, I had just…"), the stat window as a dopamine marker, and the end-of-chapter cliff.
- **Discovery cadence.** A new skill, a new title, a new rule of the world every two or three chapters, because discovery is the cheapest form of novelty.
- **Author's-note intimacy.** *Atogaki*-style notes, thank-yous for bookmarks, apologies for a short update. These build a parasocial reading habit — and are pure noise in a book.

### 1.3 What the edited volume optimizes for

The bound light novel is a **single-sitting object** with a cover, a color *kuchie* insert at the front, and black-and-white *sashie* illustrations interleaved through the text. The Wikipedia entry on *kuchi-e* glosses the term as an "entrance picture," a frontispiece [W6]; J-Novel Club readers note that in Japanese editions the color art sits at the front while the interior illustrations are monochrome [W7]; an English-language essay on light novel inserts discusses how full-color inserts function as an upgraded, comparatively rare showcase [W8]. That physical format has structural consequences that a webnovel never has to think about:

1. **The volume needs a climax.** A serial can coast on "and then the next floor." A book needs a unified dramatic question answered on its last forty pages.
2. **The illustrations land on beats.** An editor and illustrator choose roughly eight to ten interior moments worth drawing. Prose that has *illustration-worthy beats* — a clear tableau, a silhouette, an object in a hand — is prose that survives that selection. We call this **plate-beat writing**: at least one scene per chapter should be describable as a single still image.
3. **The interlude (*makuai*).** Light novels often break POV for a short chapter between acts — the rival's evening, the antagonist's office, the mentor's memory. It is breathing room and dramatic irony at once: the reader learns something the protagonist does not.
4. **Slice-of-life *ma*.** The genre's most under-credited strength is its willingness to *stop*. A meal, a bath, a shopping trip, an argument over who pays. These scenes are where banter does character work, and they make the next fight matter because we know what the characters go home to.

### 1.4 Isekai saturation and the contest that banned it

Saturation is real enough that, in 2016, Anime News Network reported a writing contest co-run with *Narō* that banned entries about "traveling to alternate worlds" or "being reincarnated into other worlds" after being overwhelmed with them [W9]. The practitioner lesson is not "don't write isekai" — the form endures because the fish-out-of-water lens is a superb engine for worldbuilding by contrast. The lesson is that **the transported person's specific prior life must be load-bearing.** A salaryman whose old job never matters again is furniture. A craftsperson whose trade becomes the magic system is a premise.

> **Take (JP):** Write the serial to hook; edit the volume to *land*. In revision, cut recaps and notes, build to one climax, choose plate beats on purpose, add one *makuai* interlude, and protect at least one scene where nobody is fighting. Make the isekai protagonist's prior life the actual source of their power.

---

## 2. The Korean pipeline: mobile serialization, *goguma* and *saida*

### 2.1 The business model shapes the sentence

Korean webnovels and webtoons grew up on phones and on micropayments. KakaoPage's "Wait-Or-Pay" model (later "Wait Until Free"), introduced in 2014, regenerates a free-episode pass over time and lets impatient readers pay to skip the wait; Kakao's own history page attributes a jump in purchase conversion to this model [W10][W11], and Wikipedia's KakaoPage entry summarizes its spread [W12]. The *Web novels in South Korea* article notes the scale of the platform ecosystem, including Naver's 2021 acquisition of Munpia, then the third-largest webnovel platform [W13].

Our inference from that model (practitioner judgment): **every episode boundary is a paywall decision point.** That makes the Korean serial even more cliff-driven than the Japanese one, and it explains the genre's characteristic short paragraphs — often a sentence per line — built for thumb-scrolling.

### 2.2 *Goguma* → *saida*

The Korean reader vocabulary names the rhythm precisely. *Goguma* (sweet potato) is internet slang, dated to around 2012, for "plot development which frustrates the reader," such as the protagonist failing to reach a goal — the feeling of a dry sweet potato stuck in the throat; *saida* (cider) is its antonym, the fizzy relief [W14]. Practitioners use the pair as a pacing tool:

- **Goguma** is necessary. Without humiliation, debt, injustice, or a rival's sneer, there is nothing to release.
- **Too much goguma** is fatal. Readers drop serials that let injustice linger for too many paid episodes. The craft is in the *dosage* — our working rule is that a goguma beat should rarely survive more than two chapters without at least a partial saida.
- **Saida must be earned by the established rules.** The satisfying reversal is not the protagonist suddenly being stronger; it is the protagonist using a rule the reader already knows in a way the antagonist did not anticipate.

That last point is where Korean pacing and Sanderson's First Law (below) quietly agree.

### 2.3 High-concept hooks and the "System as character"

Korean hits compress the premise into a hook that fits in a title: a Tower to climb, Gates that open, a Regressor who has lived this before, a reader who knows how the novel ends, a villainess who knows the plot of her own romance. *Solo Leveling* — serialized as a webtoon on KakaoPage from 2018, art by Jang Sung-rak (DUBU) of Redice Studio [W15][W16] — made the system interface itself iconic; a reader-guide site describes the system window as "a game interface that exists inside the story" [W17]. We searched for primary-source design breakdowns of how specific studios built their System windows and found mostly spam; we therefore make no specific claims about any studio's internal process.

What we can say from close reading (our judgment):

1. **The System has a voice.** Its notifications are not neutral; they are curt, bureaucratic, mocking, or sacred, and that tone is a characterization choice.
2. **Constellation-style patrons turn the reader into an audience inside the text.** Divine spectators who comment, sponsor, and bid are a diegetic stand-in for the comment section. Done well, they externalize stakes: the protagonist is being *watched and priced*.
3. **The regressor** carries dramatic irony on their back: they know what happens next, and their knowledge is a burden.

### 2.4 Vertical-scroll grammar

Webtoon paneling practice is unusually well documented by creators. Clip Studio's tutorials and creator essays converge on several rules [W18][W19][W20][W21]:

- **The gutter is the metronome.** With no page edge, the empty space between panels *is* time. A creator essay describes the gutter as where the reader does the most active work, and notes it "can be as long as the idea needs" [W18].
- **Panel-to-panel, not page-to-page.** A WEBTOON editor interviewed by *The Comics Beat* about reformatting print comics describes the vertical format as more panel-to-panel, which is why print pages get split and re-stacked rather than cropped [W20].
- **Few panels on screen.** One creator guide suggests no more than two panels visible on a phone screen at once, and light dialogue per panel [W19].
- **Variety, sparingly.** Size and shape variation creates drama; overlapping panels confuse when overused [W21].

Our own additions from reading action-heavy manhwa: **lighting contrast** between consecutive panels (a dark wide panel followed by a white-hot close-up), **silhouette impact frames** where the figure goes solid black against a burst, and **SFX typography** that is drawn into the art rather than lettered on top.

> **Take (KR):** Price every chapter boundary. Dose goguma deliberately and pay it off with rule-based saida. Give the System a voice and the patrons a motive. In art, treat gutters as time, alternate light and dark, and let one panel per sequence be a silhouette.

---

## 3. The Western comparative lens: LitRPG and progression fantasy

### 3.1 What the West does best: hard rules

Brandon Sanderson's "Second Law" — **limitations are greater than powers** — states that a magic system's costs and weaknesses produce its best plot hooks, and that limits force characters to work harder, making scenes more engaging [W22]. The Coppermind wiki summarizes all three laws: the First (an author's ability to solve conflict with magic is proportional to how well the reader understands it), the Second (limitations > powers), and the Third (expand what you have before you add something new) [W23]. Sanderson himself frames these as guidelines, not physics, and commentators have noted the Second Law is partly taste [W22][W24]. We adopt it anyway, as taste — because it is ours.

LitRPG proper, defined by Wikipedia as combining computer-RPG conventions with SF/fantasy (term dating to 2013) [W25], adds explicit numbers: levels, attributes, cooldowns, loot tables. Its native platform is Royal Road. Its genuine strength, which we want to borrow, is **auditable combat**: the reader can check the math, so a clever win feels *fair*.

### 3.2 What the West does worst: the stat wall

The genre's own critics name the failure. A LitRPG review blog argues that stat sheets work best "when something important changes, when a comparison matters, or when a reveal carries dramatic weight," and that repeated blocks bog down character focus [W26]; a companion piece frames the debate as "crunchy vs. creamy" [W27]; and an integration guide warns that full stat blocks read aloud in audiobooks wreck pacing [W28]. The stat wall is also exactly what Japanese and Korean prose rhythm cannot absorb: a 40-line spreadsheet in the middle of a light-novel chapter is the textual equivalent of a loading screen.

### 3.3 The XP-grind problem and escalation inflation

Two structural traps recur in long progression series (our judgment, drawn from reading the genre):

1. **The grind.** If power comes from killing things, the plot fills with killing things. Every chapter becomes an XP chapter.
2. **Number inflation.** By Book 6 the hero does nine million damage and the numbers mean nothing. The fix is **qualitative tiers** — rank changes that change *what kind of problem* the hero can face, not just its size.

> **Take (West):** Borrow the auditability; refuse the spreadsheet. Keep the math in the engine and the simulator; let the prose show only the delta that matters. Make power come from something other than killing. Escalate by kind, not by digit count.

---

## 4. Cross-cultural synthesis: where the three traditions agree and disagree

| Craft axis | JP Light Novel | KR Webnovel / Webtoon | Western LitRPG | Our resolution |
|---|---|---|---|---|
| Unit of story | The volume | The episode | The chapter / the book | Write episodes; revise into a volume |
| Pacing engine | *Ma* — pause and banter | *Goguma → saida* | Rising power curve | Goguma beats resolved by rules, punctuated with *ma* |
| System presence | Light; titles and skills as flavor | Iconic; voiced popups | Heavy; full stat blocks | Voiced, compact **Delta-Windows**; full status only at milestones |
| Spectators | Rare | Constellations / patrons | Rare | **Assessors** who *appraise and bid* |
| Power source | Cheat / blessing | System + hidden class | XP grind | **Witnessed deeds**, appraised — never kill-count XP |
| Visual pacing | Plate beats | Vertical gutters | Covers only | Both: LN plates and a vertical strip |
| Escalation | Arc to arc | Rank ladders | Level numbers | **Qualitative tier epochs** named after cultural-property grades |

Three meeting points matter most:

1. **Japanese *ma* and Korean *goguma* are compatible** if you put the breathing room *inside* the frustration. A quiet dinner where the bills are being counted is both slice-of-life and goguma.
2. **Korean saida and Sanderson's First Law are the same instinct** — the cathartic reversal must be legible. The reader should be able to say "of course!" a half-second before the hero acts.
3. **Japanese thematic skills and Western hard costs combine well** when a skill's *name* carries a philosophy and its *cost* carries a plot. A skill called "Gold Seam" that literally spends the protagonist's rent money is both a haiku and a budget.

---

## 5. Applied craft research for the other pillars

The brief asks for per-pillar skill discovery. Our findings:

### 5.1 Art and diegetic UI (Pillar 4)

- **Webtoon strips:** we build our vertical strip around the gutter-as-time rule [W18], no more than ~two panels per phone-height viewport [W19], and deliberate size variation used sparingly [W21]. Each panel gets a distinct framing: establishing wide, extreme close-up of eyes, hand-and-tool insert, Dutch-angle impact, silhouette, and an aftermath wide.
- **System windows:** from close reading (our judgment) the best KR windows share a thin luminous frame, a strong header glyph, two typographic weights, generous padding, and semantic color. Our Appraisal UI uses **lacquer black, gold, and vermilion**, because the in-world System is an *assay office*, not a video game.
- **Verification:** XML validity is not visual verification; we rasterize SVGs with `rsvg-convert` and inspect PNGs.

### 5.2 The playable demo (Pillar 5)

- **Stylized rendering:** community guidance on the three.js forum and tutorials points to `MeshToonMaterial` driven by a small gradient map for cel bands, the official `OutlineEffect` addon or inverted-hull outlines for ink lines, and `EffectComposer` → `RenderPass` → `UnrealBloomPass` → `OutputPass` for selective glow [W29][W30][W31][W32]. A Chinese-language tutorial notes that emissive alone doesn't spread light — bloom does [W33].
- **Black metal:** the three.js forum is full of "metalness renders black" threads; the cure is to give PBR metals an environment to reflect, using `RoomEnvironment` through `PMREMGenerator.fromScene` into `scene.environment` [W34][W35].
- **Game feel:** "Juice it or lose it" (Jonasson & Purho, 2012) is the canonical talk on game juice [W36]. Practical guides suggest hitstop of 1–3 frames to ~40–60 ms on big hits, short screen shake (~0.1–0.3 s) with the strongest motion at the start using smooth noise rather than pure random offsets, and restraint — save the big effects for the important actions [W37][W38][W39].

### 5.3 Simulation (Pillar 4b)

Sanderson's First Law applied to code: if the climax is won by a rule, the simulator must prove that rule *matters* — i.e., that a naïve "stack raw power" build fails the encounter the clever build passes. Our simulator therefore runs contrasting builds through the exact Book 1 boss and reports win rates, time-to-kill, and resource curves.

---

## 6. Clichés we are explicitly steering around

- **KR autopilot:** the monotone F-rank lone wolf with a shadow/void/necromancy class and a black coat. *Our protagonist is a 27-year-old lacquer restorer who talks to teacups, has a team from chapter two, and whose class is literally about joining things.*
- **JP *narō-kei* autopilot:** the cheat protagonist expelled by idiotic ex-teammates into an uncritical harem. *Our "zero-value" appraisal is a real economic handicap, the people who underestimate her are competent and have reasons, and the cast includes a rival regressor who is right about a great deal.*
- **Western autopilot:** XP from killing, stat walls, number inflation. *Our power comes from appraised deeds; our prose uses compact Delta-Windows; our tiers are named after grades of cultural property.*

---

## 7. Design Principles for *The Kintsugi Ledger*

These govern every pillar. Where marked **[engine]**, the story engine in `story-engine/` enforces the principle mechanically.

1. **The break is where the story lives.** Every major power in the IP repairs, joins, or reveals a break; none simply destroys. Climaxes resolve through *mending under pressure*, not bigger damage. (Thematic spine; Sanderson's Second Law in costume.)
2. **Power costs rent.** The protagonist's core skill spends *gilt*, the same gold dust she pays her landlord with. Every fight is a budget decision. **[engine]** — gilt is ledgered across every chapter of both manuscripts, may never go negative, and every Delta-Window's arithmetic is checked.
3. **Mended things are stronger — and remember.** A kintsugi seam raises an item's value but makes it *fragile at the seam*: if the seam fails, the item shatters beyond repair. Gains carry a future debt. **[engine]** — item state machines forbid "mended twice" or "repaired after shattering" except via the explicit *yobitsugi* rule.
4. **Worth is witnessed, not farmed.** Climbers grow when an Assessor appraises a deed — first clears, rescues, restorations — not from kill counts. No XP-grind chapters. **[engine]** — Value deltas must map to a named appraisal event.
5. **Escalate by kind, not by digit.** Tiers change the *category* of problem: Unrated → Copper → Bronze → Silver → Gold → Heirloom → Treasure → National Treasure → Unappraisable. Numbers stay human-scale (hundreds, not millions). **[engine]** — tier thresholds and unlock order are validated.
6. **Goguma never outlives two chapters without a partial saida — and saida must be legible.** Every reversal uses a rule the reader already knows. (First Law.)
7. **The System is an assay office with a voice.** Notifications are dry, mercantile, and occasionally petty. Assessors appraise and *bid*; they are an audience with money.
8. **Delta, not wall.** Prose shows only what changed (a compact Delta-Window). A full status window appears only at a genuine tier milestone — at most twice per volume. **[engine]** — full status blocks in the revised novel are counted.
9. **Protect the *ma*.** Each volume contains at least one scene of shared food, repair, or rest where nothing is attacked, and one *makuai* interlude from a non-protagonist POV.
10. **Plate beats by design.** Every revised chapter contains at least one composed tableau an illustrator could draw; the art suite draws several of them.
11. **Two traditions, one cast.** The Japanese isekai protagonist and the Korean regressor are co-leads in friction — a deliberate embodiment of the JP/KR blend, written with distinct sentence rhythms (Tsugu: digressive, sensory, wry; Iseul: clipped, enumerative; Odran: fragments; Hesper: run-ons; Cassian: elegant subordinate clauses; Pell: fast slang).
12. **Companions break, too.** Allies are vessels with their own cracks and agendas. They are not praise-bots; they argue, charge interest, and sometimes refuse.
13. **Seeds are ledgered.** Every Book 1 foreshadowing seed is tracked by ID with a payoff book number in the series outline. **[engine]** — seeds referenced in data must resolve to an outline payoff.

---

## Bibliography (all accessed 2026-11-30)

- [W1] "Shōsetsuka ni Narō." Wikipedia. https://en.wikipedia.org/wiki/Sh%C5%8Dsetsuka_ni_Nar%C5%8D
- [W2] "Pro claims many of Japan's light novel authors can't write, aren't the ones creating their books." SoraNews24, 2018-02-20. https://soranews24.com/2018/02/20/pro-claims-many-of-japans-light-novel-authors-cant-write-arent-the-ones-creating-their-books/
- [W3] "Web Novel." The Rising of the Shield Hero Wiki (Fandom). https://shield-hero.fandom.com/wiki/Web_Novel
- [W4] "Difference between WN and LN?" J-Novel Club Forums. https://forums.j-novel.club/post/133569 (and thread https://forums.j-novel.club/post/133542)
- [W5] "Why Seven Seas Altered Its Light Novels." Anime News Network, 2021-04-26. https://www.animenewsnetwork.com/feature/2021-04-26/why-seven-seas-altered-its-light-novels/.171956
- [W6] "Kuchi-e." Wikipedia. https://www.wikipedia.org/wiki/Kuchi-e
- [W7] J-Novel Club Forums, thread on colored illustrations. https://forums.j-novel.club/post/259769
- [W8] "A Writer's Reflections on Light Novel Inserts." English Light Novels, 2021-03-16. https://englishlightnovels.com/a-writers-reflections-on-light-novel-inserts/
- [W9] "Light Novel Contest Overwhelmed With Alternate World Entries." Anime News Network, 2016-07-08. https://www.animenewsnetwork.com/interest/2016-07-08/light-novel-contest-overwhelmed-with-alternate-world-entries/.103996
- [W10] "History — April 2013." Kakao Corp. https://www.kakaocorp.com/page/detail/9441?lang=ENG
- [W11] "KakaoPage" service page. Kakao Corp. https://www.kakaocorp.com/page/service/service/KakaoPage?lang=en
- [W12] "KakaoPage." Wikipedia (via Wikiwand). https://wikiwand.com/en/articles/KakaoPage
- [W13] "Web novels in South Korea." Wikipedia. https://www.wikipedia.org/wiki/Web_novels_in_South_Korea
- [W14] "고구마" (goguma). Wiktionary. https://www.wiktionary.com/wiki/%EA%B3%A0%EA%B5%AC%EB%A7%88
- [W15] "Solo Leveling." Wikipedia. https://www.wikipedia.org/wiki/Solo_Leveling
- [W16] "Solo Leveling." Anibase. https://anibase.net/en/anime/mRqYl/Solo-Leveling
- [W17] "System Fantasy Manhwa Hub." ChapterBrief. https://www.chapterbrief.net/blog/system-fantasy-manhwa-hub
- [W18] "Introduction to Webtoon Paneling." Content Curve (Substack). https://contentcurve.substack.com/p/introduction-to-webtoon-paneling
- [W19] "Webtoon 101 [By an Original WEBTOON creator]." Clip Studio Tips. https://tips.clip-studio.com/en-us/articles/4143
- [W20] "Interview: Ethan LeBlanc on reformatting *Beneath the Trees Where Nobody Sees* & other comics to WEBTOON's vertical scroll." The Comics Beat. https://www.comicsbeat.com/interview-ethan-leblanc-on-reformatting-beneath-the-trees-where-nobody-sees-other-comics-to-webtoons-vertical-scroll
- [W21] "Webtoon Panelling Tips" (Obliviousquill). Clip Studio Tips. https://tips.clip-studio.com/en-us/articles/9341 ; see also "Tips for Creating Vertical Scrolling Webtoons," https://www.clipstudio.net/how-to-draw/archives/157055
- [W22] Brandon Sanderson, "Sanderson's Second Law." https://brandonsanderson.com/sandersons-second-law/
- [W23] "Sanderson's Laws of Magic." Coppermind. https://coppermind.net/wiki/Sanderson%27s_Laws_of_Magic
- [W24] "Limitations." Mad Genius Club, 2023-04-09. https://madgeniusclub.com/2023/04/09/limitations/
- [W25] "LitRPG." Wikipedia. https://www.wikipedia.org/wiki/LitRPG
- [W26] "Spreadsheets vs. Story: Are Stat Blocks Ruining Modern LitRPG?" LitRPG Reads. https://litrpgreads.com/blog/litrpg/spreadsheets-vs-story-are-stat-blocks-ruining-modern-litrpg
- [W27] "Crunchy vs. Creamy: How Much Math is Too Much in Modern LitRPG?" LitRPG Reads. https://litrpgreads.com/blog/litrpg/crunchy-vs-creamy-how-much-math-is-too-much-in-modern-litrpg
- [W28] "How to Write LitRPG: Integrating Game Systems Into Your Story Without Losing Readers." LitRPG Reads. https://litrpgreads.com/blog/litrpg/how-to-write-litrpg-integrating-game-systems-into-your-story-without-losing-readers
- [W29] "How to create this smooth cartoon style with outlines in Three.js?" three.js forum. https://discourse.threejs.org/t/how-to-create-this-smooth-cartoon-style-with-outlines-in-three-js/60862
- [W30] "OutlineEffect." three.js docs. https://threejs.org/docs/pages/OutlineEffect.html
- [W31] "Three.js Cel Shading with MeshToonMaterial." https://salivity.github.io/three.js/article/three-js-cel-shading-with-meshtoonmaterial
- [W32] "How to render full outlines as a post process — tutorial." three.js forum. https://discourse.threejs.org/t/how-to-render-full-outlines-as-a-post-process-tutorial/22674
- [W33] "Three.js 后期处理" (Three.js post-processing). Runoob. https://www.runoob.com/threejs/threejs-post-processing.html
- [W34] "RoomEnvironment." three.js docs. https://threejs.org/docs/pages/RoomEnvironment.html
- [W35] "Metalness gives black color by default with scene.environment set." three.js forum. https://discourse.threejs.org/t/metalness-gives-black-color-by-default-with-scene-environment-set/47017
- [W36] "Game feel." Wikipedia. https://www.wikipedia.org/wiki/Game_feel
- [W37] "Juice that matters: hitstop, shake, particles, and audio." https://molbv.github.io/blog/2025-06-24-juice-polish.html
- [W38] "Game feel checklist for Godot 4 (hit stop, trauma shake, coyote time and more)." Godot Forum. https://forum.godotengine.org/t/game-feel-checklist-for-godot-4-hit-stop-trauma-shake-coyote-time-and-more/145340
- [W39] "6 mistakes that'll drain the juice out of your game." Game Developer. https://gamedeveloper.com/design/6-mistakes-that-ll-drain-the-juice-out-of-your-game

*Integrity note: searches for primary-source analyses of* Omniscient Reader's Viewpoint *and of* Solo Leveling*'s System-window design returned only spam mirror pages; no claims in this document rely on those results. Claims marked as our judgment are practitioner opinion formed from reading the genres, not citations.*
