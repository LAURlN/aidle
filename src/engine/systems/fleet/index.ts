/**
 * Fleet (GDD §3.3): buying, delivering, powering and retiring accelerators;
 * leasing facilities; renting out idle compute. Tuning lives in
 * `content.tuning.fleet`; without it the system is idle.
 *
 * Stats read:    `compute.mfu` (base 0.25; research adds its bonus), `staff.infra`,
 *                `split.idle`, `split.idleShare` (compute), `fleet.priceMult` (events),
 *                `finance.creditLimit` (how far purchases may take cash below zero).
 * Stats written: `compute.peak`, `compute.flops` (= peak × MFU × (1 − downtime)),
 *                `compute.mfu` (infra coverage part), `compute.downtime`,
 *                `compute.accelerators`, `fleet.coverage`, `fleet.kw`, `fleet.kwShare`,
 *                `fleet.pending`, `facility.kwCap`, `cost.hardware`, `cost.facilities`,
 *                `fleet.resale`, `fleet.depreciation`, `fleet.spot`, `income.rental`.
 * Request flags: consumes `req.fleet.fireSale` (share of the fleet, from the cash crisis).
 */
import type { FleetDef } from '#engine/core/content.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import type { Id, Modifier, Qty } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { money } from '#shared/format/index.ts';
import { capKw, computeFlows, flowsChanged, installedCards, installedKw, leasesOf, leaseTerms, rentOf, yearOf } from './formula.ts';
import { canSpend, deliver, FIRE_SALE_REQ, fireSale, maxBuyable, pay, placeOrder, priceNow, rollQuota, runAutopilot, sellCards, cardsThatFit } from './orders.ts';
import { initFleet, LEASE_TEMPLATE, LOT_TEMPLATE, ORDER_TEMPLATE, type FleetState } from './state.ts';

export type { Autopilot, FleetFlows, FleetState, Lease, Lot, Order } from './state.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<FleetState>;

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const src = (label: string) => ({ kind: 'system', id: 'fleet', label }) as const;
const pct = (x: number): string => `${Math.round(x * 1000) / 10} %`;

function rules(ctx: Ctx): FleetDef | string {
  return ctx.content.tuning.fleet ?? 'No fleet rules';
}

export const fleet = defineSystem({
  id: 'fleet',
  // Before compute (30): compute splits the capacity fleet publishes.
  order: 25,
  init: initFleet,
  shapes: {
    lots: { list: LOT_TEMPLATE },
    pending: { list: ORDER_TEMPLATE },
    facilities: { list: LEASE_TEMPLATE },
    quota: { map: 0 },
    'flows.power': { map: 0 },
    'flows.resale': { map: 0 },
  },

  tick(ctx) {
    const fl = ctx.content.tuning.fleet;
    if (!fl) return;
    const s = ctx.slice;
    const dayEnd = ctx.state.time.day + ctx.dtDays;
    rollQuota(ctx, yearOf(ctx.state, ctx.content));
    for (const lease of s.facilities) {
      if (lease.ready || lease.readyDay > dayEnd) continue;
      lease.ready = true;
      ctx.log(`${ctx.content.byId.facilities.get(lease.tier)?.name ?? lease.tier} is ready: more power for the racks.`); // [NEON]
      ctx.markDirty();
    }
    deliver(ctx, dayEnd);
    const req = ctx.state.flags[FIRE_SALE_REQ];
    if (req !== undefined) {
      delete ctx.state.flags[FIRE_SALE_REQ];
      if (typeof req === 'number') fireSale(ctx, fl, req);
    }
    if (s.autopilot.on && isUnlocked(ctx.state, fl.autopilotUnlock)) runAutopilot(ctx, fl);
    const next = computeFlows(ctx.state, s, ctx.content, fl, ctx.stat);
    if (flowsChanged(s.flows, next)) ctx.markDirty();
    s.flows = next;
  },

  repair(slice, content) {
    slice.lots = slice.lots.filter((l) => content.byId.hardware.has(l.gen));
    slice.pending = slice.pending.filter((o) => content.byId.hardware.has(o.gen));
    slice.facilities = slice.facilities.filter((f) => content.byId.facilities.has(f.tier));
  },

  modifiers(_state, s, content) {
    const fl = content.tuning.fleet;
    if (!fl) return [];
    const f = s.flows;
    const out: Modifier[] = [];
    const add = (stat: string, value: number, label: string, op: Modifier['op'] = 'flat'): void => {
      if (content.byId.stats.has(stat) && (op === 'mul' ? value !== 1 : value !== 0)) out.push({ stat, op, value, source: src(label) });
    };
    const cards = new Map<Id, number>();
    for (const l of s.lots) cards.set(l.gen, (cards.get(l.gen) ?? 0) + l.count);
    for (const def of content.hardware) {
      const n = cards.get(def.id) ?? 0;
      if (n <= 0) continue;
      add('compute.peak', n * def.peak, `${def.name} ×${n}`);
      add('compute.flops', n * def.peak, `${def.name} ×${n}`);
      add('fleet.resale', f.resale[def.id] ?? 0, `${def.name} ×${n}`);
    }
    // Before the first tick the flow cache is empty; the stat's base MFU stands in.
    const mfu = f.mfu > 0 ? f.mfu : (content.byId.stats.get('compute.mfu')?.base ?? 1);
    add('compute.flops', mfu, `MFU ${pct(mfu)}`, 'mul');
    add('compute.flops', 1 - f.downtime, `Downtime ${pct(f.downtime)}`, 'mul');
    add('compute.mfu', f.mfuAdd, `Infra coverage ${pct(Math.min(1, f.coverage))}`);
    add('compute.downtime', f.downtime, 'Too few infra engineers');
    add('compute.accelerators', installedCards(s), 'Installed cards');
    add('fleet.coverage', f.coverage, 'Infra engineers × cards each ÷ cards');
    const kw = installedKw(s, content);
    const cap = capKw(s, content);
    add('fleet.kw', kw, 'Installed cards');
    add('fleet.kwShare', cap > 0 ? kw / cap : 0, 'Power used ÷ capacity');
    add('fleet.pending', s.pending.reduce((n, o) => n + o.count, 0), 'On order');
    for (const def of content.facilities) {
      const ready = s.facilities.filter((x) => x.tier === def.id && x.ready).length;
      if (ready <= 0) continue;
      add('facility.kwCap', ready * def.kwCap, `${def.name} ×${ready}`);
      add('cost.facilities', rentOf(s, def, fl), `${def.name} ×${ready}`);
      add('cost.hardware', f.power[def.id] ?? 0, `Power: ${def.name}`);
    }
    add('cost.hardware', f.maintenance, `Maintenance ${pct(fl.maintenance)} of list price`);
    add('fleet.depreciation', f.depreciation, 'Resale value lost per year');
    add('fleet.spot', f.spot, 'Market rate');
    add('income.rental', f.rental, 'Idle compute rented out');
    return out;
  },

  commands: {
    /** Orders `n` cards (or as many as fit and are affordable). They arrive after the lead time. */
    buy(ctx: Ctx, p: { gen: Id; n: Qty }): CommandResult {
      const fl = rules(ctx);
      if (typeof fl === 'string') return fail(fl);
      const def = ctx.content.byId.hardware.get(p.gen);
      if (!def) return fail(`Unknown card ${p.gen}`);
      if (def.fromYear > yearOf(ctx.state, ctx.content)) return fail(`${def.name} is not on sale yet`);
      rollQuota(ctx, yearOf(ctx.state, ctx.content));
      const fit = cardsThatFit(ctx, def);
      const n = p.n === 'max' ? maxBuyable(ctx, fl, def) : Math.floor(p.n);
      if (p.n === 'max' && n <= 0) return fail(fit <= 0 ? 'No free power: lease more space' : 'Not enough cash');
      if (!(n > 0)) return fail('Buy at least one card');
      if (n > fit) return fail(fit <= 0 ? 'No free power: lease more space' : `Power for ${fit} more only`);
      const price = priceNow(ctx, fl, def, n);
      if (!canSpend(ctx, fl, price)) return fail(`Not enough cash (${money(price)})`);
      placeOrder(ctx, fl, def, n);
      return { ok: true, count: n };
    },

    /** Sells installed cards at resale, oldest first. */
    sell(ctx: Ctx, p: { gen: Id; n: Qty }): CommandResult {
      const fl = rules(ctx);
      if (typeof fl === 'string') return fail(fl);
      const have = ctx.slice.lots.filter((l) => l.gen === p.gen).reduce((a, l) => a + l.count, 0);
      if (have <= 0) return fail('No cards of that kind');
      const n = p.n === 'max' ? have : Math.min(have, Math.floor(p.n));
      if (!(n > 0)) return fail('Sell at least one card');
      sellCards(ctx, fl, p.gen, n);
      return { ok: true, count: n };
    },

    /** Signs a lease: the setup fee now, rent once it is ready. */
    lease(ctx: Ctx, p: { tier: Id }): CommandResult {
      const fl = rules(ctx);
      if (typeof fl === 'string') return fail(fl);
      const def = ctx.content.byId.facilities.get(p.tier);
      if (!def || def.start) return fail('Unknown facility');
      if (!isUnlocked(ctx.state, fl.facilitiesUnlock)) return fail('Not unlocked yet');
      if (def.fromYear > yearOf(ctx.state, ctx.content)) return fail(`${def.name} is not available yet`);
      const { setup } = leaseTerms(def, fl, leasesOf(ctx.slice, def.id));
      if (!canSpend(ctx, fl, setup)) return fail(`Not enough cash (${money(setup)})`);
      pay(ctx, fl, setup);
      const day = ctx.state.time.day;
      ctx.slice.facilities.push({ tier: def.id, readyDay: day + def.leadDays, ready: def.leadDays <= 0 });
      ctx.markDirty();
      return { ok: true };
    },

    /** Ends the newest lease of a tier, if the cards still fit without it. */
    release(ctx: Ctx, p: { tier: Id }): CommandResult {
      const fl = rules(ctx);
      if (typeof fl === 'string') return fail(fl);
      const def = ctx.content.byId.facilities.get(p.tier);
      if (!def || def.start) return fail('That lease cannot be ended');
      const s = ctx.slice;
      const i = s.facilities.findLastIndex((f) => f.tier === def.id);
      if (i < 0) return fail('No lease of that kind');
      const lease = s.facilities[i];
      const after = capKw(s, ctx.content) - (lease?.ready ? def.kwCap : 0);
      if (installedKw(s, ctx.content) > after + 1e-9) return fail('The cards would have no power: sell some first');
      s.facilities.splice(i, 1);
      ctx.markDirty();
      return { ok: true };
    },

    setRentOut(ctx: Ctx, p: { on: boolean }): CommandResult {
      const fl = rules(ctx);
      if (typeof fl === 'string') return fail(fl);
      if (!isUnlocked(ctx.state, fl.exchangeUnlock)) return fail('Not unlocked yet');
      ctx.slice.rentOut = p.on;
      return { ok: true };
    },

    setAutopilot(ctx: Ctx, p: { on?: boolean; targetUtil?: number; budgetPerMo?: number; retireAfterGens?: number }): CommandResult {
      const fl = rules(ctx);
      if (typeof fl === 'string') return fail(fl);
      if (!isUnlocked(ctx.state, fl.autopilotUnlock)) return fail('Not unlocked yet');
      const ap = ctx.slice.autopilot;
      const finite = (x: number | undefined): boolean => x === undefined || (Number.isFinite(x) && x >= 0);
      if (![p.targetUtil, p.budgetPerMo, p.retireAfterGens].every(finite)) return fail('Settings must be finite and ≥ 0');
      if (p.on !== undefined) ap.on = p.on;
      if (p.targetUtil !== undefined) ap.targetUtil = Math.min(1, p.targetUtil);
      if (p.budgetPerMo !== undefined) ap.budgetPerMo = p.budgetPerMo;
      if (p.retireAfterGens !== undefined) ap.retireAfterGens = Math.floor(p.retireAfterGens);
      return { ok: true };
    },
  },
});
