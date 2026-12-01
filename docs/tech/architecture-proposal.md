# AIdle: Technical Architecture Proposal

Status: proposal, not yet approved. Date: 2026-12-01. Nothing has been scaffolded or installed.

## TL;DR

- **Stack:** Preact 11 + Signals, Vite 8, TypeScript 7, oxlint, Vitest 5, Playwright, Node 24 LTS.
- **Numbers:** break_eternity.js behind our own `num` module.
- **Engine:** pure TS, 20 Hz fixed step, seeded RNG. It runs unchanged in the browser, in tests and in the balance bot. Offline progress uses chunked simulation.
- **Content:** typed TS data, a condition DSL, and stats/modifiers that track their sources.
- **Saves:** versioned with migrations, 3 rotating slots, lz-string export.
- **Deploy:** GitHub Actions to Pages under `/aidle/`, as a PWA.

### Versions verified on npm (2026-12-01)

- **Core:** vite 8.4.0 (Rolldown), typescript 7.0.2 (native compiler, July 2026), preact 11.2.0 (stable since Sep 2026, ESM-only), @preact/signals 2.11.4 (Preact 11 peer), @preact/preset-vite 2.10.6 (supports Vite 8).
- **Alternatives:** svelte 5.59.2, but svelte-check 4.7.9 only supports TS 5–6. solid-js 2.0.4, a major rewrite that shipped 2026-11-17.
- **Libraries:** break_eternity.js 2.2.2 (active, typed ESM), break_infinity.js 2.2.0 (last release 2023), lz-string 1.5.0, @floating-ui/dom 1.8.0.
- **Testing and PWA:** vitest 5.1.2, @playwright/test 1.65.1, fast-check 4.11.0, vite-plugin-pwa 2.0.0.
- **Linting:** typescript-eslint 8.74.0 requires TS < 6.1, so **no TS 7 support**. oxlint 1.96.0 plus oxlint-tsgolint 7.0.2009 provides type-aware rules.
- **Runtime and CI:** Node 24 LTS (local v24.19) or 26 LTS. Actions: checkout v7, setup-node v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5.
- **Measured gzip sizes:** preact + hooks 6.4 KB, signals 3.8 KB, break_eternity ~13 KB, break_infinity 3.9 KB, lz-string 1.4 KB, solid-js ~12 KB.

---

## 1. Stack and UI framework

| | Preact + Signals | Svelte 5 | Solid 2.0 | Vanilla TS |
|---|---|---|---|---|
| (a) 10–30 Hz fine-grained updates | Very good: a signal passed into JSX binds straight to the text node | Very good (compiled) | Best | Optimal, but every binding is hand-written |
| (b) Animation | CSS transitions + Web Animations API (WAAPI), no built-ins | **Best** (built-in `transition:`, `Tween`, `Spring`) | Average | Manual |
| (c) Agents write correct code | **Best**: React-shaped TSX. Risk: React habits | Good, but agents slip into Svelte 4 syntax, and svelte-check isn't on TS 7 | **Poor now**: 2 weeks old, core APIs renamed or removed, training data is 1.x | Poor long-term: each agent invents a framework |
| (d) Bundle (gz) | about 8 KB | Grows with component count | about 12 KB | 0 |

**Decision: Preact 11 + @preact/signals.** The game will be extended by AI agents for months, so (c) dominates. Signals give Solid-like granularity without Solid's churn. A small in-house `ui/fx` kit (WAAPI helpers, `useTween`, FLIP for list reorders) closes most of the animation gap with Svelte, which is the runner-up.

**TypeScript 7.** Its native `tsc --noEmit` is about 10× faster, which shortens every agent edit-check loop. typescript-eslint caps below TS 6.1, so linting uses **oxlint** with type-aware rules. Architecture and determinism rules are enforced by a Vitest test (§9), independent of any linter. Fallback: alias `typescript6: npm:typescript@6.0.3` for any tool that needs the old TS JS API.

**No build step for engine code.** With `erasableSyntaxOnly`, `verbatimModuleSyntax` and `.ts` import extensions, Node 24 runs engine and tool code directly by stripping types. Subpath imports (`#engine/*`, `#content/*`, `#shared/*`) resolve identically in Vite, TS and Node.

### The engine-to-UI bridge (the core of (a))

The engine owns a plain, mutable state object, and the UI never subscribes to it directly. When a rendered frame advances the sim, one `frame` signal is bumped (throttled to the "UI rate" setting, default 20 Hz). Components derive **primitive** values through computed signals, which only propagate when their value changes. A number therefore touches the DOM only when its *formatted string* changes.

```ts
// ui/bridge/view.ts
export const frame = signal(0);
export function useView<T>(sel: (s: Readonly<GameState>) => T, deps: unknown[] = [], eq: Eq<T> = Object.is) {
  return useMemo(() => {
    let prev: T | typeof UNSET = UNSET;
    return computed(() => {
      frame.value;                                   // dependency: "sim advanced"
      const next = sel(game.state);
      return prev !== UNSET && eq(prev, next) ? prev : (prev = next);
    });
  }, deps);
}
// Component body runs once; only the text node updates.
function CashReadout() {
  const cash = useView(s => fmt.money(s.economy.cash));
  return <span class={css.num}>{cash}</span>;
}
```

Lists use `useView(sel, deps, shallowEqIds)` and return id arrays, never engine objects.

---

## 2. Big numbers

**Do we exceed 1e308?** Grounded anchors stay small: frontier training compute is about 1e26 FLOP and cash about 1e13. A 15–30 h first run with a prestige at 1–2 h and Cookie-Clicker-style growth lands around 1e60–1e120. Prestige layers added over months, plus "speculative superintelligence" multipliers, can plausibly cross 1e308. Retrofitting a big-number type would touch every formula, which is the worst refactor we could set up.

The options:
- **Native doubles** are fastest, but overflow becomes `Infinity`/`NaN` that propagates silently.
- **break_infinity.js** is fast and about 4 KB, but unmaintained since 2023.
- **break_eternity.js** is effectively unlimited, maintained and typed. It's slower, but our per-tick op count is small.
- **A custom log-space number** has lossy, fiddly addition that agents will get wrong.

**Decision: break_eternity.js, hidden behind `#engine/num`.** This is the only file that imports the library, so we can swap it later.

```ts
import Decimal from 'break_eternity.js';
export type Num = Decimal;
export type NumLike = Num | number | string;
export const D = (x: NumLike): Num => new Decimal(x);
export const isFiniteNum = (n: Num) => Number.isFinite(n.mag) && !Number.isNaN(n.sign);
export const toSave = (n: Num) => n.toString();                           // "1.234e456"
export const fromSave = (raw: unknown, fallback: Num): Num => { /* parse; finite or fallback */ };
```

Rules:
- **`Num`** is used for resource amounts, costs, rates and production multipliers.
- **`number`** is used for levels, counts, probabilities and seconds.
- Never use operators on `Num`. TS rejects most of them, but `a > b` between two Decimals compiles and is wrong.
- Saves store a `Num` as a string, revived by hydration (§5). The formatter accepts `NumLike` (§7).
- Dev builds assert `isFiniteNum` on all resources after each tick.
- Stats are cached (§4), so per-tick Decimal work stays small.

---

## 3. Engine core

- **Pure and headless.** No DOM, `Date.now`, `Math.random` or `performance`. Time enters only as `dt`. RNG is sfc32 with its state in the save, one stream per system (`hash(seed, systemId)`), so adding a system doesn't reshuffle the others.
- **Step pipeline** `step(state, dt, ctx)`:
  1. Recompute dirty stats.
  2. Run system ticks in registry order (compute → energy → training → research → market → rivals → policy → safety → events).
  3. Detect unlocks.
  4. Push `toast`, `log`, `fx` and `decision` messages to an outbox, which the UI drains. The engine never calls the UI.
- **Commands.** `game.dispatch({ type: 'compute/buy', id, count: 'max' })` validates, applies synchronously and returns `{ ok, reason }`. Commands can be recorded for replays.
- **dt-robustness contract.** Each `tick` must be correct for any `dt ≤ system.maxDt` (default 60 s): production integrates linearly, a threshold crossed mid-step carries the remainder over, and random checks use hazard rates `p = 1 − e^(−rate·dt)`. Never `tick % N`. A property test enforces this (§8).

**Browser loop.** One rAF loop drives sim, UI and visual effects:

```ts
const STEP = 0.05;                                        // 20 Hz
function onFrame(now: number) {
  acc += Math.min((now - last) / 1000, 1) * timeScale; last = now;
  if (acc > 0.5) { game.advance(acc); acc = 0; advanced = true; }   // big gaps → chunked path
  else while (acc >= STEP) { game.step(STEP); acc -= STEP; advanced = true; }
  if (advanced && now - lastUi >= 1000 / uiHz) { batch(() => frame.value++); drainOutbox(); lastUi = now; advanced = false; }
  fx.render(now);
  requestAnimationFrame(onFrame);
}
```

**Background tabs.** rAF stops in hidden tabs and timers are throttled to between 1/s and 1/min, so we don't run the game in the background. On `visibilitychange: hidden` and `pagehide`, the game saves and records the wall time. On return it calls `catchUp(now − savedAt)`.

**Offline: chunked, not analytic.** A closed form breaks once auto-buyers, run completions, unlocks or events exist, and all of those are in scope.
- `advance(seconds, { offline: true })` clamps the gap to `[0, stat('offline.capSec')]`, which also handles clock rollback.
- It runs about 2000 steps with `dt = clamp(span / 2000, STEP, min(system.maxDt))`, in ~8 ms slices behind a "While you were away…" overlay, and returns a resource diff for the summary.
- `offline.capSec` (base 8 h) and `offline.efficiency` are ordinary moddable stats. Decision events don't fire offline (§6).

---

## 4. Data-driven content

**Format: typed TS data modules, not JSON.** We get type checking, autocomplete, comments and helper constructors. Content stays declarative, with documented function escape hatches.

**IDs** are `snake_case` strings, unique per kind and **permanent** (saves reference them). `validateContent()` runs in tests and on dev startup, catching bad references, cycles, unreachable nodes and non-monotonic costs. That scales better than `as const`-derived union types, which create type cycles once content cross-references itself.

```ts
export type Cond =
  | { all: Cond[] } | { any: Cond[] } | { not: Cond }
  | { res: ResourceId; gte: NumLike } | { lifetime: ResourceId; gte: NumLike }
  | { owned: string; gte?: number } | { researched: string } | { era: string } | { system: SystemId }
  | { stat: StatId; gte: NumLike } | { flag: string; eq?: Primitive }
  | { custom: (s: Readonly<GameState>) => boolean; describe: string };   // escape hatch
// Each kind implements evaluate(), describe() ("Requires: …") and progress() (0..1 bars).

export type ModOp = 'flat' | 'inc' | 'mul' | 'pow';
export interface ModSpec { stat: StatId; op: ModOp; value: NumLike; perLevel?: boolean; durationSec?: number }
export interface Modifier extends ModSpec { source: { kind: SourceKind; id: string } }
export type Effect =
  | { mod: ModSpec } | { grant: ResourceId; amount: NumLike } | { unlock: [kind: string, id: string] }
  | { setFlag: string; value?: Primitive } | { log: string } | { chain: string; delaySec: number }
  | { custom: string };                                                   // registered handler id
export interface CostSpec { res: ResourceId; base: NumLike; growth?: number }   // geometric per level
```

**Stats and modifiers.** Each system declares its stats (`training.speed`, `compute.flops`, `offline.capSec`…) with a base value, clamps, a label and a format. Modifiers stack in a fixed order:

`value = clamp(((base + Σflat) × (1 + Σinc) × Πmul) ^ Πpow)`

- **Providers.** Modifiers come from owned upgrades (multiplied by level when `perLevel` is set), research, the current era, timed event effects and prestige perks.
- **Caching.** The stat cache recomputes when an action, unlock or expiry marks it dirty. `volatile` modifiers recompute every tick.
- **Explaining.** `explain(statId)` returns `{ total, lines: [{ source, op, value }] }`. Tooltips render this, so a player can see why a value is ×3.2: *base 1 × (1 + 0.5 Better Dataloaders + 0.3 Mixed Precision) × 2 Scaling Era*.
- **Bulk buying.** `cost.ts` has closed-form geometric `costOfN` and `maxAffordable`.

**Example: upgrade**

```ts
export interface UpgradeDef { id: string; name: string; flavor?: string; system: SystemId; maxLevel?: number;
  cost: CostSpec[]; unlock?: Cond; effects: Effect[] }
export const usedGamingGpus = defineUpgrade({
  id: 'used_gaming_gpus', name: 'Used Gaming GPUs', system: 'compute', maxLevel: 50,
  flavor: 'Lightly mined. Smells faintly of energy drinks.',
  cost: [{ res: 'cash', base: 120, growth: 1.14 }],
  unlock: { lifetime: 'cash', gte: 50 },
  effects: [mod('compute.flops', 'flat', 2e12, { perLevel: true }), mod('energy.draw', 'flat', 0.3, { perLevel: true })],
});
```

**Example: research node**

```ts
export interface ResearchDef { id: string; name: string; era: string; branch: Branch;
  cost: { res: ResourceId; amount: NumLike }; timeSec: number; requires?: Cond; effects: Effect[];
  position: { col: number; row: number } }
export const attentionMostly = defineResearch({
  id: 'attention_mostly', name: 'Attention Is Most of What You Need', era: 'scaling', branch: 'capabilities',
  cost: { res: 'insight', amount: 5e4 }, timeSec: 600,
  requires: { all: [{ researched: 'seq2seq' }, { stat: 'compute.flops', gte: 1e15 }] },
  effects: [mod('training.efficiency', 'mul', 3), unlock('architecture', 'transformer')],
  position: { col: 4, row: 2 },
});
```

**Example: era**

```ts
export interface EraDef { id: string; name: string; order: number; enterWhen: Cond;
  onEnter: Effect[]; modifiers: ModSpec[]; theme: { accentToken: string } }
export const scalingEra = defineEra({
  id: 'scaling', name: 'The Scaling Era', order: 2,
  enterWhen: { all: [{ researched: 'attention_mostly' }, { flag: 'first_llm_shipped' }] },
  onEnter: [log('Investors have discovered the word "scaling". They will not stop saying it.'), unlock('system', 'market')],
  modifiers: [{ stat: 'market.hype', op: 'mul', value: 1.5 }],
  theme: { accentToken: '--era-2' },
});
```

**Other kinds** follow the same pattern: products, rivals, chips, policies and prestige layers. A prestige layer lists the slices it resets, what it keeps, its currency formula and its perks. Resetting a slice re-runs that system's `initialState`.

---

## 5. State and saves

```ts
export interface GameState {
  meta: { saveVersion: number; createdAt: number; seed: number; debugTouched: boolean };
  time: { simSec: number; playSec: number; offlineSec: number; lastWallMs: number };
  rng: Record<SystemId, [number, number, number, number]>;
  ui: { seen: Record<string, number>; settings: Settings };
  // + one slice per system, typed from the generated registry (compute, training, research, events, …)
}
```

- **One plain JSON-able tree** with `Num` values. Derived values are never stored; stats are a cache on `Game`.
- **Bounded collections.** The log is a 50-entry ring buffer. Loss curves aren't saved: they're a pure function of a run's parameters and progress.

**Envelope and migrations**

```ts
interface Envelope { game: 'aidle'; v: number; build: string; savedAt: number; sum: string; data: string }
export const SAVE_VERSION = 3;
export const migrations: Record<number, (s: any) => any> = {        // v → v+1, on raw JSON
  1: s => ({ ...s, compute: { ...s.compute, racks: s.compute?.gpus ?? 0 } }),
  2: s => { s.research.done = Object.keys(s.research.done ?? {}); return s; },
};
export function load(raw: string): LoadResult {
  const env = parseEnvelope(raw);                         // try/catch → fail('parse')
  if (fnv1a(env.data) !== env.sum) return fail('checksum');
  if (env.v > SAVE_VERSION) return fail('newer');         // old tab / stale SW: never overwrite
  let s = JSON.parse(env.data);
  for (let v = env.v; v < SAVE_VERSION; v++) s = migrations[v](s);
  return ok(hydrate(createInitialState(content), s));
}
```

**`hydrate(default, raw)`** walks the *default* state, which is generated from content:
- A `Num` slot parses the raw string; a non-finite value falls back to the default. Primitives are type-checked.
- Unknown keys are dropped and logged. Missing keys get defaults, so **additive changes need no migration**.
- Maps not keyed by content declare their element shape with `collection(template)`.

**Storage and robustness**
- **Autosave** every 30 s, on hidden or pagehide, and after major actions, into rotating `aidle.save.0/1/2` slots (`lz-string.compressToUTF16`). Load the newest slot that verifies.
- **Quarantine:** if every slot fails, copy the raw data to `aidle.corrupt.<ts>`, **disable autosave** and show a recovery dialog. Never silently overwrite.
- **Export/import:** `AIDLE1:` + `compressToBase64(envelope)`. Import shows a preview and backs up the current save first.
- **Multi-tab and eviction:** only the tab holding the `navigator.locks` lock `aidle-main` saves. Request `navigator.storage.persist()` (see §11).

---

## 6. Event and decision system

```ts
export interface EventDef {
  id: string; title: string; text: string;                         // {var} templating
  kind: 'decision' | 'incident' | 'news';
  trigger: { when: Cond; ratePerHour?: number; weight?: number; once?: boolean };
  cooldownSec?: number; group?: { id: string; cooldownSec: number };
  offline?: 'skip' | 'allow'; bind?: Record<string, BinderId>;
  choices?: ChoiceDef[]; timeout?: { sec: number; choice: string };
}
export interface ChoiceDef { id: string; label: string; requires?: Cond;
  cost?: { res: ResourceId; amount: NumLike; pctOf?: ResourceId }[];
  effects?: Effect[]; outcomes?: { weight: number; text?: string; effects: Effect[] }[] }

export const poachedLead = defineEvent({
  id: 'rival_poaches_lead', kind: 'decision', title: 'Exit Interview',
  text: '{rival} offered your lead researcher a salary with the kind of zeros usually reserved for compute budgets.',
  trigger: { when: { all: [{ system: 'rivals' }, { stat: 'staff.researchers', gte: 5 }] }, ratePerHour: 0.5 },
  cooldownSec: 3 * 3600, bind: { rival: 'rival.random_active' },
  choices: [
    { id: 'match', label: 'Match the offer', cost: [{ res: 'cash', amount: 0.15, pctOf: 'cash' }],
      effects: [mod('staff.morale', 'flat', -0.05, { durationSec: 1800 })] },
    { id: 'mission', label: 'Remind them of the mission', requires: { flag: 'mission_statement' },
      outcomes: [
        { weight: 60, text: 'They stay. They are moved. Mostly by the stock options.', effects: [] },
        { weight: 40, text: 'They leave. They take a notebook.', effects: [chain('rival_suspiciously_similar_model', 1800)] },
      ] },
    { id: 'let_go', label: 'Wish them well', effects: [mod('research.speed', 'mul', 0.9, { durationSec: 3600 })] },
  ],
  timeout: { sec: 600, choice: 'let_go' },
});
```

**How the scheduler works** (inside the `events` system tick)
- **Triggering.** An eligible event fires with probability `1 − e^(−ratePerHour·dt/3600)`, which is correct at 20 Hz, in catch-up and in the bot. Same-step candidates are picked by `weight`.
- **State.** `state.events` holds `history[id] = { count, lastSimSec, choice }`, scheduled chains, the open decision and flags. Cooldowns use sim time.
- **Pacing governor.** One open decision at a time, at least 240 s between decisions, and an inbox of 3 where the oldest times out. Incidents resolve immediately and log.
- **Offline.** Decisions default to `offline: 'skip'`. Chains due offline fire on return, showing at most one queued decision.
- **Choices.** `requires` disables a choice, and `outcomes` roll on the events RNG stream. Recorded choices feed later conditions (`{ flag: 'event.rival_poaches_lead.choice', eq: 'mission' }`).

---

## 7. UI architecture

**Shell.** A `layout` signal comes from `matchMedia('(min-width: 900px)')`.
- **Desktop:** CSS grid with a nav rail, a main area (two panels side by side at ≥ 1440 px), and a right column holding the decision inbox and log.
- **Mobile:** top resource strip, one panel at a time, bottom nav of 4–5 groups plus a "More" sheet, decisions as bottom sheets, safe-area insets, 44 px targets and `touch-action: manipulation`.
- **Shared panels:** both shells render the same panel components, which adapt with container queries.
- **Panel registration:** each system registers its panels.

```ts
export const panels: PanelDef[] = [{
  id: 'training', title: 'Training', icon: 'loss-curve', navGroup: 'lab', order: 20,
  component: lazy(() => import('./TrainingPanel')),        // eager for core, lazy for mini-games
  unlockWhen: { system: 'training' }, teaseWhen: { lifetime: 'cash', gte: 1e4 },
}];
```

**Progressive reveal.** A teased panel shows a silhouette with the `describe(cond)` hint and a `progress(cond)` bar. Unlocking plays a reveal animation and adds a "new" dot that persists in `state.ui.seen` until visited. A nav group appears once any of its panels unlocks.

**Formatting** (`shared/format`, pure and tested). `fmt.num(x, { notation })` supports `short` (K, M, B… up to Dc), `scientific`, `engineering` and `log` (e1.2e456). Wrappers: `fmt.money`, `fmt.flops` (SI prefixes up to Q), `fmt.rate`, `fmt.time`, `fmt.pct`, `fmt.mult`. Notation is a user setting. Output is width-stable (fixed significant digits plus `tabular-nums`).

**Tooltips.** A single `TooltipHost` positioned with @floating-ui/dom, used as `<Tip content={() => <StatBreakdown stat="training.speed" />}>`.
- Mouse: 300 ms hover.
- Touch: 450 ms long-press, which suppresses the follow-up click.
- **Inspect mode:** an ⓘ header toggle makes every tap inspect instead of act.
- Keyboard focus also opens it (`role="tooltip"`, `aria-describedby`).
- Content is lazy, so a breakdown is computed only while open.

**Toasts and log.** Outbox `toast` messages go to a stack (3 visible, duplicates merge into ×N). `log` messages go to the ring buffer. A polite `aria-live` region carries toasts only, never ticking numbers.

**Charts and visual feedback**
- **Charts** (loss curves, sparklines, markets) use a home-grown Canvas 2D module. Data lives in `Float32Array` ring buffers of log10 values. Rendering is DPR-aware and uses ResizeObserver. A chart redraws only when visible and changed, at most 15–30 fps. uPlot is the fallback if we need axes and zoom.
- **Hardware scenes** (racks, datacenter) are SVG `<symbol>`/`<use>` sprites with CSS keyframes on `transform` and `opacity` only. A widget with more than ~300 moving parts moves to canvas.
- **Juice:** one overlay canvas with pooled particles (at most 60) for floating numbers.
- **Restraint:** `prefers-reduced-motion` and a "Reduced effects" setting turn the juice off, and everything pauses while hidden. No WebGL or Pixi except in a lazy-loaded mini-game.

**Styling.** CSS Modules next to each component, plus `ui/theme/tokens.css` (colors, spacing, z-layers and era accents as custom properties; light and dark). Scoped class names keep parallel agents from colliding.

---

## 8. Testing and balancing

**Vitest 5** (Node environment, engine and shared code)
- Unit tests live next to each system.
- **Property tests with fast-check:**
  - dt-invariance: `advance(T)` vs. n × `step(T/n)` within tolerance.
  - Save round-trip.
  - Formatter monotonicity and stable width.
  - `maxAffordable` never overspends.
- **Content tests:** `validateContent()`, every unlock reachable, every declared stat consumed.
- **Migration fixtures:** `tests/fixtures/saves/v{n}.json` must load for every past version. A `SAVE_VERSION` bump requires a new fixture.
- **Architecture test:** scans `src/engine/**` imports. It fails on `preact`, `#ui/*`, DOM globals, `Math.random`, `Date.now`, `performance` or `localStorage`, and on `break_eternity.js` imported anywhere but `engine/num`.

**Playwright smoke tests** (`tests/e2e`). Three projects: Desktop Chrome at 1440×900, Pixel 7 (Chromium) and iPhone 15 (WebKit), run against `vite preview` under `/aidle/`. Each test loads with `?debug=1&fixture=<name>` and `page.clock.install()`.
- **Checks:** the core action raises the number, every unlocked panel opens without console errors, long-press shows a tooltip, and export → import round-trips.
- **Screenshots:** `toHaveScreenshot` with animations off and live numbers masked. Baselines live in Linux CI only.

**Headless balance simulator** (`tools/balance`, run with `node tools/balance/run.ts`)

```ts
interface Strategy { name: string; act(game: Game, view: BotView): void }          // greedy-ROI, research-first…
interface Profile { activeSessionMin: number; checkInEveryH: number; reactionSec: number } // active / casual / idler
runSim({ strategy: greedyRoi, profile: casual, hours: 40, seeds: [1, 2, 3, 4, 5], dt: 1 });
```

- **Running.** The real engine and content run at `dt = 1 s` while the bot is "active" and through the real `advance()` between check-ins, so offline code is exercised constantly.
- **Bot behavior.** It buys by payback time (`cost / Δincome` via stat deltas), answers decisions by policy, and prestiges when gain ≥ k × current.
- **Report:** milestone times (median, p10–p90 across seeds) against targets in `content/pacing.ts`, such as `first_prestige: [1, 2]h` and `era_superintelligence: [15, 30]h`. It also flags dead zones, log10 growth per hour and upgrades nobody buys. Output is JSON plus an HTML chart report, with a summary in `$GITHUB_STEP_SUMMARY`.
- **Speed and CI:** a 40 h sim should take under 10 s. PRs run a 3 h quick sim that warns only. The full sim runs nightly.

**Dev panel** (`ui/dev`). A dynamic `import()` loads it only in dev or with `?debug=1`, so production pays nothing. It offers:
- time warp (×1–×1000, or "skip 1 h / 1 d" through `advance()`)
- give resources, unlock all, set era, fire an event
- stat explainer, state editor, fixtures, RNG seed, performance HUD

Using it sets `meta.debugTouched`.

---

## 9. Repo layout, conventions, recipes, boundaries

```
aidle/
├─ CLAUDE.md  index.html  vite.config.ts  tsconfig.json  playwright.config.ts  .oxlintrc.json  .nvmrc
├─ assets/                      # source art (icon.svg → generated PWA icons)
├─ public/                      # woff2 fonts
├─ docs/{design,tech}/  docs/content-style.md
├─ src/
│  ├─ engine/                   # PURE TS, runs in Node
│  │  ├─ core/                  # game API, step, stats, cond, effects, cost, rng, registry, outbox, validate
│  │  ├─ num/                   # sole importer of break_eternity.js
│  │  ├─ save/                  # envelope, hydrate, migrations/ (one file per version)
│  │  ├─ systems/<sys>/         # state.ts stats.ts tick.ts commands.ts selectors.ts index.ts <sys>.test.ts
│  │  └─ registry.gen.ts        # GENERATED: system list + GameState type
│  ├─ content/<sys>/*.ts        # DATA ONLY; eras.ts, pacing.ts; packs.gen.ts (GENERATED)
│  ├─ shared/                   # format/, pure helpers
│  ├─ ui/
│  │  ├─ app/  bridge/  kit/  fx/  theme/  dev/
│  │  ├─ panels/<sys>/          # panels.ts, components, *.module.css
│  │  └─ panels.gen.ts          # GENERATED
│  └─ main.tsx
├─ tests/{e2e,fixtures/saves}/  tests/architecture.test.ts
└─ tools/{gen-registry.ts, balance/, templates/system/}
```

**Why codegen.** `import.meta.glob` is Vite-only and the engine must run in plain Node. `tools/gen-registry.ts` scans the folders and writes the three `*.gen.ts` files. It runs before `dev`, `build` and `test`, and CI fails if the output is stale. Agents add folders and never edit shared lists, which removes the most common merge conflict.

**CLAUDE.md conventions (draft)**
1. **Engine purity.** `src/engine` never touches the DOM, `Date`, `Math.random`, `performance` or storage.
2. **Numbers.** Quantities are `Num`, handled with methods, never operators. Counts, levels and seconds are `number`.
3. **No stored derived values.** A new multiplier is a stat plus a modifier, not a state field.
4. **dt-robust ticks.** Hazard rates, carried remainders, no `tick % N`.
5. **IDs are forever.** Renames need a migration.
6. **Content is data.** Each `custom` escape hatch gets a comment saying why. Text follows `docs/content-style.md` (wry, grounded, parody names only).
7. **UI** reads only via `useView`/`useStat` and writes only via `useCommand`. Selectors return primitives or id arrays.
8. **Animation.** Only `transform` and `opacity`, through `ui/fx`, with no component timers. Respect reduced motion.
9. **Generated files.** Never edit `*.gen.ts`; run `npm run gen`.
10. **Dependencies.** None added without approval. Files stay under ~400 lines.
11. **Done means** `npm run check` passes (gen-check, `tsc`, oxlint, Vitest). UI changes also run `e2e:smoke`. Pacing changes include the `balance:quick` table in the PR.
12. **Saves.** Bump `SAVE_VERSION` only for structural changes, with the migration and fixture in the same commit.

**Recipe: adding a system** (e.g. `energy`)
1. `npm run new:system energy` copies the templates into the engine, content and panel folders.
2. In `state.ts`, define the slice and `initialState(content)`. In `stats.ts`, declare the stats.
3. Write `tick.ts` (dt-robust, `maxDt`), `commands.ts` and `selectors.ts`, and set `order`.
4. Add content in `content/energy/*.ts`.
5. Couple to other systems **only through stats or conditions**: compute reads `stat('energy.throttle')` and never imports energy internals.
6. Wire the unlock: panel `unlockWhen` plus an `unlock('system', 'energy')` effect.
7. Build the panel from kit components, with a `Tip` on every number.
8. Add the tick test and the dt-invariance case.
9. Run `npm run gen && npm run check && npm run balance:quick`, then adjust `pacing.ts`.

**Recipe: adding a content pack.** Add `content/research/era3.ts` exporting `defineResearch(...)` entries. Gen discovers it, then run `check` and `balance:quick`. No engine changes are needed.

**Parallel-work boundaries**
- **Vertical slices.** One agent owns one slice (`engine/systems/X` + `content/X` + `ui/panels/X`).
- **Core-owned modules.** `engine/core`, `engine/save`, `engine/num`, `ui/app`, `ui/kit`, `ui/bridge` and `shared/format` change only in dedicated core tasks, one at a time.
- **Cross-system contracts** are stat ids and flags, documented in each `stats.ts`.
- **Serialized save versions.** `SAVE_VERSION` conflicts deliberately force save bumps into sequence.
- **Worktrees.** One worktree, branch and PR per slice.

---

## 10. Build and deploy

**Vite config.** Set `base: command === 'build' ? '/aidle/' : '/'`. Use `VitePWA({ registerType: 'prompt' })` with a manifest whose `start_url` and `scope` are `/aidle/`, `display: 'standalone'` and generated icons. Workbox precaches `**/*.{js,css,html,svg,woff2,webmanifest}` with `cleanupOutdatedCaches`.

```yaml
# .github/workflows/deploy.yml (sketch); ci.yml runs the same checks on PRs without deploying
on: { push: { branches: [main] }, workflow_dispatch: {} }
permissions: { contents: read, pages: write, id-token: write }
concurrency: { group: pages, cancel-in-progress: false }
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci && npm run check && npm run build
      - run: npx playwright install --with-deps chromium webkit && npm run e2e:smoke
      - run: npm run balance:quick >> "$GITHUB_STEP_SUMMARY"
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with: { path: dist }
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment: { name: github-pages, url: '${{ steps.d.outputs.page_url }}' }
    steps: [{ id: d, uses: actions/deploy-pages@v5 }]
```

**GitHub setup.** Set Pages → Source → GitHub Actions. Per the kickoff decision, the first push happens once a playable build exists. Deploy from `main`; the repo is currently on `master`, so rename it or adjust the trigger.

**Base path.** Never hardcode `/`. Use `import.meta.env.BASE_URL` and relative CSS `url()`. There is no router (panel state lives in memory, plus an optional `#panel` hash), so no 404.html trick is needed.

**PWA.** Workbox precaches the hashed assets, so the game works fully offline; GitHub Pages can't set cache headers, so the service worker owns caching. On `needRefresh`, a toast offers "Update ready → Reload", which saves first and then calls `updateSW(true)`. Idle tabs stay open for days, so the app polls `registration.update()` hourly.

**Assets.** SVG first: an inline `<symbol>` icon sprite and SVG illustrations themed with CSS variables. PNGs only for PWA icons, generated from `assets/icon.svg` by `@vite-pwa/assets-generator`. At most 2 self-hosted variable woff2 fonts (UI plus tabular numerals), Latin subset, `font-display: swap`.

**Performance budget** (size check on `dist/` in CI)
- **Initial JS** ≤ 110 KB gz (framework ~10, num ~13, app + content ≤ 85). CSS ≤ 20 KB gz. Fonts ≤ 120 KB.
- **Mid-range phone:** LCP < 2 s, INP < 150 ms, CLS < 0.05. Sim step p95 < 1 ms. UI scripting < 4 ms per frame. Fewer than 2,500 DOM nodes.
- **Catch-up and saves:** 24 h offline catch-up < 1 s. Saves < 200 KB uncompressed.

---

## 11. Risks and anti-patterns

1. **Reactive engine state.** It couples the sim to the UI, slows headless runs and complicates saves. Keep the engine plain and bridge via `frame`.
2. **Tick-rate-dependent logic** ("chance per tick", `tick % N`). It breaks offline, background and bot runs. Use hazard rates and the dt-invariance test.
3. **Decimal misuse** (operators, `===`, stringifying without hydration). NaN spreads silently; dev builds assert every tick.
4. **Stored derived values** go stale. Use stats with dirty flags.
5. **Renaming ids** breaks saves. Names can change; ids can't.
6. **Unbounded save growth.** Use ring buffers and regenerate curves.
7. **Per-frame re-renders** from new objects in selectors, layout animation or per-element timers.
8. **Save clobbering** by two tabs or a stale build. Web Locks, refuse newer versions, quarantine.
9. **iOS Safari's 7-day storage eviction** for non-installed sites. Request persistence, promote PWA install, nudge exports at milestones.
10. **Stale service worker.** Prompt flow, and cover the update path in e2e.
11. **Decision spam** after catch-up. The governor and inbox cap handle it.
12. **Balancing by feel.** PRs show bot milestone deltas; targets live in data.
13. **Agent drift** (new patterns, edits to shared or generated files, new dependencies). CLAUDE.md, templates, the architecture test, gen-check and core ownership.
14. **Over-building before the design settles.** Ship the core loop, compute + training, saves, the explainer and the bot first, then systems 3–12.
15. **Tool churn.** TS 7 is new and Solid 2 is two weeks old. Pin exact versions, upgrade monthly in one PR, keep the TS 6 alias fallback.

### Open questions for the game design
- Default offline efficiency: 100%, or something like 50%? The engine supports either.
- Which mini-games ship in v1? Each would be a lazy chunk with its own tiny deterministic system.
- Does the first run stay below 1e308? The decision stands either way; it only affects how often `log` notation appears.

### Sources
- npm registry metadata for all packages above (queried 2026-12-01). GitHub releases API for the Pages actions. nodejs.org/dist/index.json.
- [Preact 11 upgrade guide](https://preactjs.com/guide/v11/upgrade-guide/), [Preact 11.0.0-beta.0 release notes](https://github.com/preactjs/preact/releases/tag/11.0.0-beta.0)
- [Solid 2.0 migration guide](https://github.com/solidjs/solid/blob/main/documentation/solid-2.0/MIGRATION.md), [InfoQ: SolidJS 2.0 beta](https://www.infoq.com/news/2026/05/solidjs-2-async/)
