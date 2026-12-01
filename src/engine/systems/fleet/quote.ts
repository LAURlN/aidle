/**
 * Buy quotes (GDD §3.3), pure and ctx-free so the `buy` command and the UI's
 * buy buttons apply the same price, power and cash rules.
 */
import type { Content, FleetDef, HardwareDef } from '#engine/core/content.ts';
import type { CoreState } from '#engine/core/state.ts';
import type { Id, Qty } from '#engine/core/types.ts';
import { money } from '#shared/format/index.ts';
import { capKw, installedKw, isHardwareOnSale, orderPrice, pendingKw, quarterOf, READS, safeStat, yearOf } from './formula.ts';
import type { FleetState } from './state.ts';

/** What a quote reads. A system ctx fits; so does the UI's game. */
export interface QuoteView {
  readonly state: Readonly<CoreState>;
  readonly slice: Readonly<FleetState>;
  readonly content: Content;
  stat: (id: string) => number;
}

const cash = (v: QuoteView, fleet: FleetDef): number => v.state.resources[fleet.cash] ?? 0;

/** Spending may take cash down to minus the credit limit (0 before investors), never further. */
export const canSpend = (v: QuoteView, fleet: FleetDef, cost: number): boolean => cash(v, fleet) - cost >= -safeStat(v.stat, READS.creditLimit) - 1e-6;

/** Cards of `def` that still fit in the power of every lease, built or being built, after what is on order. */
export function cardsThatFit(v: QuoteView, def: HardwareDef): number {
  const s = v.slice;
  const free = capKw(s, v.content, true) - installedKw(s, v.content) - pendingKw(s, v.content);
  return def.kw > 0 ? Math.max(0, Math.floor(free / def.kw + 1e-9)) : Number.MAX_SAFE_INTEGER;
}

/** Cards of a generation bought this calendar quarter (0 once the quarter has turned). */
export function boughtThisQuarter(v: QuoteView, gen: Id): number {
  return v.slice.quotaQuarter === quarterOf(yearOf(v.state, v.content)) ? (v.slice.quota[gen] ?? 0) : 0;
}

export const priceNow = (v: QuoteView, fleet: FleetDef, def: HardwareDef, n: number): number =>
  orderPrice(def, fleet, yearOf(v.state, v.content), boughtThisQuarter(v, def.id), n, safeStat(v.stat, READS.priceMult, 1));

/** The most cards affordable within `budget` (and the spending rule) that also fit in power. */
export function maxBuyable(v: QuoteView, fleet: FleetDef, def: HardwareDef, budget = Infinity): number {
  let lo = 0;
  let hi = Math.min(cardsThatFit(v, def), 1e7);
  const ok = (n: number): boolean => {
    const p = priceNow(v, fleet, def, n);
    return p <= budget && canSpend(v, fleet, p);
  };
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ok(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export interface Quote {
  /** Cards this order would buy (for Max: as many as fit and are affordable, at least 1 to show a price). */
  n: number;
  price: number;
  /** Cards that still fit in power. */
  fit: number;
  /** Why it can't be bought now, or ''. */
  reason: string;
}

export function quote(v: QuoteView, fleet: FleetDef, gen: Id, qty: Qty): Quote {
  const def = v.content.byId.hardware.get(gen);
  if (!def) return { n: 0, price: 0, fit: 0, reason: `Unknown card ${gen}` };
  const fit = cardsThatFit(v, def);
  const labC = safeStat(v.stat, 'lab.c');
  if (!isHardwareOnSale(def, yearOf(v.state, v.content), labC)) return { n: 0, price: 0, fit, reason: `${def.name} is not on sale yet` };
  const noPower = 'No free power: lease more space';
  if (qty === 'max') {
    const n = maxBuyable(v, fleet, def);
    if (n > 0) return { n, price: priceNow(v, fleet, def, n), fit, reason: '' };
    return { n: 1, price: priceNow(v, fleet, def, 1), fit, reason: fit <= 0 ? noPower : 'Not enough cash' };
  }
  const n = Math.floor(qty);
  if (!(n > 0)) return { n: 0, price: 0, fit, reason: 'Buy at least one card' };
  const price = priceNow(v, fleet, def, n);
  if (n > fit) return { n, price, fit, reason: fit <= 0 ? noPower : `Power for ${fit} more only` };
  if (!canSpend(v, fleet, price)) return { n, price, fit, reason: `Not enough cash (${money(price)})` };
  return { n, price, fit, reason: '' };
}
