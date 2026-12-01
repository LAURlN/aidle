/**
 * Capability formulas for the model portfolio. These are M0 STUBS: the shapes
 * are final (capability from run C × size × focus, distillation from a
 * teacher), the constants are placeholders for the M1 GDD to tune.
 *
 * Everything is in log10 space like C: "×10 compute" is "+1".
 */
import type { SizeTierDef } from '#engine/core/content.ts';
import type { Id } from '#engine/core/types.ts';
import type { ModelEntry } from './state.ts';

/** Share of the teacher's effective compute a distilled student keeps (placeholder). */
export const DISTILL_SHARE = 0.25;

/** A model's headline capability: its run's C shifted by its size tier. */
export function capability(m: Pick<ModelEntry, 'runC' | 'size'>, sizes: ReadonlyMap<string, SizeTierDef>): number {
  return m.runC + (sizes.get(m.size)?.capabilityOffset ?? 0);
}

/** Per-focus scores: capability weighted by the run's focus allocation. */
export function focusProfile(m: Pick<ModelEntry, 'runC' | 'size' | 'focus'>, sizes: ReadonlyMap<string, SizeTierDef>): Record<Id, number> {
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

/** The lab's headline C: its largest effective training run (0 before the first). */
export function labC(list: readonly Pick<ModelEntry, 'runC' | 'teacher'>[]): number {
  let best = 0;
  // Distilled students reuse a teacher's compute, so they don't raise the frontier.
  for (const m of list) if (m.teacher === null && m.runC > best) best = m.runC;
  return best;
}
