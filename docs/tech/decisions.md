# Technical decisions (amendments to architecture-proposal.md)

The [architecture proposal](architecture-proposal.md) is **approved** with the amendments below. Where they conflict, this file wins. Newest decisions go at the bottom.

## D1. Numbers: native `number`, not break_eternity.js
- AIdle is anchored to real units (see `docs/design/direction.md` §2). C (log₁₀ of effective training FLOP) tops out around 30–35, cash around world-GDP scale (~1e14–1e20), and prestige currencies are small. Nothing in the planned design approaches 1e308.
- Plain doubles keep every formula readable (`a * b`, `Math.log10`), cut a whole class of agent mistakes (operators on Decimals) and make balance math trivial.
- Guards: `shared/num.ts` holds helpers (`safeLog10`, `clampFinite`, `sum`). Dev builds assert every resource and stat is finite after each tick. Saves store numbers as JSON numbers; `hydrate` replaces non-finite values with the default.
- If a future layer ever needs huge values (endless mode), it stores them explicitly in log space (`log10Value`). No global big-number type.
- Drop `engine/num` and the break_eternity dependency. Drop the architecture-test rule about it, and keep the rest.

## D2. Navigation is five fixed hubs
- Hubs: **Lab, Research, Market, Infra, World** (order fixed). Each panel registers into a hub and a subtab (`hub: 'lab', order: 20`), not a free nav group.
- Locked hubs render as dim silhouettes in their final slot with the unlock hint. Navigation never shifts.
- Meta (settings, stats, achievements, save, codex) lives behind HUD icons, not in the nav.

## D3. Breakpoints (from `docs/research/ui-ux.md` §14)
- `<600px`: mobile. HUD (3 pinned resources + "all" sheet), single pane, bottom nav with the 5 hubs, bottom sheets for details and decisions, safe-area insets, 44–48 px targets.
- `600–1023px`: compact. Icon rail + main pane; the inspector is a sheet.
- `≥1024px`: desktop. Labelled rail + main pane + inspector column.
- `≥1440px`: wide. The log sits under the inspector.
- Panels adapt with container queries, so both shells render the same components.

## D4. Decisions and events
- The **Decision Tray** shows up to 3 open decision cards. The governor enforces a minimum spacing between new decisions (tunable in `content/pacing.ts`, start at 180 s).
- When the tray is full, the oldest card auto-resolves to its default after its timeout, unless pinned.
- Decisions never fire offline. On return, at most one queued decision appears, plus one "While you were away" summary card.

## D5. Offline progress
- Full rate, base cap 8 h (the `offline.capSec` stat), extendable by upgrades to 24 h+. Chunked simulation as proposed.
- Nothing irreversible happens offline. Risk gauges don't advance toward fail states while offline.

## D6. Humor surfaces are first-class UI
- Two kit components: **Ticker** (one-line state-reactive news, toggleable, static under reduced motion) and **Feed** (a parody social timeline: avatar, handle, post, reactions). Both read from data-driven content (`content/feed/*.ts`, `content/news/*.ts`) with condition-based eligibility and `{var}` templating.

## D7. Visual style is not decided yet
- The owner picks a visual direction from the mockups in `docs/design/mockups/`. Until then, UI code uses a neutral placeholder theme. **All colors, fonts, radii, shadows and spacing are CSS custom properties in `ui/theme/tokens.css`**, with no hard-coded colors in components, so the chosen skin drops in without touching components.

## D8. CI
- PR CI: `check` + build + Playwright smoke on Chromium (desktop + Pixel 7 viewports). WebKit (iPhone) runs in the nightly/deploy workflow.
- The deploy workflow triggers on `main`. The local `master` branch was renamed to `main`.

## D9. Toolchain as built (M0, 2026-12-01)
- Pinned exactly: vite 8.4.0, typescript 7.0.2, preact 11.2.0, @preact/signals 2.11.4, @preact/preset-vite 2.10.6 (+ @babel/core 7.29.16, its peer), vitest 5.1.2, @playwright/test 1.65.1, fast-check 4.11.0, vite-plugin-pwa 2.0.0 (+ workbox 7.4.1, @vite-pwa/assets-generator 2.0.0), oxlint 1.96.0 + oxlint-tsgolint 7.0.2009, lz-string 1.5.0, @floating-ui/dom 1.8.0, Node 24 (`.nvmrc`).
- TS 7's native `tsc` and type-aware oxlint both work on Windows and Linux, so **no fallback was needed** (no TS 6 alias).
- Two typecheck passes: `tsconfig.json` (everything) and `tsconfig.engine.json` (engine, content, shared with no DOM and no Node types), so a DOM global in the engine is a compile error, not just an architecture-test failure.
- Fonts: Archivo (UI) and Spline Sans Mono (numbers, tabular) as self-hosted variable woff2, Latin subset, via `@fontsource-variable/*` 5.3.0. Precached by the PWA.
- Dev also serves under `/aidle/`, so base-path bugs show up locally. Browser glue (loop, storage, Web Locks, PWA, prefs) lives in `src/platform/`, separate from `src/ui/` components.

## D10. No offline progress; time controls; calendar (owner, supersedes D5 and the offline parts of D4 and proposal §3)
- The sim advances only while the page is open, visible and unpaused. Hidden tabs pause (rAF stops) and on return the loop resets its frame clock: **no elapsed-time credit**, no catch-up, no "while you were away". Loading a save resumes exactly where it stopped. A slow frame is capped at 0.25 s, never replayed.
- Time controls are state: `clock.paused`, `clock.speed` ∈ {1, 2, 3}. Decisions call `requestPause`; the auto-pause level (`all` / `important` / `never`) lives in `meta.settings` and travels with the save.
- The in-game calendar is a pure function of sim time and `content/pacing.ts` (`realMinPerYear`, start at Jan 2012, about one year per 50 real minutes at 1×). Durations are authored in in-game days.
- `game.advance()` still fast-forwards headlessly for the balance bot, tests and the dev panel's time skip. That is simulation, not offline progress.
- The UI refreshes views at 10 Hz (ui-ux.md §7: readable numbers); the sim steps at 20 Hz × speed.

## D11. Save format (owner: playthroughs, no careers)
- The save root is `{ meta, game }`. `meta` persists across playthroughs (settings like auto-pause, Lab Notebook, endings found, `playthroughs` count); `game` is the current playthrough. There are no careers and no scripted turning points: board ousting, bankruptcy and acquisition will emerge from state.
- Envelope `{ game: 'aidle', v, build, savedAt, sum (FNV-1a), data }`, three rotating `localStorage` slots plus a head pointer, `lz-string` UTF-16. A slot written by a newer version, or all slots unreadable, turns autosave off (`blocked`) and shows a dialog; unreadable data is copied to `aidle.corrupt.<ts>` first. Imports and new games back up the current save to `aidle.backup`.
- Device preferences (theme, notation, UI scale, reduced effects, ticker) are **not** in the save: they live in `localStorage['aidle.prefs']`, because they belong to the device, not the playthrough. This amends proposal §5's `ui.settings`.
- `SAVE_VERSION` is 1 and has never shipped; `tests/fixtures/saves/v1.json` was regenerated for the final shape. From the first public deploy on, shape changes need a migration and a fixture.

## D12. Unlocks are data, one at a time (direction.md §5c)
- `content.unlocks` is an ordered table `{ id, order, when, target: { hub } | { panel } | { system }, blurb }`. The engine fires entries strictly in order (an entry never skips ahead of an unfired earlier one) and records the sim second. Hubs, panels and buyables derive locked / teased / open from it; only the next entry is teased with progress.
- The balance bot asserts no two entries fire within `pacing.unlockMinGapSec`, in `tests/unit/pacing.test.ts` and on every `balance` run.

## D13. Model portfolio schema (direction.md §5b, §5d)
- `models` slice: a list of models, each `{ area, size tier, focus allocation, teacher | null, base run (runC, ceiling, data), post-training RL stack }`, plus per-area rival model lists for M1's leaderboards and Pareto chart. Capability formulas are clearly marked stubs (`systems/models/formula.ts`). C (the lab headline) is the largest non-distilled pre-training run.

## D14. Decision Tray rules as built (amends D4)
- New cards are at least `pacing.decisionSpacingSec` apart (600 s: the calm pace of direction.md §2b), at most `decisionTrayMax` (3) open. A card auto-resolves to its default only while the tray is full, after its timeout counted from when the tray filled, so the player sees a countdown; pinned cards never auto-resolve. Choices record a flag `event.<id>.choice`.

## D15. Placeholder skin
- Until the owner signs off a final skin, `ui/theme/tokens.css` carries the mockup C ("Daylight hall") palette in light and graphite dark, as tokens only. Components use `var(--…)` exclusively (the architecture test enforces it), so swapping the skin is a tokens-only change.

## D16. Annual rates and a stateful, uneven calendar (M1 GDD §1, §7.1.1; owner answers #1–#2; supersedes the calendar part of D10)
- The calendar runs unevenly: 18 / 30 / 45 real minutes per in-game year in Eras 1–3, 80 / 90 in Eras 4–5 (`content/m1/calendar.ts`, `CalendarDef.segments`).
- The era that sets the speed (and the HUD era label) is the **field-state era**: the stat `field.era`, written by S7 from the frontier anyone has reached. While it reads < 1 (no writer yet), the calendar year decides.
- Because the speed depends on state, the date is no longer a pure function of sim time. `time.day` (in-game days, fractional) is stored and advanced each step by `stepDays`, which is exact across era edges. `time.era` holds the era in force; the clock announces changes and publishes `time.year` (refreshed once per in-game day) and `time.era`.
- **Every rate is per in-game year**: resource `rateStat`, `incomeStats` and `upkeepStats`, salaries, hazards of game events. Systems integrate `rate × ctx.dtYears`; gauges drift by `x += (target − x)(1 − 2^(−dtDays/halfLife))`; game hazards use `1 − e^(−rate·dtYears)`. Decision-card trigger rates (`ratePerHour`) and timeouts stay in real time: they pace the player, not the world.
- The UI shows rates per month (`fmt.rate`). `perSimSec` converts a rate for ETAs at the current speed.
- Durations are in-game days; runs, deliveries and promises store an absolute day. Log entries and feed posts store the in-game day.
- `lifetime` counts what was earned: the starting stake is not counted (GDD triggers like "lifetime cash ≥ 15k").
- Save v2: `migrations/v1.ts` derives `time.day` (and log and feed days) from sim seconds at the old 50 min per year.

## D17. Flow cache (GDD §7.1.2)
- A system whose output depends on other stats each tick (revenue, insight, rental, interest, valuation) computes it in `tick`, stores it in a `flows` field of its own slice and publishes it through `modifiers()`. It calls `markDirty()` only when a flow moves by more than 0.5 % (or a 0/1 flag flips), so stats rebuild rarely.
- Flows are one step behind and are recomputed on the first tick after load. No other system reads them; they read the published stats.
- System-made modifier lines carry `source: { kind: 'system', id, label }`; the label is what the breakdown shows ("Interest at 9 %").

## D18. Request flags and endings (GDD §7.1.3; owner answer #3)
- Cross-system actions from events or other systems set `req.<system>.<action> = value` in core flags. The owning system consumes and deletes the flag in its next tick. Numeric deltas accumulate (`req.world.boardDelta`, `req.world.hypeDelta`, `req.staff.moraleDelta`); until the owner exists the flag simply waits.
- Open in S1: `req.fleet.fireSale` (share of cards, S2), `req.staff.layoff` (share of staff, S3), `req.world.seat` (a new lead's archetype, S8), the three deltas above. Finance consumes `req.finance.emergencyRaise`, `req.finance.extendPromise`, `req.finance.graceDays`.
- **Endings**: `req.game.end = <ending id>` (from any system or an event choice) ends the playthrough. The Game records it in `meta.endings`, counts the playthrough, pauses, logs it and sets `game.ended`; from then on `step` does nothing and resuming is refused. The UI shows the ending report with "New game". Ending ids live in `content.endings` (bankrupt, acquired, ousted) and the validator checks every `req.game.end` effect.
- **Urgent events** (`urgent: true`, the cash crisis) skip the decision spacing, may open over a full tray and never auto-resolve.

## D19. The portfolio is one system (GDD §7.1.4)
- `models` owns training, the portfolio, the market and rivals, each in its own file (D13 already put rivals there). Other slices add files to `systems/models/` and export handler maps that `models/index.ts` spreads into `commands`.

## D20. M1 content schema (GDD §7.1.5)
- `ContentPack` gains these lists, declared in S1 with minimal fields (`engine/core/content-m1.ts`); each owning slice extends its own interface: `hardware`, `facilities`, `research`, `segments`, `benchmarks`, `rivals`, `dataSources`, `boardSeats`, `remarks`, `notebook`, `launchOptions`, `worldStandard`, plus `endings` and `curves`.
- **Curves** (`{ id, interp: linear | log | step, points }`, read with `curveAt`) hold every "value by year" table: interest, the frontier premium P(t), and later spot prices, electricity, c_need, web stock and segment sizes.
- Singleton tuning goes in `ContentPack.tuning` (S1: `tuning.finance`); later packs override earlier ones key by key.
- New conditions: `{ stat, lte }` and `{ since: unlockId, sec }` (sim seconds since that unlock fired, false before it fires) for unlock spacing.
- The M1 pack lives in `src/content/m1/`, one file per slice. Stats S1 reads before their writers exist sit in `m1/stubs.ts`; each slice moves its rows into its own file when it lands. `demo/` is deleted in S8; until then its rates are converted to per year and its cash lines feed the M1 P&L stats.

## D21. Audio is generated with Web Audio; no asset files
- Both the ambient soundtrack and sound effects are synthesized in the browser with the Web Audio API (`src/platform/audio/`, bridged in `src/ui/audio/`). There are no audio files to ship or license and no new npm dependencies; `src/engine`, `src/content` and `src/shared` remain completely pure.
- Autoplay and D10 lifecycle: the `AudioContext` is created lazily on the first user gesture, suspended whenever the tab is hidden or the game is paused, and resumed on return. Automated browser runs (`navigator.webdriver`) and missing `AudioContext` environments cleanly no-op.
- Mixer and prefs: master → music bus (with algorithmic stereo impulse-response `ConvolverNode` reverb, damped feedback `DelayNode`, and per-era crossfade sub-buses) + SFX bus, persisted in `aidle.prefs` (defaults: master 100%, music 35%, SFX 55%, unmuted). Reduced-effects mode keeps the music calm and softens SFX gain (×0.65) while omitting crisp noise/shimmer transients.

## D22. No clicker verbs; experiments are picked (owner, 2026-12-01)
- AIdle must never have a repeatable tap-for-resource verb ("this is not Cookie Clicker"). `economy/tap`, `content.actions`, `ActionButton` and the floating-number fx are removed.
- Era 1 research uses picked **experiment cards** (`content.experiments`): the player chooses one of 2–3 offered cards (drawn deterministically via `ctx.rng` and conditions). One experiment runs at a time on the lab's GPU, pauses while a training run holds the GPU, pays `insight × experiment.yield` ✦ on completion, and refreshes the offer.
- Passive "experiments on spare compute" insight stays while no picked experiment is running, so the two never double-count. Both retire to the Research slice when the Split unlocks.

## D23. Seeded training noise and hidden random RL ceilings (owner, 2026-12-01)
- Pre-training, RL, and distillation outcomes include seeded run-to-run noise drawn via `ctx.rng` at queue time (guaranteeing dt-invariance) and stored on the job/model as inputs. Pre-training uses zero-mean mildly right-skewed noise (`σ = 0.10` C, skew `0.20`, YOLO `×1.8` spread); RL uses positive multiplicative lognormal noise (`σ = 0.15`, clamped to method ceiling); distillation uses `σ = 0.06` C. All tuning lives in `content.tuning.models.noise`.
- Each model's post-training headroom `H` multiplies `ceiling.headroom` by a per-model lognormal `headroomMult` (mean `×2.0`, spread `±40 %`, stored on `BaseRun`; legacy saves backfill deterministically from `fnv1a(model.id)` in `models.repair`). RLHF (`eff 5`, `methodShare 0.6`, `hackiness 0.22`) and RLVR (`eff 4`, `methodShare 1.0`, `hackiness 0.38`) are tuned so the first 1–2 RL runs on a good base beat a comparable pre-train before diminishing.
- Ceilings and "% closed" are never shown in the UI (cards, legend, reports, or RL previews). RL previews infer a fuzzy range strictly from prior headroom distribution or observed past gains; before `rlhf` unlocks, RL-specific model-card chrome is hidden.
- Plan a run always shows every area (with disabled locked options reading requirements from `content.unlocks` via `cond.ts`) and gains a run-type switcher (`Pre-train` / `Post-train (RL)` / `Distil`) reusing the same forms as ModelDetail.

## D24. Immediate paper unlocks, per-area separation, infinite research tracks, and early model focus (owner, 2026-12-01)
- **Paper-gated unlocks (`immediate: true`):** unlocks whose paper explicitly promises opening a capability (`text_area`, `image_area`, `rlhf`, `rlvr`, `forecast`) fire immediately on `research/buy` (even while paused or ahead of earlier sequential unlocks) and retroactively on load. Passive reveals stay strictly sequential and spacing-checked.
- **Per-area separation:** Vision, Text, and Image each have their own sections/views across `Lab › Models`, `Lab › Frontier`, `Lab › Training` live samples, and `Market › Rivals` (both leaderboards and the Price & Smarts Pareto chart).
- **Infinite research specialization (`content.researchTracks`, `Research › Focus`):** players split 100 % of their lab's ongoing research effort across unlocked infinite tracks (`trackAlloc`, `trackXp` in `ResearchState`; level and progress are derived purely from XP via closed-form geometric inverse, 100 % dt-invariant). Because shares sum to 100 %, focusing fewer tracks compounds lab identity instead of sweeping every direction.
- **Early model training focus:** model Focus unlocks at `models_tab` (independently of `sizes_focus` for Nano/Mini/Pro/Ultra) with area-tailored axis labels, live `%` shares, live benchmark impact badges, and 1-tap specialization presets (`FocusPicker.tsx`), backed by multi-axis benchmarks for Vision (`PictureNet` + `ObjectBench`) and Image (`Pixel Arena` + `PromptGrid`).
