/**
 * Economy: integrates resource production, and handles buying and tap actions.
 * Works on the core `resources`, `lifetime` and `owned` slices.
 *
 * Stats read: each resource's `rateStat`, `incomeStats` and `upkeepStats`
 * (all per in-game year, decisions D16), each action's `amountStat`.
 */
import { maxBuyable, priceFor } from '#engine/core/cost.ts';
import { addResource } from '#engine/core/effects.ts';
import { resolveMod } from '#engine/core/stats.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import type { Modifier, Qty } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { grossRate, upkeepRate } from './selectors.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<undefined>;

const fail = (reason: string): CommandResult => ({ ok: false, reason });

export const economy = defineSystem({
  id: 'economy',
  order: 10,

  tick(ctx) {
    const years = ctx.dtYears;
    if (years <= 0) return;
    for (const r of ctx.content.resources) {
      // Rates are constant within a step, so linear integration is exact for any dt.
      // Income and upkeep are applied separately so lifetime counts gross income.
      const income = grossRate(r, ctx.stat);
      if (income !== 0) addResource(ctx.state, r.id, income * years, r.allowNegative);
      const upkeep = upkeepRate(r, ctx.stat);
      if (upkeep !== 0) addResource(ctx.state, r.id, -upkeep * years, r.allowNegative);
    }
  },

  modifiers(state, _slice, content) {
    const mods: Modifier[] = [];
    for (const b of content.buyables) {
      const level = state.owned[b.id] ?? 0;
      if (level > 0) for (const spec of b.mods) mods.push(resolveMod({ ...spec, perLevel: spec.perLevel ?? true }, { kind: 'buyable', id: b.id }, level));
    }
    return mods;
  },

  commands: {
    /** Buys `qty` levels (or as many as affordable). Reports the count bought. */
    buy(ctx: Ctx, p: { id: string; qty: Qty }): CommandResult {
      const def = ctx.content.byId.buyables.get(p.id);
      if (!def) return fail(`Unknown item ${p.id}`);
      if (!isUnlocked(ctx.state, def.unlock)) return fail('Not unlocked yet');
      const owned = ctx.state.owned[def.id] ?? 0;
      const room = (def.maxLevel ?? Infinity) - owned;
      if (room <= 0) return fail('Already maxed');
      const have = (res: string): number => ctx.state.resources[res] ?? 0;
      const affordable = maxBuyable(def.cost, owned, have, room);
      const n = p.qty === 'max' ? affordable : Math.min(Math.floor(p.qty), room);
      if (n <= 0 || n > affordable) {
        const short = priceFor(def.cost, owned, Math.max(1, n)).find((c) => c.amount > have(c.res));
        return fail(`Not enough ${ctx.content.byId.resources.get(short?.res ?? '')?.name ?? 'resources'}`);
      }
      for (const price of priceFor(def.cost, owned, n)) addResource(ctx.state, price.res, -price.amount);
      ctx.state.owned[def.id] = owned + n;
      ctx.markDirty();
      return { ok: true, count: n };
    },

    /** Runs a tap action once. */
    tap(ctx: Ctx, p: { id: string }): CommandResult {
      const def = ctx.content.byId.actions.get(p.id);
      if (!def) return fail(`Unknown action ${p.id}`);
      for (const g of def.grants) {
        const amount = ctx.stat(g.amountStat);
        addResource(ctx.state, g.res, amount);
        ctx.outbox.push({ type: 'fx', name: 'gain', target: def.id, value: amount });
      }
      return { ok: true, count: 1 };
    },
  },
});
