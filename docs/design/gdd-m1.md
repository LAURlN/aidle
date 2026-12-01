# AIdle GDD: Milestone M1 (Eras 1–3, 2012–2025)

Status: **draft for owner review** (2026-12-01). Implements [direction.md](direction.md) §11. Where this file and direction.md disagree, direction.md wins; flag the conflict instead of guessing.

**Conventions**
- Every player-facing string here is a working label marked **[NEON]** (or covered by a "[NEON] names" note on a table). The writers replace all of them. No flavor text lives in this file.
- Ids (`snake_case`, in code font) are permanent (CLAUDE.md engine rule 9).
- Numbers are **starting values for the balance bot**, not final tuning. Change them in content, never in code.
- "Minute" means simulated minutes at 1× speed, which is what the balance bot measures.
- `σ(x) = 1/(1+e^(−x))`. `clamp(a,b,x)`. log means log₁₀ unless written ln.

---


> **Owner answers (2026-12-01), binding over anything below:**
> 1. **History is fully free.** The player can get ahead of real history without limit (e.g. trigger the chat boom in 2018). Market shifts, public mood, regulation and **era labels follow the state of the field** (the frontier C reached by anyone, which products exist), not the calendar date. Real dates only set the *default* pace that rivals follow when the player doesn't push them. Rivals react to the player's progress.
> 2. **Uneven calendar approved** (18 / 30 / 45 real min per in-game year for Eras 1–3, 80–90 for Eras 4–5). With free history, the "era" for this speed is the field-state era.
> 3. **In M1, ousting, bankruptcy and acquisition end the game** with an ending report and "New game". The restart-with-a-smaller-lab path comes in M2.
> 4. Cost growth ×1.12–1.15 applies to facility leases and new-GPU allocation tiers, not per GPU. (Manager decision.)
> 5. Fresh data is consumed by training; reused data counts at ¼. Open-weights and internal-only launches are deferred to M2. (Manager decision.)

## 1. Time scale

The calendar runs unevenly: early years are thin, so they pass fast.

| Segment | Years | Real min per in-game year (1×) | Real time | 1 in-game month ≈ | Cumulative |
|---|---|---|---|---|---|
| Era 1 Garage | 2012–2016 | 18 | 90 min | 1.5 min | 1 h 30 |
| Era 2 Attention | 2017–2020 | 30 | 120 min | 2.5 min | 3 h 30 |
| Era 3 Chat Window | 2021–2025 | 45 | 225 min | 3.75 min | **7 h 15** |
| Era 4 (M2) | 2026–2029 | 80 | 320 min | 6.7 min | 12 h 35 |
| Era 5 (M2/M3) | 2030–~2033 | 90 | ~270 min | 7.5 min | ~17 h |

- Players who use 2× and 3× finish sooner. We tune for 1× and expect a real mix to land around 0.7× those times.
- **Engine change (S1):** `CalendarDef` gains `segments: { fromYear, realMinPerYear }[]`. `gameDays(simSec)` becomes piecewise-linear and monotone. Add `dtYears(simSec, dt)`, the in-game years between `simSec` and `simSec+dt`. It is exact across segment boundaries.
- **Every rate in M1 is per in-game year** (cash $/yr, insight ✦/yr, data tokens/yr, hazards /yr). The economy integrates `rate × dtYears`. Compute is FLOP/s per **in-game** second, so a run accumulates `FLOP/s × dtYears × 31.536e6`. Retuning the calendar then rescales everything at once.
- The clock publishes a stat `time.year` (fractional, e.g. 2017.42) so conditions can name dates.
- Durations are authored in in-game days. Runs and deliveries store an absolute `endDay`, never a sim second.

| Thing | In-game duration | Real time at 1× |
|---|---|---|
| Era 1 training run | 7 / 14 / 28 days | 21 / 41 / 83 s |
| Era 2 pre-train | up to 90 days | up to 7.4 min |
| Era 3 pre-train | up to 180 days | up to 22 min |
| RL run (Era 3) | 5–30 days | 0.6–3.7 min |
| Hiring | 21–30 days | 1–4 min |
| GPU delivery | 3–180 days | seconds to 22 min |

---

## 2. Economy model

### 2.1 Cash flows (all $/in-game-year; the HUD shows them per month)

| Line | Formula | Owner |
|---|---|---|
| Product revenue `income.market` | Σ products: served tokens/yr × price | models (market) |
| Licensing `income.licensing` | `S_vision(t) × share_vision` (§2.7). Needs no serving compute. | models (market) |
| Rental `income.rental` | idle FLOP/s ÷ 1e15 × 8,760 × `spot(t)` × 0.5 | fleet |
| Payroll `cost.payroll` | Σ roles: heads × `salary_role` × `T(t)` | staff |
| Hardware `cost.hardware` | Σ cards: kW × 8,760 × `elec(t)` × PUE + 4 % × purchase price | fleet |
| Facilities `cost.facilities` | Σ leases (§5.2) | fleet |
| Data `cost.data` | Σ recurring licences (§5.8) | data |
| Interest `cost.interest` | `max(0, −cash) × rate(t)`; rate 9 % to 2021, 12 % from 2022 | finance |
| Depreciation (shown, **non-cash**) | Σ cards: drop in resale value. It lowers resale and the credit limit, not cash. | fleet |

- Talent index `T(t) = 1.18^(year−2012) × (1 + talent.pressure)`. Rival poaching raises `talent.pressure` (0–0.5), so everyone's salary rises at once.
- Electricity `elec(t)`: $0.12/kWh in the garage, $0.08 in facilities, rising linearly to $0.09 in 2025.
- One-off flows (GPU purchases, setup fees, recruiting fees, funding) change cash directly and are not part of the net rate.
- **Net** = Σ income − Σ cost. The HUD shows `net/mo`. When net < 0 it shows **runway** = `(cash + creditLimit) / (−net/12)` months instead.

### 2.2 Negative cash, credit and the crisis

- Cash below zero **is** the credit line, with interest on the negative balance.
- `creditLimit = 0.5 × fleet.resale + 0.5 × annual revenue`.
- The **crisis** fires when `cash < −creditLimit` and the `funding` unlock has fired. Before that, Era 1–2 cash may go negative with no interest and no crisis (direction §2e: Era 1 can't bankrupt you). When `funding` unlocks, a 90-day grace period starts.
- The crisis card (important, auto-pauses) offers whatever is possible:

| Choice | Requires | Effect |
|---|---|---|
| Emergency raise | `V_fair ≥ 2 × −cash` | down round at 0.5 × `V_fair`, 30 % dilution; a Vulture takes a seat; board −10 |
| Fire sale | owns cards | sell 25 % or 50 % of the fleet at 60 % of resale |
| Layoffs | staff ≥ 3 | cut 20 % or 40 % of staff; morale −15 / −30; Heat +3 / +6; 60-day grace |
| Accept acquisition | a big-tech rival exists | playthrough ends: outcome "Acquired" (see Q1) |
| (nothing possible) | — | outcome "Bankrupt" (see Q1) |

After any choice there are 30 days of grace before the crisis can fire again. The game auto-pauses at 60 and 30 days of runway (`important`).

### 2.3 Valuation, funding rounds and Hype Debt

`V_fair = 12 × annualRevenue + P(t) × rankF × hypeF + 0.5 × fleet.resale`

- Frontier premium `P(t)`, log-interpolated: 2014 $20M · 2016 $100M · 2018 $500M · 2020 $3B · 2022 $15B · 2023 $40B · 2025 $200B. Until the lab has a text model, use the vision gap and P × 0.1.
- `rankF = 10^(1.2 × clamp(−2, 0.5, lab.benchGap.text))`, where `benchGap` = your best benchmark capability minus the area's bar (§2.6). Being 1.0 behind gives ×0.06.
- `hypeF = 0.6 + 0.8 × hype/100`. Hype counts as 50 until the Hype gauge unlocks.

**Rounds (Era 2 `funding`).** Investors offer fixed terms: valuation = `V_fair`, 15 % dilution. At most one round every 270 days.

**Hype Debt (Era 3 `hype_debt`).** The player picks:
- **Valuation multiple k**: Conservative 0.8 · Fair 1.0 · Stretch 1.5 · Moonshot 2.5.
- **Dilution**: 10 / 15 / 20 / 25 %.
- Raise = dilution × k × `V_fair`.
- If k > 1, the round sets a **promise**: within 365 days, ship a text model whose benchmark capability is at least `W_text(t+1yr) + 0.3 × log₂(k)`. The bar shows as a dashed line on the Frontier chart and in Finance.
- Kept: board +10, hype +10.
- Missed: board −15 × log₂(k) − 5, hype −20, and the next round's `V_fair` × 0.7 for one year.
- Any round priced below the previous post-money is a **down round**: morale −10, board −10.
- Founder ownership starts at 100 % and multiplies by (1 − dilution) each round. It matters for ousting (§5.10).
- From Series A on, each round's lead investor takes a board seat (max 3). The player chooses between two offered leads (§5.10).

### 2.4 Compute, the Split and utilization

- Achieved compute: `compute.flops = peak × mfu × (1 − downtime)`.
  - `mfu = 0.25 + 0.15 × min(1, c) + research bonuses`, capped at 0.55.
  - Infra coverage `c = infra × gpusPerInfra(t) / accelerators`, with `gpusPerInfra` 50 (2012) → 200 (2017) → 500 (2020) → 1,000 (2025).
  - `downtime = 6 % × (1 − min(1, c))`.
- **Era 1 (no Split yet):** a running training job takes all compute. Otherwise compute runs experiments (§2.8). This is the first, implicit version of idle capacity.
- **Split (Era 2+):** four shares that sum to 1. `split.alloc.<s> = compute.flops × share_s`. Presets: Train push 70/20/10/0, Balanced 40/30/25/5, Cash 15/70/10/5.

| Slice | Demand stat (FLOP/s) | Demand rule |
|---|---|---|
| train | `train.demand` | `min(alloc, clusterCap × achieved per card)` while a job runs, else 0. `cluster.cap` (§5.4) limits the cards one job can use; the rest sits idle. |
| serve | `serve.demand` | Σ products' demand tokens/s × FLOP/token + `serve.internal` (engineer access) |
| research | `research.demand` | researchers × `c_need(t)`, where `c_need` = 2e13 (2017) · 1e14 (2020) · 1e15 (2023) · 3e15 (2025) |
| safety | `safety.demand` | safety staff × 0.5 × `c_need(t)` |

- `used_s = min(alloc_s, demand_s)` and `util_s = used_s / alloc_s`. Idle = alloc − used. Idle compute still pays upkeep.
- Rent-out (Era 3): idle compute earns `income.rental`. Spot price `spot(t)` in $ per achieved PFLOP/s-hour: 2016 150 · 2018 60 · 2020 30 · 2022 20 · 2023 25 (shortage) · 2024 10 · 2025 6.

### 2.5 C and capability

**Pre-training run.**
- `F` = raw FLOP accumulated from `train.used`. Normal runs spend 20 % of it on ablations; a YOLO run skips them.
- `runC = log₁₀(F × 0.8 × algo_area × data.quality) − dataPenalty + noise`
  - `algo_area` = product of research multipliers for that area, frozen at run start.
  - `data.quality` ∈ [0.8, 1.5] (§5.8).
  - `noise`: seeded run-to-run variance drawn via `ctx.rng` when the job is queued (zero mean, σ = 0.10 C, mild right skew `0.20`; YOLO runs scale spread ×1.8). Stored on the job/model as an input; the scaling-law forecast line stays at the expected value while the planner previews a 10th–90th percentile range.
- Data need: `D_need = sqrt(3.33 × F) × dataMult_size` tokens. Vision runs use public sets and need no Data.
  - Have = fresh + ¼ × reused (`data_seen`).
  - If have < need: `dataPenalty = 0.5 × log₁₀(need/have)`.
  - A run consumes fresh tokens first; whatever it consumed moves to `data_seen`.
- **Lab C** (HUD headline) = the highest `runC` of any non-distilled model.
- The loss curve is display only: `loss(C) = 1.69 + 8 × 10^(−0.12 × (C − 15))`. A dashed forecast line appears once `scaling_laws` is researched.

**Model capability** (log space, comparable with C):

| Term | Value |
|---|---|
| base | `runC + sizeOffset` (§5.5) |
| ceiling (hidden) | `base + H`; `H = ceiling.headroom × headroomMult`, where `ceiling.headroom` = 0.8 (+0.2 per post-training paper) and `headroomMult` is drawn per model from a lognormal distribution (mean ×2.0, spread ±40 %) and stored as an input. Never shown in the UI. |
| RL gain | `min(gap, gap × (1 − e^(−eff × share)) × rlNoise)`, with `gap = methodCeiling − current`, `methodCeiling = base + H × methodShare`, `share = F_rl / 10^runC`, and `rlNoise` lognormal (mean 1, σ = 0.15) |
| reward hack | `hack = gain × hackiness × (1 + 2 × closed²) × (1 − 0.5 × safety.coverage) × rl.hackMult`, where `closed = (cur − base) / H` |
| bench capability | `base + Σ gain` (what benchmarks and leaderboards see) |
| real capability | `base + Σ (gain − hack)` (what customers, demand and incidents see) |

| RL method | Unlock | eff | methodShare | hackiness | Side effects |
|---|---|---|---|---|---|
| `rlhf` | `rlhf` (Era 3) | 5 | 0.6 | 0.22 | Enables the Chat and Enterprise forms. First layer: model risk × 0.6. Sycophancy +1 per layer. |
| `rlvr` | `rlvr` (Era 3) | 4 | 1.0 | 0.38 | +0.3 focusAdj on reasoning and coding benchmarks |

RL intensity: Light 2 %, Standard 6 %, Heavy 15 % of `10^runC`. A run takes `F_rl / train.used` seconds. Tuned so the first 1–2 RL runs on a good base beat a comparable pre-train, then diminish; players discover each base's room from observed gains. Only one train job runs at a time until the node `job_scheduler` allows two.

**Distillation (Era 3).**
- The student must be a smaller size tier than its teacher.
- `student base = teacher real capability + gap_size + noise` (σ = 0.06 C), with gap: Pro −0.15, Mini −0.35, Nano −0.8.
- Cost: 3 % of the teacher's `10^runC` in compute; no data.
- The student keeps the teacher's focus, has hidden ceiling `base + 0.5 × H`, and does not raise lab C.
- This replaces the M0 stub `DISTILL_SHARE`.

**Focus.** Shares over `reasoning`, `coding`, `creative`, `agentic`, `speed`.
- Benchmark adjustment: `focusAdj_b = 0.6 × (share_axis(b) − 0.2)`.
- Speed: FLOP/token × (1 − 0.5 × share_speed).
- Product fit: §2.7.

### 2.6 Benchmarks, Intelligence Index, world bar, launch score

- **World standard `W_area(t)`** is a piecewise-linear table (§5.6). It stands in for what the field ships, even if rivals lag.
- **Bar** `bar_area(t) = max(W_area(t), best rival bench capability in the area)`.
- **Benchmark score** for model m on benchmark b: `100 × σ((bench_m + focusAdj_b − mid_b) / w_b)`.
- **Intelligence Index (II)** = mean score over the four newest active text benchmarks.
  - A benchmark retires when any model scores ≥ 95 on it, and the next one in §5.6 activates.
  - Each change bumps the **index version** ("Index v3"). The chart says so.
- **Arena score** (per-area leaderboards) = `round(1000 + 120 × (bench − 20))`.
- **Launch score** (review, 1–10) = `clamp(1, 10, 7 + 4 × (bench − bar))`, then +0.5 for Budget pricing and −0.5 for Premium.

### 2.7 Demand, serving, market share and Pareto

Each **segment** s (§5.5) has a potential spend `S_s(t)` ($/yr at its reference price), a reference price `Pref_s` ($/M tokens) and an adoption threshold `q0_s`.

- **Adoption:** `A_s = σ((Q_best_s − q0_s) / 0.4)`. `Q_best_s` is the best *real* capability any lab currently sells in s.
  - The consumer-chat boom is therefore emergent: it starts when anyone, rival or player, ships an RLHF'd chat model above about 24.5. It is not dated.
- **Utility** of product p (yours or a rival's):

  `U_p = a_s × tanh((q_p − bar_s) / 0.6) − b_s × log₁₀(P_p / Pref_s) + 0.6 × (hype_p − 50)/50 + fit_p + polish_p + penalties`

  The outside option has U₀ = 0. `share_p = e^U_p / (1 + Σ e^U_j)`.
- **Product hype** `hype_p` = lab hype + launch bonus `4 × (score − 6)`, which halves every 90 days.
- **Fit:** `fit = form×segment value (§5.5) + 1.5 × (share_focus(seg) − 0.25)`.
- **Polish:** `polish = −0.5 × (1 − min(1, productStaff / (2 × liveProducts)))`.
- **Demand:** tokens/yr `= S_s × A_s × share_p / Pref_s`. Revenue = served × P.
- **Serving:**
  - `FLOP/token = 2 × sqrt(10^runC / 120) × N_size × (1 − 0.5 × share_speed) × serve.eff`
  - Serve capacity is split across products in proportion to their demand.
  - Served fraction `f = min(1, serve.used / serve.demand)`.
  - Unserved demand is rate-limited: hype −0.5/mo and (Chat) Heat +0.3/mo per 10 % unserved.
- **Gross margin** shown per product = `1 − costPerToken / P`, where `costPerToken` = (hardware and facility cost per achieved FLOP/s-year) × FLOP/token ÷ tokens per FLOP/s-year.
- **Market share** = your revenue in s ÷ all revenue in s. Rivals are assumed fully served.
- **Pareto chart** (Market hero):
  - Axes: x = price per M tokens (log), y = II. A toggle switches x to speed (tokens/s ∝ 1/(FLOP/token)).
  - Frontier = the upper hull: the best II at or below each price.
  - Each product shows Δ-to-frontier and its share. No extra rule moves demand toward the frontier; the logit does that.
  - A rival distilling your API shows as a straw line (§5.7).
- **Price check:** a monopolist's best price under this logit is about 2.5 × Pref (b = 3). Rivals compress it.

### 2.8 Insight

- `insight.rate` (✦/yr) = `Y(t) × n^0.85 × M_team × (0.4 + 0.6 × u_research) × morale_f × research.mult`
  - `Y(t) = 150 × 1.45^(year−2012)`: "field maturity", shown as its own line in the breakdown.
  - `n` = researchers. `M_team` = +10 % at 10/25/50/100/250 heads.
  - `u_research` = `util_research`. Before the Split it counts as 1.
- Era 1 idle experiments add `100 × (idleFLOP/s / 4.5e11)^0.5` ✦/yr while no picked experiment is running.
- Picked Era 1 experiments (`content.experiments`): the player picks one of 2–3 offered cards to run on the lab's GPU (pauses while a training run uses the GPU). Completion grants `insight × experiment.yield` ✦ and refreshes the offer. Both picked and spare-compute experiments retire when the Split arrives.
- **Engineer access** a ∈ [0, 1]:
  - Speedup: `research.mult × (1 + a × 0.7 × clamp(0, 1.5, (bestRealText − 24.5) / 2))`. At about 26.7 that is roughly 1.7×.
  - Cost: `serve.internal = a × staffTotal × 3.65e8 tokens/yr × FLOP/token(best internal)`, converted to FLOP/s.
  - Risk: leak hazard `0.3 × a × (1 − security)` per year.

### 2.9 Staff and morale

- Salary = `base_role × T(t)` (§5.3).
- Recruiting fee = `0.25 × salary × 1.07^(heads_role / 25)`.
- Morale m ∈ [0, 100] drifts toward its target with a 90-day half-life.
  - Target = `70 + 5 × [#1 in any area] − 10 × [cash < 0] − 5 × [Heat > 60] + event mods`.
  - A layoff applies −15 that decays over 180 days.
- `morale_f = 0.7 + 0.6 × m / 100`.
- Attrition hazard per head per year = `0.05 × (1 + 3 × max(0, 50 − m) / 50) + 0.1 × talent.pressure`.

---

## 3. M1 systems

Each block: purpose · state · actions · formulas (§2) · what the player sees · in-world intro · report. Coupling runs only through the stats named; the full contract is in §7.1.

### 3.1 Clock (`clock`, extend)
- **Purpose:** calendar and time controls.
- **State:** unchanged, plus calendar segments in content.
- **Publishes:** `time.year`.
- **UI:** HUD date, era label from `time.year`, and an era-change toast that also announces which busywork retires (direction pillar 3).

### 3.2 Finance (`finance`, new)
- **Purpose:** net rate, runway, credit, rounds, Hype Debt, crisis.
- **State:** `rounds[] {day, raised, post, k, dilution, lead, promise?: {bar, dueDay, kept?}}`, `ownership`, `graceUntilDay`, `lastPost`.
- **Actions:**
  - `finance/raise {k, dilution, lead}`
  - `finance/acceptOffer` (Era 2 fixed terms)
- **Formulas:** §2.1–2.3.
- **Reads:** `income.*`, `cost.*`, `fleet.resale`, `lab.benchGap.text`, the hype resource.
- **Publishes:** `cost.interest`, `finance.creditLimit`, `finance.valuation`, `finance.overLimit` (0/1), `finance.runwayMo`.
- **UI:** Market › Finance.
  - Hero: cash line, solid for the past and dashed for the projection, with the credit floor drawn as a band.
  - Below it: P&L by line (each a `<Tip>` breakdown), the round builder (k × dilution grid showing raise, ownership after, and the bar each choice sets), and open promises.
  - HUD: net/mo, or runway in months when net is negative.
- **Intro:** an investor's call [NEON] when runway drops below 18 months or the first text model beats the bar.
- **Report:** **Funding report**: V_fair broken into revenue × 12, premium × rank × hype, and fleet; then dilution and the promise set.

### 3.3 Fleet (`fleet`, new)
- **Purpose:** buying, delivering, powering and retiring accelerators; leasing facilities; renting out idle compute.
- **State:** `lots[] {gen, count, boughtDay}`, `pending[] {gen, count, arriveDay}`, `facilities[] {tier, count, readyDay}`, `quota {gen: boughtThisQuarter}`, `rentOut`, `autopilot {on, targetUtil, budgetPerMo, retireAfterGens}`.
- **Actions:** `buy {gen, n}`, `sell {gen, n}`, `lease {tier}`, `release {tier}`, `setRentOut`, `setAutopilot`.
- **Formulas:**
  - Price × 1.15 per full quota block bought this quarter while the generation is under 12 months old (the allocation premium).
  - Delivery after the generation's lead time.
  - Installing needs free kW.
  - Resale = `price × 0.7^age × (0.6 if a newer generation exists)`.
- **Publishes:** `compute.peak`, `compute.flops`, `compute.accelerators`, `fleet.kw`, `facility.kwCap`, `cost.hardware`, `cost.facilities`, `fleet.resale`, `fleet.depreciation`, `income.rental`. Reads `compute.mfu`.
- **UI:** Infra hub.
  - Fleet: hero is the rack hall. Cards are drawn per lot, coloured by the Split, with idle ones hatched. List rows by generation show FLOP/W, upkeep and resale.
  - Facilities: hero is a kW meter (used vs. cap). Rows per lease.
  - Exchange (Era 3): rent-out toggle and spot price.
- **Intro:** a hardware-forum post [NEON] says a second card halves run time. Later, the garage breaker trips when it is 90 % full.
- **Report:** none of its own. Deliveries and generation launches go to the log and ticker.

### 3.4 Compute / the Split (`compute`, extend)
- **State:** shares (exists), plus `preset`.
- **Publishes:** `split.alloc.<slice>` from its slice.
- **UI:** Infra › Compute. Hero: one horizontal drag bar with four segments. Each segment shows allocated vs. used, hatched where idle, and a % utilization label plus glyph, never colour alone. Preset chips sit below.
- **Visibility:** slices appear one at a time: train and research with `split`, serve with `launch_table`, safety with `safety`.
- **Intro:** the first infra engineer [NEON] arrives and asks what the cluster should do.

### 3.5 Research (`research`, new)
- **Purpose:** insight, picked Era 1 experiments, papers, engineer access.
- **State:** `done {nodeId: day}`, `access` (0–1), `offered[]`, `active {id, days, progress}`, `completed`.
- **Actions:** `startExperiment {id}`, `cancelExperiment`, `buy {node}`, `setAccess {a}`.
- **Formulas:**
  - §2.8.
  - Node cost = `cost × 2^max(0, histYear − year)`, so researching ahead of history is allowed but pricey.
  - Node effects are ModSpecs plus flags (`research.<id>`).
- **Publishes:** `insight.rate`, `algo.eff.<area>`, the mfu bonus into `compute.mfu`, `serve.eff`, `cluster.cap`, `ceiling.headroom`, `rl.hackMult`, `incident.mult`, `research.mult`, `serve.internal`, `security`.
- **UI:** Research hub.
  - Papers: tiered list on mobile, DAG at ≥1024 px. Light flows along edges to newly available nodes. Each node row shows cost, effect and historical year.
  - Talent tab hosts the access dial from `engineer_access`.
- **Intro:** the advisor [NEON] emails a preprint.
- **Report:** none. A paper's effect shows in the next run's forecast.

### 3.6 Staff (`staff`, extend)
- **Purpose:** the roster, talent market, morale and attrition.
- **State:** add `morale`, `layoffShock {amount, day}`, `feesPaid`.
- **Actions:** `hire {role, count}` (count 1/5/10 by era), `layoff`.
- **Formulas:** §2.9. Roles unlock one at a time (§5.3).
- **Publishes:** `staff.<role>`, `staff.total`, `staff.morale`, `cost.payroll`. Reads `talent.pressure`.
  - Infra headcount feeds `compute.mfu` through the coverage formula in §2.4. Fleet computes it, reading `staff.infra`.
- **UI:** Research › Talent.
  - Hero: headcount stacked by role over time, with a morale line.
  - Rows per role: heads, pending hires with ETA, salary at market, the next team milestone.
- **Intros:** a grad-student email [NEON] for the first researcher; first infra hire at `split`; product lead at `launch_table`; safety lead after the first incident.

### 3.7 Models: portfolio, training, market, rivals (`models`, extend; one system, several files)

All of these live in one system because training, products and rivals read each other's state every tick (D13 already puts rivals in this slice). Files and owners are listed in §7.2.

| Part | State | Actions | UI |
|---|---|---|---|
| **Training** | `queue[] {kind: pretrain\|rl\|distill\|synth, cfg, F, F_target, endDay, yolo, noise, headroomMult}` (max 3), `lastCfg`, `autopilot {repeat, rlToClosed}` | `queueRun`, `cancel`, `reorder`, `repeatLast`, `setAutopilot` | Lab › Training. Hero: the loss curve on the datacenter roof, dashed expected forecast, checkpoint pips and a sample bubble whose tier follows the current C. Plan a run: run-type switcher (`Pre-train`, plus `Post-train (RL)` and `Distil` once unlocked); area picker always visible with disabled locked areas and data-driven unlock requirements; size, focus (5 sliders), length, YOLO. Previews show fuzzy C/gain ranges, data need vs. have, ETA, bar at ETA. |
| **Portfolio** | `list[]` as in D13 (with `headroomMult` and `noise`), plus `traits {risk, syco}`, `internal`, `reports[]` (last 20) | `rename`, `retire` | Lab › Models: before RL unlocks, clean base/benchmark cards with no RL chrome; after RL unlocks, stacked bar (base plus RL layers on a fixed visual scale; hidden ceiling never shown) and benchmark chips. Model details reuse the RL and Distil planner forms as a shortcut. Lab › Frontier: all-time C vs. year with W, rivals and promise bars. |
| **Market** | `products[] {id, model, form, segment[], priceBand, personality, announce, launchedDay, score}`, transient `flows` | `launch`, `reprice`, `unlaunch` | Market › Products: Launch Table (preview: demand, FLOP/s needed, revenue/mo, margin, incident odds), live products with served %. Market › Contracts (Era 1 licensing). |
| **Rivals and bench** | `rivals.<area>[]` (D13), `rivalState {lab: {nextDay, lastCap}}`, `benchActive[]`, `indexVersion` | — | Market › Rivals. Hero: Pareto chart. Per-area leaderboards (rows slide; crown at #1; days at #1). |

- **Publishes:** `lab.c`, `lab.bestReal.<area>`, `lab.bench.<area>`, `lab.benchGap.<area>`, `models.count`, `train.demand`, `serve.demand`, `income.market`, `income.licensing`, `users.tokens`, `risk.incidentRate`, `talent.pressure`, `bar.<area>`, `hype.launchDelta` (one-shot), `market.share.text`.
- **Reads:** `split.alloc.*`, `algo.eff.*`, `data.quality`, `ceiling.headroom`, `cluster.cap`, `serve.eff`, `serve.internal`, `rl.hackMult`, `safety.coverage`, `heat`, `hype`.
- **Reports:**
  - **Run report:** runC; FLOP and average utilization; algo ×; data fresh/reused/penalty; size offset; forecast Δ with lucky/unlucky seed note ("+0.07 over forecast: a lucky seed" [NEON]); launch-style score vs. bar; rank.
  - **RL report:** gain; hack share; benchmark vs. real; observed return trend against the previous run (never the hidden ceiling or % closed). When gain < 0.05, reads "the last run gained +0.04; returns are fading. Consider a new base." [NEON].
  - **Launch report** (30 days after launch): score; demand vs. capacity; frontier Δ; share; revenue/mo; hype Δ; incident odds.

### 3.8 Data (`data`, new)
- **Purpose:** tokens for text and image runs, licences, Corpus Garden.
- **State:** `webRemaining`, `crawls[] {arriveDay, tokens}`, `licences {source: count}`, `optIn`, `garden: (cell | null)[16]` (cell = `{source}` or `{weed}`), `synthShare`.
- **Resources:** `data` (fresh) and `data_seen` (reused).
- **Actions:** `crawl {fraction}`, `license {source}`, `cancel {source}`, `setOptIn`, `garden/move {from, to}`, `garden/weed {cell}`.
- **Formulas:**
  - A crawl takes 30 days and yields up to 25 % of `webRemaining`, at $1 per 1e9 tokens.
  - `webStock(t)`: 2017 3e12 · 2019 6e12 · 2021 1.5e13 · 2023 3e13 · 2025 5e13. `webRemaining = webStock(t) − crawled`.
  - Quality is the token-weighted mean of source quality × garden bonuses.
  - Synthetic share > 30 % multiplies quality by `(1 − (share − 0.3))`.
- **Corpus Garden:**
  - Active sources auto-place onto a 4×4 grid; one plot per licence unit or crawl batch. The default layout is fine, so the garden is optional.
  - Adjacency: Code + Science → +20 % yield and +0.05 quality ("math corpus"). News + Forum → +10 % chat fit. Books next to anything → +0.02 quality.
  - Two adjacent Synthetic plots spawn a Collapse weed (hazard 0.5/yr). A weed spreads to a neighbour at 0.3/yr, zeroes that plot and costs −0.03 quality until pulled ($ cost = one month of that plot's licence).
- **Publishes:** `data.quality`, `cost.data`, `data.synthShare`, `data.scrapedShare`.
- **UI:** Lab › Data. Hero: fresh vs. reused tokens against the next queued run's need (bar plus dashed need line). Then source rows, then the garden.
- **Intro:** the Transformer moment: text runs need tokens.

### 3.9 World (`world`, new): hype, Heat, incidents, board
- **State:** `board {seats: (archetype | null)[3], confidence, promisesBroken[] {day, weight}}`, `incidents[]` (last 20), `cooldowns`.
- **Resources (gauges):** `hype` and `heat`, 0–100.
- **Formulas:**
  - Hype drifts toward 30 with a 120-day half-life.
  - Heat drifts toward 0 with a 180-day half-life.
  - Incident rate per product per year = `base_form × (users.tokens_p / 1e13)^0.5 × risk_p × (1 − 0.6 × safety.coverage) × incident.mult`. `base_form`: API 0.5, Chat 1.5, Enterprise 0.3, Image 1.2.
  - Severity roll: embarrassment 70 %, scandal 25 %, breach 5 %. Scandal +5 % per +1 capability above 24.
  - Embarrassment: Heat +4, hype −2 (log only).
  - Scandal: Heat +12, hype −6, product utility −0.4 for 60 days, board −5 (decision card).
  - Breach: Heat +25, fine of 2 % of annual revenue, board −10, morale −5 (card).
  - `safety.coverage = min(1, safety.used / safety.need)`, with `safety.need = 0.03 × serve.demand + 0.02 × train.demand`. Models publishes the needs; world computes coverage from stats.
- **Board:** §5.10.
- **UI:** World hub.
  - Heat: gauge (the only red), sparkline annotated with incidents, and the sources of Heat.
  - Board: three seat cards and a confidence meter with its target arrow and breakdown.
  - Feed: the parody timeline (kit).
  - HUD shows Heat from `heat`, Hype from `hype_debt`.
- **Intros:** Heat comes from the press [NEON] after the first chat launch. The Board appears when the first lead investor takes a seat.
- **Report:** incident cards, and a board letter every quarter while confidence < 40.

### 3.10 Cross-cutting
- **Staff remarks:** see §5.11. One log line per rule, with a cooldown; the player can mute them; never blocking.
- **Lab Notebook:** `meta.notebook`. An entry unlocks when its concept first appears (§5.11). Any `<Term id>` in the UI opens it.
- **Era retirements:**
  - Era 2 start (`split`): the experiment picker retires into an "Experiments: Research slice" line.
  - `fleet_autopilot`: GPU buying becomes a policy line.
  - `run_autopilot`: run scheduling and data buying become policy lines with toggles.

---

## 4. Unlock schedule

Each row is one `content.unlocks` entry, fired strictly in order (D12).

- **Kind:** **S** = a new system (counts toward pacing); **x** = an extension of a known system (a new option or slice).
- **Engine change (S1):** add a condition `{ since: Id, sec: number }` (sim seconds since that unlock fired), so every trigger can enforce spacing.
- Unless noted, every row also requires `since previous ≥ 40 s` (first 8 minutes) or `≥ 240 s` (after that).

### 4.1 First two hours (minute by minute)

| Min | Date | id | K | Trigger | Introduced by [NEON] | First action → payoff |
|---|---|---|---|---|---|---|
| 0:00 | Jan 2012 | (start) | S | — | founder's note in the log | Pick an experiment card → runs on the GPU, pays +✦ on completion |
| 0:40 | Jan 2012 | `train_runs` | S | lifetime ✦ ≥ 8 | founder: "the GPU idles at night" | queue a 7-day vision run → live loss curve; done in 21 s |
| 1:40 | Feb | `models_tab` | S | `models.count ≥ 1` | run report | open the model card → C 17.2 vs. bar 17.0; C enters the HUD |
| 3:00 | Mar | `infra_hub` | S | since `models_tab` ≥ 60 s | forum post: a second card halves run time | buy a 2nd card ($500) → next run twice as fast |
| 7:00 | May | `research_hub` | S | lifetime ✦ ≥ 30 and accelerators ≥ 2 | advisor's preprint email | buy `relu_dropout` (20 ✦) → forecast C +0.08 |
| 12:00 | Aug | `market_hub` | S | `time.year ≥ 2012.55` or vision bench ≥ 17.5 | photo-sharing startup's email | sign the licence → income starts; HUD shows net/mo |
| 18:00 | Dec | `talent` | S | lifetime cash ≥ 15k | grad student's email | hire a researcher → ✦ rate ×3 within 30 days |
| 25:00 | Apr 2013 | `rivals_vision` | S | a rival vision release beats your best | ticker line about a rival's score | open the leaderboard; queue a run to retake #1 |
| 32:00 | Aug 2013 | `run_lengths` | x | accelerators ≥ 4 | founder's remark | queue a 14- or 28-day run → +0.3 / +0.6 C |
| 40:00 | Feb 2014 | `facilities` | S | facility kW ≥ 90 % (garage holds 10 cards) | the breaker trips (log) | lease the office → room for ~130 cards |
| 48:00 | Aug 2014 | `decisions` | S | lifetime cash ≥ 300k or vision #1 held 90 days | Glyph's acquisition offer (§5.9) | first decision card in the tray; choose |
| 56:00 | Feb 2015 | `world_hub` | S | `time.year ≥ 2015` and `decisions` fired | first Feed posts about the lab | read the Feed; the ticker starts |
| 65:00 | Aug 2015 | `fleet_gens` | x | a newer generation is out and you own ≥ 8 cards of an older one | infra remark about FLOP per watt | sell old cards → upkeep drops, shown in the breakdown |
| 78:00 | Apr 2016 | `cluster_scale` | x | node `parallel_sgd` researched | the run config shows "cluster cap 512" | lease a colo cage; plan a big run |
| 90:00 | Jan 2017 | — | | **Era 2.** The era toast announces the Split arriving soon. | | |
| 95:00 | Mar 2017 | `split` | S | `time.year ≥ 2017.1` and researchers ≥ 3 | the first infra hire asks what the cluster should do | drag the Split → research util %; the experiment picker retires |
| 105:00 | Jul 2017 | `text_area` | S | flag `research.transformer` | preprint ticker plus a researcher's remark | crawl the web (Data tab) and queue the first text run |
| 118:00 | Dec 2017 | `forecast` | S | flag `research.scaling_laws` | researcher's plot in the log | look at the dashed forecast; resize the run before committing |

Hour 1 has 12 rows (4 in the first 7 minutes, then one every 6–8 minutes). Hour 2 has 5 rows plus the era change.

### 4.2 After two hours (coarser)

| ~Min | ~Date | id | K | Trigger | Introduced by [NEON] | First action |
|---|---|---|---|---|---|---|
| 130 | Apr 2018 | `rivals_text` | S | a rival's text release | ticker | open the text leaderboard |
| 140 | Aug 2018 | `sizes_focus` | S | text models ≥ 2 | researcher remark: "smaller is cheaper to run" | train a Mini with a coding focus |
| 152 | Dec 2018 | `corpus_garden` | S | fresh data < next run's need, or a licence bought | data lead remark | rearrange the garden for a combo |
| 165 | May 2019 | `funding` | S | runway < 18 mo or text bench ≥ bar | investor's call | accept the offered round; the crisis rules switch on (90-day grace) |
| 180 | Oct 2019 | `launch_table` | S | text bench ≥ 21.5 and node `few_shot` | developers' emails asking for access | launch the API → Serve slice appears; first product staff |
| 195 | Apr 2020 | `pareto` | S | ≥ 1 rival API live | product lead's remark | read the Pareto chart; reprice |
| 205 | Jul 2020 | `fleet_autopilot` | x | Era 2 has ≥ 15 minutes left | infra lead offers to handle orders | set a target utilization and budget |
| 220 | Mar 2021 | `hype_debt` | S | second round available | lead investors pitching | pick a valuation; see the promise bar |
| 235 | Jul 2021 | `board` | S | the first lead investor takes a seat | seat card in the World hub | read the board breakdown |
| 255 | Feb 2022 | `rlhf` | S | flag `research.rlhf` | researcher demo in the log | RLHF a text model → Chat form unlocks |
| 268 | Jun 2022 | `heat` | S | first Chat launch, or users.tokens ≥ 1e12 | the press | read the Heat gauge |
| 283 | Oct 2022 | `safety` | S | first scandal, or `time.year ≥ 2022.9` | safety lead applies | hire safety staff; Safety slice appears |
| 300 | Feb 2023 | `distill` | S | serve util ≥ 90 % or a product's margin < 30 % | product lead remark | distill a Mini from your best model |
| 318 | Jul 2023 | `image_area` | S | flag `research.latent_diffusion` | ticker about image models | queue the first image run |
| 333 | Nov 2023 | `run_autopilot` | x | ≥ 6 runs done | ops remark | toggle repeat-last and auto-buy data |
| 345 | Mar 2024 | `engineer_access` | S | best real text ≥ 25.0 | engineers asking to use the model | set the access dial |
| 365 | Aug 2024 | `rlvr` | S | flag `research.rlvr` | researcher remark | RLVR run → watch the hack share |
| 385 | Feb 2025 | `exchange` | x | idle compute ≥ 20 % for 60 days | infra remark | turn on rent-out |
| 400 | May 2025 | `enterprise` | x | Heat < 60, safety coverage ≥ 0.3, an RLHF'd model | an enterprise buyer's email | launch the Enterprise form |
| 435 | Jan 2026 | — | | end of M1 content | | |

---

## 5. Content tables

### 5.1 Hardware generations ([NEON] names)

| id | Name | From | Peak FLOP/s | Price | kW all-in | Lead days | Quarterly quota (first 12 mo) |
|---|---|---|---|---|---|---|---|
| `gpu_g1` | Gaming card I | 2012.0 | 1.5e12 | $500 | 0.30 | 3 | — |
| `gpu_g2` | Gaming card II | 2013.4 | 4.5e12 | $1,000 | 0.30 | 7 | — |
| `gpu_g3` | Gaming card III | 2015.2 | 7e12 | $1,100 | 0.30 | 7 | — |
| `gpu_p` | Datacenter P | 2016.4 | 2.1e13 | $6,000 | 0.45 | 30 | 256 |
| `gpu_v` | Datacenter V | 2017.6 | 1.25e14 | $10,000 | 0.65 | 45 | 1,024 |
| `gpu_a` | Datacenter A | 2020.5 | 3.12e14 | $15,000 | 0.90 | 60 | 4,096 |
| `gpu_h` | Datacenter H | 2022.9 | 9.9e14 | $30,000 | 1.40 | 180, falling to 90 by 2024.5 | 4,096 |
| `gpu_h2` | Datacenter H+ | 2024.2 | 1.2e15 | $32,000 | 1.40 | 90 | 16,384 |
| `gpu_b` | Datacenter B | 2025.0 | 2.25e15 | $45,000 | 2.30 | 120 | 16,384 |

The lab starts with one `gpu_g1` and $40,000.

### 5.2 Facilities ([NEON] names)

The direction's ×1.12–1.15 asset growth applies here (see Q4): each extra lease of the same tier costs ×1.15.

| id | From | kW cap | Lease $/yr | Setup | Lead days | PUE |
|---|---|---|---|---|---|---|
| `garage` | start | 3 | 0 | 0 | 0 | 1.0 |
| `office` | 2013 | 40 | $60k | $20k | 30 | 1.3 |
| `colo_cage` | 2015 | 500 | $900k | $200k | 60 | 1.4 |
| `colo_suite` | 2017 | 5,000 | $9M | $2M | 90 | 1.3 |
| `dc_hall` | 2020 | 40,000 | $60M | $20M | 180 | 1.2 |
| `dc_campus` | 2023 | 300,000 | $400M | $150M | 365 | 1.15 |

### 5.3 Staff roles

| Role (id fixed) | Unlock | Base salary 2012 | Hire days | Output |
|---|---|---|---|---|
| `research` | `talent` | $90k | 30 | insight (§2.8), research demand |
| `infra` | `split` | $100k | 21 | mfu coverage and downtime (§2.4) |
| `product` | `launch_table` | $85k | 21 | polish (§2.7); live-product cap = 2 + ⌊product/5⌋ |
| `safety` | `safety` | $90k | 30 | safety demand, hence coverage |

### 5.4 Research nodes

Costs are in ✦; nodes researched early cost ×2 per year (§3.5). "algo" multiplies effective compute, and every node with "algo" also raises the forecast.

| id | Hist | Cost | Prereqs | Effects |
|---|---|---|---|---|
| `relu_dropout` | 2012 | 20 | — | algo ×1.2 (all areas) |
| `cuda_kernels` | 2012 | 40 | — | mfu +0.03 |
| `data_aug` | 2012 | 60 | relu_dropout | vision algo ×1.25 |
| `multi_gpu` | 2013 | 90 | cuda_kernels | cluster.cap 8 → 64 |
| `word_vectors` | 2013 | 120 | relu_dropout | insight +10 % |
| `deep_rl` | 2013 | 160 | word_vectors | hype seed: launch score +0.3 for vision |
| `adam` | 2014 | 220 | relu_dropout | algo ×1.15 |
| `gans` | 2014 | 300 | adam | image research branch visible |
| `attention` | 2014 | 450 | word_vectors | text algo ×1.2 (pre-applied) |
| `batchnorm` | 2015 | 500 | adam | algo ×1.1 |
| `resnet` | 2015 | 700 | batchnorm | vision algo ×1.5 |
| `knowledge_distill` | 2015 | 900 | resnet | prerequisite for `distill` |
| `parallel_sgd` | 2016 | 1,200 | multi_gpu | cluster.cap → 512 |
| `transformer` | 2017 | 1,800 | attention | **opens text**; text algo ×1.5 |
| `mixed_precision` | 2017 | 2,500 | parallel_sgd | mfu +0.04 |
| `pretraining` | 2018 | 4,000 | transformer | text algo ×1.15 |
| `scaling_laws` | 2018 | 5,000 | pretraining | **forecast line** |
| `model_parallel` | 2018 | 6,000 | mixed_precision | cluster.cap → 4,096 |
| `data_filtering` | 2019 | 8,000 | pretraining | data quality ×1.1 |
| `few_shot` | 2019 | 10,000 | scaling_laws | prerequisite for the API |
| `zero_sharding` | 2020 | 15,000 | model_parallel | cluster.cap → 32,768 |
| `code_models` | 2021 | 20,000 | few_shot | text_code segment; coding fit ×1.2 |
| `diffusion` | 2020 | 15,000 | gans | image algo ×1.3 |
| `clip` | 2021 | 20,000 | transformer, diffusion | image algo ×1.2 |
| `latent_diffusion` | 2022 | 35,000 | clip | **opens image** |
| `instruction_tuning` | 2021 | 25,000 | few_shot | Chat fit +0.2 |
| `rlhf` | 2022 | 40,000 | instruction_tuning | **RLHF** |
| `job_scheduler` | 2022 | 40,000 | zero_sharding | two concurrent train jobs |
| `moe` | 2021 | 50,000 | zero_sharding | text algo ×1.25; serve.eff ×0.7 |
| `chinchilla` | 2022 | 60,000 | scaling_laws | text algo ×1.3 |
| `flash_attention` | 2022 | 70,000 | mixed_precision | mfu +0.04 |
| `quantization` | 2022 | 60,000 | moe | serve.eff ×0.6 |
| `red_teaming` | 2022 | 50,000 | rlhf | incident.mult ×0.75 |
| `weight_security` | 2023 | 80,000 | red_teaming | security +0.5 |
| `synthetic_data` | 2023 | 100,000 | chinchilla | synthetic data source |
| `spec_decoding` | 2023 | 120,000 | quantization | serve.eff ×0.75 |
| `long_context` | 2023 | 150,000 | flash_attention | Enterprise fit +0.3 |
| `tool_use` | 2023 | 150,000 | code_models | agentic focus counts for text_code |
| `rlvr` | 2024 | 220,000 | rlhf, code_models | **RLVR** |
| `posttrain_headroom` | 2024 | 250,000 | rlvr | H +0.2 |
| `fp8` | 2024 | 300,000 | flash_attention | achieved ×1.4 |
| `cot_monitoring` | 2025 | 350,000 | rlvr | rl.hackMult ×0.6 |
| `multi_site` | 2025 | 400,000 | job_scheduler | cluster.cap → 200,000 |

### 5.5 Areas, segments, sizes, focus, Launch options

**Areas in M1:** `vision`, `text`, `image`. Voice and the rest arrive in M2. Data use: vision none; text and image as in §2.5.

**Size tiers** (replace the M0 values):

| id | Offset | Data need × | N × (serve) | Use |
|---|---|---|---|---|
| `nano` | −1.0 | 3.0 | 0.05 | price-sensitive segments |
| `mini` | −0.45 | 1.8 | 0.2 | |
| `pro` | 0 | 1.0 | 1.0 | |
| `ultra` | +0.25 | 0.7 | 3.0 | crown-chasing |

**Segments** (`S` in $/yr, log-interpolated between anchors):

| id | Area | Forms | S anchors | Pref $/M | q0 | a | b | Focus fit | Requires |
|---|---|---|---|---|---|---|---|---|---|
| `vision_lic` | vision | licence (auto) | 2012 $1M · 14 $8M · 16 $40M · 18 $70M · 20 $100M · 25 $150M | fixed | 16.5 | 3 | 0 | speed | `market_hub` |
| `text_api` | text | API | 2019 $5M · 20 $50M · 21 $300M · 23 $1.5B · 25 $8B | 20 | 21.5 | 3 | 3 | reasoning | `launch_table` |
| `text_chat` | text | Chat | 2021 $0.5B · 23 $2B · 25 $15B | 10 | 24.5 | 2.5 | 2.5 | creative | RLHF layer |
| `text_code` | text | API, Chat | 2021 $50M · 23 $0.5B · 25 $6B | 15 | 24.0 | 4 | 2 | coding (+agentic after `tool_use`) | `code_models` |
| `text_ent` | text | Enterprise | 2023 $0.5B · 25 $8B | 30 | 24.8 | 2.5 | 1.5 | reasoning | `enterprise` |
| `image_app` | image | API | 2022 $0.2B · 23 $1B · 25 $3B | 40 | 23.0 | 3 | 2.5 | creative | `image_area` |

**Launch options** ([NEON] labels):

| Field | Options → effect |
|---|---|
| Form × segment fit | API: api 0, code 0 · Chat: chat +0.3, code −0.2 · Enterprise: ent +0.3 |
| Price band | Budget 0.4 × Pref · Standard 1 × · Premium 2.5 × |
| Personality (Chat) | Cautious: U −0.2, risk ×0.6, Enterprise fit +0.2 · Balanced: 0 · Edgy: U +0.3, risk ×1.6, Heat +3 at launch |
| Announcement | Quiet: launch bonus ×0.5 · Event: $ = 1 % of `V_fair`, ×1 · Tour: 4 %, ×1.8; if score < 7, hype −15 and board −5 |

### 5.6 World standard and benchmarks

**`W_area(t)`** (effective capability; anchors from ai-landscape.md §1.0):

| Area | Anchors (year: W) |
|---|---|
| vision | 2012.0: 17.0 · 2012.7: 17.7 · 2013: 18.3 · 2014: 19.2 · 2015: 20.0 · 2016: 20.6 · 2017: 21.0 · 2020: 21.5 · 2025: 22.0 |
| text | 2017.5: 19.3 · 2018.5: 20.5 · 2019.2: 21.3 · 2020.4: 23.5 · 2021.5: 24.0 · 2022.3: 24.4 · 2023.2: 25.3 · 2024.0: 25.7 · 2025.0: 26.3 · 2025.9: 26.8 |
| image | 2014: 18.0 · 2018: 20.5 · 2021: 22.5 · 2022.6: 23.5 · 2023.5: 24.0 · 2025: 24.8 |

**Benchmarks** ([NEON] parody names; activation = the year listed, or the retirement of an earlier one, whichever comes later):

| id | Area | Axis | mid | w | From |
|---|---|---|---|---|---|
| `b_imagenet` | vision | speed | 18.0 | 0.5 | 2012 |
| `b_reading` | text | reasoning | 20.5 | 0.5 | 2018 |
| `b_trivia` | text | reasoning | 22.5 | 0.6 | 2019 |
| `b_knowledge` | text | reasoning | 24.0 | 0.6 | 2020 |
| `b_code` | text | coding | 24.5 | 0.5 | 2021 |
| `b_gradeschool_math` | text | reasoning | 24.8 | 0.5 | 2021 |
| `b_grad_science` | text | reasoning | 26.0 | 0.5 | 2023 |
| `b_comp_math` | text | reasoning | 26.0 | 0.4 | 2024 |
| `b_swe_agent` | text | agentic | 26.3 | 0.5 | 2024 |
| `b_last_exam` | text | reasoning | 27.5 | 0.6 | 2025 |
| `b_image_arena` | image | creative | 23.0 | 0.6 | 2021 |

### 5.7 Rivals (placeholder names from direction §10)

Rivals are not full AIs. Each one releases a model every `cadence` days (±20 %) in each of its areas, at capability `W(t) + offset + N(0, σ)`.
- **Aggression:** if you lead an area by more than 0.2, their cadence × (1 − 0.3·aggr) and offset + 0.15·aggr.
- **Price:** `Pref × priceMult`, falling 30 % per year of model age.
- **Bench bias** adds to their benchmark capability only.

| id | Archetype | Areas (entry year) | offset | σ | cadence | priceMult | aggr | Personality | Special |
|---|---|---|---|---|---|---|---|---|---|
| `uni_team` | academic | vision 2012 | 0.0 | 0.2 | 365 | free | 0.5 | — | publishes; leaves the leaderboard in 2016 |
| `pondmind` | big tech (Glyph) | vision 2012, text 2018, image 2022 | −0.1 | 0.15 | 240 | 1.0 | 0.3 | Cautious | acquirer; Chat form only from 2023 |
| `ajar` | product-first | text 2018, image 2021 | +0.1 | 0.15 | 180 | 1.2 | 0.8 | Balanced | first chat entry possible 2022.8; 40 % chance to launch within 14 days of your launch |
| `para` | open weights | vision 2013, text 2023 | −0.4 | 0.2 | 200 | 0.2 | 0.4 | — | each release: Pref × 0.85 in its segments for 180 days |
| `caveat` | safety-branded | text 2022 | 0.0 | 0.1 | 240 | 1.3 | 0.5 | Cautious | Enterprise fit +0.3; incident rate × 0.5 |
| `deepseep` | lean distiller | text 2023 | −0.3 | 0.2 | 150 | 0.15 | 0.6 | — | **distills your API**: +0.3 if your top API model leads and node `weight_security` is missing; shown as a straw on Pareto |
| `xenon` | maximalist | text 2023, image 2024 | −0.1 | 0.3 | 200 | 1.0 | 0.9 | Edgy | bench bias +0.1; talent.pressure +0.15 for 1 yr per release |

`talent.pressure` = Σ active poaching pulses (each +0.1 for 1 year, from rival releases flagged poach) plus Xenon's. Capped at 0.5.

### 5.8 Data sources

| id | From | Yield | Cost | Quality | Notes |
|---|---|---|---|---|---|
| `public_sets` | start | — | free | 1.0 | vision only |
| `web_crawl` | `text_area` | ≤ 25 % of webRemaining per crawl | $1/1e9 tok | 0.9 | counts toward `data.scrapedShare` |
| `code_repos` | 2019 | 2e11/yr | $15M/yr | 1.1 | coding fit +0.1 |
| `forum_licence` | 2019 | 3e11/yr | $20M/yr | 1.15 | |
| `news_licence` | 2020 | 1e11/yr | $30M/yr | 1.2 | |
| `science_licence` | 2020 | 1e11/yr | $25M/yr | 1.2 | |
| `book_scans` | 2021 | 5e11 one-off | $300M | 1.25 | |
| `user_optin` | first Chat | 1 % of served tokens | Heat +1/yr while on | 1.0 | toggle |
| `synthetic` | `synthetic_data` | job: 1e12 tok per 1e22 FLOP | train compute | 1.0 | needs a teacher with bench ≥ bar − 0.5; collapse rule §3.8 |

### 5.9 Events

All titles and text are [NEON]. `rate` = fires per sim hour while `when` holds. Card effects that need a system action use **request flags** (§7.1).

| id | When | rate/h | Once/cd | Choices → effects | Imp. | Default |
|---|---|---|---|---|---|---|
| `ev_glyph_offer` | `decisions` fired, year < 2016 | 3 | once | Decline: morale +5 · Partnership: +$2M; pondmind offset +0.1 in vision · Sell: outcome Acquired (Q1) | yes | Decline |
| `ev_angel` | year < 2016, runway < 6 mo | 1 | cd 1 yr | Accept: +$1M, ownership −10 % · Decline | no | Accept |
| `ev_conference` | `world_hub`, year < 2018 | 0.5 | cd 1 yr | Present: −✦ 10 %, launch bonus +0.5 for 1 yr · Skip | no | Skip |
| `ev_loss_spike` | train job running; YOLO ×4 | 0.4 | per run | Roll back: lose 15 % of progress · Push on: 50 % chance of −0.2 runC | yes | Roll back |
| `ev_gpu_boom` | year in [2017.5, 2018.5] or [2021, 2022] | 0.5 | once each | Buy now: lock today's price for 1 quota · Wait: prices ×1.5 for 180 days | no | Wait |
| `ev_poach` | researchers ≥ 5 | 0.4 | cd 180 d | Counter: one-off 0.5 × salary × 3 · Let go: −1 researcher, a rival's next release +0.05 | no | Let go |
| `ev_staged_release` | unreleased text model ≥ bar + 0.2, year ≥ 2018.5 | 1 | once | Staged: Heat −3, hype +5 on launch · Full: hype +8, Heat +3 · Keep private | no | Staged |
| `ev_defense_contract` | year ≥ 2018, staff ≥ 20 | 0.3 | once | Sign: +$ = 25 % of annual payroll per yr for 3 yrs, morale −10, Heat +5 · Decline: morale +5 | yes | Decline |
| `ev_ethics_board` | `board` fired | 0.3 | once | Form one: −$, Heat −5 · Skip: Heat +2 | no | Skip |
| `ev_capacity_crunch` | served < 70 % for ≥ 14 d | 1 | cd 90 d | Rate-limit: Heat +2 · Rent cloud: serve +X FLOP/s for 90 d at spot ×1.5 · Waitlist: hype +3, demand delayed 30 d | yes | Rate-limit |
| `ev_scandal` | incident roll (§3.9) | — | — | Apologise and patch: Safety compute +20 % for 30 d · Stonewall: Heat +5 more, 30 % chance of hype −5 | yes | Patch |
| `ev_breach` | incident roll | — | — | Disclose: Heat +5, board +3 · Quiet fix: 40 % chance later Heat +20 | yes | Disclose |
| `ev_sycophancy` | a live model with ≥ 2 RLHF layers | 0.3 | cd 1 yr | Roll back the last layer · Keep: Chat U +0.1, risk ×1.3 | no | Roll back |
| `ev_bench_expose` | a live model with bench − real ≥ 0.2 | 0.5 | cd 1 yr | Own it: hype −8, morale +3 · Deny: 50 % chance hype −15, Heat +6, board −8 | yes | Own it |
| `ev_distill_caught` | DeepSeep distill active | 1 | once/release | Require KYC: −5 % API demand, blocks the next distill · Sue: −$5M, Heat +2, 50 % blocks · Shrug | no | KYC |
| `ev_data_lawsuit` | scrapedShare > 50 %, Heat ≥ 20, year ≥ 2022.5 | 0.3 | cd 2 yr | Settle: −$ (scraped tok × $2e-6) · Fight: 50 % win; lose ×2 + Heat +8 · License: adds `news_licence` | yes | Settle |
| `ev_talent_war` | year ≥ 2023, researchers ≥ 30 | 0.3 | cd 1 yr | Match: payroll +20 % for 1 yr · Don't: 10 % of researchers leave | yes | Match |
| `ev_open_letter` | year ≥ 2023, Heat ≥ 30 | 0.5 | once | Sign: Heat −10, board −5 if a Growth Hawk is seated · Don't sign | no | Don't |
| `ev_senate_letter` | Heat ≥ 50 | 0.5 | cd 1 yr | Respond in detail: −$1M, Heat −8 · Ignore: Heat +5 | no | Respond |
| `ev_leak` | access > 0.3 | via hazard §2.8 | — | Investigate: −$, morale −3 · Ignore: rivals' next release +0.1 | no | Investigate |
| `ev_board_warning` | confidence < 30 | 2 | cd 180 d | Present a plan (log) · Cut costs: request flag layoff 10 % | yes | Present |
| `ev_ouster` | §5.10 | 5 | cd 1 yr | Fight: success chance = conf/30 · Step down: outcome Ousted (Q1) | yes | Fight |
| `ev_cash_crisis` | `finance.overLimit` = 1 | 60 | grace | §2.2 | yes | Fire sale 25 % |
| `ev_promise_due` | promise 60 days from due and bar not met | 2 | per promise | Rush a run (log) · Ask for an extension: board −5, +90 days | yes | Extension |

### 5.10 Board-confidence model

- The board exists once `board` fires. Confidence B ∈ [0, 100] starts at 70 and drifts toward B* with a 90-day half-life.

  `B* = 60 + 15 × clamp(−1, 1, lab.benchGap.text / 0.5) + 10 × runwayTerm − 0.3 × max(0, Heat − 30) − Σ broken promises + Σ seat terms`

  - `runwayTerm`: +1 if net ≥ 0 or runway ≥ 18 mo; 0 for 6–18 mo; −1 under 6 mo; −2 while cash < 0.
  - Broken promises: weight 10–25 each, decaying linearly over 2 years.
- **Ousting** needs all of: B < 15, founder ownership < 50 %, and ≥ 2 investor seats. Then `ev_ouster` fires. Founders with control cannot be ousted. This is an emergent outcome, not a script.
- The seat archetypes below are [NEON] names. Each round from Series A offers two leads, drawn by weight from the archetypes not yet seated.

| id | Upside | Cost | Seat term in B* |
|---|---|---|---|
| `growth_hawk` | valuation ×1.15 | wants revenue growth | +5 if revenue grew 50 %/yr, else −5 |
| `safety_hawk` | incident.mult ×0.8 | dislikes Heat | −0.2 × Heat over 30 |
| `bigtech_partner` | facility leases ×0.85 | no rent-out (Exchange off) | +3 |
| `sovereign_fund` | rounds +30 % raise | Heat +5 at signing | 0 |
| `academic` | insight +10 % | dislikes Moonshot rounds | −8 per Moonshot |
| `operator` | product staff count ×1.2 for polish | wants margin | +5 if gross margin ≥ 50 % |
| `hype_merchant` | launch hype ×1.25 | broken promises count ×2 | +5 while hype ≥ 60 |
| `vulture` | (from down rounds only) | liquidation preference (ending flavor) | −10 unless net ≥ 0 |

### 5.11 Notebook entries and staff remarks

**Notebook ids** (entry text [NEON]):
`experiment, insight, training_run, c_number, loss_curve, world_bar, accelerator, mfu, paper, algo_eff, licensing, salary, net_runway, leaderboard, facility_power, depreciation, split, utilization, data_tokens, data_reuse, scaling_forecast, size_tier, focus, corpus_garden, funding, credit_crisis, hype_debt, serve_demand, pareto, intelligence_index, board, base_ceiling, rlhf, heat, incident, safety_coverage, distillation, engineer_access, rlvr, reward_hacking, rent_out`.

**Staff remarks** (one log line each, [NEON]; cooldown 30 in-game days unless noted):

| id | Condition | Speaker role |
|---|---|---|
| `rm_idle_split` | any slice idle > 40 % for 30 d | infra |
| `rm_runway` | runway < 6 mo (cd 90 d) | founder |
| `rm_data_short` | queued run's data need > have | research |
| `rm_rl_flat` | next RL gain < 0.05 | research |
| `rm_rate_limit` | served < 85 % | product |
| `rm_price_capped` | a product's share < 5 % while its Pareto Δ < 0 | product |
| `rm_cluster_cap` | train idle because of the cluster cap | infra |
| `rm_old_fleet` | > 30 % of upkeep from cards two or more generations old | infra |
| `rm_heat` | Heat > 60 | safety (or founder) |
| `rm_morale` | morale < 40 | research |

---

## 6. Pacing targets (balance bot)

The bot runs three strategies:
- **steady:** the default heuristic player.
- **rusher:** maximises compute and borrows.
- **hoarder:** keeps a minimal fleet and high cash.

Unless noted, targets apply to steady.

| Milestone id | Condition | Window (min) |
|---|---|---|
| `m_first_run` | `models.count ≥ 1` | 0.5–3 |
| `m_second_card` | accelerators ≥ 2 | 2–6 |
| `m_first_paper` | papers ≥ 1 | 5–12 |
| `m_first_income` | `income.licensing > 0` | 9–18 |
| `m_first_hire` | researchers ≥ 1 | 14–26 |
| `m_vision_no1` | #1 in vision once | 15–60 |
| `m_c20` | `lab.c ≥ 20` | 55–95 |
| `m_split` | `split` fired | 92–102 |
| `m_first_text` | a text model exists | 105–135 |
| `m_first_round` | a round closed | 155–190 |
| `m_first_api` | a product is live in `text_api` | 175–210 |
| `m_c23_5` | `lab.c ≥ 23.5` | 190–260 |
| `m_first_chat` | Chat live | 255–305 |
| `m_c25_3` | `lab.c ≥ 25.3` | 300–400 |
| `m_first_distill` | a distilled model exists | 300–345 |
| `m_c26_5` | `lab.c ≥ 26.5` | 400–450 |

| Check | Target |
|---|---|
| Unlock spacing, `S` rows | ≥ 40 s in minutes 0–8; ≥ 4 min until 120; ≥ 8 min after |
| Unlock spacing, `x` rows | ≥ 90 s from any row |
| New systems at once | never more than 1 `S` row within its spacing window |
| Payoff | every `S` row's first action is possible within 60 s of firing (bot measures) |
| Decisions/hour (cards opened) | hour 1 ≤ 3; Era 2 ≤ 5; Era 3 ≤ 6 (`decisionsPerHourMax` 6); spacing stays 600 s |
| Time to next meaningful action | ≤ 2 min in hour 1; ≤ 10 min after |
| Gap to the bar (steady) | text bench within ±0.4 of `bar_text` from 2020 on; vision within ±0.6 in Era 1 |
| Idle compute (steady) | time-weighted average ≤ 35 % |
| Money (steady) | never in crisis; Era 1 cash never < 0 |
| Money (rusher) | crisis reached in ≥ 30 % of seeds (stakes are real); bankrupt in ≤ 10 % |
| Era 3 end (steady) | revenue $2–20B/yr; staff 200–1,500; accelerators 5k–60k |

`pacing.ts` changes:
- `unlockMinGapSec` 40.
- Add `systemGapSec: [[0,40],[480,240],[7200,480]]`.
- Add `decisionsPerHourByEra: [3,5,6]`.
- Replace the demo milestones with the table above.

---

## 7. Implementation plan

### 7.1 Conventions every slice follows (the tech lead records them as decisions D16–D20)

1. **Annual rates.**
   - Resource `rateStat` and `upkeepStats` are per in-game year. `economy` integrates `× dtYears` (S1).
   - Hazards use `1 − e^(−rate·dtYears)`.
   - Gauge drift uses `x += (target − x)(1 − 2^(−dtDays/halfLife))`.
2. **Flow cache.**
   - A system whose output depends on other stats each tick (revenue, insight, rental) computes it in `tick`, stores it in a `flows` field of its own slice, and publishes it through `modifiers()`.
   - It calls `markDirty()` only when a flow changes by > 0.5 %.
   - `flows` are recomputed on the first tick after load and never read by other systems.
3. **Request flags.** Cross-system actions from events (fire sale, layoffs) set `req.<system>.<action> = value` in core flags. The owning system consumes and deletes the flag in its next tick.
4. **The portfolio is one system.** `models` owns training, portfolio, market and rivals in separate files. Other slices add files there and export handler maps that `models/index.ts` spreads into `commands`.
5. **Content schema.** S1 adds every new list to `ContentPack` and `LIST_KEYS` up front, empty: `hardware`, `facilities`, `research`, `segments`, `benchmarks`, `rivals`, `dataSources`, `boardSeats`, `remarks`, `notebook`, `launchOptions`, `worldStandard`. It also adds the conditions `{ since }` and `{ stat }` comparisons with `lte`. The M1 pack lives in `src/content/m1/`, one file per slice. `demo/` is deleted in S8.

**Stat contract** (writer → readers). A slice that needs a stat not yet written uses the stat's `base` value as a stub.

| Stats | Writer |
|---|---|
| `time.year` | clock |
| `cost.interest`, `finance.*` | finance |
| `compute.peak`, `compute.flops`, `compute.accelerators`, `fleet.*`, `facility.kwCap`, `cost.hardware`, `cost.facilities`, `income.rental` | fleet |
| `split.alloc.*` | compute |
| `insight.rate`, `algo.eff.*`, `compute.mfu` (bonus), `serve.eff`, `cluster.cap`, `ceiling.headroom`, `rl.hackMult`, `incident.mult`, `research.mult`, `serve.internal`, `security` | research |
| `staff.*`, `cost.payroll` | staff |
| `lab.*`, `models.count`, `train.demand`, `serve.demand`, `safety.need`, `income.market`, `income.licensing`, `users.tokens`, `risk.incidentRate`, `bar.*`, `talent.pressure`, `market.share.*` | models |
| `data.quality`, `data.synthShare`, `data.scrapedShare`, `cost.data` | data |
| `safety.coverage`, `board.confidence` (resources `hype`, `heat`) | world |

### 7.2 Slices

| Slice | Owns (engine · content · UI) | Depends on |
|---|---|---|
| **S1 Time and money** | `core/calendar.ts`, `core/content.ts`, `core/cond.ts`, `systems/clock`, `systems/economy`, new `systems/finance` · `content/m1/{index,calendar,finance}.ts`, `pacing.ts` · `panels/market-finance`, HUD net/runway | — |
| **S2 Infra** | new `systems/fleet`, `systems/compute` · `m1/hardware.ts` · `panels/infra-{compute,fleet,facilities,exchange}` | S1 |
| **S3 Research and people** | new `systems/research`, `systems/staff` · `m1/{research,staff}.ts` · `panels/research-{papers,talent}` | S1 |
| **S4 Training and models** | `systems/models/{index,state,formula,training,reports}.ts` · `m1/models.ts` (sizes, focus, RL methods, run lengths) · `panels/lab-{training,models,frontier}`, `kit/ReportCard` | S1; stubs for S2/S3/S5 stats |
| **S5 Data** | new `systems/data` · `m1/data.ts` · `panels/lab-data` (incl. Corpus Garden) | S1 |
| **S6 Market and launch** | `systems/models/{market,products}.ts` · `m1/market.ts` (segments, launch options) · `panels/market-{products,contracts}` | S4, S7 interface |
| **S7 Rivals and benchmarks** | `systems/models/{rivals,bench}.ts` · `m1/{rivals,benchmarks,world-standard}.ts` · `panels/market-rivals` (Pareto, leaderboards) | S4 formulas |
| **S8 World and glue** | new `systems/world` · `m1/{events,feed,news,remarks,notebook,board,unlocks}.ts` · `panels/world-{heat,board}`, notebook sheet, remarks in the log · `tools/balance` strategies · e2e updates · delete `content/demo` | all |

Order: S1 → (S2, S3, S5, S4 in parallel) → S7 → S6 → S8. S8 can draft content and the world system from the start.

### 7.3 Acceptance criteria

Every slice must meet CLAUDE.md "Done means": `check` green, a dt-invariance test per tick, screenshots at 1440×900 and 390×844 in light and dark, and tests for new behaviour. Additionally:

| Slice | Must show |
|---|---|
| S1 | `dateAt` is exact across segment edges (2016-12-31 → 2017-01-01); `dtYears` sums equal one big step; net and runway match hand-computed fixtures; crisis fires only after `funding` plus grace; promise met and missed paths update the board stat stub; the HUD shows runway when net < 0 |
| S2 | a delivery arrives on `arriveDay` at any dt; the quota premium applies per block; installs are blocked over kW; resale and depreciation follow the formula; idle compute is hatched; rent-out income equals the formula |
| S3 | node cost doubles per year early; insight matches §2.8 at u = 0, 0.5, 1; morale drift and attrition are dt-invariant; the access dial raises `research.mult` and `serve.internal` |
| S4 | runC reproduces anchors: 1 `gpu_g1` × 7 d, no infra staff → 17.23 ± 0.02 (mfu 0.25, downtime 6 %); data penalty; RL gains strictly decrease and never pass the method ceiling; hack share grows with `closed`; distillation per gap table; run, RL and launch reports render causes with numbers; the loss curve and forecast update live |
| S5 | crawl yield caps at webRemaining; fresh then reused consumption; garden adjacency bonuses and weed spread are seeded-deterministic; the default layout works without touching the garden |
| S6 | logit shares sum ≤ 1; serve fill splits by demand; revenue = served × price; the Launch Table preview equals the post-launch steady state within 5 % when nothing changes; the chat segment stays near zero until someone ships RLHF ≥ 24.5 |
| S7 | rivals release on cadence with a seeded RNG; the bar = max(W, rivals); a benchmark retires at 95 and the index version bumps; the Pareto hull is correct (property test); the leaderboard animates only `transform` |
| S8 | the unlock table fires in order with spacing (pacing test); every event resolves its default; the request-flag round-trip works; ousting is impossible with ownership ≥ 50 %; `balance:quick` hits the §6 milestone windows for steady; old saves load (migration if shapes changed) |

---

## 8. Open questions for the owner

1. **Failure outcomes in M1.** Being ousted, going bankrupt or accepting an acquisition should lead to "start a smaller lab while the old one becomes a rival" (§4). That flow is large. Proposal: in M1 these end the playthrough with an outcome screen that is recorded in `meta.endings`, and the continuation arrives in M2. OK?
2. **History vs. emergence.** I let players research ahead of history (cost ×2 per year early). The consumer-chat boom starts whenever anyone ships an RLHF'd chat model above about 24.5, not in late 2022. A strong player can therefore "invent ChatGPT" in 2020. Is that the intended freedom, or should the big market shifts stay pinned near their real dates?
3. **Uneven calendar.** Eras 1–3 run at 18/30/45 min per year (7¼ h), which leaves about 80–90 min per year for Eras 4–5 (total ≈ 17 h). Direction §2d says about 45–60 min per year. Confirm that the fast start is OK.
4. **Per-unit price growth.** Direction §2 says physical assets cost ×1.12–1.15 per unit. Per GPU, that breaks at 10k+ cards, so I applied it to facility leases and to the newest generation's quarterly allocation premium instead. OK?
5. **Data is consumed, with reuse.** Runs consume fresh tokens; already-seen tokens count at ¼. That produces the data wall around 2024 without making data meaningless. OK? Also: the open-weights and internal-only Launch forms are deferred to M2. Acceptable?
