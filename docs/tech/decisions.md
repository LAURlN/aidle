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
