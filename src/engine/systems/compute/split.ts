/**
 * The Split's arithmetic (GDD §2.4), pure. Capacity (`compute.flops`) is
 * divided into slices; each slice uses at most its demand, and the rest sits
 * idle while still paying upkeep (direction.md §2b).
 *
 * Before the Split unlock (Era 1) there are no shares: a running training job
 * takes all compute, otherwise it all runs experiments (the research slice).
 */
import type { Content } from '#engine/core/content.ts';
import type { CoreState } from '#engine/core/state.ts';
import { SPLIT_SLICES, type SplitSlice } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';

export const CAPACITY_STAT = 'compute.flops';

export type Shares = Record<SplitSlice, number>;

export interface ComputeFlows {
  alloc: Shares;
  used: Shares;
  /** FLOP/s allocated but without work. */
  idle: number;
  /** idle ÷ capacity, 0 when there is no capacity. */
  idleShare: number;
}

export const zeroShares = (): Shares => ({ train: 0, serve: 0, research: 0, safety: 0 });

export const emptyComputeFlows = (): ComputeFlows => ({ alloc: zeroShares(), used: zeroShares(), idle: 0, idleShare: 0 });

/** The Split is live: there are compute rules and the unlock fired. Without rules (M0) the shares always apply. */
export function splitLive(state: Readonly<CoreState>, content: Content): boolean {
  const rules = content.tuning.compute;
  return !rules || isUnlocked(state, rules.splitUnlock);
}

/** Slices the player can see and allocate to right now, in Split order. */
export function visibleSlices(state: Readonly<CoreState>, content: Content): SplitSlice[] {
  const rules = content.tuning.compute;
  const defined = new Set(content.split.map((d) => d.id));
  return SPLIT_SLICES.filter((s) => defined.has(s) && (!rules || isUnlocked(state, rules.sliceUnlocks[s])));
}

/** Shares renormalised over the visible slices (hidden ones get 0); even if nothing visible has a share. */
export function normalise(shares: Readonly<Shares>, visible: readonly SplitSlice[]): Shares {
  const out = zeroShares();
  let total = 0;
  for (const s of visible) total += Math.max(0, shares[s] ?? 0);
  for (const s of visible) out[s] = total > 0 ? Math.max(0, shares[s] ?? 0) / total : 1 / visible.length;
  return out;
}

/** Shares in force this tick, or null before the Split (the Era 1 rule applies). */
export function effectiveShares(state: Readonly<CoreState>, content: Content, shares: Readonly<Shares>): Shares | null {
  if (!splitLive(state, content)) return null;
  const visible = visibleSlices(state, content);
  return visible.length > 0 ? normalise(shares, visible) : null;
}

export function computeSplit(state: Readonly<CoreState>, content: Content, shares: Readonly<Shares>, stat: (id: string) => number): ComputeFlows {
  const raw = content.byId.stats.has(CAPACITY_STAT) ? stat(CAPACITY_STAT) : 0;
  const capacity = Number.isFinite(raw) ? Math.max(0, raw) : 0;
  const demand = zeroShares();
  for (const def of content.split) {
    const d = stat(def.demandStat);
    demand[def.id] = Number.isFinite(d) ? Math.max(0, d) : 0;
  }
  const eff = effectiveShares(state, content, shares);
  const alloc = zeroShares();
  if (eff) for (const s of SPLIT_SLICES) alloc[s] = capacity * eff[s];
  // Era 1: a running job takes everything; otherwise compute runs experiments.
  else if (demand.train > 0) alloc.train = capacity;
  else alloc.research = capacity;
  const used = zeroShares();
  let idle = 0;
  for (const s of SPLIT_SLICES) {
    used[s] = Math.min(alloc[s], demand[s]);
    idle += alloc[s] - used[s];
  }
  return { alloc, used, idle, idleShare: capacity > 0 ? idle / capacity : 0 };
}

const moved = (x: number, y: number): boolean => x !== y && Math.abs(x - y) > 0.005 * Math.max(Math.abs(x), Math.abs(y));

/** True when a flow moved enough to rebuild stats (> 0.5 %). */
export function splitChanged(a: ComputeFlows, b: ComputeFlows): boolean {
  if (moved(a.idle, b.idle) || moved(a.idleShare, b.idleShare)) return true;
  return SPLIT_SLICES.some((s) => moved(a.alloc[s], b.alloc[s]) || moved(a.used[s], b.used[s]));
}
