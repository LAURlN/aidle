/**
 * Curves: piecewise tables over a number (usually the calendar year), authored
 * as content (`content.curves`, decisions D20). Used for every "value by year"
 * the GDD names: interest rates, the frontier premium P(t), spot prices, …
 * Outside the anchors the curve holds its end values.
 */
import type { CurveDef } from './content.ts';

/** Value of a curve at `x`. An empty curve reads 0. */
export function curveAt(curve: CurveDef, x: number): number {
  const pts = curve.points;
  const first = pts[0];
  const last = pts.at(-1);
  if (!first || !last) return 0;
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  let i = 1;
  while (i < pts.length - 1 && (pts[i]?.[0] ?? Infinity) <= x) i++;
  const [x0, y0] = pts[i - 1] ?? first;
  const [x1, y1] = pts[i] ?? last;
  if (curve.interp === 'step') return y0;
  const f = x1 === x0 ? 1 : (x - x0) / (x1 - x0);
  if (curve.interp === 'log' && y0 > 0 && y1 > 0) return y0 * (y1 / y0) ** f;
  return y0 + (y1 - y0) * f;
}
