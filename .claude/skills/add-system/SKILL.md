---
name: add-system
description: Step-by-step recipe for adding a new AIdle engine system end to end (state slice, dt-robust tick, commands, stats and modifiers, content, unlock entry, UI panel, tests, pacing). Use when a feature needs new simulation logic, not just new data.
---

# Add a system

A system is one vertical slice of the sim: an optional saved state slice, a dt-robust `tick`, commands, and modifiers it contributes to stats. Examples to copy: `src/engine/systems/staff` (state + tick + commands + modifiers), `compute` (state + commands + a selector), `clock` (commands only).

If the feature is only new numbers, items, events or text, you don't need a system: use the **add-content** skill.

## 1. Scaffold

```sh
npm run new:system -- energy        # snake_case id; creates src/engine/systems/energy/ and regenerates the registry
```

You get `index.ts` (a working `defineSystem` with a slice, a tick and one command) and `energy.test.ts` (a command test and a dt-invariance test). The system is live at once: `GameState['energy']` and `game.dispatch('energy/…')` are typed through `src/engine/registry.gen.ts` (generated; never edit it).

## 2. State (`init`, `shapes`)

- The slice is plain JSON: numbers, strings, booleans, arrays, records. **No derived values** (a multiplier is a stat, not a field).
- Fixed keys need nothing more: `hydrate` fills defaults for keys missing from old saves and drops unknown keys, so adding a field needs no migration.
- Dynamic collections (lists, records keyed at runtime) need a `shapes` entry so saves can be rebuilt: `shapes: { pending: { list: { role: 'research', count: 0, readyAt: 0 } } }`. Paths are relative to the slice; `*` matches any key.
- If content can disappear between versions, add `repair(slice, content)` to drop stale references after load (see `events`).
- Pick `order` (tick order, gaps of 10; see the existing systems) and `maxDt` if the tick can't handle 60 s steps.

## 3. Tick: dt-robust, always

- **Every game rate is per in-game year** (decisions D16): integrate `x += ratePerYear * ctx.dtYears`; drift gauges with `ctx.dtDays`; game hazards use `1 − e^(−rate·dtYears)`. Raw `dt` (sim seconds) is only for real-time things (UI pacing, decision timeouts). Carry remainders across steps. Never count ticks or use `tick % N`.
- Durations are in-game days: store an absolute `endDay` against `ctx.state.time.day`, never a sim second.
- A value that depends on other stats each tick goes in a `flows` cache (D17); cross-system actions go through request flags (D18).
- Randomness: only `ctx.rng` (this system's seeded stream). Time: only `dt`, `ctx.dtYears`/`ctx.dtDays` and `ctx.state.time`.
- Anything the player must react to calls `ctx.requestPause(reason, important)` and logs with `ctx.log(text)`. Toasts and effects go to `ctx.outbox`.
- After changing anything a modifier provider reads, call `ctx.markDirty()`.

## 4. Coupling: stats, flags, conditions

- Declare the system's stats in content (`StatDef` in a pack's `stats`), with a unit, so the UI can format and explain them.
- Contribute to stats with `modifiers(state, slice, content)` (flat, inc, mul, pow). `game.explain(stat)` then lists the system as a source.
- Read other systems only through `ctx.stat(id)`, flags and conditions, **never their slices**. List the stats you read and write in the header comment of `index.ts`.

## 5. Commands

Each command is `(ctx: Ctx, payload) => CommandResult`; annotate `ctx` explicitly (see the template). Validate everything (unknown ids, negative or non-finite numbers) and return `{ ok: false, reason }` with player-readable text: the UI shows `reason` as a toast. The UI calls commands through `command('energy/name', payload)`.

## 6. Content and unlock

- Add the data (stats, resources, buyables, events) to a content pack (add-content skill). Content stays data: no functions.
- Reveal the system with **one new row** in `content.unlocks` (`target: { system: 'energy' }`, or a `{ hub }` or `{ panel }` target), with a `when` condition and a one-line `blurb` naming the first action. One new system at a time: the pacing test fails if two unlocks fire within `pacing.unlockMinGapSec`.
- A system that should do nothing before its unlock checks `isUnlocked(ctx.state, '<unlock id>')` in its tick.

## 7. UI panel

- Add the panel to content: `panels: [{ id: 'infra_energy', hub: 'infra', order: 20, title: 'Energy', unlock: 'energy_online' }]`.
- Create `src/ui/panels/<folder>/index.tsx` exporting `panels: PanelComponents = { infra_energy: EnergyPanel }`, then run `npm run gen`.
- Build it from kit components (`BuyList`, `StatTile`, `ActionButton`, `Meter`, `Teaser`, `Tip` + `StatBreakdown`). Read state with `useView` (primitives or `shallowEq` arrays) and write with `command()`. Colours come only from tokens. Follow the per-system template: hero, at most two primary actions, list, details on demand.

## 8. Tests

- Unit tests next to the system: each command (success and refusal), the tick, and the **dt-invariance** case from the template (one big `advance` equals many small `step`s).
- If you added a dynamic collection, add a save round-trip (`seal` → `loadEnvelopeText`) or extend `src/engine/save/save.test.ts`.
- A structural change to existing saved data (rename, move, type change) needs a `SAVE_VERSION` bump, a migration and a fixture: see `src/engine/save/migrations/index.ts`.
- UI: extend `tests/e2e/smoke.spec.ts` if the panel has a core flow, and add a dev fixture in `src/ui/dev/fixtures.ts` that reaches it.

## 9. Verify

```sh
npm run gen && npm run check && npm run balance:quick && npm run e2e:smoke
```

Then use the **playtest** skill: screenshot the new panel at 1440×900 and 390×844 in both themes and fix what looks wrong. Put the `balance:quick` table in the PR, and adjust the targets in `src/content/pacing.ts` if the system moves milestones.
