# AI Slop: What People Flag in 2025–26, and How AIdle Avoids It

Research compiled 2026-12-01 for AIdle. Claude Opus 5.5 agents will write most of AIdle, so this relies on what other people report, not on Claude's taste.

**Evidence tags.** **[W]** = widely cited: in Wikipedia's guide, an Anthropic publication, or three or more independent sources. **[M]** = measured: a counted study or dataset. **[A]** = anecdotal: one thread, blog or issue. Text in quotation marks was read on the fetched page unless marked *(snippet)*, which means it came from a search-engine summary and was not checked against the page. Several 2026 sources are trade blogs or GitHub issues, so their numbers come from one test setup each.

**Relation to the style guide.** [style-guide.md §5](../design/style-guide.md) already bans the in-game prose tells (word list, telegraphs, ten sentence shapes, em-dash cap, audit). This report does not repeat them. It adds evidence, Claude-specific tells, **UI/visual slop**, **code/comment/commit/doc slop**, a lint-vs-judgment checklist and process changes. References to the guide read `SG §x`.

---

## 1. Prose slop

### 1.1 Generic LLM tells (widely cited)

The Wikipedia page "Wikipedia:Signs of AI writing" (WikiProject AI Cleanup, 2025–26) is the most-cited catalog. TechCrunch called it "the best guide to spotting AI writing". Its own caveats: the list "is descriptive, not prescriptive; it consists of observations, not rules"; "Not all text featuring these indicators is AI-generated"; and, most relevant to us, "Please do not merely treat these signs as the problems to be fixed; that could just make detection harder." Scrubbing the words while keeping the thinking produces subtler slop. Density and the underlying move are the signal; a single word is weak evidence. [W]

| Tell | What it looks like | Status in AIdle |
|---|---|---|
| **Negative parallelism** | Wikipedia names three forms: "Not just X, but also Y", "Not X, but Y" / "It's not…, it's…", and **"Y rather than X"**, which it flags as especially common in recent models *(paraphrase; that section's exact wording was not retrieved)*. | SG §5.3.1 covers the first two. **"rather than" is new: C-P2** |
| **Significance framing** | Verbatim watch-list from Wikipedia: "stands/serves as," "is a testament/reminder," "a crucial/pivotal/vital/significant/key role/moment," "underscores/highlights its importance," "reflects broader," "setting the stage for," "marking/shaping the," "evolving landscape," "indelible mark," "deeply rooted." Example: "marking a pivotal moment in the evolution of regional statistics in Spain." | SG §5.1–5.3 |
| **Vague attribution** | "Industry reports," "Observers have cited," "Experts argue," "Some critics argue." *(snippet)* | **New: C-P11.** Matters for AIdle's news ticker, where a wire-service voice tempts it |
| **Elegant variation** | Renaming the same thing every sentence ("the lab… the organization… the outfit") to avoid repetition. | **New: C-P5** |
| **False ranges** | "from X to Y" where X and Y are not on any scale (illustration: "from chip shortages to existential dread"). | **New: C-P6** |
| **Formatting artifacts** | Title Case Headings, bold-lead bullets ("**Speed:** …"), emoji section markers, and headers on a 3-paragraph answer. | **New: C-D1–D3** (docs/README) |
| **Assistant residue** | "Certainly!", "I hope this helps", "Great question", "Let me know if…", "As of my last update". | SG §5.5 covers in-game. **New: C-P8** for docs and commits |

Also catalogued there and already banned by SG §5: rule-of-three triads, ", highlighting…" significance tails, the AI vocabulary list (delve, tapestry, underscore, showcase, foster, vibrant…, which shifts by model generation), promotional register ("nestled", "boasts"), em-dash density, and the "While X, Y" seesaw.

Measured backing [M]: the Antislop paper (Paech et al., arXiv 2510.15061, ICLR 2026) compares LLM n-gram frequencies with a human baseline. It found "some slop patterns appear over 1,000 times more frequently in LLM output than human text" *(snippet)*. It also found that **banning tokens outright breaks generation** ("token banning becomes unusable at just 2,000" patterns *(snippet)*), while backtracking and resampling kept quality across 8,000+ patterns. So the ban list belongs in review and lint; a generation prompt carrying 300 forbidden words is the wrong tool (see §6).

### 1.2 Claude-specific tells ("Claudisms")

These are attributed to Claude by name, mostly Opus 4.6 through 5.5.

| Tell | Evidence | Tag |
|---|---|---|
| **"load-bearing"** as a metaphor for "important" | Claude Code issue #53454, "Claude Code can not stop using the word 'load-bearing'". It appears in chat, docs *and commit messages*, even after memory instructions told Claude to stop. HN thread on stopping it: 413 points *(snippet; issue details via search summary)*. | [W] |
| **"genuinely" / "genuine"** as an intensifier | Pangram measured 83% fewer uses in Opus 5.5 than Opus 5. Graphite data cited by VentureBeat had Opus 5 using "is genuinely" about 26× as often as 5.5. One post links it to the word appearing 46× in Claude's constitution *(snippet)*. | [M] |
| **"honest / honestly / to be honest"** framing | Banned alongside "load-bearing" in developers' repo rules. Reddit example of the frame used to deliver bad news: "I'm gonna be honest with you. I decided to skip that feature you asked for." (u/teomore, 133 votes) | [A] |
| **Opening with what a thing *isn't*** | Claude Code issue #77136 is titled roughly "Claude 4.7/4.8/5.0 and Fable increasingly default to repetitive rhetorical t[…]" (title truncated in our source). A search summary says it relays an r/ClaudeAI thread (~450 upvotes) about sentences that open with what something isn't *(snippet)*. explainx and Arize independently list the "This is not X, it's Y" contrast reframe. | [A]+ |
| **"Claudeish" density** | Anthropic's Jackson Kernion said the model was "adapted to LLM psychology", producing what humans experience as "overly-dense info dumps" (The Decoder, 2026-09-23). Users complain of "confusing or invented terminology" and want "plain, declarative and direct" prose (InfoWorld, 2026-08-20, GitHub issue with ~265 acknowledgements). | [W] |
| **Invented jargon / coined labels** | Same InfoWorld issue: "confusing or invented terminology" that needed cleanup passes. Typical form: a coined label introduced once and then used as if the reader knows it. | [A] |
| **Length creep** | Anthropic's own Opus 5 docs: default responses "run longer than prior Opus models'", and the model "can also expand the scope of a task, adding steps that weren't requested". Opus 5.5 answers *grew* from 453 to 481 words on average (Arena via BleepingComputer, 2026-09-26). | [W] |
| **Em dashes** (now mostly fixed) | Opus 5: 15.2 per 1,000 words. Opus 5.5: 0.8 (−95%). Semicolons fell from 6.10 to 1.64. Mean sentence length is 10.0 words versus 12.1. Short sentences are now Opus 5.5's own signature: watch for **staccato fragments** in place of dashes. (Arena, Arize and Graphite report different Opus 5 baselines, 15.2, 12.9 and 2.92 per 1k words, because their corpora differ. All agree on the ~95–99% drop.) | [M] |
| **Verbosity in summaries** | r/ClaudeCode called Opus 5 summaries an "essay of slop". "It's too talkative." (u/No-Temperature6597, 273 votes) | [A] |

**Measured Opus 5 → 5.5 shifts.** These matter most because 5.5 is what writes AIdle.

| Source (2026) | Went down in 5.5 | Went **up** in 5.5 (new tells to watch) |
|---|---|---|
| Arize, 80 posts / 110k words, human-annotated | Em dashes 12.9 → 0.05 per 1k words; "Claudisms" 4.79 → 2.38 per 1k (salience flags such as "This matters." 1.67 → 0.93; verdict intensifiers 1.10 → 0.38; contrast reframes 0.63 → 0.27; stock metaphors 0.43 → 0.13) | **~2.5× more bold lead-in bullets, +35% three-part lists**, +8% length. Still wrote that a stand mixer "earns its counter space." |
| Pangram, 1.6M words / 3,000 Arena responses | "genuinely" −83%, "matters enormously" −82%, "meaningfully" −46%, "the honest answer" → 0 | **"in short" 9 → 100 (11×), "for example" 5.3×, "summary" 2.6×**; caveat words +23%; uncertainty markers in 82% of responses. In fiction: **"said quietly", "for a long moment", "felt something"** |
| Graphite via VentureBeat, 9,974 topics | Tells at ≥2× human rate: 2,666 → 2,548 (Opus 4 had 3,746). "Mannered prose" score 16.75 → 10.57 (human 6.65; Claude-judged) | **"can help you" 8×, "is especially helpful" 12×** |
| Hyperdev (author's own Claude Code logs, 1.37M words) | | "worth noting/naming/knowing" sentence openers at 10.7× Fable 5's rate; the **"X wearing Y's clothing"** metaphor 26× in Opus 5, 0× in Fable ("unreviewed code wearing a rebase's clothing") |

**Community-named Claudisms** [A], mostly from the 710-point "Show HN: The load-bearing vocabulary of Claude" and explainx.ai (2026-08-11): "load-bearing", "plainly", "quietly", "survived", "the crux", "seam" ("a cop-out term for when someone (usually AI) lacks the imagination…", chmod775), "carries" for "contains", "full stop", "and the trap", "worth stating plainly", "carry the argument", "The X matters more", "earns its keep", and **punchy verdict fragments** ("Not a detail. A design decision."). "'load-bearing' I have never heard used for programming before Opus, and its incredibly annoying and over-used" (rsanheim).

**The key finding for our tooling** (Arize): the author flagged 153 tell-phrases across 38 of 40 Opus 5 posts, and **a phrase list caught only 9 of the 153**. Conclusion: "It's not a phrase problem. It's a moves problem." The moves are: flagging salience ("This matters."), delivering a verdict ("full stop"), contrast reframe, signposting ("Here's the part that…"), the stock metaphor, and gotcha framing ("the trap is"). Style rules in prompts also "decay across a long context" (explainx). Lint catches vocabulary; only a reviewer trained on the moves catches the rest.

**What this means for AIdle.** Opus 5.5's punctuation is clean, so its tells have moved into **moves** (salience flags, verdict fragments, contrast reframes, "in short" wrap-ups), **vocabulary** (load-bearing, genuinely, quietly, plainly, seam, crux, earns its keep), **formatting** (bold lead-ins, triads) and **volume** (one more paragraph and one more caveat). For fiction-adjacent AIdle text (Era 5 logs, model samples), "quietly / for a long moment / felt something" is the current 5.5 signature. Lint catches the vocabulary; the moves need C-P15 review; volume needs SG §2's hard caps.

---

## 2. Game-writing slop

### 2.1 What makes AI game text feel generic

1. **Average ideas.** An itch.io developer guide: "by design, AI tends to generate 'average' or generic ideas" *(snippet)*. Its advice is to let AI refine human-written lore, never originate it. [A]
2. **Memorized jokes.** Asked for jokes 1,008 times, ChatGPT returned the same 25 jokes over 90% of the time ("Why did the scarecrow win an award?…"). The few "new" ones were remixes that "didn't always make sense" (Jentzsch & Kersting 2023 [mem for authors]; quotes *(snippet)*). [M] Pun understanding is "just an illusion": swap the key word and pun detection drops "as low as 20%" (Cardiff/Ca' Foscari) *(snippet)*. [M] Counter-evidence: a 2024 PLOS ONE study had about 70% of raters prefer ChatGPT jokes and rate its headlines as funny as *The Onion*'s. **One-off AI jokes can pass; a corpus of hundreds reveals the 25-joke ceiling.** AIdle ships hundreds of ticker lines, so it sits in the danger zone.
3. **Under-realized lore.** Players of Cyan's *Firmament* complained that the AI-written lore felt thin "especially when it comes to the kind of in-game text and lore that Cyan Worlds made its name on" *(snippet)*. [A]
4. **Leftovers are fatal.** *The Alters* (2025) shipped in-game text containing "Sure, here's a revised version focusing purely on scientific and astronomical data," (Push Square, 2025-06-30). The studio said the object "was originally intended to be a placeholder, but made its way into the final product", and that "about 0.3% of the text in the game utilised AI translation". The reputational hit still landed on the whole game. [W] → lint for assistant residue (C-P8) in every content file.
5. **Storefront fatigue.** Itch.io: "The number of game pages being created per-day has doubled in the past 2 months" (via Aftermath, 2026-11-01), with AI the likely cause. One commenter complained that "all these AI games have the same UI and awful balancing" *(snippet; not found on the Aftermath page)*. [A]
6. **Generic satire targets.** AI satire lands on "greedy VCs" and "scary robots", the category rather than the instance. SG §1.1 already encodes the swap test.

### 2.2 What players praise in human comedic game text

- **Universal Paperclips.** Reviewers: "plain text, monospaced numbers, simple HTML buttons. The minimalism makes the scale feel real because nothing distracts from the numbers ticking upward." Vice: the game "continually gestures at the comical enormity of what lies outside your goal" *(snippets)*. → Restraint, the interface as narrator, implication over exposition.
- **Cookie Clicker news ticker.** It "starts out describing a very normal world with normal problems, then gets more and more horrific and disturbing as your cookie count grows" (TV Tropes) *(snippet)*. → The joke is the **escalation tied to the player's number**, not any single line. That is SG §3.2/§3.4.
- **Kingdom of Loathing.** Writers wrote "to amuse each other, and the fact that it amuses the audience too is a happy accident"; it came out of "incredibly complex, joke-filled, pun-tastic emails, always trying to out-clever each other" (Engadget interviews, 2010) *(snippet)*. → An authorial in-joke culture and specific, odd nouns ("suicidal cupcakes").
- **Disco Elysium.** "each skill has its own voice"; reviewers call the skills a "twisted Greek chorus" and the writing "among the very, very best… in games" *(snippets from PC Gamer / PCGamesN reviews)*. → **Distinct voices per speaker**, each with a worldview, not one narrator wearing hats. This maps to SG §4's character sheet, and is the hardest thing for one model to fake.
- **Portal / The Stanley Parable** [mem, not re-sourced]: one polite, unreliable institutional voice. SG §5.5's weaponized slop uses the same mechanism.

**Common thread:** specificity, escalation tied to state, distinct voices and silence. An LLM optimizing each line in isolation under-produces all four.

---

## 3. UI and visual slop

### 3.1 Wave 1: the "default SaaS" look (2023–25)

Anthropic, *Improving frontend design through Skills* (2025-11-12) [W]: an LLM asked for a landing page "will almost always conform to Inter fonts, purple gradients on white backgrounds, and minimal animations". The cause is "distributional convergence": "Safe design choices… dominate web training data. Without direction, Claude samples from this high-probability center." The result is "what users call the 'AI slop' aesthetic", "immediately recognizable—and dismissible."

Concrete fingerprints, cross-checked across 5+ sources [W]:
- **Color:** purple-to-blue gradients (`#667eea → #764ba2` at 135°, `from-indigo-500 to-purple-600`, `#7c3aed → #3b82f6`); Tailwind `indigo-500` CTAs (traced to Tailwind UI's indigo default; Adam Wathan tweet, Aug 2025); cyan `#00d4ff` neon on near-black `#0a0a0a–#1a1a1a`; gradient text (`background-clip: text`).
- **Type:** Inter, Roboto, Open Sans, Lato, system-ui; later Geist. Title Case For Everything.
- **Layout:** centered hero (big heading, subtitle, two equal CTAs, a blob); "3 equal cards in a row" with an icon on top; cards wrapping everything, cards inside cards; one radius (8–16px, "border-radius: 12px applied everywhere") and one soft shadow on everything; "Same Spacing Everywhere (24px or 32px)".
- **Decoration:** glassmorphism (`backdrop-filter: blur`); glows ("zero-offset dark glows on text, 1px borders paired with 40px shadow blur"); a coloured accent stripe on a card's left or top edge ("That damn left-edge coloured line + curve on a panel!", Kosta Canatselis, 2026-07-23).
- **Icons and emoji:** emoji as functional icons; "emojis in headers as large style iconography" (HN, Wpnx330); "Section headings prefixed with sparkles, fire, rocket"; mixed icon sets.
- **Motion:** fade-up-on-scroll on every section; uniform `scale(1.05)` hover; bouncy `cubic-bezier(0.34, 1.56, 0.64, 1)`; `transition-all`; continuously pulsing elements; "everything fades in with the same timing."
- **Copy:** "Build the future of work", "Scale without limits.", "Your all-in-one platform."; "Get Started / Learn More" CTAs; fake stat banners ("Over 10,000 users · 99.9% uptime · 4.9 stars"); "Empower", "leverage", "unlock"; "weird descriptions of what a particular UI element does, even though it's obvious" (HN, roundabout-host).
- **Missing states:** undesigned "empty state before there's data, the loading state, the error when the network drops" (Canatselis); buttons without hover/focus/active.

**Measured prevalence [M].** Adrian Krebs checked 500 Show HN sites for 15 patterns (via GIGAZINE, 2026-04-23): gradients 28%; default shadcn/ui 23.5%; centered title 23.5%; always-dark with gray text and uppercase section labels 20.3%; icon-topped 3- or 6-card feature grid 20.1%; glass panels 17.1%; one of **Space Grotesk / Instrument Serif / Geist / Syne / Fraunces** 15.8% (combined); accent stripe on card edge 13%; stat banner 12.2%; purple CTA 10.7%; all-caps labels and nav 10.5%; numbered steps 9.4%; capsule badge over title 4.7%; emoji nav icons 3.8%. **21% had five or more.**

### 3.2 Wave 2: the anti-slop slop (2026)

Banning wave 1 made the models converge on a new center. Sources describe "whack-a-mole. Purple gets banned, cream shows up." *(snippet)* [W] Anthropic's own frontend-design skill, vendored at `.claude/skills/frontend-design/SKILL.md`, now lists the current clusters:
1. warm cream (~`#F4F1EA`) plus a high-contrast serif display plus a terracotta accent near `#D97757`. That is Anthropic's own Claude accent, "so on a user's brief it reads as a tell";
2. near-black with a single acid-green or vermilion accent;
3. broadsheet: hairline rules, zero radius, dense newspaper columns;
4. the SaaS-card kit (above);
5. template chrome: "a tracked-out ALL-CAPS eyebrow label above every heading; meta strings joined with middle dots ('A · B · C'); labels built as 'WORD — fragment' with a spaced em dash; tinted near-black (#0B0B0B, #111) standing in for black; a monospace face for small data labels; a '→' appended to link and button text."

The skill also bans accenting one word of a headline, all-caps labels, unneeded typographic labels, and numbered markers (01/02/03) on non-sequences. Anthropic's 2025 article admits the model "still tend[s] to converge on common choices (Space Grotesk, for example)". Meanwhile the same article *recommended* Space Grotesk, which sits in Krebs's 15.8% overused-font group. **Every published "use this instead" list becomes the next tell.** Our defense is to derive choices from AIdle's subject, not from a list (see §6).

### 3.3 Risks specific to an incremental game

*Our inference*: §3.1–3.2 applied to idle-game conventions, not a sourced survey.
- **Emoji as resource icons** (💰🧠🔥). The direction doc's glyphs ($ ⚡ ◆ ✦) are fine as one *designed* set with consistent weight.
- **Neon-on-black "terminal hacker" palette** for anything about AI: wave-2 cluster 2 plus cyan glow.
- **Glowing buy buttons, pulses on every affordable upgrade, confetti on every milestone.** Animate only the thing that changed.
- **Card-per-building grids** with one radius and shadow (Paperclips' plain rows are the counter-model).
- **Monospace for every number and label** ("Tech Vibes" monospace, per pixelslop).
- **Big number + small label + sparkline tiles** (pixelslop "hero metrics").
- **Middle-dot meta strings and eyebrow labels** in panels.

**Audit of current mockups** (the §5.2 regexes run on 2026-12-01; for the design reviewer, not a verdict):
- `b-facility.html`: **Space Grotesk** as `--font-ui` (C-U1, wave-2 font); 20 ` · ` meta strings (C-U7); edge stripes `border-left: 3px solid` / `inset 3px` (C-U5); 4 `infinite` animations (C-U10). A manual grep also found 12 em dashes, monospace as the dominant label face and near-black `#111923`, which together match wave-2 cluster 5 almost exactly.
- `c-hybrid.html` (re-run after its latest edit): edge stripes (C-U5); 9 `infinite` animations (C-U10, review each); 1 middle dot. Fonts (Archivo, Spline Sans Mono) pass.
- `a-curve.html`: 3 zero-offset glows (C-U4); 1 infinite caret blink. Fonts (Archivo, STIX Two Text) pass.
- All three use ⚡/⚖ glyphs, which C-U8 hits. This is why the designed glyph set needs an allowlisted token file.

### 3.4 Claude frontends specifically

Anthropic says unguided Claude produces the wave-1 look and re-converges even when instructed otherwise; its own palette (cream + `#D97757`) is now a tell for Claude-made work [W]. From HN: "every llm 'reasons' themselves into using the same choices so the sites all look the same" (Wpnx330) and "Biggest one for me is em dashes all throughout the content" (wbnns) [A].

---

## 4. Code slop (brief)

| Complaint | Quote / evidence | Tag |
|---|---|---|
| **Defensive clutter** | "Claude writes defensive, over-engineered code trying to avoid the failure modes you discussed." Its rule: "Don't: Let Claude add try/catch, fallbacks, and validation for scenarios that can't happen." (Claude Code Playbook, Harris Computer). Also: "Left to its defaults, Claude wraps nearly everything in try-catch. Null checks for values that can't be null…" (dev.to/builtbyzac) *(snippet; page now 404)*. | [W] (3+ sources) |
| **Swallowed errors** | LLMs are "extremely “defensive” - way too many try-catch blocks (so that even genuine bugs go unnoticed for months together)" (Karthik S, *Pertinent Observations*, 2025-10-04). Typical form: `catch (e) { console.error(e); return defaultValue; }` and silent fallbacks. | [A] |
| **Unrequested scope** | Anthropic's Opus 5 docs: the model "can also expand the scope of a task, adding steps that weren't requested". Earlier Anthropic guidance: "Claude Opus 4.5 and Claude Opus 4.6 have a tendency to overengineer by creating extra files". On Opus 5: "Small fixes triggered unrequested refactoring, excessive validation and layers of abstraction." (IBTimes SG, 2026-08-18) | [W] |
| **Comment noise** | A codersera list of over-engineering patterns names "every line narrated, obvious code over-explained, verbose block comments restating what the code plainly says" *(snippet)*. A related pattern is comments written to the reviewer that describe the change, not the code ("// Fixed: now handles X"). That one is our inference, but it is the code-comment equivalent of the Wikipedia edit-summary tell "Addressing reviewer feedback by…". | [A] |
| **Commit / PR descriptions** | Kenton Varda: "I just declared a moratorium against AI-written change descriptions" (PR and commit messages, issues), because they kept "outlining details of the code that could easily be seen by looking at the code" while "omitting the higher-level framing needed to understand broadly what the code is doing." (quoted by Simon Willison, 2026-07-08). Ryan Chandler (Laravel, 2026-09-10): "When I open a pull request from a teammate, I don't want to read 1,500 words generated by a robot." and "It should be brief, but useful." A 33,596-PR study (arXiv 2602.17084) found description style changes reviewer behavior, and one agent's emoji-heavy style was received *well* *(snippet)*. The complaint is the missing "why", not the formatting. | [W]/[M] |
| **"load-bearing" in commits** | Same issue #53454: the tic leaks into commit messages. | [A] |
| **Docs/README bloat** | *Our inference; no source found:* emoji section headers, a "Features" bullet list of adjectives, a badge wall, "Quick Start" for a one-command project, and a "Contributing" section nobody asked for. Users report needing "cleanup passes… to make documentation 'sane and presentable'" (InfoWorld). | [A] |
| **Abstraction for one caller** | Factories, config objects and generics for a single use. The common counter-rule: "Trust internal code and framework guarantees. Only validate at system boundaries." (Claude Code Playbook) | [A] |

---

## 5. The checklist

`LINT` = mechanically detectable (a future `tools/slop-lint.ts` run in CI). `FLAG` = lint reports it but a reviewer decides. `JUDGE` = needs a human or a fresh reviewer agent. Severity: **B** = blocker, **M** = major, **a** = advisory (a reviewer can override with a one-line reason in the PR). Paths follow [architecture-proposal.md](../tech/architecture-proposal.md): `src/content/**`, `src/ui/**`, `src/engine/**`.

**Scope and exemptions.** Run text rules on `src/content/**`, UI strings in `src/ui/**`, `README.md`, `docs/**` and commit messages. **Exclude** `docs/research/ai-slop.md` and `docs/design/style-guide.md`, since both quote slop on purpose. Content that is slop by design, namely SG §5.5 weaponized slop, the feed persona voices and parody quotes, must carry an inline marker such as `// slop-ok: SG5.5` on the entry. The linter skips marked entries and counts them, and a reviewer checks that the count stays small.

**Pilot test (2026-12-01).** We parsed the fenced pattern blocks below, compiled them (31 patterns, flags `ium`) and ran them on the style guide's samples and the three mockups.
- **False positives:** 6 of 148 approved lines (SG §6 plus SG §7 "Fixed") were hit. Five are legitimate persona or weaponized lines: a sycophant's "Honestly…", a parody "As an AI…", a leaker's staccato post, and two `[placeholder]` names. One is a UI tooltip that tripped the triad counter. Hence the `slop-ok` marker, and FLAG rather than blocker for C-P1b, C-P4 and C-P7.
- **Catch rate:** of the 10 SG §7 "Slop" lines, these new patterns alone hit 3 (#1, #2, #10). The SG §5.1 word list, which is not repeated here, hits 5 (#2, #3, #5, #7, #8). The union is 7 of 10.
- **Misses:**
  - #4 ("Oopsie!…") needs SG §5.4's zero-exclamation rule as a regex.
  - #9 ("While AI offers…") is now caught by C-P16 below (verified, no new false positives), so 8 of 10.
  - #6, the generic tech-bro card, contains no surface tell at all and needs JUDGE (C-P13).

Lint catches surface patterns. Specificity and voice still need a reviewer.

### 5.1 Prose

Severity applies to `src/content/**` and UI strings. In docs, commits and PRs, every prose rule except C-P8 is FLAG at most: the SG word list targets game copy, and words like "robust" or "landscape" are sometimes the right word in technical docs.

| ID | Rule | Type | Sev |
|---|---|---|---|
| C-P0 | Everything in SG §5.1–5.4 (words, telegraphs, shapes, punctuation) | LINT | B |
| C-P1a | Strong Claudisms | LINT | B |
| C-P1b | Weak Claudisms: ordinary words that are tells only in density | FLAG (count; >1 per 20 strings) | M |
| C-P2 | Negation-first framing; "rather than" contrast | LINT (first 3 patterns), FLAG ("rather than") | M |
| C-P3 | Signpost and gotcha reveals | FLAG | M |
| C-P4 | Staccato fragment stacks (3+ sentences of ≤4 words), the Opus 5.5 replacement for the em dash | FLAG | M |
| C-P5 | Elegant variation: one entity, one name | JUDGE | a |
| C-P6 | False ranges ("from X to Y" with no scale) | FLAG | a |
| C-P7 | Triads ≤ 1 in 10 strings per file (Opus 5.5 does +35%) | FLAG (count) | M |
| C-P8 | Assistant residue and placeholders | LINT, zero hits unless `slop-ok` | B |
| C-P9 | No coined jargon the player can't decode | JUDGE | M |
| C-P10 | Length caps per surface (SG §2 table) | LINT | B |
| C-P11 | Hedge stacks; vague attribution ("Experts argue") without a named fake source | FLAG | a |
| C-P12 | Corpus repetition: any 3-word opening or 2-word ending in >2% of a surface's lines, or one syntactic template in >25% | LINT (stat) | M |
| C-P13 | Swap test / specificity (SG §5.6.6) | JUDGE | M |
| C-P14 | Distinct voices: with handles stripped from 10 feed posts, a reviewer matches ≥8 to the right character | JUDGE | M |
| C-P16 | Diplomatic seesaw opener ("While X, Y"); SG §5.3.7 as a regex | FLAG | M |
| C-P15 | Claude "moves": the reviewer tags salience flags ("This matters."), verdict fragments ("Full stop." / "Not a detail. A decision."), contrast reframes, signposts ("Here's the part that…"), stock metaphors, gotcha framing ("the trap is") and wrap-ups ("In short,"). Any tag fails the string. Arize: phrase lists catch only ~6% of these. | JUDGE | M |

```text
# slop-lint prose patterns (JS regex, flags: iu)
C-P1a  \b(load[- ]bearing|genuinely|the honest answer|full stop|earns? (its|their) (place|keep)|worth (noting|naming|knowing|stating)|matters enormously|is especially helpful|carr(y|ies) the (argument|weight))\b
C-P1a  \bwearing (a|an|the) [\w' ]{1,30}clothing\b
C-P1b  \b(honest(ly)?|genuine|quietly|plainly|the crux|seams?|in short|meaningfully|can help you|for a long moment|felt something|the trap)\b
C-P2   (^|[.!?]\s+)(It'?s|This is|That'?s|They'?re) not\b
C-P2   \b(isn'?t|wasn'?t|aren'?t) (just|merely|only)\b|\bnot (just|only|merely)\b
C-P2   \bno [\w ]{1,20}\. no [\w ]{1,20}\. just\b
C-P2f  \brather than\b
C-P3   \b(here'?s the (thing|catch|kicker|twist|part)|the (catch|kicker|twist|upshot) is)\b
C-P4   (?:(?:^|(?<=[.!?]\s))(?:[^\s.!?]+\s){0,3}[^\s.!?]+[.!?](?:\s|$)){3,}
C-P6   \bfrom [\w' -]{2,30} to [\w' -]{2,30}\b
C-P7   \b\w+, \w+,? (and|or) \w+\b
C-P8   (^|[.!?]\s+)certainly[,!]|\b(great question|i hope this helps|let me know if|happy to help|as an ai\b|as of my (last|knowledge)|here'?s (a|an|the) (revised|updated|improved) (version|draft)|feel free to)\b
C-P8   \[(TODO|TBD|PLACEHOLDER|INSERT)[^\]]*\]|lorem ipsum|\{\{\w+\}\}
C-P16  (^|["“]\s*)While [^,]{3,80},
C-P11  \b(arguably|it'?s (worth|important to) (noting|note|mention)|(experts|observers|critics|analysts) (say|argue|warn|note))\b
```

### 5.2 UI / visual

| ID | Rule | Type | Sev |
|---|---|---|---|
| C-U1 | No default or wave-2 "safe distinctive" fonts (Inter, Roboto, Open Sans, Lato, Arial, Geist, Space Grotesk, Instrument Serif, Syne, Fraunces) | LINT | B |
| C-U2 | No purple/indigo gradients; no gradient text | LINT | B |
| C-U3 | No Claude palette: cream ~`#F4F1EA` or terracotta ~`#D97757` (also check ΔE<5 with a color script) | LINT | B |
| C-U4 | No glass or glow decoration | LINT | M |
| C-U5 | No coloured edge stripe on cards | LINT | M |
| C-U6 | Radius hierarchy from tokens: flag if ≥80% of radii share one value, or if >5 ad-hoc px values appear | FLAG (stat) | M |
| C-U7 | No template chrome in `src/ui/**`: middle-dot meta strings, a trailing `→` on buttons, tracked uppercase eyebrow labels (>3 selectors), "WORD — fragment" labels. Feed engagement strings (SG §2.2) are exempt. | FLAG | M |
| C-U8 | No emoji in UI chrome. The designed glyph set ($ ⚡ ◆ ✦) lives in one token file, which is allowlisted; feed personas are exempt via `slop-ok`. | LINT | B |
| C-U9 | No 01/02/03 markers on things that aren't sequences | FLAG | a |
| C-U10 | Motion means something. Flag `transition: all`, bounce easing, repeated hover zoom, and `infinite` keyframes outside the approved list; the reviewer checks that each animation answers a player action or a state change. | FLAG + JUDGE | M |
| C-U11 | `prefers-reduced-motion` handled wherever there is motion | LINT | B |
| C-U12 | Empty, loading and error states are designed: open each panel at zero, at first unlock, and after a failed save load | JUDGE | M |
| C-U13 | Every button style has `:hover`, `:focus-visible` and `:disabled` | LINT (partial) | M |
| C-U14 | Microcopy is plain and stable: no SaaS CTAs; one name per action across button, toast and log | FLAG + JUDGE | M |
| C-U15 | No fake stat banners or fake testimonials in UI chrome | LINT | M |
| C-U16 | Every palette and type token has an AIdle-specific reason ("looks modern" fails) | JUDGE | M |
| C-U17 | Line-up test: show 390px and 1440px screenshots, name blurred, beside 3 vibe-coded idle games to someone outside the project. If they can't pick ours out, fail. | JUDGE | M |

```text
# slop-lint CSS/markup patterns (*.css, *.module.css, *.html, *.tsx; JS regex, flags: iu)
C-U1   (font-family|--[\w-]*font[\w-]*):[^;]*\b(Inter|Roboto|Open Sans|Lato|Arial|Geist|Space Grotesk|Instrument Serif|Syne|Fraunces)\b
C-U1   family=(Inter|Roboto|Open\+Sans|Lato|Geist|Space\+Grotesk|Instrument\+Serif|Syne|Fraunces)\b
C-U2   linear-gradient\([^)]*(#667eea|#764ba2|#7c3aed|#6366f1|#8b5cf6|#3b82f6)|\b(from|via|to)-(indigo|purple|violet)-\d{3}\b|background-clip:\s*text
C-U3   #(F4F1EA|D97757|F5F0E8|FAF9F5|CC785C)\b
C-U4   backdrop-filter:\s*blur|box-shadow:\s*0 0 \d{2,}px|text-shadow:\s*0 0 \d+px
C-U5   border-(left|top):\s*[3-9]px solid|box-shadow:\s*inset [3-9]px 0 0
C-U7   \s·\s|→\s*<|text-transform:\s*uppercase
C-U8   \p{Extended_Pictographic}        # skip allowlisted glyph token file
C-U10  transition:\s*all|cubic-bezier\([^)]*,\s*1\.[3-9]|animation:[^;]*infinite|:hover[^{]*\{[^}]*scale\(1\.0[2-9]\)
C-U15  \b\d{1,3}(,\d{3})+\+? (users|customers|players)\b|\b99\.9%|\b(Jane|John) Doe\b|\bTechCorp\b
```

### 5.3 Code, comments, commits, docs

| ID | Rule | Type | Sev |
|---|---|---|---|
| C-C1 | No empty catch, and no catch that only logs and continues | LINT (oxlint `no-empty` + regex) | B |
| C-C2 | No `try` in `src/engine/**`; catch only at I/O boundaries (save/load, fetch) | LINT | M |
| C-C3 | No null checks the type system already rules out | `strict: true`; type-aware `no-unnecessary-condition` if enabled; otherwise JUDGE | M |
| C-C4 | No narrating comments; flag files where comment lines exceed 25% of code lines | FLAG | M |
| C-C5 | No change-log comments in code ("// Fixed…", "// Updated to…", "// as requested") | LINT | B |
| C-C6 | No interface, factory or config with one caller | JUDGE | M |
| C-C7 | The diff stays inside the task's stated paths | FLAG | M |
| C-C8 | Commit subject ≤72 chars, imperative, no filler words, no emoji | LINT | M |
| C-C9 | The commit/PR body says *why* (reason, trade-off), not a file-by-file tour | JUDGE | M |
| C-C10 | PR description ≤200 words unless a reviewer asks for more | LINT | a |
| C-D1 | Docs headings in sentence case, without emoji | LINT | a |
| C-D2 | No more than 6 bold lead-in bullets per file (Opus 5.5 writes ~2.5× more) | FLAG (count) | a |
| C-D3 | Docs under 300 words have at most 2 headings | LINT | a |

```text
# slop-lint code/commit patterns
C-C1   catch\s*(\([^)]*\))?\s*\{\s*((console\.\w+|logger\.\w+)\([^)]*\);?\s*)?(return[^;]*;)?\s*\}
C-C2   \btry\s*\{                      # path filter: src/engine/**
C-C4   //\s*(Increment|Set|Get|Return|Loop over|Check if|Initiali[sz]e|Create|Call|Update)s?\b
C-C5   //\s*(Fixed|Updated|Changed|Added|Removed|Previously|New:)\b|//\s*(as requested|per (your|the) (request|feedback))
C-C8   ^.{73,}$|\b(comprehensive|robust|enhance[sd]?|streamline[sd]?|various|several improvements|leverage[sd]?|load-bearing|genuinely|seamless(ly)?)\b|\p{Extended_Pictographic}   # subject line only
C-D1   ^#+ .*\p{Extended_Pictographic}|^#+ (?:[A-Z][a-z]+ ){3,}
C-D2   ^\s*[-*] \*\*[^*]+\*\*
```

---

## 6. Process recommendations

Ranked by strength of evidence.

1. **Separate generator and reviewer, and make the reviewer fresh.** The generating model is blind to its own defaults: Anthropic says Claude re-converges on Space Grotesk even after being told to avoid common choices. Arize found phrase lists caught 9 of 153 human-flagged tells, and an LLM span judge reached ~87% precision only after two revisions, so a reviewer looking for *moves* (C-P15) is needed in addition to lint. Wikipedia warns that fixing only the surface signs "could just make detection harder." The humanizer skill (blader/humanizer) packages such a pass from Wikipedia's list; its 16/16 blind-preference claim is unverified. **Do:** every content or UI PR gets a reviewer agent that did not write it and has only this checklist, the style guide and the diff. A different model family (Neon) is preferable for prose. Evidence: [W] for the need; [A] for the size of the gain.
2. **Lint at the gate, not the prompt.** The Antislop paper shows that banning large token sets degrades output ("unusable at just 2,000"), and Anthropic's prompting docs advise telling Claude what to do instead of what not to do *(heading paraphrased)*, with the example "Your response should be composed of smoothly flowing prose paragraphs"). **Do:** prompts carry a short positive brief plus 5–10 examples; the 100+ item ban list lives in `tools/slop-lint.ts` and CI. A string that fails lint gets regenerated with the specific hit named. Evidence: [M] + vendor docs.
3. **Show, don't list: reference examples beat adjectives.** Anthropic's prompting docs say the prompt's own style influences the output's style. Multishot examples are their top steering technique. The frontend article found one concrete constraint (fonts) "seems to encourage the model to improve other aspects of the design as well." **Do:** seed each content surface with 10–20 approved human or Neon lines (SG §6 already has 63). Seed UI work with screenshots of non-AI references chosen for AIdle (lab notebooks, datacenter control panels, Paperclips' plain rows). Do not seed it with "modern dashboard". Evidence: vendor docs [W].
4. **Derive design tokens from the subject, then do the "same prompt" test.** The vendored frontend skill's two-pass method: write a token plan, then "work through a similar prompt to see if you arrive somewhere similar" and revise anything generic. Any palette or font Claude proposes for AIdle that it would also propose for "a crypto dashboard" fails. Evidence: [W] (Anthropic skill).
5. **Generate wide, cut hard.** Given the 25-joke ceiling, request 5× the lines needed, keep the best 20%, and cluster survivors by template (C-P12). Evidence: [M] for repetition; the ratio is our suggestion.
6. **Read-aloud and swap tests.** Reading aloud catches rhythm tells (triads, staccato stacks, seesaws) that word lists miss. The swap test (SG §1.1) catches genericness. Wikipedia's guide itself stresses that context and density matter more than single words. Evidence: practitioner consensus [A]; no controlled study found.
7. **Hard character caps.** Length creep is the best-documented Opus 5.x regression (Anthropic docs; Arena +6% words), and asking for "concise" can make text "shorter but more cryptic" (InfoWorld). Numeric caps per surface (SG §2) beat adjectives. Evidence: [W].
8. **Humans write the "why".** For commits and PRs, Varda's moratorium and Chandler's Laravel post both find that the missing piece is human reasoning. **Do:** an agent may draft the "what"; the orchestrator writes or approves a one-line "why" before merge. Evidence: [A], but from credible practitioners.
9. **Screenshot every UI PR at two widths, and re-audit the lists quarterly.** "A picture is worth 1000 tokens" (frontend skill). Every published anti-slop list spawns new defaults (wave 2; Space Grotesk), so re-run a Show HN-style prevalence check against current vibe-coded games and extend C-U1/C-U3. Evidence: [W].

---

## Sources

Primary (fetched and read):
- Wikipedia:Signs of AI writing (en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing)
- Anthropic, "Improving frontend design through Skills" (claude.com/resources/articles/improving-frontend-design-through-skills), plus the vendored `.claude/skills/frontend-design/SKILL.md`
- Arize (arize.com/blog/anthropic-says-it-fixed-claudes-writing)
- Pangram (pangram.com/blog/can-pangram-detect-opus-5-5)
- VentureBeat on Graphite's AI-tells data
- Hyperdev (hyperdev.matsuoka.com/p/the-word-problem-why-developers-cant)
- explainx.ai Claudisms
- Show HN "The load-bearing vocabulary of Claude" (news.ycombinator.com/item?id=49461817)
- The Decoder (2026-09-23)
- BleepingComputer (2026-09-26)
- InfoWorld 4211958 (2026-08-20)
- Botmonster (2026-08-05)
- Ask HN item 49290499
- GIGAZINE on Adrian Krebs (2026-04-23)
- pixelslop 0.3.8 ai-slop-patterns.md
- Laith0003/ux-skill wiki
- dev.to/alanwest (Tailwind indigo)
- world.hey.com/kostac "Spot the Slop" (2026-07-23)
- simonwillison.net/2026/Jul/8/kenton-varda
- laravel.com/blog/why-i-think-we-should-write-our-own-pr-descriptions
- ao92265.github.io/claude-code-playbook/docs/anti-patterns
- noenthuda.substack.com/p/why-llms-write-horrible-code
- ibtimes.sg/A000O2I
- Push Square on *The Alters* (2025-06-30)
- aftermath.site/itch-ai-games-pc-slop

Search snippets only (marked *(snippet)* in the text):
- Antislop, arXiv 2510.15061
- arXiv 2602.17084
- Claude Code issues #53454 and #77136. claudeissues.com failed to resolve, and the GitHub originals were not fetched.
- capitalandcompute.net
- codersera
- dev.to/builtbyzac (now 404)
- joke studies (Jentzsch & Kersting 2023; Cardiff/Ca' Foscari; PLOS ONE 2024)
- TV Tropes (Cookie Clicker, KoL)
- Engadget KoL interviews (2010)
- Vice on Paperclips
- Disco Elysium reviews
- Techdirt on *Firmament*
- the itch.io dev guide
- Anthropic prompting best-practices pages
- blader/humanizer
