---
name: add-content
description: Recipe for adding AIdle game content as data (resources, stats, buyables, experiments, unlock-schedule rows, panels, decision events, feed posts, ticker lines, pacing targets) without engine changes. Use when adding or tuning items, events or text.
---

# Add content

Content is typed data in `src/content/<pack>/` (a `ContentPack`, see `src/engine/core/content.ts`). `npm run gen` discovers packs. **No functions, no logic**: if you need behaviour, use the **add-system** skill. `src/content/demo/` is the M0 placeholder pack; M1 replaces it.

## 1. Where

- New pack: `src/content/<pack>/index.ts` exporting `export const pack: ContentPack = { id: '<pack>', … }`, then run `npm run gen`.
- Split big packs into files (`economy.ts`, `stories.ts`) and spread them into `pack`, as the demo does.
- Content may import only `#engine/core/content.ts`, `#engine/core/types.ts` and other content (tested).

## 2. IDs and text

- ids are `snake_case` and **permanent**: saves reference them. Change `name`, never `id`.
- Player-facing text follows `docs/design/style-guide.md` (specific, deadpan, driven by the mechanics; check its banned list). Text may use `{lab}` templating; `src/ui/bridge/text.ts` lists the variables.
- Every resource and stat declares a `unit` (`count`, `money`, `flopsRate`, `tokens`, …) so numbers format correctly, with real SI units for compute and power.

## 3. Kinds

| Kind | Key fields | Notes |
|---|---|---|
| Resource | `id, name, unit, rateStat?, incomeStats?, upkeepStats?, allowNegative?, hud?, reveal?` | rates are **per in-game year** (D16); `hud` is the HUD order (phones show 3); `reveal` is a condition |
| Curve | `id, interp: 'linear' \| 'log' \| 'step', points: [x, value][]` | any "value by year" table (D20); read with `curveAt` |
| Stat | `id, name, base, unit, min?, max?, description?` | dotted ids (`insight.rate`); modifiers stack flat → inc → mul → pow |
| Buyable | `id, name, flavor?, panel, cost: [{ res, base, growth }], maxLevel?, mods, unlock?` | growth ≥ 1 (geometric); `mods` scale per level; `maxLevel: 1` makes a one-off upgrade |
| Experiment | `id, name, days, insight, when?, summary?, result?` | picked Era 1 experiment card (D22); runs on the GPU and pays `insight × experiment.yield` ✦ |
| Unlock row | `id, order, name, when, target, blurb?` | `target` is `{ hub }`, `{ panel }` or `{ system }`; rows fire strictly in `order`, one at a time; the next row is teased with progress |
| Panel | `id, hub, order, title, unlock?` | the component lives in `src/ui/panels/<folder>/index.tsx` |
| Event | `id, title, text, trigger: { when, ratePerHour, once? }, cooldownSec?, important?, urgent?, choices, defaultChoice, timeoutSec` | decisions are conditional and probabilistic, never scheduled; the default choice has no cost; `urgent` skips spacing and never auto-resolves; choices act on other systems through request flags (D18) |
| Feed post | `id, author: { name, handle }, text, when, reactions?` | posted once, when `when` first holds |
| Ticker line | `id, text, when?` | rotates every 20 s of game time while eligible |
| Model data | `areas`, `sizes`, `focus`, `staff`, `split` | see `demo/models.ts` and `demo/economy.ts` |

Conditions (`Cond`): `{ all }`, `{ any }`, `{ not }`, `{ res, gte }`, `{ lifetime, gte }`, `{ owned, gte? }`, `{ stat, gte }`, `{ flag, eq? }`, `{ unlocked }`, `{ simSec }`. Each one evaluates, describes itself ("Requires: 15 Insight earned") and reports 0..1 progress, so teasers come for free.

Effects (event choices): `{ mod: { stat, op, value, durationSec? } }` (timed when `durationSec` is set), `{ grant, amount }`, `{ setFlag, value? }`, `{ log }`. A resolved choice also sets the flag `event.<id>.choice`.

## 4. Pacing

- One new thing at a time (direction.md §5c). A new system or panel gets its own unlock row with its own `when`, spaced from its neighbours.
- `src/content/pacing.ts` holds decision spacing, tray size, calendar speed, `unlockMinGapSec`, and the milestone targets (`{ id, label, when, targetMin: [lo, hi] }`) that the balance bot reports against.

## 5. Verify

```sh
npm run gen && npm run check        # validateContent: unknown references, duplicate ids, bad costs, schedule order
npm run balance:quick               # milestone times vs targets; unlock spacing must pass
```

`validateContent` runs in `tests/unit/content.test.ts`; each message names the item and the problem. Then use the **playtest** skill (`node tools/shot.ts --fixture …`) to look at the new rows, teasers and cards on desktop and mobile. Paste the `balance:quick` table in the PR.
