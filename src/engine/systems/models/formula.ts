/**
 * Capability formulas for the model portfolio. These are M0 STUBS: the shapes
 * are final (capability = base run C × size × focus, plus an RL stack that
 * approaches the base's ceiling with diminishing returns; distillation from a
 * teacher), while the constants are placeholders for the M1 GDD to tune.
 *
 * Everything is in log10 space like C: "×10 compute" is "+1".
 */
import type { SizeTierDef } from '#engine/core/content.ts';
import type { Id, RlMethod } from '#engine/core/types.ts';
import type { ModelEntry } from './state.ts';

/** Share of the teacher's effective compute a distilled student keeps (placeholder). */
export const DISTILL_SHARE = 0.25;
/** How far above its pre-trained capability post-training can push a base (placeholder). */
export const CEILING_HEADROOM = 1;

/**
 * Per-method RL tuning (placeholders): `efficiency` sets how fast a run closes
 * the gap to the ceiling; `hackiness` sets how much of the gain is reward hacking.
 */
export const RL_TUNING: Record<RlMethod, { efficiency: number; hackiness: number }> = {
  rlhf: { efficiency: 3, hackiness: 0.3 },
  rlaif: { efficiency: 2, hackiness: 0.15 },
  rlvr: { efficiency: 4, hackiness: 0.4 },
  agentic: { efficiency: 2.5, hackiness: 0.25 },
  worldmodel: { efficiency: 2, hackiness: 0.1 },
};

type Sizes = ReadonlyMap<string, SizeTierDef>;

/** Capability straight out of pre-training: the run's C shifted by the size tier. */
export function baseCapability(runC: number, size: string, sizes: Sizes): number {
  return runC + (sizes.get(size)?.capabilityOffset ?? 0);
}

export const ceilingFor = (runC: number, size: string, sizes: Sizes): number => baseCapability(runC, size, sizes) + CEILING_HEADROOM;

/** A model's headline capability: base plus every RL gain (never above the ceiling). */
export function capability(m: Pick<ModelEntry, 'base' | 'size' | 'post'>, sizes: Sizes): number {
  let cap = baseCapability(m.base.runC, m.size, sizes);
  for (const run of m.post) cap += run.gain;
  return Math.min(cap, m.base.ceiling);
}

/**
 * Outcome of one RL run. The gain closes a fraction of the remaining gap to the
 * ceiling, so repeated runs flatten out ("squeeze or start fresh", §5d). The
 * fraction grows with RL compute relative to the base's pre-training compute.
 */
export function rlOutcome(current: number, ceiling: number, runC: number, method: RlMethod, computeFlop: number): { gain: number; rewardHack: number } {
  const t = RL_TUNING[method];
  const share = computeFlop > 0 ? computeFlop / 10 ** runC : 0;
  const gap = Math.max(0, ceiling - current);
  const gain = gap * (1 - Math.exp(-t.efficiency * share));
  return { gain, rewardHack: gain * t.hackiness };
}

/** Per-focus scores: capability weighted by the run's focus allocation. */
export function focusProfile(m: Pick<ModelEntry, 'base' | 'size' | 'post' | 'focus'>, sizes: Sizes): Record<Id, number> {
  const cap = capability(m, sizes);
  const out: Record<Id, number> = {};
  for (const [id, share] of Object.entries(m.focus)) out[id] = cap * share;
  return out;
}

/** Effective run C of a student distilled from a teacher with the given capability. */
export const distilledRunC = (teacherCapability: number): number => teacherCapability + Math.log10(DISTILL_SHARE);

/** Scales shares to sum to 1. Returns null when nothing positive was allocated. */
export function normaliseFocus(focus: Record<Id, number>): Record<Id, number> | null {
  let total = 0;
  for (const v of Object.values(focus)) if (v > 0 && Number.isFinite(v)) total += v;
  if (total <= 0) return null;
  const out: Record<Id, number> = {};
  for (const [id, v] of Object.entries(focus)) if (v > 0 && Number.isFinite(v)) out[id] = v / total;
  return out;
}

/** The lab's headline C: its largest pre-training run (0 before the first). */
export function labC(list: readonly Pick<ModelEntry, 'base' | 'teacher'>[]): number {
  let best = 0;
  // Distilled students reuse a teacher's compute, so they don't raise the frontier.
  for (const m of list) if (m.teacher === null && m.base.runC > best) best = m.base.runC;
  return best;
}
