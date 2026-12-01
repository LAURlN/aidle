/**
 * Compute: the Split. Capacity (`compute.flops`) is divided into slices, and a
 * slice only earns when it has work: each slice's demand stat caps how much of
 * its allocation is used. Idle capacity still pays upkeep (that cost sits on
 * the hardware's upkeep stats, whatever the utilization).
 *
 * M0 ships the allocation, the commands and the utilization selector; what
 * used compute produces (training progress, served tokens) arrives in M1.
 */
import type { Content } from '#engine/core/content.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import { SPLIT_SLICES, type SplitSlice } from '#engine/core/types.ts';

export interface ComputeState {
  /** Share of capacity per slice; shares sum to 1. */
  split: Record<SplitSlice, number>;
}

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<ComputeState>;

export const CAPACITY_STAT = 'compute.flops';

export interface SliceUse {
  slice: SplitSlice;
  /** FLOP/s assigned to the slice. */
  allocated: number;
  /** FLOP/s of useful work available (from the slice's demand stat). */
  demand: number;
  /** min(allocated, demand). */
  used: number;
  /** used / allocated in 0..1; 0 when nothing is allocated. */
  utilization: number;
}

/** Used vs. allocated compute per slice: misallocation is visible at a glance (§2b). */
export function utilization(slice: Readonly<ComputeState>, content: Content, stat: (id: string) => number): SliceUse[] {
  const capacity = content.byId.stats.has(CAPACITY_STAT) ? Math.max(0, stat(CAPACITY_STAT)) : 0;
  return content.split.map((def) => {
    const allocated = capacity * (slice.split[def.id] ?? 0);
    const demand = Math.max(0, stat(def.demandStat));
    const used = Math.min(allocated, demand);
    return { slice: def.id, allocated, demand, used, utilization: allocated > 0 ? used / allocated : 0 };
  });
}

const EVEN: Record<SplitSlice, number> = { train: 0.25, serve: 0.25, research: 0.25, safety: 0.25 };

export const compute = defineSystem({
  id: 'compute',
  order: 30,
  init: (): ComputeState => ({ split: { ...EVEN } }),

  commands: {
    /** Sets the Split. Shares are normalised; slices left out get 0. */
    setSplit(ctx: Ctx, p: { shares: Partial<Record<SplitSlice, number>> }): CommandResult {
      let total = 0;
      for (const s of SPLIT_SLICES) {
        const v = p.shares[s] ?? 0;
        if (!(v >= 0) || !Number.isFinite(v)) return { ok: false, reason: 'Shares must be finite and ≥ 0' };
        total += v;
      }
      if (total <= 0) return { ok: false, reason: 'Allocate some compute' };
      for (const s of SPLIT_SLICES) ctx.slice.split[s] = (p.shares[s] ?? 0) / total;
      return { ok: true };
    },
  },
});
