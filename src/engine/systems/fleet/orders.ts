/**
 * Fleet actions as plain functions over the system ctx: buying (with the
 * allocation premium and the power check), deliveries, selling, the crisis
 * fire sale and the autopilot policy (GDD §3.3).
 */
import type { FleetDef, HardwareDef } from '#engine/core/content.ts';
import { money } from '#shared/format/index.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import type { Id } from '#engine/core/types.ts';
import { capKw, gensBehind, installedKw, leadDays, lotResale, onSale, quarterOf, safeStat, yearOf } from './formula.ts';
import { maxBuyable, priceNow } from './quote.ts';
import type { FleetState, Lot } from './state.ts';

type Ctx = SystemCtx<FleetState>;

export const FIRE_SALE_REQ = 'req.fleet.fireSale';

const cash = (ctx: Ctx, fleet: FleetDef): number => ctx.state.resources[fleet.cash] ?? 0;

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

/** Places an order (already validated): pays, counts the quota, schedules the delivery. */
export function placeOrder(ctx: Ctx, fleet: FleetDef, def: HardwareDef, n: number): number {
  rollQuota(ctx, yearOf(ctx.state, ctx.content));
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

/**
 * Autopilot (GDD §3.10): once a month, safely retire obsolete cards ONLY when
 * already replaced by installed newer cards (or to free exact power for newer
 * cards already delivered and waiting), and buy the newest affordable generation
 * while busy. Never strips a lab to zero compute or sells unreplaced cards.
 */
export function runAutopilot(ctx: Ctx, fleet: FleetDef): void {
  const ap = ctx.slice.autopilot;
  const month = Math.floor(ctx.state.time.day / (365 / 12));
  if (month === ap.month) return;
  ap.month = month;
  const year = yearOf(ctx.state, ctx.content);
  const labC = safeStat(ctx.stat, 'lab.c');
  const sale = onSale(ctx.content, year, labC);
  if (sale.length === 0) return;

  const isOld = (def: HardwareDef): boolean => ap.retireAfterGens > 0 && gensBehind(ctx.content, def, year, labC) >= ap.retireAfterGens;

  if (ap.retireAfterGens > 0) {
    let newerCards = 0;
    let newerFlops = 0;
    let totalCards = 0;
    for (const l of ctx.slice.lots) {
      const def = ctx.content.byId.hardware.get(l.gen);
      if (!def || l.count <= 0) continue;
      totalCards += l.count;
      if (!isOld(def)) {
        newerCards += l.count;
        newerFlops += def.peak * l.count;
      }
    }

    // Case A: newer cards already arrived and are strictly waiting for power — free just enough kW from old cards.
    let waitingKw = 0;
    for (const o of ctx.slice.pending) {
      if (!o.waiting || o.count <= 0) continue;
      const def = ctx.content.byId.hardware.get(o.gen);
      if (def && !isOld(def)) waitingKw += def.kw * o.count;
    }
    if (waitingKw > 0) {
      const freeKw = Math.max(0, capKw(ctx.slice, ctx.content) - installedKw(ctx.slice, ctx.content));
      let needKw = Math.max(0, waitingKw - freeKw);
      for (const def of sale) {
        if (!(needKw > 1e-9) || !isOld(def) || !(def.kw > 0)) continue;
        const have = ctx.slice.lots.filter((l) => l.gen === def.id).reduce((a, l) => a + l.count, 0);
        const sell = Math.min(have, Math.ceil(needKw / def.kw));
        if (sell > 0) {
          sellCards(ctx, fleet, def.id, sell);
          ctx.log(`Autopilot retired ${sell} × ${def.name} to make room for waiting cards.`);
          needKw -= sell * def.kw;
          totalCards -= sell;
        }
      }
    }

    // Case B: normal retirement — ONLY retire old cards once installed newer cards already provide ≥ 2× their FLOP/s.
    if (newerCards > 0 && newerFlops > 0) {
      let retiredFlops = 0;
      const retireBudgetFlops = newerFlops * 0.5;
      for (const def of sale) {
        if (!isOld(def)) continue;
        const have = ctx.slice.lots.filter((l) => l.gen === def.id).reduce((a, l) => a + l.count, 0);
        if (have <= 0) continue;
        const maxKeepSafe = Math.max(0, totalCards - 1);
        const maxByFlops = def.peak > 0 ? Math.floor((retireBudgetFlops - retiredFlops) / def.peak) : have;
        const sell = Math.min(have, maxKeepSafe, Math.max(0, maxByFlops));
        if (sell > 0) {
          sellCards(ctx, fleet, def.id, sell);
          ctx.log(`Autopilot retired ${sell} × ${def.name}.`);
          retiredFlops += sell * def.peak;
          totalCards -= sell;
        }
      }
    }
  }

  const util = 1 - safeStat(ctx.stat, 'split.idleShare');
  if (ap.budgetPerMo <= 0 || util < ap.targetUtil) return;
  // Pick the newest affordable generation that isn't already obsolete (or any generation if fleet is empty).
  const hasAny = ctx.slice.lots.some((l) => l.count > 0);
  const candidates = sale.filter((d) => !hasAny || !isOld(d)).toReversed();
  for (const def of candidates) {
    const n = maxBuyable(ctx, fleet, def, ap.budgetPerMo);
    if (n <= 0) continue;
    placeOrder(ctx, fleet, def, n);
    ctx.log(`Autopilot ordered ${n} × ${def.name}.`);
    return;
  }
}
