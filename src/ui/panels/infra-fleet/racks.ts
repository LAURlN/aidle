/**
 * Rack hall layout (GDD §3.3, mockup C), pure so it can be unit-tested.
 * Cards are drawn in blocks of `perUnit`, lot by lot (oldest first). Blocks
 * take the colour of the Split slice they work for, in Split order; inside a
 * slice the share that has no work is drawn hatched (idle). Cards on order
 * come last as dashed outlines (solid is real, dashed is projected).
 */
import { SPLIT_SLICES, type SplitSlice } from '#engine/core/types.ts';

export const RACK_UNITS = 8;
export const RACKS_PER_ROW = 16;
export const MAX_UNITS = RACK_UNITS * RACKS_PER_ROW * 2;

export interface Unit {
  /** Slice the block works for, or 'pending' for cards on order. */
  slice: SplitSlice | 'pending';
  idle: boolean;
  /** Generation short label of the block's first card. */
  gen: string;
}

export interface HallInput {
  /** Installed lots in order: [short label, count]. */
  lots: [string, number][];
  /** Cards on order: [short label, count]. */
  pending: [string, number][];
  /** FLOP/s allocated and used per slice. */
  alloc: Record<SplitSlice, number>;
  used: Record<SplitSlice, number>;
}

/** Smallest power of two cards per block that fits every card in the hall. */
export function cardsPerUnit(installed: number, pending: number, maxUnits = MAX_UNITS): number {
  let per = 1;
  while (Math.ceil(installed / per) + Math.ceil(pending / per) > maxUnits && per < 2 ** 40) per *= 2;
  return per;
}

/** Splits `n` blocks over weights by largest remainder (counts sum to n). */
export function apportion(n: number, weights: readonly number[]): number[] {
  const total = weights.reduce((a, w) => a + Math.max(0, w), 0);
  if (n <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (Math.max(0, w) / total) * n);
  const out = exact.map(Math.floor);
  let left = n - out.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).toSorted((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    out[i] = (out[i] ?? 0) + 1;
    left--;
  }
  return out;
}

/** Generation label of each block: the lot holding the block's first card. */
function gens(lots: [string, number][], per: number): string[] {
  const out: string[] = [];
  const total = lots.reduce((a, [, n]) => a + n, 0);
  let i = 0;
  let end = lots[0]?.[1] ?? 0;
  for (let card = 0; card < total; card += per) {
    while (card >= end && i < lots.length - 1) end += lots[++i]?.[1] ?? 0;
    out.push(lots[i]?.[0] ?? '');
  }
  return out;
}

export function hallUnits(input: HallInput, maxUnits = MAX_UNITS): { perUnit: number; units: Unit[] } {
  const installed = input.lots.reduce((a, [, n]) => a + n, 0);
  const pending = input.pending.reduce((a, [, n]) => a + n, 0);
  const perUnit = cardsPerUnit(installed, pending, maxUnits);
  const labels = gens(input.lots, perUnit);
  const blocks = labels.length;
  const counts = apportion(
    blocks,
    SPLIT_SLICES.map((s) => input.alloc[s]),
  );
  const units: Unit[] = [];
  SPLIT_SLICES.forEach((slice, i) => {
    const k = counts[i] ?? 0;
    const a = input.alloc[slice];
    const idleShare = a > 0 ? Math.min(1, Math.max(0, (a - input.used[slice]) / a)) : 0;
    const idle = Math.round(k * idleShare);
    for (let j = 0; j < k; j++) units.push({ slice, idle: j >= k - idle, gen: labels[units.length] ?? '' });
  });
  // No capacity published yet (first frame): show the cards as idle research.
  while (units.length < blocks) units.push({ slice: 'research', idle: true, gen: labels[units.length] ?? '' });
  const pendingBlocks = Math.ceil(pending / perUnit);
  const pendingLabels = gens(input.pending, perUnit);
  for (let j = 0; j < pendingBlocks; j++) units.push({ slice: 'pending', idle: false, gen: pendingLabels[j] ?? '' });
  return { perUnit, units };
}

/** Flat encoding for `useView` + `shallowEq`: "slice|idle|gen" per unit. */
export const encodeUnit = (u: Unit): string => `${u.slice}|${u.idle ? 1 : 0}|${u.gen}`;

export function decodeUnit(code: string): Unit {
  const [slice = 'research', idle = '0', gen = ''] = code.split('|');
  return { slice: slice as Unit['slice'], idle: idle === '1', gen };
}
