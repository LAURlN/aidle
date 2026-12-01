/**
 * Core number formatting. Pure and deterministic (no Intl, no locale), so the
 * same value always renders the same string in browser, tests and the bot.
 *
 * Rules (docs/research/ui-ux.md §3):
 * - 3 significant digits, normalised mantissa, digits truncated (never rounded up,
 *   so a displayed amount never overstates what the player has).
 * - Below 1e6: plain digits with thousands separators. Above: notation-specific.
 * - Tiny positive values show as "<0.01", never "0.000123".
 * - Negatives use a true minus sign (U+2212).
 */

export type Notation = 'standard' | 'scientific' | 'engineering';

export interface NumOptions {
  notation?: Notation;
  /** Significant digits for mantissas (2–5). Default 3. */
  digits?: number;
}

export const MINUS = '−';
const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'] as const;
/** Largest value the standard notation can show with a suffix (just below 1e36). */
const SUFFIX_LIMIT = 1e36;
const PLAIN_LIMIT = 1e6;

/** Truncates (toward zero) to `digits` significant digits and keeps trailing zeros. */
export function toSig(x: number, digits: number): string {
  if (x === 0) return '0';
  const exp = Math.floor(Math.log10(x));
  const decimals = Math.max(0, digits - 1 - exp);
  const scale = 10 ** decimals;
  // The tiny epsilon stops 2.9999999997 (float noise) truncating to 2.99.
  return (Math.floor(x * scale * (1 + 1e-12)) / scale).toFixed(decimals);
}

function withSeparators(intPart: number): string {
  return Math.floor(intPart)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function mantissaExp(abs: number, step: 1 | 3): { m: number; e: number } {
  let e = Math.floor(Math.log10(abs));
  if (step === 3) e -= ((e % 3) + 3) % 3;
  let m = abs / 10 ** e;
  // Float error can produce m = 9.9999999 for exact powers of ten, or 10 for 9.9999.
  if (m >= 10 ** step * (1 - 1e-12)) {
    e += step;
    m = abs / 10 ** e;
  }
  return { m, e };
}

/** Formats a non-negative finite number. */
function formatAbs(abs: number, notation: Notation, digits: number): string {
  if (abs === 0) return '0';
  if (abs < 0.01) return '<0.01';
  if (abs < 1000) return Number.isInteger(abs) ? String(abs) : toSig(abs, digits);
  if (abs < PLAIN_LIMIT) return withSeparators(abs);

  if (notation === 'standard' && abs < SUFFIX_LIMIT) {
    const { m, e } = mantissaExp(abs, 3);
    return `${toSig(m, digits)}${SUFFIXES[e / 3]}`;
  }
  const { m, e } = mantissaExp(abs, notation === 'engineering' ? 3 : 1);
  return `${toSig(m, digits)}e${e}`;
}

export function num(x: number, opts: NumOptions = {}): string {
  if (Number.isNaN(x)) return '—';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : `${MINUS}∞`;
  const digits = Math.min(5, Math.max(2, opts.digits ?? 3));
  const body = formatAbs(Math.abs(x), opts.notation ?? 'standard', digits);
  return x < 0 && body !== '0' ? `${MINUS}${body}` : body;
}

/** Like `num`, but positive values get an explicit "+" (for deltas and net rates). */
export function signed(x: number, opts: NumOptions = {}): string {
  return x > 0 ? `+${num(x, opts)}` : num(x, opts);
}
