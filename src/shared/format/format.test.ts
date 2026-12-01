import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { byUnit, clock, duration, flopsRate, money, mult, num, pct, rate, si, signed } from './index.ts';

describe('num', () => {
  it.each([
    [0, '0'],
    [7, '7'],
    [12.345, '12.3'],
    [999.99, '999'],
    [1234, '1,234'],
    [999_999, '999,999'],
    [1_000_000, '1.00M'],
    [1_239_999, '1.23M'],
    [4.56e9, '4.56B'],
    [1e33, '1.00Dc'],
    [9.9999999999999e35, '1.00e36'],
    [1e36, '1.00e36'],
    [0.004, '<0.01'],
    [-2500, '−2,500'],
    [Number.NaN, '—'],
    [Infinity, '∞'],
  ])('%s → %s', (x, out) => {
    expect(num(x)).toBe(out);
  });

  it('supports scientific and engineering notation', () => {
    expect(num(1.234e7, { notation: 'scientific' })).toBe('1.23e7');
    expect(num(1.234e7, { notation: 'engineering' })).toBe('12.3e6');
    expect(num(1e6, { notation: 'scientific' })).toBe('1.00e6');
  });

  it('never rounds a displayed amount up', () => {
    expect(num(1.9999e6)).toBe('1.99M');
    expect(num(99.99)).toBe('99.9');
  });

  it('is monotonic: a bigger number never displays as a smaller one', () => {
    const SUFFIX_RANK = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
    const shown = (s: string): number =>
      s.includes('e') ? Number(s) : Number.parseFloat(s.replace(/,/g, '')) * 1000 ** SUFFIX_RANK.indexOf(s.replace(/[\d.,]/g, ''));
    fc.assert(
      fc.property(fc.double({ min: 1, max: 1e35, noNaN: true }), fc.double({ min: 1, max: 10, noNaN: true }), (x, k) => {
        expect(shown(num(x * k))).toBeGreaterThanOrEqual(shown(num(x)));
      }),
    );
  });

  it('keeps a stable width for large values (3 significant digits plus suffix)', () => {
    fc.assert(
      fc.property(fc.double({ min: 1e6, max: 1e35, noNaN: true }), (x) => {
        const digits = num(x).replace(/[^\d]/g, '');
        expect(digits.length).toBe(3);
      }),
    );
  });
});

describe('units and helpers', () => {
  it('formats real units with SI prefixes', () => {
    expect(flopsRate(3.2e15)).toBe('3.20 PFLOP/s');
    expect(si(999, 'W')).toBe('999 W');
    expect(si(1e33, 'FLOP')).toBe('1.00e33 FLOP');
  });

  it('formats money, percent, multipliers and signs', () => {
    expect(money(-1.5e6)).toBe('−$1.50M');
    expect(pct(0.123)).toBe('12.3%');
    expect(mult(3.2)).toBe('×3.20');
    expect(signed(5)).toBe('+5');
  });

  it('picks the rate unit that keeps the mantissa ≥ 1', () => {
    expect(rate(2)).toBe('2/s');
    expect(rate(0.05)).toBe('3/min');
    expect(rate(0.0005)).toBe('1.80/h');
    expect(rate(0.05, num, true)).toBe('+3/min');
  });

  it('formats durations and clocks', () => {
    expect(duration(0.2)).toBe('<1s');
    expect(duration(125)).toBe('2m 05s');
    expect(duration(3 * 3600 + 7 * 60)).toBe('3h 07m');
    expect(duration(Infinity)).toBe('∞');
    expect(clock(3723)).toBe('1:02:03');
  });

  it('dispatches by unit kind', () => {
    expect(byUnit('money', 12)).toBe('$12');
    expect(byUnit('seconds', 90)).toBe('1m 30s');
    expect(byUnit('tokens', 2e6)).toBe('2.00M tok');
  });
});
