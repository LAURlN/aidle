/**
 * Finance formulas (GDD §2.1–2.3), pure. `computeFlows` turns stats and state
 * into the flow cache; the system publishes it.
 */
import { DAYS_PER_YEAR, yearAtDay } from '#engine/core/calendar.ts';
import type { Content, FinanceDef } from '#engine/core/content.ts';
import { curveAt } from '#engine/core/curve.ts';
import type { CoreState } from '#engine/core/state.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { grossRate, netRate, runwayMonths } from '#engine/systems/economy/selectors.ts';
import { NO_PROMISE_DAYS, NO_RUNWAY_LIMIT, type FinanceFlows, type FinanceState } from './state.ts';

type StatFn = (id: string) => number;

/** Stats finance reads (writers per GDD §7.1; until they exist the stat's base is the stub). */
export const READS = {
  resale: 'fleet.resale',
  accelerators: 'compute.accelerators',
  staff: 'staff.total',
  benchText: 'lab.bench.text',
  gapText: 'lab.benchGap.text',
  gapVision: 'lab.benchGap.vision',
  barText: 'bar.text',
} as const;

const clamp = (lo: number, hi: number, x: number): number => Math.min(hi, Math.max(lo, x));
/** A stat that may be missing from content reads 0 instead of NaN. */
const safe = (stat: StatFn, id: string): number => {
  const v = stat(id);
  return Number.isFinite(v) ? v : 0;
};

export const creditActive = (state: Readonly<CoreState>, fin: FinanceDef): boolean => isUnlocked(state, fin.creditUnlock);

/** Hype as finance sees it: the hype gauge once it is live, else the default (GDD §2.3). */
export function hypeLevel(state: Readonly<CoreState>, fin: FinanceDef): number {
  const v = state.resources[fin.hypeResource];
  return v !== undefined && isUnlocked(state, fin.hypeUnlock) ? v : fin.defaultHype;
}

/** V_fair's three parts before any penalty: revenue × 12, premium × rank × hype, fleet. */
export function valuationParts(state: Readonly<CoreState>, content: Content, fin: FinanceDef, stat: StatFn, revenue: number): { revenue: number; premium: number; fleet: number } {
  const v = fin.valuation;
  const year = yearAtDay(state.time.day, content.pacing.calendar);
  const premiumCurve = content.byId.curves.get(fin.premiumCurve);
  const hasText = safe(stat, READS.benchText) > 0;
  const p = (premiumCurve ? curveAt(premiumCurve, year) : 0) * (hasText ? 1 : v.noTextShare);
  const gap = safe(stat, hasText ? READS.gapText : READS.gapVision);
  const rankF = 10 ** (v.rankSlope * clamp(v.rankMin, v.rankMax, gap));
  const hypeF = v.hypeBase + (v.hypeSlope * hypeLevel(state, fin)) / 100;
  return { revenue: v.revenueMultiple * revenue, premium: p * rankF * hypeF, fleet: v.resaleShare * safe(stat, READS.resale) };
}

/** W_text at a year: the world-standard table, or the `bar.text` stat until S7 provides the table. */
export function worldText(content: Content, year: number, stat: StatFn): number {
  const w = content.byId.worldStandard.get('text');
  return w ? curveAt({ id: 'text', interp: 'linear', points: w.points }, year) : safe(stat, READS.barText);
}

/** The Hype Debt promise bar for a round at multiple k (GDD §2.3). */
export function promiseBar(content: Content, fin: FinanceDef, day: number, k: number, stat: StatFn): number {
  const year = yearAtDay(day, content.pacing.calendar);
  return worldText(content, year + 1, stat) + fin.promise.barPerLog2K * Math.log2(k);
}

export function computeFlows(state: Readonly<CoreState>, slice: Readonly<FinanceState>, content: Content, fin: FinanceDef, stat: StatFn): FinanceFlows {
  const day = state.time.day;
  const cash = state.resources[fin.cash] ?? 0;
  const cashDef = content.byId.resources.get(fin.cash);
  const revenue = cashDef ? grossRate(cashDef, stat) : 0;
  const credit = creditActive(state, fin);
  const debt = Math.max(0, -cash);

  const interestCurve = content.byId.curves.get(fin.interestCurve);
  const interestRate = interestCurve ? curveAt(interestCurve, yearAtDay(day, content.pacing.calendar)) : 0;
  const interest = credit ? debt * interestRate : 0;

  const creditResale = fin.credit.resaleShare * safe(stat, READS.resale);
  const creditRevenue = fin.credit.revenueShare * revenue;
  const creditLimit = creditResale + creditRevenue;

  const parts = valuationParts(state, content, fin, stat, revenue);
  const vPenalty = day < slice.penaltyUntilDay ? fin.promise.penaltyMult : 1;
  const value = (parts.revenue + parts.premium + parts.fleet) * vPenalty;

  // Net uses the published interest line (one step behind, like every flow).
  const net = netRate(content, fin.cash, stat);
  const months = runwayMonths(cash + creditLimit, net);
  const runwayMo = Number.isFinite(months) ? Math.min(NO_RUNWAY_LIMIT, months) : NO_RUNWAY_LIMIT;

  const last = slice.rounds.at(-1);
  const roundReady = credit && (!last || day - last.day >= fin.rounds.minGapDays) ? 1 : 0;
  let promiseDueDays = NO_PROMISE_DAYS;
  for (const r of slice.rounds) if (r.status === 'open') promiseDueDays = Math.min(promiseDueDays, Math.max(0, r.dueDay - day));

  return {
    interest,
    interestRate,
    debt,
    creditLimit,
    creditResale,
    creditRevenue,
    vRevenue: parts.revenue,
    vPremium: parts.premium,
    vFleet: parts.fleet,
    vPenalty,
    runwayMo,
    overLimit: cash < -creditLimit ? 1 : 0,
    canRaise: debt > 0 && value >= fin.crisis.emergencyCover * debt ? 1 : 0,
    // Big tech (Pondmind) is in the field from 2012 (GDD §5.7); it buys when the lab is worth its debt.
    canSell: value >= debt ? 1 : 0,
    roundReady,
    promiseDueDays,
  };
}

/** True when a flow moved enough to rebuild stats (> 0.5 %, or any 0/1 flip). */
export function flowsChanged(a: FinanceFlows, b: FinanceFlows): boolean {
  for (const key of Object.keys(a) as (keyof FinanceFlows)[]) {
    const x = a[key];
    const y = b[key];
    if (x === y) continue;
    if (Math.abs(x - y) > 0.005 * Math.max(Math.abs(x), Math.abs(y))) return true;
  }
  return false;
}

/** Runway in in-game days, for the auto-pause warnings. */
export const runwayDays = (months: number): number => (months * DAYS_PER_YEAR) / 12;

export const valuation = (f: FinanceFlows): number => (f.vRevenue + f.vPremium + f.vFleet) * f.vPenalty;
