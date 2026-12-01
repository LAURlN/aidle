/**
 * Numeric helpers. AIdle uses plain doubles (decisions.md D1); these guard the
 * edges where NaN/Infinity could otherwise leak into state silently.
 */

export const isFiniteNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Returns `x` when finite, else `fallback`. */
export const clampFinite = (x: number, fallback = 0): number => (Number.isFinite(x) ? x : fallback);

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

/** log10 that never returns -Infinity/NaN: non-positive input maps to `floor`. */
export function safeLog10(x: number, floor = -324): number {
  return x > 0 && Number.isFinite(x) ? Math.log10(x) : x === Infinity ? 308.25 : floor;
}

export function sum(xs: Iterable<number>): number {
  let total = 0;
  for (const x of xs) total += x;
  return total;
}

/** Relative-or-absolute closeness, for tests and float-tolerant comparisons. */
export function approxEqual(a: number, b: number, rel = 1e-9, abs = 1e-12): boolean {
  return Math.abs(a - b) <= Math.max(abs, rel * Math.max(Math.abs(a), Math.abs(b)));
}
