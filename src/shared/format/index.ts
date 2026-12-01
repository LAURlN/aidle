/**
 * Number formatting for every displayed value. Pure; the UI binds the player's
 * notation setting in `ui/bridge/fmt.ts`.
 */
import { num, type NumOptions } from './number.ts';
import { duration } from './time.ts';
import { flops, flopsRate, money, mult, pct, watts } from './units.ts';

export { MINUS, num, signed, toSig, type Notation, type NumOptions } from './number.ts';
export { clock, duration } from './time.ts';
export { flops, flopsRate, money, mult, pct, perMonth, rate, si, watts, type RateUnit } from './units.ts';

/** How a quantity is displayed. Content declares one per resource and stat. */
export type UnitKind = 'count' | 'money' | 'flops' | 'flopsRate' | 'watts' | 'kw' | 'tokens' | 'pct' | 'mult' | 'seconds';

/** Formats a value by its declared unit kind (no rate suffix; see `rate`). */
export function byUnit(kind: UnitKind, x: number, opts?: NumOptions): string {
  switch (kind) {
    case 'money':
      return money(x, opts);
    case 'flops':
      return flops(x, opts);
    case 'flopsRate':
      return flopsRate(x, opts);
    case 'watts':
      return watts(x, opts);
    case 'kw':
      // Content authors power in kW (GDD §5.1–5.2); shown with SI prefixes ("3.00 kW", "40.0 MW").
      return watts(x * 1000, opts);
    case 'tokens':
      return `${num(x, opts)} tok`;
    case 'pct':
      return pct(x, opts);
    case 'mult':
      return mult(x);
    case 'seconds':
      return duration(x);
    case 'count':
      return num(x, opts);
    default:
      return kind satisfies never;
  }
}
