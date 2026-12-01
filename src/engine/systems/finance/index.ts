/**
 * Finance: net rates, runway and standing orders (direction.md §2b).
 *
 * Standing orders protect the player while away: when a resource's runway
 * drops below an order's threshold during offline simulation, the order's
 * modifiers (spending cuts) and flag apply until the player returns.
 * Thresholds should exceed the engine's largest step (60 s), so an order
 * always fires before the money runs out.
 */
import type { Content } from '#engine/core/content.ts';
import { resolveMod } from '#engine/core/stats.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import type { Modifier } from '#engine/core/types.ts';

export interface OrderState {
  /** Player toggle. */
  enabled: boolean;
  /** Currently cutting spending. */
  active: boolean;
}

export interface FinanceState {
  orders: Record<string, OrderState>;
}

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<FinanceState>;

type StatFn = (id: string) => number;

/** Gross income minus every upkeep line, per second. */
export function netRate(content: Content, res: string, stat: StatFn): number {
  const def = content.byId.resources.get(res);
  if (!def) return 0;
  let net = def.rateStat ? stat(def.rateStat) : 0;
  for (const s of def.upkeepStats ?? []) net -= stat(s);
  return net;
}

/** Seconds until `amount` hits zero at `net` per second: Infinity when not burning, 0 when already ≤ 0. */
export function runwaySec(amount: number, net: number): number {
  if (net >= 0) return Infinity;
  return amount <= 0 ? 0 : amount / -net;
}

export const finance = defineSystem({
  id: 'finance',
  order: 80,
  init: (content: Content): FinanceState => ({
    orders: Object.fromEntries(content.orders.map((o) => [o.id, { enabled: o.defaultOn ?? true, active: false }])),
  }),
  shapes: { orders: { map: { enabled: true, active: false } } },

  tick(ctx) {
    if (!ctx.offline) return;
    for (const def of ctx.content.orders) {
      const o = ctx.slice.orders[def.id];
      if (!o?.enabled || o.active) continue;
      const amount = ctx.state.resources[def.res] ?? 0;
      if (runwaySec(amount, netRate(ctx.content, def.res, ctx.stat)) >= def.runwaySec) continue;
      o.active = true;
      if (def.flag) ctx.state.flags[def.flag] = true;
      ctx.markDirty();
      ctx.log(`Standing order: ${def.name}.`);
    }
  },

  onReturn(ctx) {
    for (const def of ctx.content.orders) {
      const o = ctx.slice.orders[def.id];
      if (!o?.active) continue;
      o.active = false;
      if (def.flag) delete ctx.state.flags[def.flag];
      ctx.markDirty();
      ctx.outbox.push({ type: 'toast', text: `While you were away: ${def.name}. Spending is back to normal.`, key: `order:${def.id}` });
    }
  },

  modifiers(_state, slice, content) {
    const mods: Modifier[] = [];
    for (const def of content.orders) {
      if (slice.orders[def.id]?.active) for (const spec of def.mods) mods.push(resolveMod(spec, { kind: 'order', id: def.id }));
    }
    return mods;
  },

  commands: {
    setOrder(ctx: Ctx, p: { id: string; enabled: boolean }): CommandResult {
      const o = ctx.slice.orders[p.id];
      if (!o) return { ok: false, reason: 'Unknown standing order' };
      o.enabled = p.enabled;
      return { ok: true };
    },
  },
});
