/**
 * World formulas (GDD §3.9, §5.10), pure: gauge drift, safety coverage, the
 * incident rate, the board's target B* and its terms, and the ouster check.
 */
import type { CashBase, Content, SeatTerm, WorldDef } from '#engine/core/content.ts';
import type { CoreState } from '#engine/core/state.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { grossRate } from '#engine/systems/economy/selectors.ts';
import { NO_SEAT, type WorldFlows, type WorldState } from './state.ts';

type StatFn = (id: string) => number;

/** Stats the world reads (writers per GDD §7.1; until they exist the stat's base is the stub). */
export const READS = {
  runway: 'finance.runwayMo',
  ownership: 'finance.ownership',
  valuation: 'finance.valuation',
  payroll: 'cost.payroll',
  staff: 'staff.total',
  hardware: 'cost.hardware',
  facilities: 'cost.facilities',
  scraped: 'data.scrapedShare',
  benchText: 'lab.bench.text',
  realText: 'lab.bestReal.text',
  launchMult: 'hype.launchMult',
} as const;

/** Data resources counted for the scraped-token base (fresh and reused). */
const DATA_RES = ['data', 'data_seen'];

const clamp = (lo: number, hi: number, x: number): number => Math.min(hi, Math.max(lo, x));

/** A stat that may be missing from content reads `fallback` instead of NaN. */
export const safe = (stat: StatFn, id: string, fallback = 0): number => {
  const v = stat(id);
  return Number.isFinite(v) ? v : fallback;
};

/** Gauge drift toward a target with a half-life in in-game days (D16): exact for any dt. */
export const driftFactor = (dtDays: number, halfLifeDays: number): number => (halfLifeDays > 0 ? 2 ** (-Math.max(0, dtDays) / halfLifeDays) : 0);

export const drift = (x: number, target: number, dtDays: number, halfLifeDays: number): number => target + (x - target) * driftFactor(dtDays, halfLifeDays);

/** Safety coverage = min(1, safety compute in use ÷ safety work needed); 0 while nothing needs it. */
export function coverageOf(w: WorldDef, stat: StatFn): number {
  const need = safe(stat, w.coverage.needStat);
  return need > 0 ? clamp(0, 1, safe(stat, w.coverage.usedStat) / need) : 0;
}

/** Incidents per year (GDD §3.9): S6's expected rate, × (1 − cut × coverage) × mult only where content asks for it. */
export function incidentRate(w: WorldDef, stat: StatFn, coverage: number): number {
  const i = w.incidents;
  const exposure = Math.max(0, safe(stat, i.exposureStat));
  return exposure * Math.max(0, 1 - i.coverageCut * clamp(0, 1, coverage)) * (i.multStat ? Math.max(0, safe(stat, i.multStat, 1)) : 1);
}

/** Severity weights for one incident roll: scandals get likelier with capability (GDD §3.9). */
export function severityWeights(w: WorldDef, capability: number): number[] {
  const above = Math.max(0, capability - w.incidents.capFrom);
  return w.incidents.severities.map((s) => Math.max(0, s.weight + (s.perCapability ?? 0) * above));
}

/** runwayTerm (GDD §5.10): −2 while cash < 0; +1 at 18 months or not burning; 0 for 6–18; −1 below 6. */
export function runwayTerm(cash: number, runwayMo: number): number {
  if (cash < 0) return -2;
  if (runwayMo >= 18) return 1;
  return runwayMo >= 6 ? 0 : -1;
}

/** Revenue growth over the last year from monthly samples (newest last); null without a year of history. */
export function yearGrowth(history: readonly number[], now: number): number | null {
  if (history.length < 13) return null;
  const then = history[history.length - 13] ?? 0;
  if (then <= 0) return now > 0 ? Infinity : null;
  return now / then - 1;
}

export interface SeatInputs {
  heat: number;
  hype: number;
  net: number;
  margin: number;
  growth: number | null;
  moonshots: number;
}

/** One seat's term in B*. */
export function seatTerm(term: SeatTerm | undefined, x: SeatInputs): number {
  if (!term) return 0;
  switch (term.kind) {
    case 'flat':
      return term.value;
    case 'growth':
      return x.growth !== null && x.growth >= term.growth ? term.good : term.bad;
    case 'heat':
      return x.heat > term.over ? -term.slope * (x.heat - term.over) : 0;
    case 'moonshot':
      return term.value * x.moonshots;
    case 'margin':
      return x.margin >= term.min ? term.value : 0;
    case 'hype':
      return x.hype >= term.min ? term.value : 0;
    case 'burn':
      return x.net >= 0 ? 0 : term.value;
    default:
      return 0;
  }
}

/** Weight still left of the broken promises (linear fade), × the seats' promise weight. */
export function promiseLoad(w: WorldDef, s: Readonly<WorldState>, day: number, mult: number): number {
  let sum = 0;
  for (const p of s.promises) sum += p.weight * Math.max(0, 1 - (day - p.day) / w.board.promise.days);
  return sum * mult;
}

/** The weight of a broken promise made at multiple k (log2k = log₂ k). */
export const promiseWeight = (w: WorldDef, log2k: number): number => Math.min(w.board.promise.max, w.board.promise.base + w.board.promise.perLog2K * Math.max(0, log2k));

/** B* from the flows. */
export const boardTarget = (w: WorldDef, f: Readonly<WorldFlows>): number => w.board.base + f.bGap + f.bRunway + f.bHeat - f.bPromises + f.bSeats.reduce((a, b) => a + b, 0);

/** Founder ownership as the board sees it: 1 when finance isn't publishing it. */
export function ownershipOf(stat: StatFn): number {
  const v = stat(READS.ownership);
  return Number.isFinite(v) && v > 0 ? v : 1;
}

export const investorSeats = (s: Readonly<WorldState>): number => s.seats.filter((x) => x !== NO_SEAT).length;

/** All three ouster conditions (GDD §5.10). A founder with control can never be ousted. */
export function canOust(state: Readonly<CoreState>, w: WorldDef, s: Readonly<WorldState>, stat: StatFn): boolean {
  if (!isUnlocked(state, w.board.unlock)) return false;
  const b = w.board.ouster;
  return s.confidence < b.below && ownershipOf(stat) < b.ownership && investorSeats(s) >= b.seats;
}

/** Annual revenue: the cash resource's income lines. */
export function revenueOf(content: Content, w: WorldDef, stat: StatFn): number {
  const def = content.byId.resources.get(w.cash);
  return def ? grossRate(def, stat) : 0;
}

/** Gross margin: 1 − (hardware + facilities) ÷ revenue; 0 without revenue. */
export const marginOf = (revenue: number, stat: StatFn): number => (revenue > 0 ? 1 - (safe(stat, READS.hardware) + safe(stat, READS.facilities)) / revenue : 0);

/** The base a cash outcome or timed modifier scales with. */
export function cashBase(base: CashBase, state: Readonly<CoreState>, f: Readonly<WorldFlows>, stat: StatFn): number {
  switch (base) {
    case 'revenue':
      return f.revenue;
    case 'payroll':
      return safe(stat, READS.payroll);
    case 'salary':
      return safe(stat, READS.payroll) / Math.max(1, safe(stat, READS.staff));
    case 'scraped':
      return safe(stat, READS.scraped) * DATA_RES.reduce((a, r) => a + (state.resources[r] ?? 0), 0);
    case 'valuation':
      return safe(stat, READS.valuation);
    default:
      return 0;
  }
}

/** Every flow the world publishes, from stats and its own slice. */
export function computeFlows(state: Readonly<CoreState>, s: Readonly<WorldState>, content: Content, w: WorldDef, stat: StatFn, net: number): WorldFlows {
  const day = state.time.day;
  const b = w.board;
  const coverage = coverageOf(w, stat);
  const revenue = revenueOf(content, w, stat);
  const margin = marginOf(revenue, stat);
  const heat = state.resources[w.heat] ?? 0;
  const hype = state.resources[w.hype] ?? 0;
  const seats = s.seats.map((id) => content.byId.boardSeats.get(id));
  const inputs: SeatInputs = { heat, hype, net, margin, growth: yearGrowth(s.revenueHistory, revenue), moonshots: s.moonshots };
  const promiseMult = seats.reduce((m, def) => m * (def?.promiseWeight ?? 1), 1);
  const bench = safe(stat, READS.benchText);
  return {
    coverage,
    incidentRate: incidentRate(w, stat, safe(stat, 'safety.coverage', coverage)),
    bGap: b.gapWeight * clamp(-1, 1, safe(stat, b.gapStat) / b.gapScale),
    bRunway: b.runwayWeight * runwayTerm(state.resources[w.cash] ?? 0, safe(stat, READS.runway, 999)),
    // Never −0: flows go through save round-trips (JSON has no −0).
    bHeat: heat > b.heatOver ? -b.heatSlope * (heat - b.heatOver) : 0,
    bPromises: promiseLoad(w, s, day, promiseMult),
    bSeats: seats.map((def) => seatTerm(def?.term, inputs)),
    ouster: canOust(state, w, s, stat) ? 1 : 0,
    inflation: bench > 0 ? Math.max(0, bench - safe(stat, READS.realText)) : 0,
    revenue,
    margin,
  };
}

/** True when a flow moved enough to rebuild stats (> 0.5 %, a 0/1 flip, or a seat change). */
export function flowsChanged(a: Readonly<WorldFlows>, b: Readonly<WorldFlows>): boolean {
  if (a.bSeats.length !== b.bSeats.length || a.bSeats.some((x, i) => x !== b.bSeats[i])) return true;
  for (const key of Object.keys(a) as (keyof WorldFlows)[]) {
    const x = a[key];
    const y = b[key];
    if (typeof x !== 'number' || typeof y !== 'number' || x === y) continue;
    if (Math.abs(x - y) > 0.005 * Math.max(Math.abs(x), Math.abs(y))) return true;
  }
  return false;
}
