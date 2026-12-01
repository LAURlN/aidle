/**
 * Research formulas (GDD §2.8, §3.5), pure: paper costs and availability,
 * insight from researchers and experiments, engineer access.
 */
import { yearAtDay } from '#engine/core/calendar.ts';
import type { Content, ResearchDef, ResearchNodeDef } from '#engine/core/content.ts';
import type { CoreState } from '#engine/core/state.ts';
import type { Id } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { splitLive } from '#engine/systems/compute/split.ts';

type StatFn = (id: string) => number;

/** In-game seconds per in-game year: converts tokens per year into FLOP/s. */
export const SEC_PER_YEAR = 365 * 86_400;

/** Stats research reads (writers per GDD §7.1; the stat's base is the stub until they exist). */
export const READS = {
  researchers: 'staff.research',
  staff: 'staff.total',
  morale: 'staff.morale',
  mult: 'research.mult',
  alloc: 'split.alloc.research',
  used: 'split.used.research',
  flops: 'compute.flops',
  trainJobs: 'train.jobs',
  expYield: 'experiment.yield',
  demand: 'research.demand',
  bestText: 'lab.bestReal.text',
  labC: 'lab.c',
  serveEff: 'serve.eff',
  security: 'security',
} as const;

export const safeStat = (stat: StatFn, id: string, fallback = 0): number => {
  const v = stat(id);
  return Number.isFinite(v) ? v : fallback;
};

const clamp = (lo: number, hi: number, x: number): number => Math.min(hi, Math.max(lo, x));

export const yearOf = (state: Readonly<CoreState>, content: Content): number => yearAtDay(state.time.day, content.pacing.calendar);

// ── papers ──────────────────────────────────────────────────────────────

/** Insight cost now: ×`earlyCostGrowth` per year read ahead of history (GDD §3.5). */
export const nodeCost = (node: ResearchNodeDef, rules: ResearchDef, year: number): number => node.cost * rules.earlyCostGrowth ** Math.max(0, node.hist - year);

/** Years ahead of history (0 when on time or late). */
export const yearsEarly = (node: ResearchNodeDef, year: number): number => Math.max(0, node.hist - year);

export type NodeStatus = 'done' | 'open' | 'locked';

export function nodeStatus(node: ResearchNodeDef, done: Readonly<Record<Id, number>>): NodeStatus {
  if (done[node.id] !== undefined) return 'done';
  return (node.prereqs ?? []).every((p) => done[p] !== undefined) ? 'open' : 'locked';
}

/**
 * What the tree shows: papers read, papers open to read, and locked papers
 * whose prerequisites are all read or open (one step of look-ahead).
 */
export function visibleNodes(nodes: readonly ResearchNodeDef[], done: Readonly<Record<Id, number>>): ResearchNodeDef[] {
  const open = (id: Id): boolean => {
    const n = nodes.find((x) => x.id === id);
    return !!n && nodeStatus(n, done) !== 'locked';
  };
  return nodes.filter((n) => nodeStatus(n, done) !== 'locked' || (n.prereqs ?? []).every(open));
}

// ── insight ─────────────────────────────────────────────────────────────

/** Field maturity Y(t), ✦ per year for one researcher. */
export const fieldMaturity = (rules: ResearchDef, year: number): number => rules.fieldBase * rules.fieldGrowth ** (year - rules.fieldFromYear);

/** M_team: +`teamStep` at each headcount step reached. */
export const teamBonus = (rules: ResearchDef, heads: number): number => 1 + rules.teamStep * rules.teamSteps.filter((s) => heads >= s).length;

/** The next team step above `heads`, or null past the last. */
export const nextTeamStep = (rules: ResearchDef, heads: number): number | null => rules.teamSteps.find((s) => heads < s) ?? null;

export const sliceFactor = (rules: ResearchDef, u: number): number => rules.utilFloor + (1 - rules.utilFloor) * clamp(0, 1, u);

export const moraleFactor = (rules: ResearchDef, morale: number): number => rules.moraleBase + (rules.moraleSlope * clamp(0, 100, morale)) / 100;

/** Researcher insight ✦/yr (GDD §2.8): Y × n^exp × M_team × slice × morale × research.mult. */
export function teamInsight(rules: ResearchDef, year: number, heads: number, u: number, morale: number, mult: number): number {
  if (!(heads > 0)) return 0;
  return fieldMaturity(rules, year) * heads ** rules.headExp * teamBonus(rules, heads) * sliceFactor(rules, u) * moraleFactor(rules, morale) * Math.max(0, mult);
}

/** Era 1 experiments ✦/yr on compute not used by a training run. */
export const experimentInsight = (rules: ResearchDef, flops: number): number => (flops > 0 ? rules.experiments.scale * (flops / rules.experiments.ref) ** rules.experiments.exp : 0);

// ── engineer access ─────────────────────────────────────────────────────

/** research.mult × this at access `a` with the best real text capability `best`. */
export const accessSpeedup = (rules: ResearchDef, a: number, best: number): number =>
  1 + clamp(0, 1, a) * rules.access.slope * clamp(0, rules.access.max, (best - rules.access.from) / rules.access.width);

/** FLOP per token of the best internal model (a Pro, no speed focus) at lab C `c`. */
export const internalFlopPerToken = (rules: ResearchDef, c: number, serveEff: number): number => (c > 0 ? rules.access.flopCoef * Math.sqrt(10 ** c / rules.access.flopDiv) * serveEff : 0);

/** Serving compute (FLOP/s) staff use at access `a`. */
export const internalServe = (rules: ResearchDef, a: number, staff: number, flopPerToken: number): number => (clamp(0, 1, a) * staff * rules.access.tokensPerHead * flopPerToken) / SEC_PER_YEAR;

export const leakRate = (rules: ResearchDef, a: number, security: number): number => rules.access.leakRate * clamp(0, 1, a) * (1 - clamp(0, 1, security));

// ── flows (decisions D17) ───────────────────────────────────────────────

export interface ResearchFlows {
  year: number;
  field: number;
  heads: number;
  team: number;
  /** Share of the researchers' compute need that is met (1 before the Split). */
  u: number;
  morale: number;
  mult: number;
  /** Researcher insight ✦/yr (the product of the lines above). */
  insight: number;
  /** Experiment insight ✦/yr (before the Split only). */
  experiments: number;
  /** Engineer access in force (0 before its unlock). */
  access: number;
  speedup: number;
  internal: number;
  leak: number;
}

export const emptyResearchFlows = (): ResearchFlows => ({ year: 0, field: 0, heads: 0, team: 1, u: 1, morale: 0, mult: 1, insight: 0, experiments: 0, access: 0, speedup: 1, internal: 0, leak: 0 });

export function computeFlows(
  state: Readonly<CoreState>,
  content: Content,
  rules: ResearchDef,
  access: number,
  experimentActive: boolean,
  stat: StatFn,
): ResearchFlows {
  const year = yearOf(state, content);
  const heads = Math.max(0, safeStat(stat, READS.researchers));
  const live = splitLive(state, content);
  const demand = safeStat(stat, READS.demand);
  // Researchers are slowed when their compute need is not met; before the Split they always have it (GDD §2.8).
  const u = live ? (demand > 0 ? clamp(0, 1, safeStat(stat, READS.used) / demand) : 1) : 1;
  const morale = safeStat(stat, READS.morale);
  const mult = safeStat(stat, READS.mult, 1);
  const a = isUnlocked(state, rules.access.unlock) ? clamp(0, 1, access) : 0;
  const fpt = internalFlopPerToken(rules, safeStat(stat, READS.labC), safeStat(stat, READS.serveEff, 1));
  return {
    year,
    field: fieldMaturity(rules, year),
    heads,
    team: teamBonus(rules, heads),
    u,
    morale,
    mult,
    insight: teamInsight(rules, year, heads, u, morale, mult),
    // Passive spare-compute insight pauses while a picked experiment uses the GPU, and retires at the Split.
    experiments: live || experimentActive ? 0 : experimentInsight(rules, safeStat(stat, READS.alloc)),
    access: a,
    speedup: accessSpeedup(rules, a, safeStat(stat, READS.bestText)),
    internal: internalServe(rules, a, safeStat(stat, READS.staff), fpt),
    leak: leakRate(rules, a, safeStat(stat, READS.security)),
  };
}

const moved = (x: number, y: number): boolean => x !== y && Math.abs(x - y) > 0.005 * Math.max(Math.abs(x), Math.abs(y));

/** True when a published flow moved enough to rebuild stats (> 0.5 %). */
export function flowsChanged(a: ResearchFlows, b: ResearchFlows): boolean {
  return (['field', 'heads', 'team', 'u', 'morale', 'mult', 'insight', 'experiments', 'access', 'speedup', 'internal', 'leak'] as const).some((k) => moved(a[k], b[k]));
}
