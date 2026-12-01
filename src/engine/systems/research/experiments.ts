/**
 * Picked Era 1 experiments (GDD §2.8, §3.5): pure helpers for offer selection,
 * GPU availability and payout scaling. One experiment runs at a time on the
 * lab's GPU; training runs preempt it, and the Split retires the picker.
 */
import type { Content, ExperimentDef } from '#engine/core/content.ts';
import type { Rng } from '#engine/core/rng.ts';
import type { CoreState } from '#engine/core/state.ts';
import type { Cond, Id } from '#engine/core/types.ts';
import { splitLive } from '#engine/systems/compute/split.ts';
import { READS, safeStat } from './formula.ts';

/** Maximum number of experiment cards offered at once. */
export const OFFER_SIZE = 3;

export interface ActiveExperiment {
  /** Experiment id from `content.experiments`, or '' when none is running. */
  id: Id;
  /** Total duration in in-game days of GPU work (snapshotted on start). */
  days: number;
  /** In-game days of GPU work completed so far. */
  progress: number;
}

export const emptyActive = (): ActiveExperiment => ({ id: '', days: 0, progress: 0 });

/** Initial offer at game start (deterministic, no RNG needed): the first unconditional cards. */
export function initialOffer(content: Content): Id[] {
  return content.experiments.filter((e) => !e.when).slice(0, OFFER_SIZE).map((e) => e.id);
}

/**
 * Draws up to `OFFER_SIZE` distinct eligible experiments via `rng`.
 * Excludes `lastId` when more than `OFFER_SIZE` experiments are eligible so
 * completing one refreshes the choices cleanly.
 */
export function drawOffer(content: Content, check: (cond: Cond) => boolean, rng: Rng, lastId?: Id): Id[] {
  const eligible = content.experiments.filter((e) => !e.when || check(e.when));
  if (eligible.length <= OFFER_SIZE) return eligible.map((e) => e.id);
  const pool = lastId ? eligible.filter((e) => e.id !== lastId) : eligible.slice();
  const out: Id[] = [];
  for (let i = 0; i < OFFER_SIZE && pool.length > 0; i++) {
    const idx = Math.floor(rng.next() * pool.length);
    const [picked] = pool.splice(idx, 1);
    if (picked) out.push(picked.id);
  }
  return out;
}

/** Insight (✦) paid when `def` finishes, scaled by the `experiment.yield` stat. */
export function experimentPayout(def: ExperimentDef, yieldMult: number): number {
  const m = Number.isFinite(yieldMult) ? Math.max(0, yieldMult) : 1;
  return def.insight * m;
}

/** True while a picked experiment can make progress (Era 1, GPU present, no training run active). */
export function experimentGpuFree(state: Readonly<CoreState>, content: Content, stat: (id: string) => number): boolean {
  if (splitLive(state, content)) return false;
  if (safeStat(stat, READS.trainJobs) > 0) return false;
  return safeStat(stat, READS.alloc) > 0 || safeStat(stat, READS.flops) > 0;
}
