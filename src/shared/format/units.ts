import { MINUS, num, toSig, type NumOptions } from './number.ts';

/** SI prefixes up to quetta (1e30). Beyond that, real units fall back to scientific. */
const SI = ['', 'k', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y', 'R', 'Q'] as const;

/**
 * Real-unit formatting with SI prefixes: `si(3.2e15, 'FLOP/s')` → "3.20 PFLOP/s".
 * Mantissas keep trailing zeros so the width stays stable while the value ticks.
 */
export function si(x: number, unit: string, opts: NumOptions = {}): string {
  if (!Number.isFinite(x)) return `${num(x)} ${unit}`;
  const abs = Math.abs(x);
  const sign = x < 0 ? MINUS : '';
  const digits = opts.digits ?? 3;
  if (abs < 1000) return `${sign}${abs < 0.01 && abs > 0 ? '<0.01' : Number.isInteger(abs) ? abs : toSig(abs, digits)} ${unit}`;
  let k = Math.floor(Math.log10(abs) / 3);
  let m = abs / 10 ** (3 * k);
  if (m >= 1000 * (1 - 1e-12)) {
    k += 1;
    m = abs / 10 ** (3 * k);
  }
  if (k >= SI.length) return `${sign}${num(abs, { notation: 'scientific', digits })} ${unit}`;
  return `${sign}${toSig(m, digits)} ${SI[k]}${unit}`;
}

export const flops = (x: number, opts?: NumOptions): string => si(x, 'FLOP', opts);
export const flopsRate = (x: number, opts?: NumOptions): string => si(x, 'FLOP/s', opts);
export const watts = (x: number, opts?: NumOptions): string => si(x, 'W', opts);

export function money(x: number, opts?: NumOptions): string {
  const body = num(Math.abs(x), opts);
  return x < 0 ? `${MINUS}$${body}` : `$${body}`;
}

/** Fraction → percent: 0.123 → "12.3%". */
export const pct = (x: number, opts?: NumOptions): string => `${num(x * 100, opts)}%`;

/** Multiplier: 3.2 → "×3.20". */
export const mult = (x: number): string => `×${Number.isFinite(x) && Math.abs(x) < 1000 ? toSig(Math.abs(x), 3) : num(x)}`;

export type RateUnit = '/s' | '/min' | '/h';

/**
 * A per-in-game-year rate (decisions D16) shown per month ("+$1.2k/mo"), or per
 * year when a month would round to less than one unit.
 */
export function perMonth(perYear: number, body: (x: number) => string = (x) => num(x), signedOut = false): string {
  const month = perYear / 12;
  const [value, unit] = Math.abs(month) >= 1 || perYear === 0 ? [month, '/mo'] : [perYear, '/yr'];
  return `${signedOut && value > 0 ? '+' : ''}${body(value)}${unit}`;
}

/**
 * Per-second rate shown in the unit that keeps the mantissa ≥ 1
 * (0.02/s reads better as 1.2/min). `body` formats the scaled value.
 */
export function rate(perSec: number, body: (x: number) => string = (x) => num(x), signedOut = false): string {
  const abs = Math.abs(perSec);
  let value = perSec;
  let unit: RateUnit = '/s';
  if (abs > 0 && abs < 1) {
    if (abs * 60 >= 1) {
      value = perSec * 60;
      unit = '/min';
    } else {
      value = perSec * 3600;
      unit = '/h';
    }
  }
  const text = body(value);
  return `${signedOut && value > 0 ? '+' : ''}${text}${unit}`;
}
