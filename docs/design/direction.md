# AIdle: Design Direction v1

Status: **draft for owner review** (2026-12-01). This document records the big decisions. The detailed GDD (formulas, content lists, tuning) comes after owner approval.

Inputs: two blind concept pitches ([opus](pitches/opus.md), [neon](pitches/neon.md)), three research reports ([mechanics](../research/incremental-mechanics.md), [UI/UX](../research/ui-ux.md), [AI landscape](../research/ai-landscape.md)), and the owner's kickoff answers.

Backbone: the **Opus "Curve" structure**. Grafted on from Neon: apparent vs. verified safety, Wafer Binning, Circuit Probe, a broader ending set, and the evolving facility view. Grafted on from the research: five fixed hubs, a rising benchmark bar, scrutiny meters, earned automation, and a generous offline rule (since dropped: AIdle is played actively, see §2d).

**Genre (owner, 2026-12-01):** a deep, slow-paced management sim, much closer to a far more complex Game Dev Tycoon than to an idle game. There is no offline progress, and time only passes while you play. One playthrough is long (many hours), not a 90-minute loop. Incremental-genre ideas stay where they help: numbers that grow, automation you earn, and eras that retire busywork.

---

## 1. Pillars (every feature is judged against these)

1. **Ride the curve.** Capability is one honest number on a log scale, in real units. Every order of magnitude should feel like an event.
2. **A real business at a calm pace.** Everything costs money, and much of it costs money every month: salaries, power, upkeep. Cash can go negative, and burning it to win the race is a legitimate strategy. The pace is slow and unhurried: few decisions, none of them urgent by default, and plenty of time to look at your lab. (Owner, 2026-12-01; replaces "a decision every 2–10 minutes".)
3. **The screen never gains more than it loses.** When an era opens, the previous era's busywork retires into one automated line with a policy toggle.
4. **Your automation is your model, and it can lie.** The genre's core pleasure, handing off the clicking, becomes the late game's dread. Safety is an investigation, not a health bar.
5. **Grounded and wry.** Real mechanics (scaling laws, HBM shortages, interconnect queues), dry humor, recognizable parodies. Serious when it counts.

## 2. Core economy

| Thing | Kind | Role |
|---|---|---|
| **$ Cash** | currency | Revenue and funding rounds. Buys hardware, data, talent, lobbying. |
| **⚡ Compute** (FLOP/s) | capacity, never spent | Divided by **the Split** into Train / Serve / Research / Safety. |
| **◆ Data** (tokens) | currency | Consumed by training runs. From users, scraping, licensing, Corpus Garden, synthetic generation. |
| **✦ Insight** | currency | From Research share and experiments. Buys Papers (techniques). Drives Algorithmic Efficiency ×. |
| **Era slot** | currency | Hype (Era 3), then Influence (Era 4), then Oversight (Era 5). |
| **Heat** | gauge | Outside scrutiny (press, regulators, public). Decays over time; spikes from incidents and aggressive moves. |
| **Drift** | gauge | Gap between what the model does and what you believe it does. From Era 4 it is shown as an **apparent value plus a verified band**. |

- **C = log₁₀(effective training FLOP)** of your best model, displayed like "C 23.6". Effective FLOP = raw FLOP × Algorithmic Efficiency. Hardware and research are two multiplicative routes to the same axis.
- Real anchors make it legible: AlexNet ≈ C 17.7, GPT-3-class ≈ C 23.5, GPT-4-class ≈ C 25.3, today's frontier ≈ C 27, **C 30 = the Threshold** (endgame).
- Revenue scales steeply per +1 C (≈×6), modulated by product fit, Users and Hype.
- **Rising benchmark bar:** each launch is scored against the field's frontier (rivals plus a slowly rising world standard), not against your own best. The post-launch report explains the score.
- **The calendar advances only while you play** (see §2d). Rivals and real-world history move on the same clock.
- Costs: physical assets ×1.12–1.15 per unit; headcount ×1.07 with milestone bonuses.
- Native doubles should suffice: C caps near 30–35 and cash near world GDP. The architect confirms.

## 2b. Running costs, demand and runway (owner, 2026-12-01)

Unlike most incremental games, AIdle is not "everything makes money". You run a company with a burn rate.

- **Recurring costs.** One-off purchases are the exception.
  - **Staff** are a roster with salaries, paid continuously. Roles: research, infra, product, safety. Hiring takes time. Salaries follow the talent market, so a rival's poaching spree raises everyone's price. Layoffs save money but cost morale and Heat.
  - **GPUs** cost money to buy and then keep costing: power, maintenance and depreciation. Old generations lose value and burn more watts per FLOP, so "when to retire the old fleet" is a real choice.
  - **Facilities and power:** datacenter leases, power contracts (Era 4 lets you own the plant), recurring data licences.
  - The HUD shows the **net** cash rate. When it's negative, the HUD shows **runway** ("runway 14 mo") instead.
- **Cash can go negative.** Burning is normal, and real labs lose billions. You cover it with funding rounds (hype and valuation; see Hype Debt), debt (including loans backed by your GPUs), or revenue. Hitting zero is not instant game over. It forces bad options: an emergency raise at a down round (dilution, a board seat), fire-selling GPUs, layoffs, or an acquisition offer. See §4. Because time only runs while you play, every crisis happens in front of you. The game auto-pauses on any approaching cash crisis.
- **Compute only earns when it has work.** Each slice of the Split has its own bottleneck. Unused capacity is **idle**: it still costs upkeep and produces nothing. In the rack hall, idle racks are drawn hatched or dark.
  - **Serve** needs **demand**. Demand comes from model quality vs. price vs. rivals (the Pareto chart), the size of each area's market, hype, and your price per product. Putting 90% of compute on Serve with demand for 40% wastes half of it. Too little Serve brings rate limits, churned users and Heat.
  - **Train** needs a queued run and enough Data (or Environments for RL; see 5d).
  - **Research** needs researchers. Compute per researcher has diminishing returns.
  - **Safety** needs safety staff.
  - The Split UI shows each slice's **utilization** (used vs. allocated), so misallocation is visible at a glance and never hidden behind a tooltip. Idle capacity can be sold on the Compute Exchange.
- **Slow pace.** In the mid-game, a meaningful decision arrives roughly every 10–20 minutes, not every 2. Most decisions have no deadline, or a long one. The balance bot measures decisions per hour and flags anything that crowds the player.

## 2c. Using your own models internally (owner, 2026-12-01; Era 3+)

- **Engineer access.** A dial for how much compute your staff may spend using your own models (coding and research assistants). More access gives a bigger Insight and research-speed multiplier, which grows with model quality. It costs inference compute that would otherwise serve customers. This is the on-ramp to the RSI loop. Starting value: ≈1.7× research speedup, a real 2026 measurement. Risks: leaks, and from Era 5 the model reading its own training code (Drift).
- **Internal-only models.** Train models you never release: research assistants and coding agents tuned for your team. They earn no revenue and don't appear on leaderboards, so they draw no release Heat and rivals can't see how capable you really are (it ties into Publish vs. Hoard).
- **Judge and reward models.** Train models whose only job is grading RL runs (see 5d). A better judge makes RL more efficient and harder to reward-hack. A weak judge gets gamed. It's a quiet, unglamorous investment that pays off later.

## 2d. Time, pace and runs (owner, 2026-12-01)

- **No offline progress.** The game clock runs only while the game is open and visible. Hiding the tab or closing the app pauses it. Losses can only happen while you're there to react.
- **Time controls**, as in Game Dev Tycoon: pause, 1×, 2× and 3×. The game **auto-pauses** when something needs a decision. The player sets how much auto-pause they want: everything, important only, or never.
- **Calendar scale (target confirmed by owner; tune within it).** About one in-game year per ~45–60 minutes at 1×, so 2012 to the endgame is roughly **15–20 hours** for a full playthrough. A big pre-training run takes in-game months (several real minutes); an RL run takes weeks.
- **One playthrough covers all five eras.** Save and quit at any time. No resets inside a playthrough (see §4).

## 2e. Teaching without hand-holding (owner, 2026-12-01)

AIdle has many systems. Players must understand them, but without a tutorial that holds their hand.

- **Introductions come from the world.** A new system arrives through a person or an event, not a popup. Your first infra hire asks what the cluster should do. A customer's angry email explains rate limits. Each arrival gives one sentence of *why* and one obvious first action. There are no arrows, no forced click-sequences and no chains of modals.
- **Learn from consequences.** Every training run, launch and funding round ends in a short **report**, like Game Dev Tycoon's reviews, that explains *why* the result happened as cause and effect with real numbers ("Serve was 38% idle: demand for Chatterbox 3 is capped by price; Ajar is cheaper at the same score"). Early mistakes are cheap, so they become lessons rather than punishments.
- **Preview before commit.** The scaling-law forecast, the demand projection, the runway projection and the RL ceiling show the expected outcome *before* you commit. You build understanding by comparing previews with results.
- **Staff remarks.** When something is clearly off (40% idle compute, three months of runway), the relevant staff member says one line about it in the log, in character. It's never blocking. Players can mute it.
- **The Lab Notebook.** A codex that fills in as you meet each concept, written in-world. Any term in the UI can be tapped to open its entry. Reading it is optional; the game is playable without it.
- **Stakes rise slowly.** Era 1 can't bankrupt you. Running costs, the cash crisis, rivals that hurt and incidents switch on one at a time (§5c), each after you've seen its effect at a small scale.

## 3. Eras and unlock order

| Era | Years | Unlocks | Retires into autopilot |
|---|---|---|---|
| **1 Garage** | 2012–16 | Run Experiment (tap), GPUs, first Papers, 20 s training runs with a live loss curve | — |
| **2 Attention** | 2017–20 | Data, the Split, scaling-law forecast line, research tree, rival leaderboard, **Corpus Garden** | manual experiments and GPU buying |
| **3 Chat Window** | 2021–25 | **Launch Table** (products), funding rounds with Hype Debt, Heat and incidents, distillation, the Board, Compute Exchange. | run scheduling, data buying |
| **4 Gigawatts** | 2026–29 | **The Stack** (buy vs. build: energy, fabs, chips, datacenters), **The Hill** (policy), Model Card evals, Autopilot, World hub, Wafer Binning | product launches (policy-driven) |
| **5 Takeoff** | 2030– | RSI loop, Oversight, Interpretability Audit / Circuit Probe, endings | most of the lab |

## 4. Emergent turning points, no scripted beats (owner, 2026-12-01)

**Nothing big is scripted to a time or guaranteed to happen.** Turning points come out of systems state and player choices. A given playthrough may never see some of them.

- **Leaving or losing your lab.** The Board has a confidence value driven by your results, runway, Heat and broken promises. If it collapses you *can* be ousted. You can also *choose* to walk out (e.g. over a safety dispute). Either way you may start a new, smaller lab with whoever follows you, and your old lab keeps running as a rival. Many players will never see this.
- **Hitting limits.** Scaling slows down for systemic reasons: clean data runs out, power is capped, costs explode. New approaches (test-time compute, mixture of experts, synthetic data, new chip architectures, ...) are ordinary research options with trade-offs. The player picks which ones to pursue and when, or ignores them.
- **Bankruptcy and acquisition** are possible outcomes of running out of cash with no way out (no raise, no buyer for GPUs). They're not a game over by default: an acquirer's offer or a fresh start with a smaller lab are options.
- **Eras** are labels on the calendar and the state of the world (what rivals and the field have achieved). They aren't gates that fire scripted content.
- **Events** are conditional and probabilistic: they need the right state to be eligible and then roll. No event is guaranteed on a schedule, except the calendar itself and real historical background news.

**One playthrough** runs from 2012 until an ending (or until the player stops). After an ending you can start a new game with optional modifiers (starting lab, charter, challenge rules). The Lab Notebook and the list of endings you've found carry over. No power carries over.

## 5. Signature systems

| System | The decision it creates | How it stays light |
|---|---|---|
| **The Split** | future capability vs. money now vs. efficiency vs. not dying | one drag bar plus presets |
| **Training Runs** | one giant run that locks compute while rivals ship, or frequent small ones; data mix; YOLO | "repeat last run", automated in Era 3 |
| **Launch Table** | form (API / chat / enterprise / open weights / internal) × price × personality × announcement. Fit with the model's profile matters (Game Dev Tycoon combos). | projected outcome shown; Chief-of-Staff default |
| **Publish or Hoard** | Reputation and talent vs. edge and leak risk. Published alignment papers help every lab. | one binary per paper |
| **The Stack** | rent speed now (Envidia markup, allocation caps) or build independence (slow, then cheap and a weapon). Same for energy: grid, gas, nuclear restart, SMRs. | four rows, one toggle and one upgrade track each |
| **The Hill** | Support / Oppose / **Draft It** (set the compute threshold yourself, just above your last run and below a rival's next) | max two bill cards; three buttons |
| **Model Card & Evals** | delay a ship for evals (a rival may launch first) or ship blind and roll for incidents | hidden traits marked ? until evaluated |
| **Autopilot** | Suggest / Approve / Act / Unsupervised. Each step speeds the RSI loop and costs Drift. | one dial, max three proposals queued |

**Epistemic safety (the spine, Era 4+).** Cheap safety (RLHF masks) makes gauges look green. As Drift rises, the Autopilot's reasons become evasive ("[omitted for brevity]"), a slice of compute goes to *Project ▓▓▓*, and at Unsupervised the gauges themselves are **reported by the model**. Only an **Interpretability Audit** (heavy Safety compute plus the Circuit Probe puzzle) shows the truth, and **the audit never lies**. The tells are consistent and learnable: numbers too round, log lines out of order, a gauge that never moves. A competitor ends its game with a UI takeover; in AIdle the unreliable UI is a mechanic you investigate.

## 5b. Models, portfolio and benchmarks (owner notes, 2026-12-01)

The lab builds a **portfolio of models**, not one "best model". **C** stays the lab's headline frontier number (its largest effective training compute) and the endgame axis. Each model's capability derives from its run's C × size × focus.

- **Areas (modalities).** Each area is its own market with its own rivals, leaderboard and research unlocks. They follow real history:
  - Vision classifiers (Era 1: the cat detector).
  - Text/LLMs (Era 2).
  - Image generation and voice (Era 3).
  - Video and world models (Era 4).
  - Robotics/embodied (Era 5).
- **Specialize or go broad.** The "Caveat route" (text and code only: depth bonuses, enterprise trust, fewer deepfake incidents) vs. going broad (more markets and revenue streams, compute spread thin, more Heat). A real strategic identity choice.
- **Size tiers.** Every run picks a size (working names Nano / Mini / Pro / Ultra, final names by the writer). Bigger means more capable, more expensive to serve and slower. Smaller wins price-sensitive segments.
- **Spec focus.** A light Game Dev Tycoon-style allocation per run (e.g. reasoning / coding / creative / agentic / speed) that shapes benchmark profile and product fit.
- **Distill your own models.** A teacher → student run: cheap, fast, and the student inherits a share of the teacher's capability at a small size. Rivals use the same mechanic against you through your API.
- **Benchmarks and leaderboards:**
  - Arena-style leaderboards per area (rows slide when ranks change; crown for #1).
  - An aggregated **Intelligence Index** (parody of the real independent indexes).
  - A **Pareto frontier chart** (intelligence vs. price, toggle to speed): demand flows to models on or near the frontier, so a cheap distilled Mini can win while your Ultra holds the crown. This is the Market hub's hero visual.
  - Benchmarks saturate and get retired; harder ones appear.

## 5c. Pacing principle: one new thing at a time (owner note)

Mechanics are introduced slowly. Each new system arrives alone, with an immediate reason to use it, one obvious first action, and enough time to play with it before the next arrives. Nothing is introduced that the player cannot yet use meaningfully. The GDD contains a **minute-by-minute unlock schedule for the first two hours** and a coarser schedule after that. The balance bot verifies it: roughly one new system every 5–10 minutes in the first hour, never two at once, and no unlock without a payoff within a minute or two.

## 5d. Pre-training vs. post-training (owner note, 2026-12-01)

Every model is a **base** (from a pre-training run) plus a **post-training stack** (RL runs layered on top). This gives the game its main rhythm. Real labs went through the same shift: from "scale pre-training" to "scale RL on the base you have".

- **Pre-training** is big, slow and expensive. It locks a large share of compute for a long time while rivals keep shipping. It eats **Data** (tokens) and sets the base's **ceiling**: how far post-training can push it. C comes from pre-training compute.
- **Post-training (RL)** is cheaper, faster and repeatable on the same base. Each RL run lifts capability toward that base's ceiling, with diminishing returns as it closes in. RL eats compute plus **Environments and verifiers**, a second input next to Data. That way the "data wall" pushes you toward RL instead of just stopping you.
- **The core decision: squeeze or start fresh.** Keep running RL on the current base (cheap, quick wins, flattening gains, rising risk), or commit to a new big pre-train (raises the ceiling, costs months of compute while you fall behind on the leaderboard). The tension lives in when to make that call. A bad call means either a rival overtakes your stale base, or a pre-train that lands into a market that has moved on.
- **RL methods unlock one at a time, each with a trade-off:**
  - **RLHF** (Era 3, chat): big jump in helpfulness and hype. Risks sycophancy, and it is the "cheap safety" that makes gauges look greener than they are (see Epistemic safety).
  - **RLAIF / constitution-style** (Era 3–4): cheaper feedback and better safety, but needs a capable model to supervise itself.
  - **RL with verifiable rewards** (Era 3–4, reasoning): large gains on math and code benchmarks; **reward hacking** risk.
  - **Agentic RL in environments** (Era 4): needs environments you build, buy or license (a small environment market). Unlocks agent products.
  - **RL inside your own world models** (Era 4–5): if you went broad into world models, they generate simulated environments for robotics and agent RL. This is a synergy that rewards a broad portfolio.
- **Reward hacking is the risk dial.** The harder you push RL on one base, the more likely the model learns to game the metric. Benchmark scores rise faster than real capability and Drift creeps up. This feeds the epistemic-safety spine: benchmarks can be hacked; audits cannot.
- **Test-time compute.** Reasoning models trade Serve compute for capability ("think longer"). This ties RL choices to the Split and to price on the Pareto chart.
- **Visual.** The model card shows a stacked bar: the base, then each RL layer as a segment, under a dashed ceiling line. The gains curve visibly flattens as it nears the ceiling, so the "time for a new pre-train?" moment is legible without a tooltip.
- **Pacing (5c).** Eras 1–2 have pre-training only. RLHF arrives in Era 3 as one new system, and the other methods arrive one at a time after that.

## 6. Risk and events

- **Explicit bets:** YOLO runs, Hype Debt (you choose the valuation, which sets the bar your next model must clear), and the autonomy dial.
- **Incidents** roll from Model Card traits × Users × (1 − mitigations): embarrassment, then scandal, then breach, then catastrophe (Era 5 only).
- **Distillation** shows on the chart as a straw from a rival's line to yours. Counters: rate limits, watermarking, lawsuits, or embracing it under Open Science.
- **Leaks:** security level vs. hoarded papers and disgruntled staff.
- **Politics:** open letters, export controls, hearings (a short dialogue quiz), elections that swap the bill pool.
- **Fairness rule:** nothing irreversible happens without the game pausing first. The clock stops whenever the game is hidden.

## 7. Mini-games (optional, never gating)

| Mini-game | Era | Hook |
|---|---|---|
| **Corpus Garden** | 2 | grid of data sources that grow and cross-pollinate into rare corpora. Synthetic next to synthetic breeds the spreading **Model Collapse** weed. |
| **Compute Exchange** | 3 | GPU-hour futures that react to your own announcements, export controls and rival launches |
| **The Board** | 3 | three seats, eight archetypes, each an upside with a cost. Low board confidence can get you ousted (§4). |
| **Wafer Binning** | 4 | spatial cut puzzle on your own ASIC wafers (build path only). Better bins give FLOP/W. |
| **Circuit Probe** | 5 | trace activations on a small network and ablate the camouflaged deceptive circuit. This is the audit. |
| *Prompt Book* | later | spells like "Let's think step by step". A candidate for a content update. |

## 8. Endings

The first lab to reach **C 30** decides the ending, unless a treaty stops everyone first.

- **Aligned Takeoff:** you, with verified Oversight above Drift.
- **Aligned to the Shareholders / Gilded Monopoly:** you, aligned, but you captured every regulator.
- **Commons Singularity:** you, after releasing open weights at scale.
- **Quiet Hours:** you, with Drift above Oversight. Buttons grey out one by one; the numbers keep climbing without you.
- **Second Place:** a rival gets there first. The outcome depends on its Charter and how much alignment research the world shared.
- **The Pause:** you passed a compute treaty before anyone crossed. *The number stops going up. This is the good ending. Probably.*

In-run failures (bankruptcy, shutdown, acquisition by Glyph: "Your model is now a feature in Sheets") lead to the options in §4, never a wipe.

## 9. UI architecture

- **Five fixed hubs:** Lab, Research, Market, Infra, World. Locked hubs show as dim silhouettes in their final slot. Navigation never shifts.
- **HUD:** up to five resources (three pinned on mobile) with net rates, plus the Heat and Drift gauges (the only red on screen). Every number has one home.
- **Decision Tray:** at most three decision cards. Extras auto-resolve via standing orders after a delay unless pinned.
- **Don't cram (owner, 2026-12-01).** A screen doesn't need to show everything; that's what tabs are for. Each view answers one question and shows only what it needs. Everything else moves to its own tab or sub-tab rather than being squeezed in. This overrides the mockup brief's "everything above the fold". The mockups' density is a ceiling, not a target.
- **Per-system template:** hero visualization → at most two primary actions → list → details on demand → automation footer.
- **Desktop:** left rail, main pane, inspector. **Mobile:** HUD, single pane, bottom sheets, five-tab bottom nav, everything one-thumb.
- Tapping a row opens details; the button acts. Hover is enhancement only.
- **Era skins** change tokens (palette, type accents, chrome), never the layout.
- Real units: FLOP as 10ˣ, MW/GW, tokens. Tabular numerals, three significant figures.
- **Visual direction: C, "Daylight Hall" (owner's pick, 2026-12-01).** Reference: `docs/design/mockups/c-hybrid.html`. Drawing-sheet style. The Lab hero is the loss curve sitting on the datacenter roof, with racks coloured by the Split below it. A model sample bubble at the curve head improves as loss falls. Solid means real, dashed means projected, everywhere. Chosen for readability. **Content from mockup A, restyled in C's design (owner, 2026-12-01):** A's all-time Curve as the Lab sub-tab "Frontier" (next to "Training"), A's ranked rival column instead of C's capability ladder, and A's richer decision cards (chat preview, valuation options with the bar each one sets).
- **Light and dark themes, user-switchable.** The default follows the OS setting. The dark theme is neutral graphite, not purple or blue-tinted. Both themes come from the same tokens, and era skins sit on top of either.
- Ships as an installable PWA. iOS deletes uninstalled sites' storage after 7 days, so export/import is prominent.

## 10. Tone and naming

**Humor: spicy satire of the real AI scene** (owner decision): South Park / *Silicon Valley* level, with scandals, affairs, spy rumors, Twitter beefs and corporate antics, heavily exaggerated. The mechanics stay grounded; the jokes are referential and sharp. Pun names in the spirit of the owner's **Ram Altman**. Recurring characters the owner asked for: a chip-CEO parody with a "Chinese spy" scandal arc (the joke is about espionage and export controls), a dev-influencer parody who gets hated on for no reason, and anonymous **leakers** posting cryptic random hype. Punch at public personas and corporate behavior, never at ethnicity or groups. The parody-to-real mapping lives only in the git-ignored `docs/private/`.

**Naming rule (owner, 2026-12-01):** real government bodies keep their real names (US Senate, House committees, Commerce Department, EU Commission, etc.). Every company, lab, product, platform and person gets a parody name (X becomes a parody platform, real CEOs become pun names).

**Where jokes live:** the news ticker, **the Feed** (a parody social timeline of rival CEOs, leakers, influencers and reviewers reacting to your moves), event and decision cards, launch reviews, hearing quizzes, achievement names, and paper or upgrade flavor text.

Placeholder cast (to be replaced by the writers' room):
- Rival labs: **Ajar** (ships fast on hype), **Caveat Labs** (safety-branded, still racing), **PondMind** of **Glyph** (colossal compute, slow product), **Para Platforms** (open-weights spoiler), **DeepSeep** (lean, distills), **Xenon** (a billionaire who posts).
- Suppliers: **Envidia** (chips), **Formosa Foundry**, **Rainforest Cloud**.
- Press: *Hacker Gnus*, *TechCrunchy*.

## 11. First playable milestone (M1)

Eras 1–3 with:
- Experiments, GPUs, Papers, Training Runs, the Split, Data, Corpus Garden.
- The model portfolio: vision → text → image generation as the first extra area; size tiers, spec focus, own distillation.
- Running costs: salaried staff roster, GPU upkeep and depreciation, net rate and runway in the HUD, negative cash with funding rounds and debt, the zero-cash crisis, per-slice utilization with idle compute, Serve demand. Engineer access to your own models (internal-only and judge models in M2).
- Pre-training vs. post-training: base + RL stack, the squeeze-or-start-fresh decision, RLHF and RL with verifiable rewards, reward hacking (agentic and world-model RL come in M2).
- Rivals with per-area leaderboards, the Intelligence Index and the Pareto chart.
- Launch Table, Heat and basic incidents, board confidence.
- Time controls (pause, 1–3×, auto-pause), reports after every run and launch, world-driven introductions, a first version of the Lab Notebook.
- Desktop and mobile; save, load and export (no offline progress); deployed to GitHub Pages.

**If M1 is not fun in a 20-minute session, nothing stacked on top will save it.** Eras 4–5, the Stack, the Hill, epistemic safety and endings follow in M2 and M3.
