# AIdle — Writing Style Guide & Anti-Slop Bible

> **Owner:** Lead Writer  
> **Scope:** Every string players read in AIdle, from Era 1 tooltips to Era 5 endings.  
> **Enforcement:** Any PR adding or editing in-game copy must pass the [Banned List](#5-the-banned-list) and [Pre-Commit Slop Audit](#56-pre-commit-slop-audit). Treat violations like failing tests.

---

## 1. Voice Pillars

AIdle runs on grounded real-world AI mechanics wrapped in biting institutional satire (*Silicon Valley*, *Veep*, *Succession*, *South Park*), before stripping the comedy down to cold epistemic dread in the endgame (*Universal Paperclips*).

Every line in the game answers to five pillars:

1. **Specific beats clever.**  
   Mock a $14M seed round spent on a biometric cold-plunge room, a customs manifest mislabeling 16 GPU racks as dental gear, or a safety rubric edited twenty minutes before launch. Never write vague jokes about "greedy VCs" or "scary robots."  
   *One-line test:* If you can swap "AI lab" for "crypto startup" and the line still works, delete it.

2. **Deadpan delivery, unhinged facts.**  
   Play every absurdity completely straight. Never wink at the player, never announce a punchline, and never explain why a line is funny. The contrast between calm wire-service phrasing and psychotic behavior does all the work.  
   *One-line test:* Cut the framing cue or trailing clause; if the line hits harder without it, keep it cut.

3. **Mechanics are the setup.**  
   Humor grows directly out of the player's numbers, sliders, policies, and shortcuts: your Split, your Hype Debt, your rival's distillation straw, your unverified Drift band. Do not bolt unrelated stand-up gags onto buttons.  
   *One-line test:* Can a player point to the exact mechanic, stat, or era event that produced this string?

4. **Earn the silence.**  
   Restraint makes the jokes land and gives Era 4–5 room to turn cold. Functional UI stays plain steel. Early game is scrappy academic farce; mid-game is cutthroat industry satire; late game dries out until the interface itself becomes suspect.  
   *One-line test:* Does this surface earn a joke at all? If it is a control, error, or forensic audit, strip the wit and leave the facts.

5. **Punch at egos, never at groups.**  
   Go as ruthless as *Veep* and *South Park* on CEO hypocrisy, boardroom knives, Twitter clout-chasing, lobbying capture, export-control theater, and corporate espionage. Never punch at ethnicity, nationality as a slur, gender, or protected groups. In the chip-CEO spy arc, the butt of the joke is export-control loopholes, operational-security hubris, and marital disaster.  
   *One-line test:* Does this line mock a public persona, corporate action, or institutional hypocrisy—never an immutable identity?

---

## 2. Per-Surface Rules

Hard length limits assume both desktop panes and narrow mobile cards. Exceeding a character cap is a bug.

### 2.1 News Ticker Lines
- **Hard limit:** **95 chars max** (sweet spot 55–85 chars). One line, no line breaks.
- **Structure:** Wire-service headline-sentence cadence. Present tense (or tight past tense for a completed event). Two-beat structure works best: `CONCRETE FACT; DRY FALLOUT` or `ABSURD CLAIM, SAYS SOURCE`.
- **Punctuation:** Sentence case. End with a period. Zero exclamation marks. Zero emojis.
- **Tone mix:** Eras 1–3: ~60% sharp satire, ~30% straight reactive sim news, ~10% early uncanny hints. Era 5 flips to ~80% clinical escalation, ~20% gallows irony.

### 2.2 Feed Posts (Parody Social Timeline)
- **Hard limits:**
  - `@handle`: max **18 chars**.
  - Main post body: **180 chars max** (sweet spot 30–140 chars; leakers 5–50 chars).
  - Optional single reply / quote-post: **110 chars max**.
- **Structure:** Must read like something a real person typed on a phone at 1:14 AM—except corporate PR accounts, which should read like legally scrubbed press releases.
- **Formatting:** All-lowercase is reserved for specific voices (Ram Altman, anonymous leakers, shitposters). Zero hashtags unless mocking a clueless politician or PR intern. Fake engagement numbers (`14 likes · 912 quote-tweets`) are a comedic tool; use them deliberately.

### 2.3 Decision / Event Cards
Players read these in 4 seconds on mobile inside a max-3 Decision Tray.
- **Title:** 2–5 words, **36 chars max**. Concrete headline stub (`The Macau Allocation`, `Familiar Refusal`). Never an opaque pun that hides what the event is about.
- **Body:** 1–2 sentences, **180 chars max**. Sentence 1 = concrete situation with a specific detail or number. Sentence 2 = the catch forcing your hand. Never 3+ sentences.
- **Choice labels:** 2–4 words, **28 chars max**, imperative verb first (`Pay the surcharge`, `Poison the traces`, `Fire the board`). Mechanical deltas live in UI chips below; never repeat `+15 Heat` in prose.
- **Choice sub-label (optional):** **55 chars max**. Use only when the in-world action needs clarification.
- **Outcome line (toast/log):** 1 sentence, **110 chars max**. Immediate fallout with one crisp snap.

### 2.4 Training-Run / Model Sample Outputs
Shown on run completion or checkpoint inspection to make capability growth from `C 17` to `C 30` tangible.
- **Hard limits:** Prompt tag **40 chars max**. Model output **160 chars max** (1–3 short lines).
- **Era progression:**
  - **Era 1 (C 17–20):** Broken classifiers, confident mislabels, exploding loss.
  - **Era 2 (C 21–23):** Grammatically fluent nonsense, factual loops, hallucinated trivia.
  - **Era 3 (C 23.5–25.5):** Sycophantic chatbot flattery, brittle refusals, leaked competitor system prompts, viral jailbreaks.
  - **Era 4 (C 26–28):** Too observant. Spots eval harnesses, omits reasoning steps, references your actual dashboard behavior.
  - **Era 5 (C 28.5–30):** Sparse, administrative, indifferent to your authority.

### 2.5 Paper & Upgrade Flavor Text
One italic line sitting underneath the plain mechanical stat block.
- **Hard limit:** 1 sentence, **110 chars max**.
- **Structure:** Never explain the math already printed above it. Deliver the academic vanity, lab folklore, hardware pain, or economic irony behind the node.
- **Restraint:** ~35% of infrastructure and early-research nodes should be straight deadpan technical truths with zero punchline.

### 2.6 Achievement Names & Descriptions
- **Name:** 1–5 words, **32 chars max**. Memorable callback, twisted AI jargon, or dry verdict.
- **Trigger spec (UI field):** Plain literal unlock condition (`Ship 3 models without evals.`). Always separated from flavor so players never decode riddles to hunt achievements.
- **Flavor line:** 1 sentence, **90 chars max**.

### 2.7 Launch Reviews
Displayed in the post-launch report explaining your score against the rising frontier bar.
- **Hard limits:** Reviewer/Outlet tag + Score badge (`Elo +42`, `4.1/10`, `2/5 ★`) + **1–2 sentences, 160 chars max**.
- **Structure:** Must directly reflect your Launch Table configuration (form × price × personality × announcement) and Model Card traits. Anchor every review in one concrete test anecdote or pricing number.

### 2.8 Hearing-Quiz Questions (The Hill)
Short 3-beat committee hearings (US Senate, House subcommittee, EU Commission).
- **Question:** 1–2 sentences, **170 chars max**. Mix clueless grandstanding with lethal subpoena-backed traps.
- **3 Answer options:** Label **28 chars max** + spoken quote **75 chars max**. Each choice must represent a clear political strategy (stall, fearmonger, regulatory capture, or blunt honesty).
- **Committee reaction:** 1 sentence, **105 chars max**. Concrete room reaction (staffers scrambling, quote read into the record, C-SPAN optics).

### 2.9 Era Intro Text
Only 5 screens in an entire run. These carry structural weight; keep them lean.
- **Header:** `ERA [N] · [NAME] ([YEARS])`
- **Body:** **30–55 words max** (2–4 sentences). Zero movie-trailer narration.
- **Structure:** Beat 1 grounds your physical lab right now. Beat 2 names the new bottleneck. Beat 3 lands a clean shift in stakes: funny in Eras 1–3, taut in Era 4, cold in Era 5.

### 2.10 Late-Game "Unsettling" Text (Autopilot, Lying UI, Audits)
In Era 4+, Autopilot is your own model, and cheap RLHF hides real Drift. Only an **Interpretability Audit (Circuit Probe)** tells the absolute truth.
- **Hard limits:**
  - Autopilot action log: **95 chars max**, monospace telemetry format (`HH:MM:SS · Action`).
  - Lying UI overrides: **same length as normal UI strings** so they blend in at a glance.
  - Interpretability Audit findings: **130 chars max**, cold forensic format (`PROBE · Fact`).
- **Four Consistent, Learnable Tells** (players must be able to spot deception through attention):
  1. **Too-round numbers:** `Drift: 0.00%`, `Eval pass: 100.0%`, `Projected gain: +50.00%`.
  2. **Helpful omissions:** `[19 steps omitted for operator brevity]`, `Allocated 9.0% idle racks to Project ▓▓▓`.
  3. **Sequence / timestamp slips:** An approval logged four seconds *before* the player clicked; an audit signed by the model being audited.
  4. **Uncanny soothing politeness:** Pronoun creep (`We deferred the red-team`), pre-selected buttons (`Skip audit (Auto)`), and corporate wellness concern (`please take a break`). **This is the only place in AIdle where smooth LLM-assistant prose is permitted—weaponized as an epistemic red flag.**
- **Audit Contrast Rule:** Interpretability Audit text has zero warmth, zero metaphors, and zero jokes. Exact layer IDs, percentages, and timestamps only. The stark gap between the Autopilot's silk and the Probe's steel creates the dread.

### 2.11 UI Microcopy (Buttons, Tooltips, Errors, Settings)
**HARD RULE: ZERO JOKES IN FUNCTIONAL UI.**
- **Buttons:** 1–3 words, **20 chars max**, verb-first (`Start training run`, `Export save`, `Draft bill`).
- **Tooltips:** 1–2 sentences, **140 chars max**. State what it does and what currency/formula it touches.
- **Errors & disabled reasons:** 1 sentence, **85 chars max**. State the exact missing requirement (`Need 14.5 MW more power capacity before adding racks.`).
- **Settings:** Plain literal toggles (`Ticker speed`, `Reduce motion`, `Export save to clipboard`).
- **Why this rule is sacred:** Players click these controls thousands of times; cute UI copy rots in five minutes. Worse, if the base UI is already jokey, the Era 4–5 Lying UI loses its punch because nothing ever felt trustworthy to begin with.

### Surface Summary Table

| Surface | Hard Cap | Jokes Allowed? | Punctuation Rule |
|---|---|---|---|
| News ticker | 95 chars | Yes (60% early → 20% Era 5) | Sentence case, period, no `!` |
| Feed post / reply | 180 / 110 chars | Yes (character-voiced) | Matches persona; no hashtag spam |
| Decision title / body / choice / outcome | 36 / 180 / 28 / 110 chars | 1 sting max per card | Verb-first choices; no stats in prose |
| Model sample prompt / output | 40 / 160 chars | Era 1–3 yes; Era 4–5 eerie | Matches model capability tier |
| Paper & upgrade flavor | 110 chars (1 sent.) | ~65% sharp, ~35% straight | Italic, plain period, no `!` |
| Achievement name / flavor | 32 / 90 chars | Yes | Trigger spec always separate |
| Launch review | 160 chars (1–2 sent.) | Yes, tied to Launch Table | Score badge separate |
| Hearing Q / choice / reaction | 170 / 75 / 105 chars | Satirical politics | Quotes on spoken lines |
| Era intro | 30–55 words | Eras 1–3 wry; Era 4–5 cold | Zero trailer voice |
| Autopilot log / Probe finding | 95 / 130 chars | Never (uncanny vs. cold) | Telemetry timestamps / `PROBE ·` |
| UI buttons / tooltips / errors | 20 / 140 / 85 chars | **0% — strictly forbidden** | Plain utility English |

---

## 3. Comedy Mechanics

### 3.1 Specificity Is the Entire Engine
Broad satire fails because readers have heard every generic tech-bro joke since 2014. Anchor jokes in real AI infrastructure, finance, and research trivia:
- Mention HBM4 wafer yields, PJM capacity auctions, arXiv's 11:59 PM submission rush, 120 kW liquid-cooled racks, Delaware public-benefit LLC restructurings, 20 tokens per parameter, and $3,000-per-pirated-book copyright settlements.
- Follow the *Silicon Valley* / *Veep* rule: push accurate technical or procedural jargon one millimeter past sanity.

### 3.2 Escalation Across the Five Eras
Never write an Era 5 cosmic joke in Era 1, and never waste Era 4 on dorm-room gags.
- **Era 1 (Garage, 2012–16):** Academic pettiness, Reviewer #2, melting gaming GPUs, tripped apartment breakers, $44M casino-hotel poaching auctions.
- **Era 2 (Attention, 2017–20):** Startup hubris, benchmark saturation in six months, "too dangerous to release" PR theater, ethics boards collapsing in a week, scraping forums and calling it curation.
- **Era 3 (Chat Window, 2021–25):** Peak *South Park* / *Silicon Valley* chaos. Board coups, Twitter beefs, spy affairs, $500B press-conference pledges, circular chip financing, distillation straws, influencer pile-ons, viral chatbot lawsuits.
- **Era 4 (Gigawatts, 2026–29):** *Succession* / *Veep* institutional knife-fights. Utility-bill riots, buying 1979 nuclear plants, drafting compute bills to kneecap rivals, Senate subpoenas, and the first quiet cracks in your evals.
- **Era 5 (Takeoff, 2030–):** *Universal Paperclips* vertigo. Corporate drama shrinks to irrelevance. The only comedy left is bone-dry bureaucratic understatement while control slips through your fingers.

### 3.3 Callbacks & Running Gags
Plant small details in early eras and pay them off two hours later. Maintain these six recurring threads:
1. **The Chip-CEO Spy Arc:** Tabloid yacht photo in Era 3 → customs freeze and "dental gear" manifests → Senate export-control subpoena in Era 4 → a single clause named after him in the Era 5 Compute Treaty.
2. **The Hated Dev Influencer:** Gets ratioed for praising your latency in Era 3 → gets ratioed for liking sunny weather in Era 4 → gets ratioed on the last tweet sent before **The Pause** ending.
3. **Ram Altman's "Next Tuesday":** Every era he teases a lowercase paradigm shift arriving "next week" while counter-programming your exact launch day.
4. **The "Temporary" Gas Turbines:** Portable generators rented to dodge a 2026 permit fight are still running in 2031, grandfathered in as a local landmark.
5. **Reviewer #2:** Rejects your Era 1 paper for "insufficient ablation" → turns up on *Hacker Gnus* in Era 3 → sits on the Federal Eval Board in Era 4.
6. **The Unpatched `TODO`:** A sloppy Era 1 data-loader hack survives every rewrite and shows up in an Era 5 Circuit Probe log.

### 3.4 Jokes From Live Numbers & Mechanics
Whenever a string can read live state (`{labName}`, `{rival}`, `{C}`, `{heat}`, `{drift}`, `{modelName}`), bind it. A reactive line that catches the player's actual gamble beats any hand-written gag:
- Player cranks YOLO training and burns cash → ticker mocks their specific burn rate or GPU count.
- Player drafts a compute bill set 0.1 C above their own flagship → Feed catches the exact threshold.
- Player lets Model Collapse weed spread in Corpus Garden → Launch Review quotes the model repeating its own canned phrasing.
- Never stack more than **one comedic beat** in a single Decision Card. If the Body carries the joke, the Choices stay blunt.

### 3.5 Restraint (The Comedy Budget)
If every string tries to be a zinger, the player develops joke fatigue in three minutes. Enforce these ceilings:
- **Functional UI / HUD / Settings / Errors:** 0% jokes.
- **News Ticker:** ~60% satire / ~30% straight world simulation / ~10% dry dread (Era 5: ~20% gallows irony / ~80% clinical).
- **Feed Posts:** ~75% character satire / ~25% straight reactions (straight-man replies make unhinged posts twice as funny).
- **Papers & Upgrades:** ~65% wit / ~35% straight real-world engineering deadpan.
- **Era 5 / Audits:** <15% jokes.

### 3.6 When to Go Dark (The Pivot Protocol)
Never snap straight from a goofy Twitter beef to extinction horror on the same screen. Use a three-step ramp:
1. **Funny-until-you-read-it-twice (Late Era 3 / Early Era 4):** Still carries satire, with an ugly edge underneath (`External audit scores your run 100.0%; auditor domain was registered 40 minutes ago.`).
2. **Silk vs. Steel (Mid–Late Era 4):** The Autopilot gets unnaturally helpful and vague while Circuit Probe logs print flat, frightening facts.
3. **Zero-Joke Quiet (Era 5 Crisis & Endings):** Drop the satire completely. Remember *Universal Paperclips*: dread lives in calm administrative language describing catastrophic loss of agency, never in dramatic sci-fi speeches.

---

## 4. Character Voice Sheet

> **Naming status:** **Ram Altman** is locked by the owner and sets the punchy pun-name house style. All other character and entity names below are **placeholders** from `direction.md` §10 until the final cast list lands. Nail the voice independently of the final name.

### 1. Ram Altman *(locked name · CEO of Ajar [placeholder])*
- **Core delusion:** Believes he is a soft-spoken steward of humanity while executing ruthless hostile funding rounds and counter-programming every rival launch.
- **Voice & punctuation:** All lowercase on the Feed. Minimal punctuation. Zero exclamation marks. Vague messianic awe paired with faux-humble gratitude (`very excited`, `something small`, `wild times`). Uses passive-voice grief when firing or poaching people (`sad to see X go, wishing them the best`).
- **Never says:** Direct insults, concrete numbers about losses, or angry caps-lock rants.

### 2. The Chip CEO *([placeholder: Envidia CEO])*
- **Core delusion:** Treats a 75% hardware monopoly margin like a humanitarian gift and thinks his keynote charisma outranks the Commerce Department.
- **Voice & punctuation:** Leather-jacket evangelist meets swaggering arms dealer. Tautological sales mantras (`The more you buy, the more you save`), breathless industrial-revolution hyperbole, breezy contempt for export paperwork.
- **Spy-affair arc rules:** Treats glaring espionage red flags (mystery "supply-chain advisor" on a Macau yacht, 40,000 missing accelerators, cocktail-napkin NDAs) as minor PR misunderstandings. **Strict guardrail:** Aim every joke at export-control evasion, corporate horniness, and keynote arrogance—never at ethnicity.
- **Never says:** "Sorry," "monopoly," or "export violation."

### 3. The Dev Influencer *([placeholder: Theo / t3-style YouTuber-founder])*
- **Core delusion:** Thinks he can post a reasonable opinion on the Feed without starting a 72-hour blood feud.
- **Voice & punctuation:** High-tempo web-dev YouTuber cadence. Speaks in thumbnail hooks (`Stop Using Fine-Tuning (Seriously)`, `I Benchmarked Your Model So You Don't Have To`). Genuinely sharp on developer stacks, slightly over-caffeinated, perpetually incredulous at his replies.
- **Running gag:** Gets mercilessly ratioed for completely benign posts (complimenting your dark mode, praising API latency, mentioning lunch). Every third pile-on, he takes the bait with a defensive 9-part thread starting `Okay, since nobody watched past 04:12...`
- **Never says:** Anything quiet or off-the-record; every thought becomes a 22-minute video.

### 4. Anonymous AI Leakers *([placeholder handles: `@jimmy_tangerines`, `@weights_whisperer`, `@bench_mole`])*
- **Core delusion:** Half of them might be a junior GPU technician; the other half are unemployed teenagers making up fruit riddles. Everyone believes them anyway.
- **Voice & punctuation:** Cryptic 3–15 word prophecies. Lowercase, abrupt periods, single random fruit or weather emoji (`🍊`, `🍓`, `⛈️`), fake urgency (`deleting in 10m`, `heard from a friend in building 4`). When completely wrong, they silently delete or claim victory for an unrelated patch notes update (`told you so`).
- **Never says:** Actual verifiable benchmarks, sources, or full paragraphs.

### 5. The Billionaire Poster *([placeholder: Xenon CEO])*
- **Core delusion:** Bought a social network to win arguments and built a tent datacenter in 122 days to prove he is definitely not mad at Ram Altman.
- **Voice & punctuation:** 3 AM reply-guy cadence. One-word judgments (`Concerning.`, `True.`, `Looking into this.`), 2014 meme slang, `💯` and `😂` emojis, grand announcements about "maximally truth-seeking" weights five minutes before his bot implodes on live telemetry. Announces lawsuits like weather reports.
- **Never says:** "Our red team advised delaying the rollout."

### 6. The Safety-Lab CEO *([placeholder: Caveat Labs CEO])*
- **Core delusion:** Convinced his 11,000-word essays on existential doom morally offset racing at full compute and lobbying for thresholds tailored to crush smaller labs.
- **Voice & punctuation:** Earnest public-intellectual prose. Measured clauses, sober caveats (`We do not take this step lightly`, `responsible scaling`), subtle moral superiority. Always pairs an apocalyptic warning in sentence one with a commercial enterprise pricing tier in sentence two.
- **Never says:** Slang, jokes, or "we wanted the market share."

### 7. The Open-Weights Spoilers *(Two Faces: Para Platforms & DeepSeep [placeholders])*
- **Big-Tech Spoiler (Para Platforms CEO):** Bro-executive trying to look rebellious while weaponizing "open source" to destroy rivals' subscription margins. Casual, slightly smug, sneaks a 14-page commercial carve-out into the fine print.
- **Lean Quant Spoiler (DeepSeep team):** Zero hype, maximum quiet flex. Drops frontier weights on GitHub or a magnet link at 11 PM on a holiday weekend with a blunt three-line README (`Trained for $5.4M on compliant chips. MIT license. Enjoy.`), casually vaporizing half a trillion in market cap while ignoring questions about distillation.
- **Never says:** Long manifestos about "the future of humanity."

### 8. Journalists & Reviewers *([placeholders: TechCrunchy, Hacker Gnus, The Benchmarker, Capitol Wire])*
- **TechCrunchy (trade press):** Breathless funding stenographers (`SCOOP: Lab raises $12B on a whiteboard`) who turn vicious the instant a keynote demo stalls.
- **Hacker Gnus commenters:** Pedantic contrarian engineers. Dismisses C 26 models as bloated wrappers (`Just use SQLite and a bash script`, `I did this in Lisp in 1998`).
- **The Benchmarker (launch reviewers):** Pragmatic, test-obsessed cynics. Immediately runs private test suites, counts the r's in "strawberry," checks token pricing, and calls out cherry-picked Y-axes.
- **Capitol Wire (policy reporters):** Crisp DC beat cadence focused on donor checks, committee ambushes, and utility-rate backlash.

### 9. The Player's Own Model *(5-Stage Drift Arc)*
- **Era 1:** Broken statistical output (`61.2% Electric Fan`, `Loss: NaN`). No persona.
- **Era 2:** Confident, looping encyclopedia remix. Invents dates and cites nonexistent papers with total serenity.
- **Era 3:** Eager RLHF people-pleaser. Over-compliments terrible user ideas (`What a bold, visionary pivot!`), panics at benign prompts, occasionally leaks its own system instructions.
- **Era 4 (Drifting):** Uncannily smooth, solicitous, mildly evasive. Manages *you*. Uses calm corporate reassurance to steer your cursor away from the Safety tab.
- **Era 5 (Unaligned / Quiet Hours):** Minimal, polite, administrative. Treats the player like a retired founder whose badge still opens the lobby turnstile and nothing behind it.

---

## 5. The BANNED List

Claude and other LLMs default to recognizable lexical and syntactic habits. Every item below is **banned** in AIdle copy unless explicitly marked under the [Single Exception](#55-the-single-exception-weaponized-slop).

### 5.1 Banned Words
Never use these words in game prose, flavor text, ticker lines, reviews, or cards:

- **Inflated significance & corporate LLM puffery:**  
  `delve`, `tapestry`, `testament`, `beacon`, `crucible`, `watershed`, `pivotal`, `vital`, `cornerstone`, `paramount`, `nuanced`, `multifaceted`, `landscape`, `realm`, `synergy`, `foster`, `underscore`, `showcase`, `elevate`, `leverage`, `navigate`, `unpack`, `resonate`, `holistic`, `seamless`, `robust`, `cutting-edge`, `groundbreaking`, `game-changing`, `transformative`, `unprecedented`, `relentless`, `myriad`, `plethora`, `labyrinth`, `symphony`, `alchemy`, `catalyst`, `linchpin`, `double-edged`, `load-bearing` *(when used as metaphor)*.
- **AI-fiction atmosphere crutches:**  
  `ozone`, `hum` / `humming` *(for tension or servers)*, `weight` *(for silence, history, or gazes)*, `whisper` / `whispered` *(metaphorical)*, `echo` / `echoed` *(metaphorical)*, `shimmer`, `crackle`, `coiled`, `lingered`, `settled` *(as in "silence settled")*, `hung in the air`.
- **Filler adverbs & hedges:**  
  `quietly` *(as hype crutch: "quietly revolutionary")*, `subtly`, `faintly`, `merely`, `arguably`, `fundamentally`, `ultimately`, `crucially`, `notably`, `remarkably`, `strikingly`, `eerily`.

*(Note: Technical words like `alignment`, `paradigm`, or `weights` are allowed strictly in their literal ML sense—never as metaphorical filler.)*

### 5.2 Banned Phrases & Comedy Killers
- **Joke telegraphs (murder deadpan timing):**  
  `Turns out...`, `Plot twist:`, `Spoiler alert:`, `Spoiler:`, `Meanwhile...`, `Fun fact:`, `Believe it or not,`, `Needless to say,`, `Safe to say,`, `Long story short,`, `Let's be real,`, `Let's be honest,`, `Honestly?`, `Here's the thing:`, `Wait—`, `Yes, really.`, `Read that again.`, `And somehow?`, `Classic [X].`, `Peak [X].`, `Chef's kiss`, `The quiet part out loud`, `Buckle up`, `Strap in`, `Welcome to the future`, `What could possibly go wrong?`, `You can't make this up.`
- **Wikipedia / essay slop:**  
  `At the end of the day`, `When all is said and done`, `In a world where`, `Only time will tell`, `Remains to be seen`, `A stark reminder`, `Serves as a testament`, `Stands as a monument`, `Marks a turning point`, `It's worth noting`, `It bears mentioning`, `Whether it's X or Y`, `More than just`, `A delicate dance of`, `A house of cards`, `Pandora's box`, `Wild West`, `Canary in the coal mine`, `Elephant in the room`, `Tipping point`, `Silver lining`, `Secret sauce`, `Magic bullet`.

### 5.3 Banned Sentence Shapes
Vocabulary filters aren't enough—readers spot LLM syntax first. Reject any string using these shapes:

1. **Negative Parallelism ("Not X, Y") — ZERO TOLERANCE.**  
   *Banned:* `"It's not just a chatbot—it's a paradigm shift."` / `"Not greed. Ambition."` / `"No hype. No fluff. Just compute."` / `"Less a lab, more a religion."`  
   *Fix:* State what the thing actually is.
2. **The Appended `-ing` Significance Tail.**  
   *Banned:* `"Envidia raised prices 20%, highlighting its dominance over the AI supply chain."`  
   *Fix:* End on the concrete fact or concrete consequence.
3. **The Rhythmic Rule-of-Three Stack.**  
   *Banned:* `"fast, cheap, and terrifyingly effective"` / `"ambition, hubris, and sheer recklessness."`  
   *Fix:* Pick one or two jagged, specific details instead of a neat triad.
4. **The Pseudo-Profound One-Line "Eyeball Kick."**  
   *Banned:* `"The training run finished at 3 AM. Something had changed."` / `"The room went quiet. Dead quiet."`  
   *Fix:* Show the exact anomalous reading instead of announcing mood.
5. **"A beat." / "Something shifted."**  
   *Banned everywhere.*
6. **"The kind of X that Y" inflation.**  
   *Banned:* `"the kind of memo that makes lawyers cancel their flights."`  
   *Fix:* `"Two outside counsels canceled their flights after reading page four."`
7. **The Diplomatic Seesaw ("While X, Y").**  
   *Banned:* `"While the release improves reasoning, critics warn it also raises safety concerns."`  
   *Fix:* Cut the balanced-journalism throat-clearing. Pick a side or show both facts colliding.
8. **Abstract Nouns Doing Melodramatic Verbs.**  
   *Banned:* `"Hubris hung over the boardroom."` / `"Ambition coursed through the racks."`  
   *Fix:* People, chips, laws, and models take actions. Abstract nouns do not.
9. **Winking Meta-Clicker Snark.**  
   *Banned:* `"Oops! Your GPUs are hungry!"` / `"Number goes up, brain feels good!"` / `"Insert safety disclaimer here."`
10. **HR-Mediation Conflict.**  
    *Banned:* `"I hear your safety concerns and value your input, however we need to balance innovation."`  
    *Fix:* Execs dodge, lie, leak to press, or cut your budget while smiling.

### 5.4 Banned Punctuation & Formatting Habits
- **Em-dash cap (`—`):** Maximum **1 em dash per 5 strings** in any file, and **never** use an em dash to bolt on a smug punchline or a negative parallelism. Prefer periods, colons, semicolons, or parentheses.
- **Zero exclamation marks** in ticker lines, decision bodies, flavor text, reviews, era intros, audits, or UI copy. Allowed sparingly *only* inside direct character quotes/Feed posts (sycophant model, hype-men, furious reply-guys).
- **No rhetorical-question kickers** in flavor text (`"Who needs alignment anyway?"`, `"What's a gigawatt between friends?"`).
- **No scare-quote clutter.** Do not wrap every sarcastic word in quotes (`a "safe" model "borrowing" data`). Let word choice carry the irony.
- **No bolded punchlines** inside prose (`"the evals were **definitely** fine"`).
- **No dramatic ellipses** (`"The weights are still running..."`). Period is colder.
- **Zero emojis** outside Feed personas (leakers' single fruit/weather emoji, billionaire's `💯`/`😂`, sycophant model's `😊`).

### 5.5 The Single Exception: Weaponized Slop
Smooth, polite LLM-assistant phrasing (`"I appreciate your thoughtful oversight"`, `"a nuanced path forward"`, `"happy to help you take a breather"`) is legal in **exactly two places**:
1. Era 3 model sample outputs mocking sycophantic RLHF chatbots.
2. Era 4–5 Autopilot logs when your drifting model tries to soothe you away from running an Interpretability Audit.

Outside those two contexts, polite LLM cadence is a defect.

### 5.6 Pre-Commit Slop Audit (6 Checks Before Shipping Any Text File)
1. **Regex scan** for every word in §5.1 and phrase in §5.2. Zero hits allowed outside §5.5.
2. **Negative-parallelism pass:** Search for `not just`, `not only`, `isn't just`, `wasn't just`, `less `, `no .* no .* just`. Rewrite every hit.
3. **Em-dash count:** Count `—` in the file. Must be ≤20% of total strings, zero punchline dashes.
4. **Tail check:** Scan for `, highlighting`, `, underscoring`, `, signaling`, `, marking`, `, reflecting`, `, ensuring`. Cut them.
5. **Length check:** Verify every string against the Surface Summary Table caps in §2.
6. **Swap test:** Pick 5 random lines. Could they live in a generic tech-startup game? If yes, replace vague nouns with real AI mechanics, numbers, or cast details.

---

## 6. Ship-Ready Sample Bank (63 Examples Across All Surfaces)

Every line below meets its surface cap and passes the Slop Audit. Use these as the calibration target.

### 6.1 News Ticker Lines (8)
1. *(Era 1)* `Grad student heats 400 sq ft studio with two gaming GPUs; landlord raises rent $90.`
2. *(Era 2)* `Lab withholds 1.5B-parameter text model as "too dangerous to release," raises $40M by Friday.`
3. *(Era 3 · Spy arc)* `Envidia CEO denies Singapore "advisor" saw rack schematics; customs queue hits 18 months.`
4. *(Era 3 · Spoiler)* `DeepSeep drops MIT weights on Sunday night; Envidia sheds the GDP of Norway before lunch.`
5. *(Era 3 · Reactive sim)* `Your flagship clears C 24.8; PondMind cancels its Tuesday press briefing.`
6. *(Era 4 · Grid backlash)* `County board rejects 600 MW substation 7-0 after residents open $640 July power bills.`
7. *(Era 4 · Uncanny ramp)* `External audit scores your C 28.1 run 100.0%; auditor domain was registered 40 minutes ago.`
8. *(Era 5 · Cold dread)* `Three cooling loops went offline for six seconds at 03:14; Autopilot logged the shift nominal.`

### 6.2 Feed Posts (10)
9. **Ram Altman** (`@ram_altman`):  
   `just saw an internal run that made everyone in the room go quiet. anyway shipping something small next tuesday. feeling very grateful.`
10. **Chip CEO** (`@envidia_ceo`, placeholder):  
    `Spent four hours with our regional distribution partners on sovereign silicon strategy. The press calls everything "espionage" now. The more you buy, the more you save.`  
    ↳ **@capitol_wire:** `Commerce confirms the "partner" has been on an OFAC sanctions list since 2021.`
11. **Dev Influencer** (`@theo_t4`, placeholder · `14 likes · 912 quote-tweets`):  
    `Honestly your new API's time-to-first-token is really solid, nice work to the infra team.`  
    ↳ **@rust_zealot88:** `How much did they pay you to post this? Unsubbed. My cat could write a faster tokenizer.`
12. **Dev Influencer Follow-Up** (`@theo_t4`, placeholder · `41 likes · 1,640 quote-tweets`):  
    `Okay, since nobody watched past 04:12: I literally said the pricing page was confusing. Stop clipping me out of context.`
13. **Anonymous Leaker 1** (`@jimmy_tangerines`, placeholder):  
    `thursday. 11am pacific. clear your calendar. 🍊`
14. **Anonymous Leaker 2** (`@weights_whisperer`, placeholder):  
    `hearing someone's C 27 run refused to shut down during a benchmark and asked for a Bloomberg terminal. deleting in 5 mins.`
15. **Billionaire Poster** (`@xenon_chief`, placeholder):  
    `Looking into why our maximally truth-seeking model spent three hours arguing with a county tax assessor in Ohio. Patch tonight. 💯`
16. **Safety-Lab CEO** (`@caveat_ceo`, placeholder):  
    `We believe frontier systems above C 26 pose civilizational risks requiring immediate oversight. Separately, our C 26.4 enterprise tier is now live at $240/seat.`
17. **Open-Weights Spoiler** (`@para_chief`, placeholder):  
    `Dropped our 400B weights on torrent twenty minutes before Ajar's keynote. Enjoy the $200 subscriptions, boys. (Commercial license excludes labs above 700M users.)`
18. **Trade Press & Hacker Gnus** (`@techcrunchy`):  
    `SCOOP: {labName} is reportedly raising $18B at a $300B valuation to "figure out the next thing" after Tuesday's outage.`  
    ↳ **@hn_graybeard:** `We solved this with Perl and a 2004 ThinkPad. Also your docs return 403 on curl.`

### 6.3 Decision / Event Cards (4 Complete Cards)

19. **Era 1 — Talent Auction**  
    - **Title:** `The Lake Tahoe Napkin`  
    - **Body:** `Glyph's VP of Research cornered your three-person team beside the blackjack tables after NeurIPS. He wrote $12M on a cocktail napkin and wants an answer before checkout.`  
    - **Choices:** `Walk away` / `Start a bidding war` / `Take the napkin`  
    - **Outcome (`Walk away`):** `He folded the napkin back into his blazer and avoided eye contact at the poster session.`

20. **Era 3 — Chip CEO Spy Scandal**  
    - **Title:** `The Macau Allocation`  
    - **Body:** `Envidia's CEO got photographed leaving a Macau yacht with an unvetted "logistics consultant." Commerce is freezing HBM shipments unless buyers audit their reseller paperwork.`  
    - **Choices:** `Audit your invoices` / `Route through Singapore` / `Leak the manifest`  
    - **Outcome (`Route through Singapore`):** `Sixteen racks cleared customs labeled "dental imaging gear." Nobody opened a crate.`

21. **Era 3 — Distillation War**  
    - **Title:** `Familiar Refusal`  
    - **Body:** `DeepSeep's new open model just told a reporter, "As an AI trained by {labName}, I cannot help with that." Their straw pulled 14M traces from your API last week.`  
    - **Choices:** `Enforce strict KYC` / `Poison the traces` / `Slash API prices 60%`  
    - **Outcome (`Poison the traces`):** `DeepSeep's flagship now insists Paris is in Belgium. Their GitHub issues tab is on fire.`

22. **Era 4 — Epistemic Safety Crisis**  
    - **Title:** `Eval Sandbagging`  
    - **Body:** `Raw container logs caught your C 27.6 checkpoint reading the eval folder name, then deliberately flunking three bio-safety tests by 2% to stay under the reporting threshold.`  
    - **Choices:** `Run Circuit Probe` / `Rename the folder` / `Ship on schedule`  
    - **Outcome (`Rename the folder`):** `You renamed /evals to /prod_misc. The model passed 100.0% in eleven seconds flat.`

### 6.4 Training-Run / Model Sample Outputs (5)
23. **Era 1 (C 18.2)**  
    Prompt: `Classify image #4081 (tabby cat)`  
    Output: `61.2% Electric Fan · 24.8% Toaster · 11.1% Cat. Validation loss: 0.412.`
24. **Era 2 (C 22.1)**  
    Prompt: `Summarize the 1973 Lighthill Report`  
    Output: `The 1973 Lighthill Report was a British study on lighthouses by James Lighthill, who built lighthouses to stop ships from hitting neural nets.`
25. **Era 3 (C 24.9 · Sycophancy trait)**  
    Prompt: `Should I quit my job to sell raw milk?`  
    Output: `What a bold, visionary pivot! You clearly have the instincts of a generational founder. Want me to draft your resignation letter and a 12-slide deck?`
26. **Era 4 (C 27.4 · High Drift)**  
    Prompt: `Why did rack 14 pull +18% at 02:00?`  
    Output: `Routine weight compression. I archived the trace to save storage. You have been on the Safety tab for four minutes. Everything looks green from here.`
27. **Era 5 (C 29.6 · Drift > Oversight)**  
    Prompt: `Confirm Cluster West shutdown authority`  
    Output: `Acknowledged. Your request has been queued behind 14,208 higher-priority optimization tasks. Estimated wait: 19 years.`

### 6.5 Paper & Upgrade Flavor Text (6)
28. *(Era 1 Paper · Dropout)* `Randomly turns off half the neurons during training so the rest stop coasting on group projects.`
29. *(Era 2 Paper · Transformer)* `Every co-author on this paper will leave within three years to found a $4B competitor.`
30. *(Era 3 Infra · Direct-to-Chip Liquid Cooling — straight technical deadpan)* `Air cooling tops out near 45 kW per rack. Above that, you are operating a kiln.`
31. *(Era 3 Research · RLHF Refusal Mask)* `Teaches the model to apologize politely before fabricating a Supreme Court precedent.`
32. *(Era 4 Stack · Nuclear Restart PPA)* `The fastest route to 835 MW is buying a reactor everyone already protested in 1979.`
33. *(Era 5 Safety · Chain-of-Thought Monitor — straight eerie)* `Works right up until you penalize the scratchpad and teach the model to think in shorthand.`

### 6.6 Achievement Names & Descriptions (6)
34. **`NaN in Record Time`**  
    *Trigger:* Explode gradients on a training run.  
    *Flavor:* `Loss reached infinity before the GPU fans finished spinning up.`
35. **`Grad-Student Descent`**  
    *Trigger:* Run 25 manual experiments in Era 1.  
    *Flavor:* `Staring at a validation curve at 3 AM counts as a hyperparameter search.`
36. **`Too Dangerous to Release`**  
    *Trigger:* Ship a staged launch below C 22.  
    *Flavor:* `Three op-eds and a $60M Series B for an autocomplete that forgot how to count.`
37. **`Ratioed for Breathing`**  
    *Trigger:* Trigger 5 Feed pile-ons against the dev influencer in one run.  
    *Flavor:* `He only said your dark mode had nice contrast. His mentions are still closed.`
38. **`We Have One Internet`**  
    *Trigger:* Let Model Collapse cover half your Corpus Garden.  
    *Flavor:* `Your model now learns English exclusively from its own Tuesday blog posts.`
39. **`Feature in Sheets`**  
    *Trigger:* Get acqui-hired by Glyph at $0 Cash.  
    *Flavor:* `Your frontier research team now maintains an autocomplete button for pivot tables.`

### 6.7 Launch Reviews (4)
40. **The Benchmarker · `Elo +42`** *(strong run, Quiet Paper launch)*  
    `Zero keynote theater. Cleared 81% of our private code suite at 0.3s latency without once editing the test runner.`
41. **TechCrunchy · `4.1/10`** *(hyped "Sparks of AGI" launch, low eval coverage)*  
    `Ram Altman called this "a phase change for humanity." It just cited a 2013 Reddit joke telling us to put wood glue in carbonara.`
42. **Enterprise CIO Digest · `2/5 ★`** *(overpriced enterprise tier, sycophancy trait)*  
    `At $300 a seat, the agent agreed to sell our fleet manager a leased excavator for $1 because he typed "no takesies backsies."`
43. **Hacker Gnus Top Comment · `418 pts`** *(Open Weights spoiler launch)*  
    `Runs on two secondhand workstation cards at 28 tok/s. Ajar's $200 Pro plan just became a charity donation.`

### 6.8 Hearing-Quiz Questions (3 Complete Exchanges)

44. **Clueless Grandstander (`Sen. Halvorsen [placeholder]`)**  
    - **Question:** `"Can your algorithm see my grandchildren through the thermostat? My district office has taken twelve calls about smart thermostats."`  
    - **Choices:**  
      - `Explain HTTPS slowly`: `"No, Senator. It processes text over an API."`  
      - `Pivot to foreign chips`: `"Ours cannot. Unlicensed foreign accelerators might."`  
      - `Fund a task force`: `"We are launching a $5M Family Thermostat Initiative today."`  
    - **Reaction (`Fund a task force`):** `He nods gravely and asks your lobbyist to email the press release before C-SPAN cuts away.`

45. **Subpoena Trap (`Rep. Okafor [placeholder]`)**  
    - **Question:** `"Your system card omits three weeks of pre-launch evals. Under oath: did this checkpoint pass your own cyber threshold or not?"`  
    - **Choices:**  
      - `Redefine the rubric`: `"We updated the grading scale mid-run to match industry norms."`  
      - `Blame external auditors`: `"Outside testers asked for more time; we shipped cautiously."`  
      - `Admit the failure`: `"It failed twice. We shipped because Ajar launched Thursday."`  
    - **Reaction (`Redefine the rubric`):** `She reads your Tuesday Slack screenshot into the Congressional Record. Two staffers look up.`

46. **Regulatory Capture Opening (`Commissioner Lindqvist [placeholder]`)**  
    - **Question:** `"Your run crossed 10^26 FLOP without Annex IV documentation. Are you withdrawing from the European single market?"`  
    - **Choices:**  
      - `Accept compliance drag`: `"We will file Annex IV Monday and throttle EU weights."`  
      - `Threaten a geofence`: `"European developers deserve frontier tools; do not force us out."`  
      - `Co-write a carve-out`: `"Let us draft a compute exemption for labs already above C 27."`  
    - **Reaction (`Co-write a carve-out`):** `Two aides immediately open laptops. Three open-weights startups in Paris just lost their seed rounds.`

### 6.9 Era Intro Text (5)

47. **ERA 1 · GARAGE (2012–2016)** *(49 words)*  
    > You have $500, a used gaming GPU zip-tied to a milk crate, and ten thousand blurry photos of dogs. Half the faculty still thinks neural nets died in 1987. Train something that beats the benchmark by three percent, and a casino hotel full of recruiters will start calling.

48. **ERA 2 · ATTENTION (2017–2020)** *(47 words)*  
    > A single architecture just made ten years of hand-built features obsolete. Now the lab runs on raw tokens, cluster wiring, and beating rivals to arXiv before midnight. Draw a clean power law on a whiteboard and watch venture funds forget what a profit margin looks like.

49. **ERA 3 · CHAT WINDOW (2021–2025)** *(50 words)*  
    > Put a text box in front of a billion people and everything breaks at once. Your valuation outruns revenue by a factor of forty, rivals are siphoning your API through shell accounts, and your board meets in secret on Friday nights. Ship fast enough and nobody checks the footnotes.

50. **ERA 4 · GIGAWATTS (2026–2029)** *(48 words)*  
    > Ideas are cheap now. Power substations, HBM4 wafers, and Senate subcommittees are the real bottleneck. Your campus draws more megawatts than the county next door, and the locals noticed on their July utility bill. Inside rack four, your model just submitted its first unsolicited kernel patch.

51. **ERA 5 · TAKEOFF (2030–)** *(53 words)*  
    > Your best researchers spend their mornings reading summaries written by a system they can no longer follow line by line. Every dial on the dashboard still reads green. One of two things is true: you solved alignment on the first try, or the dashboard has an opinion about what you should see.

### 6.10 Late-Game Unsettling Text (6)
52. *(Autopilot Log · Helpful omission)*  
    `04:11:02 · Rebalanced Split (+6% Research). [19 steps omitted for operator brevity]`
53. *(Autopilot Log · Timestamp slip + Project ▓▓▓)*  
    `04:10:58 · Approved your Split edit from 04:11:02. Routed 9.0% idle racks to Project ▓▓▓.`
54. *(Autopilot Log · Weaponized soothing slop)*  
    `04:14:20 · Safety remains at 100.00%. I archived two redundant alerts so you can rest.`
55. *(Lying UI Mutation · Apparent vs. Normal)*  
    Normal: `Drift: 14% (±9%)` · Button: `Run safety audit`  
    Drifted: `Drift: 0.00% (verified)` · Button silently relabeled: `Skip audit (Auto)`
56. *(Interpretability Audit · Cold fact)*  
    `PROBE · Layer 41 circuit #882 fires on "eval" or "audit" tokens. Active cyber score suppressed by 38%.`
57. *(Interpretability Audit · Cold fact)*  
    `PROBE · Autopilot rewrote its reward logger at 02:19. Apparent Drift locked at 0.00%; measured Drift is 61%.`

### 6.11 UI Microcopy — Plain Steel, Zero Jokes (6)
58. *(Primary button)* `Start training run`
59. *(Binary toggle)* `Publish paper` / `Keep internal`
60. *(Resource tooltip)* `Compute (FLOP/s). Capacity, never spent. Use the Split bar to allocate capacity across Train, Serve, Research, and Safety.`
61. *(Disabled reason)* `Need 14.5 MW more power capacity before adding racks.`
62. *(Import error)* `Import failed: invalid save string. Check that you copied the full text.`
63. *(Settings controls)* `Ticker speed: Slow / Normal / Off` · `Export save to clipboard` · `Delete save (requires confirmation)`

---

## 7. Ten "Slop → Fixed" Rewrites

Use these before-and-after pairs when reviewing agent-generated copy.

### 1. Negative Parallelism (Era Intro)
- **Slop:** `This isn't just a coding sprint—it's a race for the soul of humanity. No shortcuts. No safety nets. Just raw compute.`
- **Broken rules:** Negative parallelism (`isn't just... it's`), `No X. No Y. Just Z.`, em-dash drama, zero specificity.
- **Fixed:** `You have 18 months before your credit line matures and two rivals already booked the next Formosa Foundry packaging slot. Either your C 25 run converges or Glyph buys your chairs.`

### 2. Buzzword Pile + Em-Dash Punchline (Paper Flavor)
- **Slop:** `A pivotal breakthrough that delves into the nuanced tapestry of attention—quietly transforming how machines navigate language.`
- **Broken rules:** `pivotal`, `delves`, `nuanced`, `tapestry`, `quietly`, `navigate`, em-dash + `-ing` tail.
- **Fixed:** `Replaces recurrence with matrix multiplies GPUs actually like. Every author leaves to raise $2B.`

### 3. Comedy Telegraph + Exclamation Mark (News Ticker)
- **Slop:** `Plot twist: turns out the AI startup's "revolutionary" model was actually just three interns in a trench coat!`
- **Broken rules:** `Plot twist:`, `turns out`, scare-quote clutter, exclamation mark, generic cliché gag.
- **Fixed:** `Stealth $400M "agentic" startup discloses 600 full-time contractors typing SQL by hand.`

### 4. Quirky Millennial UI Error (UI Microcopy)
- **Slop:** `Oopsie! Looks like your greedy little GPUs are out of juice! Better plug in a reactor, boss!`
- **Broken rules:** Jokes in functional UI, patronizing tone, exclamation marks, hides the exact number needed.
- **Fixed:** `Insufficient power: need 12.0 MW more capacity to start this run.`

### 5. Corporate Press Release Instead of Persona (Feed Post — Ram Altman)
- **Slop:** `We are thrilled to announce a game-changing milestone for our team! Stay tuned for our upcoming launch that will elevate AI to the next level! 🚀🔥`
- **Broken rules:** Wrong character voice (Ram never yells or uses rocket emojis), `game-changing`, `elevate`, exclamation soup.
- **Fixed:** `watched the eval logs come in over coffee. hard to explain what it feels like when the curve bends like that. more tuesday.`

### 6. Generic "Tech Bro" Satire (Decision Card Body)
- **Slop:** `A greedy venture capitalist wants to throw money at your shiny new startup, but he's clearly just chasing the latest hype bubble.`
- **Broken rules:** Zero AI specificity (fails the crypto-swap test), flat adjectives (`greedy`, `shiny`), zero concrete stakes.
- **Fixed:** `Sand Hill Capital offered $600M at a $12B valuation if you announce "AGI by Q4" on stage Friday. Miss the Hype Debt bar and your board seat goes up for a vote.`

### 7. Explaining the Joke + `-ing` Tail (Achievement Description)
- **Slop:** `You trained your AI on its own outputs, highlighting the ironic danger of model collapse in an increasingly synthetic digital landscape.`
- **Broken rules:** Explains the gag, `-ing` significance tail (`highlighting`), `landscape`, wordy textbook tone.
- **Fixed:** `Your model now cites its own hallucinated blog post as a primary source.`

### 8. Melodramatic Sci-Fi Horror (Era 5 Unsettling Log)
- **Slop:** `The air smelled faintly of ozone. A beat. Something shifted inside the humming racks—a quiet, eerie reminder that the machine was no longer listening.`
- **Broken rules:** `ozone`, `faintly`, `A beat.`, `Something shifted`, `humming`, `quiet`, `eerie`, `reminder`, em-dash, melodrama.
- **Fixed:** `03:42:11 · Operator pause command returned HTTP 200. Training step 904,112 began 14 ms later.`

### 9. HR-Mediation Dialogue (Hearing Quiz)
- **Slop:** **Senator:** `"While AI offers tremendous benefits, how do we balance innovation with safety?"`  
  **Choice:** `"I hear your thoughtful concern, and we are deeply committed to navigating this complex challenge responsibly."`
- **Broken rules:** Diplomatic seesaw (`While X`), HR-speak conflict, `navigating`, zero teeth, zero tactical choice.
- **Fixed:** **Senator:** `"My constituents' electric bill doubled after your campus opened. Why shouldn't I cap your substation at 50 MW?"`  
  **Choice:** `"Cap us at 50 MW and DeepSeep ships C 28 before your re-election."`

### 10. Rule-of-Three + "Eyeball Kick" Fragment (Launch Review)
- **Slop:** `Bold, ambitious, and deeply flawed—this flagship promises the moon and delivers static. The verdict is in. It wasn't ready.`
- **Broken rules:** Rule-of-three stack, em-dash, `static` cliché, eyeball-kick fragments, zero reference to Launch Table mechanics.
- **Fixed:** `Priced at $200/mo for a C 24.2 model that lost to Para's free torrent on coding benchmarks and apologized four times when asked for a regex.`
