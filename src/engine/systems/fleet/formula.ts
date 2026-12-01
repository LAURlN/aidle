/**
 * Fleet formulas (GDD §2.1, §2.4, §3.3), pure: power, prices with the
 * allocation premium, resale and depreciation, coverage, rental.
 */
import { yearAtDay } from '#engine/core/calendar.ts';
import type { Content, FacilityDef, FleetDef, HardwareDef } from '#engine/core/content.ts';
import { curveAt } from '#engine/core/curve.ts';
import type { CoreState } from '#engine/core/state.ts';
import type { Id } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { FleetFlows, FleetState, Lease } from './state.ts';

type StatFn = (id: string) => number;

export const HOURS_PER_YEAR = 8760;

/** Stats fleet reads (writers per GDD §7.1; the stat's base is the stub until they exist). */
export const READS = {
  mfu: 'compute.mfu',
  infra: 'staff.infra',
  idle: 'split.idle',
  priceMult: 'fleet.priceMult',
  creditLimit: 'finance.creditLimit',
} as const;

/** A stat that may be missing from content reads `fallback` instead of NaN. */
export const safeStat = (stat: StatFn, id: string, fallback = 0): number => {
  const v = stat(id);
  return Number.isFinite(v) ? v : fallback;
};

const curve = (content: Content, id: Id | undefined, year: number, fallback: number): number => {
  const c = id === undefined ? undefined : content.byId.curves.get(id);
  return c ? curveAt(c, year) : fallback;
};

export const yearOf = (state: Readonly<CoreState>, content: Content): number => yearAtDay(state.time.day, content.pacing.calendar);

/** Calendar quarter index (year × 4 + q) at a fractional year. */
export const quarterOf = (year: number): number => Math.floor(year * 4 + 1e-9);

// ── power ───────────────────────────────────────────────────────────────

export const installedCards = (s: Readonly<FleetState>): number => s.lots.reduce((n, l) => n + l.count, 0);

export function installedKw(s: Readonly<FleetState>, content: Content): number {
  let kw = 0;
  for (const l of s.lots) kw += l.count * (content.byId.hardware.get(l.gen)?.kw ?? 0);
  return kw;
}

export function pendingKw(s: Readonly<FleetState>, content: Content): number {
  let kw = 0;
  for (const o of s.pending) kw += o.count * (content.byId.hardware.get(o.gen)?.kw ?? 0);
  return kw;
}

/** Power the leases can feed: ready ones only, or (for orders) those still being built too. */
export function capKw(s: Readonly<FleetState>, content: Content, includeBuilding = false): number {
  let kw = 0;
  for (const f of s.facilities) if (f.ready || includeBuilding) kw += content.byId.facilities.get(f.tier)?.kwCap ?? 0;
  return kw;
}

/** IT load per ready lease, filling facilities in content order (the garage first). */
export function loadByLease(s: Readonly<FleetState>, content: Content): { lease: Lease; def: FacilityDef; kw: number }[] {
  let left = installedKw(s, content);
  const out: { lease: Lease; def: FacilityDef; kw: number }[] = [];
  for (const def of content.facilities) {
    for (const lease of s.facilities) {
      if (lease.tier !== def.id || !lease.ready) continue;
      const kw = Math.min(left, def.kwCap);
      left -= kw;
      out.push({ lease, def, kw });
    }
  }
  return out;
}

// ── prices ──────────────────────────────────────────────────────────────

/** Whether a generation is on sale now: its historical year arrived OR Lab C reached `unlockC`. */
export const isHardwareOnSale = (def: HardwareDef, year: number, labC = 0): boolean => def.fromYear <= year || (def.unlockC !== undefined && labC >= def.unlockC);

/** Generations on sale at a year / capability, oldest first. */
export const onSale = (content: Content, year: number, labC = 0): HardwareDef[] => content.hardware.filter((h) => isHardwareOnSale(h, year, labC));

export function newerOnSale(content: Content, def: HardwareDef, year: number, labC = 0): boolean {
  return content.hardware.some((h) => h.fromYear > def.fromYear && isHardwareOnSale(h, year, labC));
}

/** Generations behind the newest one on sale (0 = newest). */
export function gensBehind(content: Content, def: HardwareDef, year: number, labC = 0): number {
  const sale = onSale(content, year, labC);
  const i = sale.findIndex((h) => h.id === def.id);
  return i < 0 ? 0 : sale.length - 1 - i;
}

/**
 * Total price of `n` more cards when `bought` were already bought this quarter.
 * While the generation is new, card i costs price × premium^⌊i / quota⌋ (GDD §3.3).
 */
export function orderPrice(def: HardwareDef, fleet: FleetDef, year: number, bought: number, n: number, priceMult = 1): number {
  if (n <= 0) return 0;
  const unit = def.price * priceMult;
  const quota = def.quota ?? 0;
  if (quota <= 0 || year >= def.fromYear + fleet.quotaWindowYears) return unit * n;
  let total = 0;
  let i = bought;
  let left = n;
  while (left > 0) {
    const block = Math.floor(i / quota);
    const take = Math.min(left, (block + 1) * quota - i);
    total += take * unit * fleet.quotaPremium ** block;
    i += take;
    left -= take;
  }
  return total;
}

export const leadDays = (def: HardwareDef, content: Content, year: number): number => Math.max(0, curve(content, def.leadCurve, year, def.leadDays));

/** Lease and setup of the k-th lease of a tier (k = leases already held), × growth^k. */
export function leaseTerms(def: FacilityDef, fleet: FleetDef, k: number): { lease: number; setup: number } {
  const g = fleet.leaseGrowth ** Math.max(0, k);
  return { lease: def.lease * g, setup: def.setup * g };
}

export const leasesOf = (s: Readonly<FleetState>, tier: Id): number => s.facilities.filter((f) => f.tier === tier).length;

/** Yearly rent of every ready lease of a tier (the k-th costs × growth^k). */
export function rentOf(s: Readonly<FleetState>, def: FacilityDef, fleet: FleetDef): number {
  let total = 0;
  let k = 0;
  for (const f of s.facilities) {
    if (f.tier !== def.id) continue;
    if (f.ready) total += leaseTerms(def, fleet, k).lease;
    k++;
  }
  return total;
}

// ── value ───────────────────────────────────────────────────────────────

/** Resale of one card: price × 0.7^age × (0.6 once a newer generation is on sale). */
export function resaleEach(def: HardwareDef, fleet: FleetDef, ageYears: number, newer: boolean): number {
  return def.price * fleet.resaleYearly ** Math.max(0, ageYears) * (newer ? fleet.resaleNewer : 1);
}

export function lotResale(content: Content, fleet: FleetDef, def: HardwareDef, count: number, boughtDay: number, day: number, labC = 0): number {
  const age = (day - boughtDay) / 365;
  return count * resaleEach(def, fleet, age, newerOnSale(content, def, yearAtDay(day, content.pacing.calendar), labC));
}

// ── flows ───────────────────────────────────────────────────────────────

export function computeFlows(state: Readonly<CoreState>, s: Readonly<FleetState>, content: Content, fleet: FleetDef, stat: StatFn): FleetFlows {
  const day = state.time.day;
  const year = yearOf(state, content);
  const cards = installedCards(s);
  const infra = safeStat(stat, READS.infra);
  const coverage = cards > 0 ? (infra * curve(content, fleet.gpusPerInfraCurve, year, 0)) / cards : 0;
  const cov = Math.min(1, coverage);

  const power: Record<Id, number> = {};
  for (const { def, kw } of loadByLease(s, content)) {
    if (kw <= 0) continue;
    power[def.id] = (power[def.id] ?? 0) + kw * HOURS_PER_YEAR * curve(content, def.elecCurve, year, 0) * def.pue;
  }

  let maintenance = 0;
  const resale: Record<Id, number> = {};
  const labC = safeStat(stat, 'lab.c');
  let totalResale = 0;
  for (const l of s.lots) {
    const def = content.byId.hardware.get(l.gen);
    if (!def) continue;
    maintenance += fleet.maintenance * def.price * l.count;
    const v = lotResale(content, fleet, def, l.count, l.boughtDay, day, labC);
    resale[def.id] = (resale[def.id] ?? 0) + v;
    totalResale += v;
  }

  const spot = curve(content, fleet.spotCurve, year, 0);
  const renting = s.rentOut && isUnlocked(state, fleet.exchangeUnlock);
  const rental = renting ? (Math.max(0, safeStat(stat, READS.idle)) / 1e15) * HOURS_PER_YEAR * spot * fleet.rentalShare : 0;

  return {
    mfu: safeStat(stat, READS.mfu),
    coverage,
    mfuAdd: fleet.coverageMfu * cov,
    downtime: fleet.downtime * (1 - cov),
    power,
    maintenance,
    resale,
    // d/dt [price × 0.7^age] = resale × ln(1/0.7): the yearly drop in resale value.
    depreciation: totalResale * -Math.log(fleet.resaleYearly),
    rental,
    spot,
  };
}

const moved = (x: number, y: number): boolean => x !== y && Math.abs(x - y) > 0.005 * Math.max(Math.abs(x), Math.abs(y));

function mapMoved(a: Record<Id, number>, b: Record<Id, number>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (moved(a[k] ?? 0, b[k] ?? 0)) return true;
  return false;
}

/** True when a flow moved enough to rebuild stats (> 0.5 %). */
export function flowsChanged(a: FleetFlows, b: FleetFlows): boolean {
  for (const key of ['mfu', 'coverage', 'mfuAdd', 'downtime', 'maintenance', 'depreciation', 'rental', 'spot'] as const) if (moved(a[key], b[key])) return true;
  return mapMoved(a.power, b.power) || mapMoved(a.resale, b.resale);
}
