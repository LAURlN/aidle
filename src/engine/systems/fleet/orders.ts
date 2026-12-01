/**
 * Fleet actions as plain functions over the system ctx: buying (with the
 * allocation premium and the power check), deliveries, selling, the crisis
 * fire sale and the autopilot policy (GDD §3.3).
 */
import type { FleetDef, HardwareDef } from '#engine/core/content.ts';
import { money } from '#shared/format/index.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import type { Id } from '#engine/core/types.ts';
import { capKw, gensBehind, installedKw, leadDays, lotResale, onSale, orderPrice, pendingKw, quarterOf, READS, safeStat, yearOf } from './formula.ts';
import type { FleetState, Lot } from './state.ts';

type Ctx = SystemCtx<FleetState>;

export const FIRE_SALE_REQ = 'req.fleet.fireSale';

const cash = (ctx: Ctx, fleet: FleetDef): number => ctx.state.resources[fleet.cash] ?? 0;

/** Spending may take cash down to minus the credit limit (0 before investors), never further. */
export const canSpend = (ctx: Ctx, fleet: FleetDef, cost: number): boolean => cash(ctx, fleet) - cost >= -safeStat(ctx.stat, READS.creditLimit) - 1e-6;

/** Purchases, leases and sales move cash directly: they are not income, so lifetime earnings don't count them. */
export function pay(ctx: Ctx, fleet: FleetDef, amount: number): void {
  ctx.state.resources[fleet.cash] = cash(ctx, fleet) - amount;
}

/** Resets the per-quarter allocation counters when the calendar quarter changes. */
export function rollQuota(ctx: Ctx, year: number): void {
  const q = quarterOf(year);
  if (q !== ctx.slice.quotaQuarter) {
    ctx.slice.quotaQuarter = q;
    ctx.slice.quota = {};
  }
}

/** Cards of `def` that still fit in the power of every lease, built or being built. */
export function cardsThatFit(ctx: Ctx, def: HardwareDef): number {
  const s = ctx.slice;
  const free = capKw(s, ctx.content, true) - installedKw(s, ctx.content) - pendingKw(s, ctx.content);
  return def.kw > 0 ? Math.max(0, Math.floor(free / def.kw + 1e-9)) : Number.MAX_SAFE_INTEGER;
}

export const priceNow = (ctx: Ctx, fleet: FleetDef, def: HardwareDef, n: number): number =>
  orderPrice(def, fleet, yearOf(ctx.state, ctx.content), ctx.slice.quota[def.id] ?? 0, n, safeStat(ctx.stat, READS.priceMult, 1));

/** The most cards affordable within `budget` (and the spending rule) that also fit in power. */
export function maxBuyable(ctx: Ctx, fleet: FleetDef, def: HardwareDef, budget = Infinity): number {
  let lo = 0;
  let hi = Math.min(cardsThatFit(ctx, def), 1e7);
  const ok = (n: number): boolean => {
    const p = priceNow(ctx, fleet, def, n);
    return p <= budget && canSpend(ctx, fleet, p);
  };
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ok(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Places an order (already validated): pays, counts the quota, schedules the delivery. */
export function placeOrder(ctx: Ctx, fleet: FleetDef, def: HardwareDef, n: number): number {
  const price = priceNow(ctx, fleet, def, n);
  pay(ctx, fleet, price);
  const s = ctx.slice;
  s.quota[def.id] = (s.quota[def.id] ?? 0) + n;
  const day = ctx.state.time.day;
  s.pending.push({ gen: def.id, count: n, boughtDay: day, arriveDay: day + leadDays(def, ctx.content, yearOf(ctx.state, ctx.content)), waiting: false });
  ctx.markDirty();
  return price;
}

function addLot(s: FleetState, lot: Lot): void {
  const last = s.lots.at(-1);
  if (last && last.gen === lot.gen && last.boughtDay === lot.boughtDay) last.count += lot.count;
  else s.lots.push(lot);
}

/** Installs every order due by `dayEnd` that fits in free power, oldest first. */
export function deliver(ctx: Ctx, dayEnd: number): void {
  const s = ctx.slice;
  const hw = ctx.content.byId.hardware;
  let changed = false;
  for (const o of s.pending) {
    if (o.arriveDay > dayEnd || o.count <= 0) continue;
    const def = hw.get(o.gen);
    if (!def) continue;
    const free = capKw(s, ctx.content) - installedKw(s, ctx.content);
    const fit = def.kw > 0 ? Math.max(0, Math.floor(free / def.kw + 1e-9)) : o.count;
    const n = Math.min(o.count, fit);
    if (n > 0) {
      addLot(s, { gen: o.gen, count: n, boughtDay: o.boughtDay });
      o.count -= n;
      changed = true;
      ctx.log(`Delivered: ${n} × ${def.name}.`); // [NEON]
    }
    if (o.count > 0 && !o.waiting) {
      o.waiting = true;
      ctx.log(`${o.count} × ${def.name} arrived with nowhere to plug in. Lease more power.`); // [NEON]
    }
  }
  if (changed) {
    s.pending = s.pending.filter((o) => o.count > 0);
    ctx.markDirty();
  }
}

/** Sells `n` installed cards of a generation, oldest lots first, at `share` × resale. Returns the proceeds. */
export function sellCards(ctx: Ctx, fleet: FleetDef, gen: Id, n: number, share = 1): number {
  const s = ctx.slice;
  const def = ctx.content.byId.hardware.get(gen);
  if (!def) return 0;
  const day = ctx.state.time.day;
  let left = n;
  let proceeds = 0;
  for (const lot of s.lots) {
    if (left <= 0) break;
    if (lot.gen !== gen) continue;
    const k = Math.min(lot.count, left);
    proceeds += share * lotResale(ctx.content, fleet, def, k, lot.boughtDay, day);
    lot.count -= k;
    left -= k;
  }
  s.lots = s.lots.filter((l) => l.count > 0);
  pay(ctx, fleet, -proceeds);
  ctx.markDirty();
  return proceeds;
}

/** The crisis fire sale (GDD §2.2): `share` of every lot at `fireSaleShare` × resale. */
export function fireSale(ctx: Ctx, fleet: FleetDef, share: number): void {
  const s = ctx.slice;
  const total = s.lots.reduce((n, l) => n + l.count, 0);
  if (total <= 0 || !(share > 0)) return;
  let target = Math.max(1, Math.round(total * Math.min(1, share)));
  const byGen = new Map<Id, number>();
  for (const l of s.lots) {
    const k = Math.min(target, Math.floor(l.count * share));
    byGen.set(l.gen, (byGen.get(l.gen) ?? 0) + k);
    target -= k;
  }
  // Rounding leftovers come from the oldest lots.
  for (const l of s.lots) {
    if (target <= 0) break;
    const room = l.count - (byGen.get(l.gen) ?? 0);
    const k = Math.min(target, Math.max(0, room));
    byGen.set(l.gen, (byGen.get(l.gen) ?? 0) + k);
    target -= k;
  }
  let proceeds = 0;
  let sold = 0;
  for (const [gen, k] of byGen) {
    if (k <= 0) continue;
    proceeds += sellCards(ctx, fleet, gen, k, fleet.fireSaleShare);
    sold += k;
  }
  ctx.log(`Fire sale: ${sold} cards sold for ${money(proceeds)}.`); // [NEON]
}

/** Autopilot (GDD §3.10 retirements): once a month, buy the newest generation while busy and retire old cards. */
export function runAutopilot(ctx: Ctx, fleet: FleetDef): void {
  const ap = ctx.slice.autopilot;
  const month = Math.floor(ctx.state.time.day / (365 / 12));
  if (month === ap.month) return;
  ap.month = month;
  const year = yearOf(ctx.state, ctx.content);
  const sale = onSale(ctx.content, year);
  const newest = sale.at(-1);
  if (!newest) return;
  if (ap.retireAfterGens > 0) {
    for (const def of sale) {
      if (gensBehind(ctx.content, def, year) < ap.retireAfterGens) continue;
      const n = ctx.slice.lots.filter((l) => l.gen === def.id).reduce((a, l) => a + l.count, 0);
      if (n > 0) ctx.log(`Autopilot retired ${n} × ${def.name}.`); // [NEON]
      if (n > 0) sellCards(ctx, fleet, def.id, n);
    }
  }
  const util = 1 - safeStat(ctx.stat, 'split.idleShare');
  if (ap.budgetPerMo <= 0 || util < ap.targetUtil) return;
  const n = maxBuyable(ctx, fleet, newest, ap.budgetPerMo);
  if (n <= 0) return;
  placeOrder(ctx, fleet, newest, n);
  ctx.log(`Autopilot ordered ${n} × ${newest.name}.`); // [NEON]
}
