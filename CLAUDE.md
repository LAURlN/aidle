# AIdle: agent guide

AIdle is a slow-paced management sim about running an AI lab from a garage in 2012 to superintelligence (think a deeper Game Dev Tycoon, not an idle game). It runs in the browser as a PWA on GitHub Pages under `/aidle/`. Many AI agents extend this repo over months, so **convention beats cleverness**: copy the existing patterns.

Read before changing anything big:
- `docs/design/direction.md`: what the game is (design source of truth).
- `docs/tech/architecture-proposal.md`, then `docs/tech/decisions.md` (**decisions win** where they differ).
- `docs/research/ui-ux.md` §13–14: the UI rulebook and screen architecture.
- `docs/design/style-guide.md`: rules for any text a player reads.

## Commands

| | |
|---|---|
| `npm run dev` | dev server at http://localhost:5173/aidle/ (add `?debug=1` for the dev panel) |
| `npm run build` / `npm run preview` | production build, served at http://localhost:4173/aidle/ |
| `npm run check` | gen-check + typecheck (2 passes) + oxlint (type-aware) + Vitest. **Must be green.** |
| `npm run e2e:smoke` | Playwright on desktop 1440×900 + Pixel 7 (builds first locally). `npm run e2e:all` adds iPhone/WebKit. |
| `npm run balance:quick` / `npm run balance` | headless balance bot: milestone table vs `src/content/pacing.ts` |
| `npm run gen` | regenerate `*.gen.ts` registries after adding a system, pack or panel folder |
| `npm run new:system -- <id>` | scaffold an engine system |
| `node tools/shot.ts …` | screenshots at fixed viewports (see the playtest skill) |

All scripts are Node (no bash) and work on Windows and Linux.

## Where things live

```
src/engine/            PURE TypeScript sim: runs in browser, Vitest and the bot
  core/                state, stats + explain, conditions, effects, costs, RNG, outbox, unlocks, calendar, validate
  systems/<id>/        one folder per system: index.ts (defineSystem), tests next to it
  save/                envelope + checksum, hydrate, migrations/, slots, export/import
  game.ts  state.ts    the Game class (step/advance/dispatch) and the state shape
  registry.gen.ts      GENERATED: system list, GameState type, CommandMap
src/content/           DATA ONLY. demo/ is the M0 placeholder pack; pacing.ts holds pacing knobs and targets
src/shared/            pure helpers: format/ (numbers, units, time, dates), num.ts
src/platform/          browser glue: loop, persistence (slots, Web Locks), prefs, PWA, storage
src/ui/
  bridge/              engine→UI: frame signal, useView/view, command(), fmt, toasts, text templating
  kit/                 shared components (BuyRow, Tip, Sheet, DecisionTray, Ticker, Feed, …)
  app/                 shell: HUD, nav, hub view, inspector, settings, layout state
  panels/<folder>/     index.tsx exports `panels: { panelId: Component }`
  panels.gen.ts        GENERATED
  dev/                 dev panel + fixtures (lazy, ?debug=1)
  theme/tokens.css     the ONLY place colours, fonts, radii, spacing and layers are defined
tests/unit/            architecture, content, pacing and UI-logic tests
tests/e2e/             Playwright smoke tests
tests/fixtures/saves/  one save per past SAVE_VERSION; each must keep loading
tools/                 gen-registry, new-system (+ templates/), balance/, shot.ts
```

## Engine rules

1. **Purity.** `src/engine`, `src/content` and `src/shared` never touch the DOM, `Date`, `Math.random`, `performance`, timers or storage. Time enters only as `dt`; wall-clock values are injected (`nowMs`). Randomness comes from the system's seeded stream (`ctx.rng`). Enforced by `tsconfig.engine.json` and `tests/unit/architecture.test.ts`.
2. **Numbers are plain doubles** (decisions D1). Guard edges with `#shared/num.ts`. Dev builds and tests assert resources stay finite.
3. **No stored derived values.** A multiplier is a stat plus a modifier, not a state field. Stats are cached and explained (`game.explain(id)`).
4. **dt-robust ticks.** Integrate linearly, carry remainders, use hazard rates (`1 − e^(−rate·dt)`). Never count ticks. Respect `maxDt`. Add a dt-invariance test. **Game rates are per in-game year**: integrate `rate × ctx.dtYears`; durations are in-game days against `time.day` (D16).
5. **Systems couple only through stats, flags, conditions and core slices**, never by reading another system's slice. Document the stats a system reads and writes at the top of its `index.ts`.
6. **Time only passes while the player is there** (D10). No offline progress, no catch-up. Anything that needs the player calls `ctx.requestPause(reason, important)`.
7. **Nothing big is scripted** (direction.md §4). Turning points emerge from state; events are conditional and probabilistic.
8. **Unlocks are data** (D12): add a row to `content.unlocks`; never hard-code reveal logic. One new system at a time; the pacing test checks spacing.
9. **IDs are forever.** Saves reference them. Rename the display name, never the id; a removed id needs a migration or a `repair`.
10. **Content is data**: no functions in `src/content`. It imports only `#engine/core/content.ts` and `#engine/core/types.ts`.

## UI rules

1. Read state only through `useView(sel, deps, eq)` (or `view`). Selectors return primitives or flat arrays compared with `shallowEq`, never fresh objects. Write only through `command('system/name', payload)`.
2. **Colours, fonts, radii, spacing and layers come from `var(--…)` tokens.** No hex, rgb or hsl outside `ui/theme/` (the architecture test fails on them). Use CSS Modules next to the component.
3. Every number goes through `fmt` (`#ui/bridge/fmt.ts`) and gets a "why" (`<Tip>` + `<StatBreakdown>`) where it has one. No information lives only in a tooltip.
4. Tapping a row opens details (inspector column ≥1024 px, bottom sheet below); the button acts. Targets ≥44 px. Never colour alone: pair it with a glyph, sign or label.
5. Layout breakpoints: <600 phone (tab bar, sheets), 600–1023 compact (icon rail), ≥1024 desktop (inspector column), ≥1440 wide (log under the inspector). Panels adapt with `@container pane`.
6. Animate only `transform` and `opacity`, in CSS or `ui/fx`. Reduced effects (OS or setting) must still work. No per-component timers for animation.
7. Real `<button>`s, labelled icons, visible focus. `aria-live` only for toasts, never for ticking numbers.

## Saves

- `SAVE_VERSION` lives in `engine/core/state.ts`. Additive changes need no migration: `hydrate` fills defaults and drops unknown keys. Dynamic collections declare a `shapes` entry.
- Structural changes: bump `SAVE_VERSION`, add `engine/save/migrations` vN→vN+1, and commit `tests/fixtures/saves/v{N+1}.json`, all in one commit.

## Generated files and dependencies

- Never edit `*.gen.ts`. Add a folder, then run `npm run gen`. CI fails when they are stale.
- No new dependencies without approval. Versions are pinned exactly. Keep files under ~400 lines (tested).

## Done means

- [ ] `npm run check` is green.
- [ ] UI changes: `npm run e2e:smoke` is green, **and** you looked at screenshots at 1440×900 and 390×844, light and dark (`.claude/skills/playtest`), and fixed anything cramped, overlapping or unreadable.
- [ ] Pacing or content changes: `npm run balance:quick` table pasted in the PR.
- [ ] New behaviour has tests (unit, plus a dt-invariance case for ticks).
- [ ] Player-facing text follows the style guide; demo text stays labelled as placeholder.
- [ ] Commits are small and logical; every message ends with the `Co-Authored-By` line.

## Project skills

- `.claude/skills/playtest`: run the game, drive it with Playwright, take and view screenshots.
- `.claude/skills/add-system`: add an engine system end to end.
- `.claude/skills/add-content`: add resources, buyables, unlocks, events, feed posts and ticker lines.
- Vendored: `frontend-design`, `accessibility`, `performance`.
