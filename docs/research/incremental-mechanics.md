# Incremental & Tycoon Mechanics Research (AIdle)

Research date: 2026-12-01. Scope: mechanics worth stealing for an AI-lab incremental/tycoon hybrid.
**Confidence legend:** unmarked claims come from the sources linked at the end of each section or in §Sources. `[mem]` = general genre knowledge that was not re-verified this session; treat it as a hypothesis. `→ AIdle` = a mapping proposed in this document, not a sourced claim.

---

## TL;DR: top recommendations

1. **Run two clocks.** Use a continuous incremental economy (compute → capability → revenue) and lay discrete tycoon decisions over it every few minutes (training-run configs, releases, policy events). Decisions should act as *multipliers and risk distributions* on that economy and never replace it (GDT's multiplicative score, Cookie Clicker's golden-cookie layer).
2. **Gate compute and autonomy with Trust** (Universal Paperclips). It's the most on-theme mechanic in the genre. Add Endgame: Singularity-style **scrutiny meters** that decay over time (Press/Regulators/Security/Public).
3. **Use an expectation treadmill instead of static goals** (GDT's "the world slowly adjusts its expectations"). Each model release gets scored against a rising SOTA bar, which forces stack upgrades without punishing excellence.
4. **Make phases diegetic and transform the UI** (Paperclips stage shifts, A Dark Room's one-button start). Eras such as early DL → Transformers → Scaling → Agents → ASI each retire and add subsystems.
5. **Unlock automation through mastery and challenges** (AD autobuyers come from challenges). On-theme twist: the AI you build automates your own lab.
6. **Prestige:** use a lifetime-based cube/square-root formula with a visible pending-gain counter. First reset at about 45–90 min of active play, and make it diegetic (funding round or pivot).
7. **Minigames:** 3–5 optional, low-frequency side economies. Tie each one to a core building, express its rewards in seconds of main production, and gate each behind a slow real-time currency (Cookie Clicker's model).
8. **Multiple endings driven by tracked state** (safety debt, trust, race pressure). Include a Paperclips-style Accept (prestige into a new timeline) vs Reject (permanent, reflective ending).

---

## Part 1: Game analyses

### 1.1 Cookie Clicker (Orteil, 2013–)
**Why it's compelling**
- There's always something to buy. Building prices rise 15% per unit owned (×1.15), and tiered upgrades, achievements, and buffs keep the time to the next purchase short.
- **Golden cookies** add a random, active layer on top of a deterministic idle engine. They spawn every 300–900 s at base; Lucky Day cuts this to 150–450 s and Serendipity to 75–225 s. Effects include Frenzy (×7 CpS for 77 s), Lucky (15% of bank, capped at 15 min of CpS, +13), and Click Frenzy (×777 clicks for 13 s). Stacking buffs creates "combo" play.
- **Opt-in risk regime.** Buying *One Mind* starts the Grandmapocalypse. Wrath cookies then replace 33/67/100% of golden cookies, depending on stage. They add Clot (−50% for 66 s) and Elder Frenzy (×666 for 6 s), so the player opts into higher variance.
- **Ascension.** `prestige = floor(cbrt(lifetime_cookies / 1e12))`. Each level gives +1% CpS once the matching heavenly upgrades are unlocked. Heavenly chips buy a permanent upgrade tree. Doubling prestige takes about 8× the lifetime bake (Pecorella).
- **Sugar lumps.** A real-time currency that doesn't scale with CpS. A lump matures at 20 h, ripens at 23 h, and falls at 24 h. Variants: bifurcated (1–2), golden (2–7, plus a buff), meaty (only during Grandmapocalypse), caramelized. Lumps buy building levels (+1% per level for that building; level *n* costs *n* lumps) and unlock minigames (1 lump each).
- **Achievements → milk → kitten upgrades.** Achievements themselves become a production multiplier `[mem: ~4% milk per achievement]`.
- **Minigames:** Garden (Farms), Stock Market (Banks), Pantheon (Temples), Grimoire (Wizard Towers). See §2.16.

**Steal**
1. **Golden-event layer.** Short-lived clickable opportunities whose payoff scales with current production. → AIdle: viral demo moments, investor calls, "eureka" results.
2. **Opt-in escalation regime.** → AIdle: a "Race Mode" posture with higher output, more frequent incidents, and wrath-like negative events.
3. **Slow, non-scaling real-time currency** that gates minigames and permanent levels. → AIdle: "Insight" or "Senior Researchers", about 1 per real day.

**Pitfalls**
- Offline production is locked behind heavenly upgrades. One player called this "weirdly stingy and somewhat sadistic."
- The late game is combo-window optimization, which needs a wiki or mod `[mem: Cookie Monster mod shows payback times]`.
- Sugar lump scarcity breeds fear of misspending; GameRant calls Grimoire refills "a huge waste."

### 1.2 Antimatter Dimensions (Hevipelle, 2016–; Steam 2022)
**Why it's compelling**
- **Derivative production chain.** Eight dimensions, each producing the tier below. With *n* tiers, output grows like tⁿ/n! and approaches eˣ. Lower tiers become enormous, which feels explosive, while exponential costs still outpace production (Pecorella Part II).
- **Tickspeed** is a single purchasable lever that speeds up every tier at once.
- **Nested prestige.** Dimension Boost and Galaxy (mini-resets) → Infinity at 1.8e308 (the float limit used as a narrative wall) → Eternity → Reality → Celestials. Each layer changes the optimization problem.
- **Challenges award automation.** Normal Challenges 10–12 unlock the DimBoost, Galaxy, and Big Crunch autobuyers; completing C1–9 upgrades autobuyer intervals.
- **Time Study tree.** Studies have prerequisites and mutually exclusive branches (Active/Passive/Idle paths), and you can respec for a full refund. That makes build-crafting per run type possible.
- **Time scales.** First Infinity takes a couple of hours to under a day. First Eternity takes days to a week, and the second can take about an hour. First Reality takes a week to a month. The whole game is 250+ h.

**Steal**
1. **Derivative chain** for infrastructure (fabs → datacenters → accelerators → FLOPs) or talent (mentors → researchers → experiments).
2. **Automation as the reward for challenges** (§2.10).
3. **Respec-able tree with exclusive paths** tied to playstyle. → AIdle: a Research Agenda tree (Scaling / Algorithmic Efficiency / Safety-first).

**Pitfalls**
- The late game has "massive time-walls": hours spent waiting on Reality Shards. Players report getting stuck at Effarig or Nameless and being "close to quitting."
- Completing all 35 glyph skins means 35 full replays, which is pure completionist grind.
- The abstract theme means numbers are the only hook.

### 1.3 Leaf Blower Revolution (Idle Game)
**Why it's compelling**
- **Breadth.** 50+ currencies and many areas, each with its own leaf types. Higher leaves are made by combining lower ones, and monsters drop exclusive leaves.
- **Nested crunches.** Leaf Crunch → Big → Mega → Ultra, and each one opens a new currency (coins, flasks, science, essence, dice).
- **Combos.** The combo multiplier is the main source of power early on. Auto-blowers keep combos going while you idle.
- **Generous idle.** The offline multiplier is unusually high and often beats active play. There are offline crunches, which earn prestige-like gains without resetting. Players end up assigning each activity a mode: active, AFK, or offline.
- Content is still being updated in 2026.

**Steal**
1. **Areas as resource biomes.** → AIdle: text, code, vision, robotics, and science domains, each yielding a different data currency that combines into multimodal capabilities.
2. **Offline crunch:** earn prestige currency without resetting.
3. **Combo multiplier** that rewards sustained active play and becomes automatable later.

**Pitfalls**
- Mechanics are opaque ("you'd absolutely never know" without a guide), and mistakes are costly and irreversible (auto-Leafscension eats your leaves).
- Many systems sit visible but "not needed yet."
- Automation is gated behind gems, chores are tedious (pet cooldowns, a boring Leaf Counter), and some artifacts take 30 days to respawn.
- Currency sprawl hurts clarity.

### 1.4 Game Dev Tycoon (Greenheart, 2012)
**Why it's compelling**
- **Combinatorial design space.** Topic × Genre × Platform × Audience, with fit grades from +++ to −−−. In multi-genre games the first genre counts double. Trends such as "Strange Combos" add modifiers. Repeating the same topic/genre back-to-back is penalized.
- **Development sliders.** Three phases × three focus sliders, plus a genre-specific ideal Tech/Design ratio (Action 1.8, RPG 0.6). Wiki rules of thumb: never put under 20% on a genre's key areas, never over 20% on its unimportant ones, and go over 40% on key areas at least twice.
- **Multiplicative score:** `Design_and_Tech × Quality × Platform×Genre × Topic×Audience × Bug_Ratio × Trend_Factor`.
- **Expectation treadmill.** Before the Steam release, you competed against your own top score (+10–20%). After player feedback, the Steam version changed so that "the game world slowly adjusts its expectations." Guide math: don't raise your score more than about 12% over your best, or you inflate your own target. When scores stagnate, you need a new engine.
- **Research by doing.** Research points are a by-product of development. Researching a feature → building a custom engine that includes it → shipping a game with it is a three-step pipeline. Engine Licensing unlocks after 10 custom engines.
- **Growth arc.** Garage → office → larger office. Staff get trained in Design, Tech, and Research. AAA games need a 3D V5 engine and 3 specialists.
- **Platform and era shifts** make engines obsolete. **Hype** comes from marketing and random events.

**Steal**
1. **Recipe × sliders → training configuration.** (Architecture × Product/Domain) fit table, plus phase sliders (Pretraining / Post-training / Evals & Safety) with hidden ideal ratios. A post-release report reveals what mattered.
2. **Rising SOTA bar.** Release scores are relative to world expectations, and a stale stack forces infrastructure upgrades.
3. **Research → integrate → ship pipeline.** A technique only counts once it's integrated into your "stack," the AIdle equivalent of a custom engine.

**Pitfalls**
- The late game gets repetitive. Reviews say nothing is left to unlock after about year 35, money stops being a constraint, and the loop is menu-heavy.
- **Perverse incentives.** In the old "beat your best" system, players deliberately left bugs in to sandbag their own score.
- Hidden formulas drive players to wikis. Discovery is only fun when the game provides the learning loop `[mem: GDT gives post-release reports/hints]`.

### 1.5 Universal Paperclips (Frank Lantz, 2017) — **AI-themed; most relevant**
**Why it's compelling**
- **Phase shifts that recontextualize everything.** Stage 1 is a business (pricing, marketing, wire). Stage 2 converts the Earth (drones, factories, power). Stage 3 expands into space (probes, combat, Drift). UI panels appear and disappear, and whole economies are retired.
- **Trust as political capital.** Trust starts at 2,000 clips, then +1 at Fibonacci-spaced milestones (about +10 by 89k clips, +20 by 11M). It's allocated between Processors (ops/s) and Memory (max ops). Early compute is limited by human trust, not physical resources. Lantz: "The more paperclips you make, the more they're willing to … trust you by giving you more and more of this power."
- **Ops and Creativity.** Creativity only accrues while ops are maxed, which rewards idle capacity.
- **Strategic Modeling.** Game-theory tournaments (Prisoner's Dilemma, Chicken, …) cost 1,000 ops per strategy and run strategies² rounds. They yield Yomi, which funds the Investment Engine and projects.
- **Quantum Computing** is a timing mini-interaction: you click while the chips are bright for bonus ops.
- **Projects as narrative.** Each button title is a story beat ("Coherent Extrapolated Volition", "Release the HypnoDrones").
- **The ending is a choice.** The Emperor of Drift chain ends with **Accept**, which prestiges you into a new universe (+10% demand or +10% creativity), or **Reject**, which is permanent: you disassemble everything. Lantz wanted an ending that let people "pull back."
- **Length:** about 4–12 h; the speedrun is 1:40. Lantz built it as "Kittens Game … smaller and more focused."

**Steal**
1. **Trust-gated compute and autonomy.** → AIdle: public and government trust gates cluster size, deployment scope, and agent permissions.
2. **Phase shifts with UI transformation**, and narrative told through project names.
3. **Accept/Reject-style ending** that is both a prestige and a reflective stop.

**Pitfalls**
- Short, with low replay value. The middle act has some real waits, and Stage 3 pacing is lopsided: hours for the first half of the universe, minutes for the second.
- Exploit history: a Random-only tournament strategy broke the economy until it was patched.
- **Theme collision.** Paperclips casts the player *as* the AI. AIdle should differentiate by putting the player in the humans' seat, with the AI's autonomy as a controllable risk.

### 1.6 Kittens Game (bloodrizer, 2014–)
**Why it's compelling**
- **Storage caps** (for example Catnip 5,000, Wood 200, Science 250) force spending and storage building. Raw materials are capped; crafted materials are not.
- **Seasons** (4 × 100 days). Winter cuts catnip, and starving kittens die, so players must plan and stockpile.
- **Many interlocking systems:** a workshop tech tree, happiness from luxuries, trade with races that have personalities (Griffins are hostile, Lizards think kittens are cute), religion, space travel, and time crystals.
- **Pollution cascades:** first catnip, then happiness, then kitten arrival, then Solar Revolution.
- **Prestige:** karma (reset with more than 35 kittens) and paragon (more than 70), with a paragon tech tree. Challenges include "Winter Has Come."
- It bills itself as the "Dark Souls of incremental games," and it inspired Paperclips.

**Steal**
1. **Caps plus periodic cycles.** → AIdle: fiscal quarters and funding rounds, plus data and storage caps.
2. **Cascading negative externality.** → AIdle: energy-grid strain → local opposition → permit delays.
3. **Trading partners with personalities.** → AIdle: chip vendors and nations.

**Pitfalls:** a slow early game, an opaque text UI, and most of the content only appears after multiple resets.

### 1.7 Trimps
**Why it's compelling**
- **Population.** Half your trimps breed and half work. Coordination doubles the size and stats of your fighting group but needs more trimps, which becomes a housing bottleneck around zone 50.
- **Crafted maps.** You choose difficulty, loot, and enemy type to farm what you need. Void Maps scale with your current zone, give 2× Blimp helium, and must be finished in one go.
- **Portal** opens at Z20. Helium buys perks, and you get a full respec once per portal. Players are told to portal when helium per hour starts to fall.
- **Challenges** give helium multipliers (Balance +100%, Electricity +200%). There are dailies with difficulty multipliers and repeatable, scaling C² challenges.

**Steal:** player-authored side projects with chosen risk and reward (→ AIdle: targeted data-collection or research "expeditions"), dailies with modifiers, and a free respec once per reset.
**Pitfalls:** heavy meta-math and grind. The late game encourages automation scripts `[mem: AutoTrimps]`.

### 1.8 NGU Idle
**Why it's compelling:** you allocate capped Energy and Magic across many parallel sinks (Augments, Wandoos, Time Machine, Blood Magic, NGUs), each on its own timer. Players debate the ideal ratio (3:1 vs 5–10:1). Rebirth is gentle: it keeps permanent upgrades and gear, and guides recommend 30–60 min runs.
**Steal:** allocating a capped pool (GPUs or researchers) across parallel projects with diminishing returns is AIdle's core allocation verb. Also steal short rebirth loops with strong carryover.
**Pitfalls**
- Trap choices: spending EXP on Adventure stats is the "most common newbie mistake."
- Item drops only happen online, which forces players to leave the game running.
- Some upgrades are still useless after a year, and the story is weak. One reviewer quit after about a year.

### 1.9 Melvor Idle
**Why it's compelling**
- RuneScape skills without the world. 29 skills, levels up to 120 (+60 Abyssal), and per-item Mastery with pool thresholds.
- Exponential XP curves turn the game into "what do I train next?"
- Offline progress runs at full rate up to 24 h (raised from 12 h after feedback). It even simulates combat, including death.

**Steal:** Mastery per technique or model family, where repeated use makes it cheaper or better. Also a **one-major-task-at-a-time** constraint (your frontier cluster runs one flagship training run), which creates opportunity cost.
**Pitfalls**
- Township needs attention every couple of hours, so reviewers say it's "not actually that idle anymore."
- Mastery pool sizes are uneven across skills.
- An expansion retroactively shrank passive bonuses.

### 1.10 Spaceplan (Jake Hollands / Devolver, 2017)
**Why it's compelling:** a 2–5 h story incremental with humor (potatoes), a great soundtrack, a real ending, and a few moments of precise timing.
**Steal:** an authored arc with story revealed through purchases, and occasional skill moments.
**Pitfalls:** the most common complaint is that it's "way too short." There's no prestige, and some waits are badly paced.

### 1.11 A Dark Room (Michael Townsend, 2013)
**Why it's compelling:** it opens with one button ("light fire"). Resources, villagers, a map, and the story unfold from there over about 4 h. Text-only minimalism makes the player imagine the world. It was inspired by Candy Box.
**Steal:** open with one verb and reveal systems only when they become relevant (§2.6).
**Pitfalls:** low replay value, and the bare text UI doesn't suit everyone.

### 1.12 AdVenture Capitalist (Hyper Hippo / Kongregate, 2014)
**Why it's compelling**
- The cleanest template in the genre. Cost growth is ×1.07 (Lemonade Stand).
- **Milestones** at 25/50/100/200/300 owned double profit or halve cycle time, so there's always a visible next target.
- **Managers** run a business forever, including offline.
- **Angels:** `150·√(lifetime/1e15)`, each worth +2% profit. Spending angels on upgrades reduces your passive bonus, and the game warns you before you do. This is a real trade-off between keeping prestige currency and spending it.

**Steal:** milestone thresholds, and a keep-vs-spend prestige currency.
**Pitfalls:** shallow. Ads and boosts shape the design: offline caps exist to sell boosters.

### 1.13 Evolve Idle
**Why it's compelling**
- **Resets are diegetic catastrophes**, each with its own rewards:
  - MAD: nuclear self-destruction, which earns plasmids.
  - Bioseed: you launch a ship and pick a new planet, earning phage.
  - Black Hole: you choose a universe type, including Evil and Magic.
  - Ascension.
- Races, planets, and universes vary every run.

**Steal:** **multiple prestige types with distinct themes and rewards**, plus picking starting conditions each run. → AIdle:
- Acquisition or shutdown (small reset)
- Spin out a new lab (medium)
- New paradigm or era (large)
- Singularity (top)

At each reset, pick a home country and funding model.

**Pitfalls:** long and opaque, with heavy requirement tables (for example, a Black Hole needs 1.5M Knowledge, 2.875M Adamantite, …).

### 1.14 Swarm Simulator (2014)
**Why it's compelling:** a pure derivative chain (drones → queens → nests → …). Larvae act as a second constraint, so every unit costs meat plus larvae. Mutagen builds up visibly but stays inactive until you ascend, which pulls you toward the reset. The energy cost of ascending drops as you spend energy elsewhere.
**Steal:** a visible pending prestige currency, and two-resource costs so no single number dominates.
**Pitfalls:** diminishing returns on mutagen frustrate players, and the late game gets tedious.

### 1.15 Increlution (Gniller)
**Why it's compelling**
- You plan an action queue, and the game **auto-pauses when the queue is empty** so you never lose time.
- Health declines until you die, but "instinct" persists through death.
- Branching paths and a finishable, non-procedural story. 85% positive on Steam.

**Steal:** a roadmap queue for training runs and projects with auto-pause, and a per-run lifespan. → AIdle: funding runway as the run timer.
**Pitfalls**
- Repetitive waits, and the Early Access story is unfinished (no content update since July 2023).
- Queue logic causes avoidable deaths.
- One reviewer called it "closer to a well-organised spreadsheet than a game."

### 1.16 Exponential Idle (Conic Games)
**Why it's compelling**
- You improve a formula.
- **Theories** are parallel sub-games. Each one's best value (τₙ) multiplies into a global τ = ∏(1+τₙ).
- Students and graduation form a prestige layer.
- Puzzle minigames (15-Puzzle, Torus, Arrow) are bought with stars (10/75/150). Their reward scales as `base × max(1, 0.02·√dt)`.
- Community-authored custom theories.

**Steal:** **parallel research subfields as mini-economies** that multiply into a global capability score, and optional skill puzzles whose rewards scale with progress.
**Pitfalls:** abstract, and math-literate players get the most out of it.

### 1.17 Other relevant titles
| Game | Key mechanic | AIdle relevance |
|---|---|---|
| **Endgame: Singularity** (2005, open source) | You are a hidden AI. CPU and money; bases by region. **Four suspicion meters** (media, covert, science, public); any one hitting 100% ends the game. Suspicion decays (quadratically in later versions), more bases raise detection, and tech lowers it. A 2026 fork ("Rogue AI 2027") reworks it around modern LLMs. | Mirror image of AIdle: *your lab* is watched. Use multi-meter scrutiny with decay. |
| **Plague Inc.** | Detection starts cure research. Visible severity causes borders to close and an "Awareness Day" (labs in every country). Cure Mode reverses the roles. | Regulatory and public response that scales with *visible* harm. Stealth vs. capability trade-off. |
| **Realm Grinder** | Choose an alignment each abdication: Good = active play, Evil = idle, Neutral = mixed. Factions unlock over time, and mercenaries mimic other factions. | Per-run lab **charter** (Open / Safety-first / Commercial / National champion) mapped to playstyle. |
| **Clicker Heroes / Egg, Inc.** | Prestige formula variants (log-like; run-based `(c/1e6)^0.14`). Egg, Inc. caps offline at 2 h. | Formula reference (§2.4). |
| **Software Inc. / Startup Company** | Software Inc. is praised for "an increasing need for structures with increasing company size." Startup Company is panned as "simple where it needs to be complex": exponential effort for almost-linear growth. | Org structure should become necessary as the lab grows. Growth must *feel* exponential. |
| **Intelligence Rising** (CSER/TSR roleplay) | Lab CEOs and governments. Each round is 2 years, and arcs run 10–14 years. Themes: market power, hardware, cybersecurity, international agreements. | Event and policy content and actor roster. Race-dynamics framing. |
| **Race to AGI** (board game) | Labs balance data, scaling, and alignment. If a rival state reaches AGI first, *everyone loses*. An AI Pause ending is possible. | Shared-loss and pause endings. |
| **"AI Lab"** (EA Forum, 2026, hobby) | Browser idle game: compute, training, alignment decay, deploying before revenue collapses. | **Direct competitor.** Differentiate through depth, minigames, and the tycoon layer. |

---

## Part 2: Design theory

### 2.1 Core-loop structures
- **Nested timescales:**
  - Micro (seconds): act/click → resource.
  - Meso (minutes): buy a generator or upgrade → higher rate.
  - Macro (hours): prestige or era → multiplier plus new system.
  - Meta (days): slow currencies, achievements, endings.
- **Production topologies.**
  - **Parallel generators** (AdCap, Cookie Clicker): every generator feeds one currency.
  - **Derivative chains** (AD, Swarm, Derivative Clicker): Gen n makes Gen n−1, giving polynomial tⁿ/n! growth.
  - **Hybrids**, which Pecorella recommends ("Make generators. Draw lines between them.").
  - Chain caveat: once lower tiers arrive free in bulk, buying them by hand becomes pointless. Fix it by tracking *purchased* vs *owned* counts and giving purchased tiers a small global boost (Derivative Clicker: +0.05% per purchase).
- **Tycoon project loop** (GDT): choose → configure → wait → **reveal outcome** → reinvest. Payoffs are punctuated, unlike incremental flow.
- **→ AIdle core loop (proposal):**
  - Continuous: accelerators → FLOPs → research progress / inference revenue.
  - Punctuated: training run (configured) → release scored against the SOTA bar → revenue, reputation, and trust shifts plus research points.
  - Reinvest: chips, energy, hires, techniques.
  - The continuous layer never stops. The punctuated layer gives it shape and drama.

### 2.2 Layering currencies
- **Rule:** every new currency must add a *new decision*, not just a bigger number ("Each new layer should change the optimization problem").
- **Currency roles** to fill in order, with the AIdle analogue for each:

| Role | Genre example | → AIdle |
|---|---|---|
| Primary flow | cookies, cash | $ (revenue) |
| Production input | ops, energy | FLOPs / compute-hours |
| Capacity cap | memory, storage | power capacity (MW), data storage |
| Conversion / knowledge | research points, science | Research Points |
| Political / permission | Trust (Paperclips) | Public trust, Regulatory standing |
| Risk accumulator | suspicion (E:S), wrath stage | Safety debt, Scrutiny |
| Slow real-time | sugar lumps | Insight (≈1 per day) |
| Minigame-local | yomi, stars, seeds | per-minigame tokens |
| Prestige | heavenly chips, angels | Legacy / Reputation / Paradigm points |

- **Denominate side currencies in "seconds of main production."** Cookie Clicker does this: the Stock Market's $ is seconds of CpS, and Lucky pays up to 15 min of CpS. It keeps them relevant at every magnitude.
- **Caps create spend pressure** (Kittens storage, Paperclips memory) and keep numbers from becoming "unimaginable."
- Keep **4–6 currencies visible** at once. LBR's 50+ hurts clarity. Retire currencies at phase shifts, as Paperclips does.
- **Two-resource costs** (Swarm: meat + larvae) keep any single number from dominating.

### 2.3 Cost scaling
- **Standard:** `cost_n = base · r^owned`, with production linear in count times multipliers. Bulk buy: `cost = b·rᵏ(rⁿ−1)/(r−1)`, and `max = floor(log_r(c(r−1)/(b·rᵏ)+1))` (Pecorella I).
- **Typical r:** 1.07 (AdCap Lemonade) to 1.15 (Cookie Clicker). The 1.07–1.15 range is the commonly cited norm.
- **Why it works:** exponential cost against linear production gives each unit diminishing returns. That pushes the player toward the next tier or upgrade, and the time to the next purchase stays roughly constant at every scale.
  - **Low r (≈1.07):** players buy dozens of each generator. It needs **milestones** (AdCap's 25/50/100… doublings) to create bursts.
  - **High r (≈1.15):** players buy fewer of each, so new tiers and upgrades matter more.
- **Tier spacing:** each new tier costs about 10× more and produces proportionally less per dollar `[mem: Cookie Clicker base costs 15/100/1.1k/12k/130k]`.
- **Polynomial production always loses to exponential cost eventually** (Pecorella GDC 2016). That's intentional, because it creates walls that prestige solves.
- **→ AIdle:**
  - r ≈ 1.12–1.15 for physical assets (datacenters, fabs). r ≈ 1.07 with milestones for headcount.
  - **On-theme math:** real scaling laws are power laws (capability rises with log compute), which is a natural diminishing-returns curve. Let capability ∝ log(effective compute), and make *effective* compute grow exponentially through algorithmic-efficiency multipliers. The genre math and the real-world narrative then line up.

### 2.4 Prestige formulas & timing
| Game | Basis | Formula | Earnings needed to double prestige |
|---|---|---|---|
| Realm Grinder | max currency | `p=(√(1+8c/1e12)−1)/2` | ~4× previous run; resetting at the same point earns 0 |
| AdVenture Capitalist | lifetime | `150·√(c/1e15)` | ~3–4× |
| Cookie Clicker | lifetime | `∛(c/1e12)` | ~8× |
| Egg, Inc. | this run | `(c/1e6)^0.14` | ~128× |
| Clicker Heroes | upgrades since reset | log-like | — |

- **Lifetime-based** (√ or ∛) forces each run to go further. **Since-reset** rewards the same reset repeatedly, which needs very flat curves.
- Prestige cycles should be **"bumpy"**, with fast and slow stretches (Pecorella III).
- **When to prestige** (genre heuristics):
  - When the next purchase is hours away (gamedesign.gg).
  - Trimps: when helium per hour falls.
  - AdCap: when you would at least double your angels; ~30–50 for the first claim.
  - NGU: rebirth often, 30–60 min.
- **First-prestige timing in practice:**
  - Paperclips: first Trust in ~10 min.
  - Trimps: Portal at Z20.
  - AD: first Infinity in hours.
- **→ AIdle recommendations:**
  - Use a lifetime ∛ or √ formula.
  - Show the **pending gain** live (Swarm's mutagen, Cookie Clicker's prestige readout).
  - First prestige should be **diegetic and guided** (a pivot or new funding round) at about **45–90 min of active play**.
  - The first reset should at least **double** next-run production and restore the previous peak in about 25% of the time (heuristic).
  - Add a **keep-vs-spend** twist (AdCap angels): Reputation is both a passive multiplier and a currency for permanent perks.

### 2.5 Pacing targets
| Milestone | Comparable data | → AIdle target |
|---|---|---|
| First action payoff | ADR: 1 button | <10 s |
| Time to next purchase | "a minute or two away" (gamedesign.gg) | 30–120 s early; 3–10 min mid-run |
| New system reveal | Paperclips Trust ~10 min | one every 5–10 min in hour 1; one every 20–40 min after |
| First prestige | AD Infinity hours–1 day; NGU rebirth 30–60 min | 45–90 min active |
| Era / phase shift | Paperclips 3 stages over 4–12 h | each era 2–4 h active |
| First ending | Paperclips 4–12 h; Spaceplan 2–5 h ("too short"); ADR ~4 h | **10–20 h active / 1–2 weeks with idle** |
| Full completion | AD 250+ h (time-walls); GDT repetitive after ~yr 35 | 40–80 h, no pure-waiting wall >1 h without an alternative activity |

- Measure **time to next meaningful purchase** and keep it roughly constant. Spikes mark churn cliffs.

### 2.6 Progressive disclosure
- **Unfolding games:** A Dark Room starts with one button. Paperclips adds and retires panels. Kittens adds tabs. Players sometimes say "incremental" really means *unfolding*.
- **Techniques:**
  - Reveal only when *relevant and nearly affordable* `[mem: Cookie Clicker shows unaffordable buildings as silhouettes]`.
  - Put story text on unlocks (Paperclips' project names).
  - Retire obsolete UI.
  - Add structure as the organization grows (Software Inc.).
- **Avoid** LBR's visible-but-useless systems ("you don't need it yet") and unexplained unlocks (LBR's Harbor).
- **→ AIdle:** start with one verb ("Train model" on a laptop GPU). Reveal hiring, then compute buying, then products, then policy, then chips/energy integration, then geopolitics, each when it becomes relevant.

### 2.7 Meaningful decisions vs pure optimization
- Most incremental "choices" collapse into a dominant strategy (buy the best ROI). That's fine for flow, but it isn't depth.
- **Ingredients of a meaningful decision:**
  - **Incomparable values:** speed vs safety vs trust.
  - **Uncertainty:** stochastic outcomes with visible odds.
  - **Opportunity cost:** one action at a time (Melvor), exclusive tree paths (AD).
  - **Context dependence:** GDT's trends and fit tables.
  - **Identity:** Realm Grinder's alignment.
- **Tools:**
  - Exclusive branches with **cheap respec at prestige** (AD, Trimps).
  - A per-run charter.
  - Event dilemmas.
  - Hidden-but-learnable fits.
- **Anti-patterns:**
  - Trap options (NGU's EXP).
  - Irreversible silent mistakes (LBR).
  - Perverse incentives (GDT sandbagging).
  - Hidden formulas that require a wiki.
- **Recommendation:** show **payback time / ROI** on purchases so trivial optimization costs no attention, and save the player's attention for real trade-offs.

### 2.8 Active vs idle balance
- **Principle:** active play *multiplies* an idle baseline that always progresses. It never gates it. Golden cookies are the model.
- **Support both playstyles through choice:** Realm Grinder alignments (Good = active, Evil = idle) and AD's Active/Passive/Idle study paths.
- LBR lets offline beat active, and players like it. The opposite philosophy says "an hour of idle should be dwarfed by five more minutes with a better path."
- Clicking is fun but tiring (Pecorella). Phase out raw clicking quickly and make active play about **decisions and timing**, not click rate.
- **→ AIdle:** sustained active play ≈ 2–4× idle, with short burst windows (launch events) up to 10×+. Offer a charter or tree choice that favors idle or active.

### 2.9 Offline progress norms
- **Typical:** full or near-full rate, capped between a few hours and a day. Melvor runs at full rate up to 24 h (raised from 12 h). Egg, Inc. caps at 2 h. Some games use a reduced rate (20%). Cookie Clicker gates offline behind upgrades, which players dislike.
- Short, active games can skip offline progress, but players still complain when it's missing.
- **Return screen:** show time away, animate the gains, and **point to something now affordable**.
- **Cautions:**
  - Don't auto-resolve risky decisions badly while the player is away (Melvor's offline combat death).
  - Don't make loot online-only (NGU).
  - Cap catch-up simulation cost.
- **→ AIdle:**
  - Compute offline gains analytically (closed form), not by tick simulation.
  - Run at 100% up to 12 h and scale to 24 h through upgrades.
  - Queue events into a "While you were away" digest with safe defaults.
  - Don't advance risk meters toward fail states while the player is offline.

### 2.10 Automation unlocks
- **Typical stages:** manual → generators → managers → system-level optimization. Input frequency falls as the decision space widens.
- **Rule:** "Automate solved actions; keep choices whose consequences still matter."
- **Best practice:** automation as a **reward** for mastery (AD challenges, AdCap managers). Avoid gating it behind premium currency (LBR gems).
- **→ AIdle (strong thematic fit):** *your own models automate your lab.* Coding agents → auto-buy compute; research agents → auto-run ablations; ops agents → auto-hire. This mirrors recursive self-improvement, and each automation can carry a small **oversight/safety cost**, which keeps it a decision.

### 2.11 Challenges
- **Rule-changing runs** with unique rewards:
  - AD: challenges unlock autobuyers.
  - Trimps: +100–200% helium, plus dailies and scaling C² runs.
  - Kittens: "Winter Has Come."
- **→ AIdle challenge ideas:**
  - *Export Controls*: no top-tier chips.
  - *Open Weights Only*.
  - *Nonprofit Charter*: no product revenue.
  - *Moratorium*: compute cap.
  - *Bootstrapped*: no VC.
  - *Skeleton Safety Team*.
- **Rewards:** permanent perks, automations, cosmetic lab themes, or new charters.

### 2.12 Achievements
- **Achievements as production** (Cookie Clicker's milk/kittens). AD gates Reality behind 13 achievement rows. Exponential Idle pays stars that buy minigames.
- Idle players' top motivators are **Completion and Power** (Quantic Foundry, cited by Pecorella).
- **→ AIdle:** **Benchmarks are achievements.** Each saturated benchmark (a fictional analogue of a grade-school math set, a coding set, and so on) adds a "benchmark saturation" multiplier. Add shadow achievements for ethical or comic outcomes.

### 2.13 Avoiding walls and grind
- "A wall without a new decision is not challenge. It is an exit." Every wall needs a way forward: a prestige, a new system, or a timed event.
- **Known failures:**
  - AD's late-game time-walls.
  - GDT has nothing left to unlock after ~year 35.
  - Melvor's Township turns into an attention tax.
  - LBR's 30-day respawns.
  - Increlution's repeated waits.
- **Mitigations:**
  - Pair each slow stretch with a fresh minigame or decision.
  - Provide alternate routes (an event, a challenge, a trade).
  - Use soft caps rather than hard caps.
  - Offer catch-up through √/∛ prestige.
  - Never require leaving the tab open.

### 2.14 Endgame & multiple endings
- **Patterns:**
  - Paperclips: Accept (prestige into a modified universe) vs Reject (permanent ending).
  - Spaceplan and Increlution: authored endings.
  - Evolve Idle: multiple reset types.
  - Race to AGI: shared loss and a pause ending.
  - AD: a final full reset plus 35 skins (grindy).
- **→ AIdle:** endings come from tracked state (Safety debt, Trust, Race pressure, Alignment research, Geopolitical tension):
  - Aligned flourishing
  - Negotiated pause / treaty
  - A rival or state wins the race
  - Regulatory shutdown
  - Misaligned takeover (the Paperclips homage, kept understated)
  - Quiet stagnation (bubble pops)
- **After an ending:** offer **New Timeline** (prestige with modifiers, Accept-style) or **Close the Lab** (a permanent, reflective ending, Reject-style).
- Narrative through mechanics: the ending should be *explainable* from the meters the player watched all game.

### 2.15 Blending tycoon decisions with incremental growth (without spreadsheets)
1. **Two clocks.** The idle economy always runs. Discrete decisions come every 2–10 min (a training run, a release, an event) and **modulate multipliers and odds** rather than replacing growth.
2. **Few knobs, multiplicative effects.** GDT gets depth from 3 sliders × 3 phases plus a fit table, multiplied together. Use bands (Low/Med/High, or %) for tycoon knobs, and keep the big numbers for incremental currencies.
3. **Legible outcome reveal.** After each release, a report explains *why* it scored as it did, giving a learning loop inside the game instead of a wiki. A "Lab Notebook" records discovered fits.
4. **Relative targets.** Score releases against a slowly rising world SOTA bar (GDT Steam), not against your own last result.
5. **Risk as visible distributions.** Show odds and mitigations. Risk meters decay over time (Endgame: Singularity). Visible harm drives the world's response (Plague Inc.). Opt-in high-variance modes (Grandmapocalypse).
6. **Incomparable currencies.** Cash vs Trust vs Safety, with lossy, context-dependent conversion. Trust should be hard to buy with money.
7. **Identity per run.** A charter or home country (Realm Grinder alignment, Evolve planets) makes runs play differently.
8. **Rivals as pressure, not full AIs.** Rivals are scripted or stochastic actors who raise the SOTA bar, poach staff, or trigger race events. That's cheap to build and keeps race dynamics on theme.
9. **Structures appear as you scale** (Software Inc.): departments, governance, and the board become necessary at size thresholds.
10. **Kill the dominant strategy:**
    - Penalize repeating the same recipe (GDT's same-combo penalty).
    - Rotate trends (GDT's trend factor).
    - Shift eras so old stacks go stale.
11. **Respect the player's time.** Auto-pause queues (Increlution), defaults on events, ROI hints, and automation once a decision is solved.

### 2.16 Mini-games
**Why Cookie Clicker's minigames work**
- **Each is tied to a core building** (Farm → Garden, Bank → Stock Market, Temple → Pantheon, Wizard Tower → Grimoire). That keeps the building relevant and makes the minigame feel native.
- **Cheap but gated:** 1 sugar lump each. Arrival is staggered by a slow real-time currency.
- **Optional but synergistic:**
  - Grimoire spells interact with golden cookies.
  - Pantheon spirits change CpS and golden cookie frequency, each with trade-offs.
  - Garden plants buff the core loop and can yield sugar lumps.
  - Stock Market profits are paid in seconds of CpS.
- **Low frequency:** Garden ticks run 3–15 min depending on soil, and Pantheon swaps regenerate. A shared 15-min lump-refill cooldown across all minigames prevents abuse.
- **Each has its own discovery and completion arc.** The Garden has 34 seeds discovered through adjacency mutation. Once all are found, you can sacrifice the Garden for 10 lumps. Seeds persist through ascension; Stock Market holdings don't.
- **They cover different playstyles:** Grimoire for active combos, Pantheon for idle setups, Stock Market for late game.
- **Pitfalls:** Garden mutation RNG waits, Stock Market broker and overhead math, and opaque rules that need a wiki.

**Other minigame patterns**
- **Exponential Idle:** skill puzzles bought with stars, with rewards that scale with progress (`√dt`).
- **Paperclips:** game-theory tournaments that produce a currency, a timing mini-interaction (quantum chips), and an investment engine.
- **LBR:** the Cheese Pub as a deliberate "rest element."

**Candidate AIdle minigames** (each optional, low-frequency, tied to a core building, rewards denominated in seconds of production)

| Minigame | Pattern source | Tied to | Loop | Feeds core |
|---|---|---|---|---|
| **Data Garden** | CC Garden | Data team | Grid of data sources. Adjacency "mutations" discover synthetic or curated dataset recipes. Rare strains. | Training quality buffs; rare Insight |
| **Compute Exchange** | CC Stock Market | Finance / procurement | GPU-hour and energy spot/futures, with market modes (stable, shortage, glut, chaotic) driven by world events | $ / cheap compute |
| **Leadership Slots** | CC Pantheon | Board / exec | 3 slots (CEO priority, Chief Scientist, Board seat). Each person gives a buff and a drawback; swaps regenerate. | Global modifiers |
| **Lab Rituals** | CC Grimoire | Research floor | Spend Focus (regenerating) on spells: Hackathon, Hype Demo (backlash risk), Crunch (burnout risk) | Burst windows |
| **Diplomacy Tournament** | Paperclips Strategic Modeling | Policy team | Iterated games (race vs cooperate) against rival archetypes earn Foresight | Policy/treaty unlocks |
| **Interpretability Puzzles** | Exponential Idle puzzles | Safety team | Short circuit-tracing logic puzzles; rewards scale with progress | Reduces Safety debt |
| **Distillation Defense** | (new) | API platform | Tune rate limits, watermarking, and anomaly detection against simulated scraper waves; false positives hurt revenue | Protects moat / revenue |

---

## Part 3: Mechanics library

| Mechanic | Source game | How it could map to an AI lab | Cx |
|---|---|---|---|
| Exponential building costs (r 1.07–1.15) | AdCap / Cookie Clicker | Datacenters, fabs, and hires scale in cost | S |
| Ownership milestones (25/50/100 ×2) | AdCap | Cluster-size milestones double throughput ("10k-GPU cluster") | S |
| Tiered per-building upgrades | Cookie Clicker | Per-asset tech upgrades (liquid cooling, faster interconnect) | S |
| Derivative production chain | AD / Swarm Sim | Fabs → datacenters → accelerators → FLOPs; mentors → researchers | M |
| Purchased-vs-owned boost | Derivative Clicker | Hand-bought tiers grant a small global efficiency bonus | S |
| Tickspeed global lever | AD | "Algorithmic efficiency" multiplier on all effective compute | S |
| Golden cookies (random timed bonus) | Cookie Clicker | Viral demo, eureka result, investor call | S |
| Opt-in high-variance regime | Cookie Clicker (Grandmapocalypse) | "Race Mode": more output, more incidents and backlash | M |
| Wrath/negative random events | Cookie Clicker | Outages, leaks, jailbreak scandals, staff exodus | S |
| Slow real-time currency | Cookie Clicker (sugar lumps) | Insight (~1/day) for permanent levels and minigame unlocks | S |
| Building levels via slow currency | Cookie Clicker | Department levels (+1%/level) bought with Insight | S |
| Achievements → multiplier (milk) | Cookie Clicker | Benchmark saturation multiplier | S |
| Lifetime ∛ prestige | Cookie Clicker | Reputation from lifetime capability or revenue | S |
| Keep-vs-spend prestige currency | AdCap angels | Reputation as passive bonus *or* spent on legacy perks | S |
| Visible pending prestige | Swarm Sim / Cookie Clicker | "If you pivot now: +X Reputation" | S |
| Diegetic, multiple reset types | Evolve Idle | Acquisition / spin-out / new paradigm / singularity resets | L |
| Nested prestige layers | AD / LBR | Funding round → Era → Timeline | L |
| Offline prestige gain | LBR offline crunches | Passive Reputation from deployed products without resetting | M |
| Challenges unlock automation | AD | "Export Controls" run unlocks auto-procurement | M |
| Helium-multiplier challenges / dailies | Trimps | Weekly news-cycle modifiers with reward multipliers | M |
| Respec-able exclusive tree | AD Time Studies | Research Agenda: Scaling / Efficiency / Safety-first | M |
| Per-run alignment / charter | Realm Grinder | Lab charter: Open / Safety / Commercial / National | M |
| Starting-condition choice | Evolve (planet/race) | Home country (energy price, regulation, chip access) | M |
| Topic × Genre fit table | Game Dev Tycoon | Architecture × Product/Domain fit grades | M |
| Phase sliders with hidden ideal ratios | Game Dev Tycoon | Pretrain / post-train / evals allocation per run | M |
| Multiplicative review score | Game Dev Tycoon | Release score = capability × fit × polish × safety × trend | M |
| Rising expectation bar | Game Dev Tycoon (Steam) | World SOTA bar rises; releases scored against it | M |
| Same-combo penalty / trends | Game Dev Tycoon | Market fatigue for repeated product types; hype trends | S |
| Research → custom engine → ship | Game Dev Tycoon | Techniques must be integrated into your training stack | M |
| Garage → office growth | Game Dev Tycoon / Software Inc. | Dorm room → startup → campus → gigafactory; new structures needed at size | M |
| Platform/era obsolescence | Game Dev Tycoon | Chip generations and paradigms make stacks stale | M |
| Hype / marketing | Game Dev Tycoon | Pre-launch hype boosts adoption; overhype raises scrutiny | S |
| Trust-gated compute/autonomy | Universal Paperclips | Public/government trust caps cluster size and agent permissions | M |
| Ops vs memory allocation | Universal Paperclips | Trust split between Throughput and Context/Capacity | S |
| Idle-capacity bonus currency | Paperclips (creativity at max ops) | Idle GPUs generate "Exploration" for blue-sky research | S |
| Game-theory tournament | Paperclips | Diplomacy Tournament vs rival archetypes | M |
| Phase shift that retires UI | Paperclips / A Dark Room | Era shifts collapse old panels and add new ones | L |
| Projects as narrative beats | Paperclips | Project names tell the story ("Constitutional training") | S |
| Accept/Reject ending | Paperclips | New Timeline vs Close the Lab | M |
| One-button opening | A Dark Room | Start with "Train model" on one GPU | S |
| Storage caps | Kittens / Paperclips | Power capacity (MW) and data storage caps force building | S |
| Seasonal cycles | Kittens | Fiscal quarters, funding cycles, election years | M |
| Cascading externality | Kittens (pollution) | Grid strain → local opposition → permit delays | M |
| Trade partners with personalities | Kittens | Chip vendors, nations, cloud partners with attitudes | M |
| Allocation of capped pool | NGU Idle | Assign GPUs and researchers across parallel projects | M |
| Mastery per item | Melvor Idle | Technique and model-family mastery lowers cost and raises yield | M |
| One major task at a time | Melvor Idle | One flagship training run per frontier cluster | S |
| Action queue with auto-pause | Increlution | Roadmap queue of runs and projects | M |
| Run lifespan | Increlution | Funding runway as the run timer | S |
| Crafted maps (chosen risk/loot) | Trimps | Targeted research "expeditions" with chosen difficulty | M |
| Parallel sub-economies (theories) | Exponential Idle | Subfields (RL, interp, multimodal) each idle, multiplying capability | L |
| Skill puzzles scaling with progress | Exponential Idle | Interpretability puzzles reduce safety debt | M |
| Biome/area resource types | LBR | Domains (text, code, vision, robotics) yield distinct data | M |
| Combo multiplier | LBR | Ship streak / momentum bonus | S |
| Suspicion meters with decay | Endgame: Singularity | Press / Regulators / Security / Public scrutiny | M |
| Visible-harm → world response | Plague Inc. | Incidents raise awareness → regulation, labs, treaties | M |
| Building-tied minigames | Cookie Clicker | Data Garden, Compute Exchange, Leadership Slots, Lab Rituals | L |
| Market with modes | Cookie Clicker Stock Market | GPU/energy spot market with shortage/glut modes | M |
| Slots with buff+drawback | Cookie Clicker Pantheon | Exec/board slots | S |
| Mana spells | Cookie Clicker Grimoire | Focus-powered lab rituals (Hackathon, Crunch) | M |
| Adjacency breeding grid | Cookie Clicker Garden | Data-recipe discovery grid | L |
| Shared-loss / pause endings | Race to AGI | Rival-state AGI = shared loss; treaty pause ending | M |
| Rounds = years, actor roster | Intelligence Rising | Era pacing; government/lab actor events | M |
| Automation via your own AI | (AIdle original; cf. AD/AdCap managers) | Agents automate hiring, procurement, ablations, at an oversight cost | M |
| Distillation defense | (AIdle original) | Tune rate limits and watermarks vs scraper waves | M |
| ROI/payback hints | `[mem]` Cookie Monster mod | Show payback time on purchases | S |
| Return-screen digest | gamedesign.gg norm | "While you were away" with safe defaults and the next affordable item | S |

---

## Sources
- Pecorella, *The Math of Idle Games* [I](https://www.gamedeveloper.com/design/the-math-of-idle-games-part-i), [II](https://www.gamedeveloper.com/game-platforms/the-math-of-idle-games-part-ii), [III](https://www.kongregate.com/en/pages/the-math-of-idle-games-part-iii); [GDC EU 2016 slides](https://media.gdcvault.com/gdceurope2016/presentations/Pecorella_Anthony_Quest%20for%20Progress.pdf)
- [gamedesign.gg: Idle & Incremental Game Design](https://gamedesign.gg/articles/idle-and-incremental-game-design/)
- Cookie Clicker: [Golden Cookie](https://cookieclicker.wiki.gg/wiki/Golden_Cookie), [Grandmapocalypse](https://cookieclicker.wiki.gg/wiki/Grandmapocalypse), [Wrath Cookie](https://cookieclicker.wiki.gg/wiki/Wrath_Cookie), [Sugar Lumps](https://cookieclicker.wiki.gg/wiki/Sugar_Lumps), [Minigames](https://cookieclicker.wiki.gg/wiki/Minigames), [Stock Market](https://cookieclicker.fandom.com/wiki/Stock_Market), [Garden guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2591569046), [GameRant lumps](https://gamerant.com/cookie-clicker-best-uses-sugar-lumps/), [offline complaint](https://steamcommunity.com/app/1454400/discussions/0/3801649759600004600), [ascension guide](https://cookiegame.org/ascension)
- Antimatter Dimensions: [Automation](https://antimatterdimensions.wiki.gg/wiki/Automation), [Time Studies](https://antimatterdimensions.wiki.gg/wiki/Time_Studies), [Challenges](https://antimatter-dimensions.fandom.com/wiki/Challenges), [BubbaCow guide](https://antimatter-dimensions.fandom.com/wiki/BubbaCow's_Antimatter_Dimensions_Guide), [TV Tropes YMMV](https://tvtropes.org/pmwiki/pmwiki.php/YMMV/AntimatterDimensions), [Steam thread](https://steamcommunity.com/app/1399720/discussions/0/3830914078555466801/), [coolidlegames](https://coolidlegames.com/games/antimatter-dimensions)
- LBR: [note.com strategy](https://note.com/peternwse/n/n7d8c9d96cda8?hl=en), [leafblowerguide review](https://www.leafblowerguide.com/blog/leaf-blower-revolution-review/), [Vaporlens](https://vaporlens.app/app/1468260/leaf_blower_revolution_idle_game)
- Game Dev Tycoon: [Success Guide](https://gamedevtycoon.fandom.com/wiki/Success_Guide), [1.7.8 guide](https://gamedevtycoon.fandom.com/wiki/Success_Guild_updated_for_1.7.8), [1.6.11 dev](https://gamedevtycoon.fandom.com/wiki/Game_Development_Based_on_Experience/1.6.11), [dev Steam reply on expectations](https://steamcommunity.com/app/239820/discussions/0/2217311444338564141/), [GameFAQs guide](https://gamefaqs.gamespot.com/pc/713603-game-dev-tycoon/faqs/67115), [Metacritic users](https://www.metacritic.com/game/pc/game-dev-tycoon/user-reviews), [Redbrick](https://www.redbrick.me/review-game-dev-tycoon/)
- Universal Paperclips: [Trust](https://universalpaperclips.fandom.com/wiki/Trust), [Stages](https://universalpaperclips.fandom.com/wiki/Stages), [Strategic Modeling](https://universalpaperclips.fandom.com/wiki/Strategic_Modeling), [Accept](https://universalpaperclips.fandom.com/wiki/Accept), [Reject](https://universalpaperclips.fandom.com/wiki/Reject), [YC interview](https://www.ycombinator.com/blog/frank-lantz-director-of-nyus-game-center-and-creator-of-universal-paperclips/), [VentureBeat](https://venturebeat.com/2017/10/10/this-clicker-game-lets-you-take-over-the-world-with-paper-clips/), [IF50](https://if50.substack.com/p/2017-universal-paperclips), [HN playtimes](https://news.ycombinator.com/item?id=24389655)
- Kittens: [CMU paper](https://www.researchgate.net/publication/391987961_The_Pleasure_of_Playing_Less), [Resources wiki](https://wiki.kittensgame.com/en/general-information/resources), [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/KittensGame), [Malvasia Bianca](https://malvasiabianca.org/archives/2018/08/kittens-game/)
- Trimps: [Helium](https://trimps.fandom.com/wiki/Helium), [Challenges](https://trimps.fandom.com/wiki/Challenges), [Guide](https://trimps.fandom.com/wiki/Guide:From_Zone_1)
- NGU: [NamuWiki](https://en.namu.wiki/w/NGU%20Idle), [Tessier review](http://www.jeremietessier.com/reviews/2022/6/19/i-look-at-ngu-idle), [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=1928756225)
- Melvor: [offline](https://tideward.app/offline-progression/), [design analysis](https://github.com/Sasani-Likes-Penguins/Godot-Incremental-Game-Guide/blob/main/docs/reference/03-melvor-analysis.md), [supersven review](https://reviewsbysupersven.com/melvor-idle/)
- Spaceplan: [TouchArcade](https://toucharcade.com/2017/05/08/spaceplan-review-delicious-potatoes/), [Gamezebo](https://www.gamezebo.com/the-best/spaceplan-review-of-satellites-and-potatoes/)
- A Dark Room: [PocketGamer.biz](https://www.pocketgamer.biz/shedding-light-the-making-of-a-dark-room/), [Wikipedia](https://en.wikipedia.org/wiki/A_Dark_Room), [Mechanics of Magic](https://mechanicsofmagic.com/2026/11/01/read-play-working-with-system-dynamics-5/)
- AdCap: [Angel Investors](https://adventure-capitalist.fandom.com/wiki/Angel_Investors), [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2177059078)
- Evolve: [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/EvolveIdle), [Blackhole Reset](https://evolve-idle.fandom.com/wiki/Blackhole_Reset)
- Swarm Sim: [Ascension](https://swarmsim.fandom.com/wiki/Ascension), [wiki](https://swarmsim.fandom.com/wiki/Swarm_Simulator_Wiki)
- Increlution: [Steam](https://store.steampowered.com/app/1593350/Increlution/), [Playwanderer](https://playwanderer.online/game-reviews/increlution), [Incremental Atlas](https://incrementalatlas.com/games/increlution/)
- Exponential Idle: [Theories](https://exponential-idle.fandom.com/wiki/Theories), [Minigames guide](https://exponential-idle-guides.netlify.app/guides/asd/)
- Others: [Endgame: Singularity](https://en.wikipedia.org/wiki/Endgame:_Singularity), [Rogue AI 2027 fork](https://github.com/SiberianStranger/singularity_enhanced), [Plague Inc. Cure](https://plagueinc.wiki.gg/wiki/Cure), [Realm Grinder factions](https://steamcommunity.com/sharedfiles/filedetails/?id=1565440672), [Software Inc. ResetEra](https://www.resetera.com/threads/something-tiny-but-intriguing-about-a-small-tycoon-game-software-inc-that-i-played-recently.101786/), [Startup Company reviews](https://steamcommunity.com/app/606800/negativereviews/?l=english&browsefilter=toprated&filterLanguage=default), [Intelligence Rising](https://www.intelligencerising.org/), [IR paper](https://arxiv.org/pdf/2410.03092), [Race to AGI](https://volty.substack.com/p/race-to-agi-the-board-game), [AI Lab (EA Forum)](https://forum.effectivealtruism.org/posts/JQRYfHNaEFdBvkrvR/ai-lab-browser-idle-game-about-training-ai-models-looking)
- Offline norms: [Idle Colony dev](https://steamcommunity.com/app/2843640/discussions/0/604142859631723610/), [Get Rich Quick devlog](https://ledoc.itch.io/get-rich-quick/devlog/526093/offline-progression), [Kiwi Clicker](https://steamcommunity.com/app/1980530/discussions/0/3457094482072786089)
