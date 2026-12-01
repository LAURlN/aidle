import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { withGame as content } from '../../../tests/fixtures/content/basic/with-game.ts';
import { describe as describeCond, evaluate, progress, type CondCtx } from './cond.ts';
import { costOfN, etaSec, maxAffordable, maxBuyable } from './cost.ts';
import { curveAt } from './curve.ts';
import { hazard, rngFrom, seedStream } from './rng.ts';
import { createCoreState } from './state.ts';
import { combine, resolveMod, StatTable } from './stats.ts';
import type { Modifier } from './types.ts';

const src = { kind: 'buyable', id: 'x' } as const;

describe('stats', () => {
  it('stacks flat, inc, mul, pow in a fixed order', () => {
    const mods: Modifier[] = [
      { stat: 's', op: 'mul', value: 2, source: src },
      { stat: 's', op: 'flat', value: 3, source: src },
      { stat: 's', op: 'inc', value: 0.5, source: src },
    ];
    expect(combine(1, mods)).toBe((1 + 3) * 1.5 * 2);
    expect(combine(4, [{ stat: 's', op: 'pow', value: 0.5, source: src }])).toBe(2);
  });

  it('scales per-level specs linearly for flat/inc and geometrically for mul', () => {
    expect(resolveMod({ stat: 's', op: 'flat', value: 0.5, perLevel: true }, src, 4).value).toBe(2);
    expect(resolveMod({ stat: 's', op: 'mul', value: 1.5, perLevel: true }, src, 2).value).toBe(2.25);
  });

  it('explains a stat with every source and clamps the total', () => {
    const table = new StatTable(new Map([['s', { id: 's', name: 'S', base: 1, unit: 'count', max: 5 }]]));
    table.rebuild([
      { stat: 's', op: 'mul', value: 10, source: src },
      { stat: 's', op: 'flat', value: 1, source: src },
    ]);
    const ex = table.explain('s');
    expect(ex.lines.map((l) => l.op)).toEqual(['flat', 'mul']);
    expect(ex.raw).toBe(20);
    expect(ex.total).toBe(5);
    expect(table.get('s')).toBe(5);
    expect(table.get('missing')).toBeNaN();
  });
});

describe('cost', () => {
  const spec = { res: 'insight', base: 10, growth: 1.15 };

  it('sums a geometric series in closed form', () => {
    let manual = 0;
    for (let k = 3; k < 8; k++) manual += 10 * 1.15 ** k;
    expect(costOfN(spec, 3, 5)).toBeCloseTo(manual, 9);
    expect(costOfN({ res: 'x', base: 4 }, 10, 3)).toBe(12);
  });

  it('maxAffordable never overspends and is maximal', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.01, max: 1e6, noNaN: true }),
        fc.double({ min: 1, max: 3, noNaN: true }),
        fc.integer({ min: 0, max: 200 }),
        fc.double({ min: 0, max: 1e15, noNaN: true }),
        (base, growth, owned, budget) => {
          const s = { res: 'r', base, growth };
          const n = maxAffordable(s, owned, budget);
          expect(costOfN(s, owned, n)).toBeLessThanOrEqual(budget);
          // Maximal, unless capped at 2^53 where n + 1 === n.
          expect(n === Number.MAX_SAFE_INTEGER || costOfN(s, owned, n + 1) > budget).toBe(true);
        },
      ),
    );
  });

  it('maxAffordable finishes when the answer passes 2^53', () => {
    // Flat or near-flat growth with a huge budget once looped forever, because n + 1 === n.
    expect(maxAffordable({ res: 'r', base: 0.01, growth: 1 }, 7, 1e15)).toBe(Number.MAX_SAFE_INTEGER);
    const near = { res: 'r', base: 0.01, growth: 1.0000000000000002 };
    const n = maxAffordable(near, 198, 999999999999998.9);
    expect(costOfN(near, 198, n)).toBeLessThanOrEqual(999999999999998.9);
  });

  it('caps multi-line buys by the scarcest resource and by max level', () => {
    const specs = [
      { res: 'a', base: 1 },
      { res: 'b', base: 10 },
    ];
    const have = (r: string): number => (r === 'a' ? 100 : 35);
    expect(maxBuyable(specs, 0, have)).toBe(3);
    expect(maxBuyable(specs, 0, have, 2)).toBe(2);
  });

  it('computes the ETA from net rates', () => {
    const prices = [{ res: 'a', amount: 100 }];
    expect(etaSec(prices, () => 40, () => 2)).toBe(30);
    expect(etaSec(prices, () => 40, () => 0)).toBe(Infinity);
    expect(etaSec(prices, () => 400, () => 0)).toBe(0);
  });
});

describe('rng', () => {
  it('is deterministic per seed and stream, and streams are independent', () => {
    const a = rngFrom(seedStream(42, 'events'));
    const b = rngFrom(seedStream(42, 'events'));
    const c = rngFrom(seedStream(42, 'market'));
    const xs = [a.next(), a.next(), a.next()];
    expect([b.next(), b.next(), b.next()]).toEqual(xs);
    expect(c.next()).not.toBe(xs[0]);
    for (const x of xs) expect(x).toBeGreaterThanOrEqual(0);
  });

  it('picks weighted indices proportionally', () => {
    const r = rngFrom(seedStream(1, 'w'));
    const counts = [0, 0];
    for (let i = 0; i < 4000; i++) counts[r.weighted([1, 3])]! += 1;
    expect(counts[1]! / 4000).toBeGreaterThan(0.7);
    expect(counts[1]! / 4000).toBeLessThan(0.8);
  });

  it('hazard is the same over one long dt as over many short ones', () => {
    const p1 = hazard(60, 10);
    const pMany = 1 - (1 - hazard(60, 0.05)) ** 200;
    expect(p1).toBeCloseTo(pMany, 12);
  });
});

describe('conditions', () => {
  const state = createCoreState(content, { seed: 1, nowMs: 0 });
  state.lifetime['insight'] = 50;
  state.owned['grad_student'] = 2;
  state.flags['met'] = 'yes';
  const ctx: CondCtx = { state, content, stat: () => 7 };

  it('evaluates every kind', () => {
    expect(evaluate({ all: [{ lifetime: 'insight', gte: 50 }, { owned: 'grad_student', gte: 2 }] }, ctx)).toBe(true);
    expect(evaluate({ any: [{ res: 'insight', gte: 1 }, { flag: 'met', eq: 'yes' }] }, ctx)).toBe(true);
    expect(evaluate({ not: { stat: 'insight.rate', gte: 7 } }, ctx)).toBe(false);
    expect(evaluate({ unlocked: 'models_tab' }, ctx)).toBe(false);
    expect(evaluate({ simSec: 1 }, ctx)).toBe(false);
  });

  it('reports progress, taking the weakest part of an "all"', () => {
    expect(progress({ lifetime: 'insight', gte: 200 }, ctx)).toBe(0.25);
    expect(progress({ all: [{ lifetime: 'insight', gte: 100 }, { owned: 'grad_student', gte: 8 }] }, ctx)).toBe(0.25);
  });

  it('describes requirements in player terms', () => {
    expect(describeCond({ lifetime: 'cash', gte: 1500 }, content)).toBe('$1,500 Cash earned');
    expect(describeCond({ all: [{ owned: 'grad_student', gte: 4 }, { unlocked: 'models_tab' }] }, content)).toBe('4 Grad Student · Models');
  });
});

describe('M1 conditions: stat ≤ and time since an unlock (GDD §4, §7.1.5)', () => {
  const state = createCoreState(content, { seed: 1, nowMs: 0 });
  state.time.simSec = 100;
  state.unlocks['grad_students'] = 70;
  const ctx: CondCtx = { state, content, stat: () => 7 };

  it('evaluates, measures and describes them', () => {
    expect(evaluate({ stat: 'finance.runwayMo', lte: 7 }, ctx)).toBe(true);
    expect(evaluate({ stat: 'finance.runwayMo', lte: 6 }, ctx)).toBe(false);
    expect(evaluate({ since: 'grad_students', sec: 30 }, ctx)).toBe(true);
    expect(evaluate({ since: 'grad_students', sec: 31 }, ctx)).toBe(false);
    expect(evaluate({ since: 'models_tab', sec: 0 }, ctx)).toBe(false);
    expect(progress({ since: 'grad_students', sec: 60 }, ctx)).toBe(0.5);
    expect(progress({ since: 'models_tab', sec: 60 }, ctx)).toBe(0);
    expect(describeCond({ stat: 'finance.runwayMo', lte: 18 }, content)).toBe('Runway (months) ≤ 18');
    expect(describeCond({ since: 'grad_students', sec: 240 }, content)).toContain('after Hiring');
  });
});

describe('curves', () => {
  it('interpolate linearly, geometrically or by steps, and hold their end values', () => {
    const pts: [number, number][] = [
      [2014, 2e7],
      [2016, 1e8],
    ];
    expect(curveAt({ id: 'l', interp: 'linear', points: pts }, 2015)).toBe(6e7);
    expect(curveAt({ id: 'g', interp: 'log', points: pts }, 2015)).toBeCloseTo(Math.sqrt(2e7 * 1e8), 0);
    expect(curveAt({ id: 's', interp: 'step', points: pts }, 2015.9)).toBe(2e7);
    expect(curveAt({ id: 's', interp: 'step', points: pts }, 2016)).toBe(1e8);
    expect(curveAt({ id: 'l', interp: 'linear', points: pts }, 2000)).toBe(2e7);
    expect(curveAt({ id: 'l', interp: 'linear', points: pts }, 2100)).toBe(1e8);
    expect(curveAt({ id: 'e', interp: 'linear', points: [] }, 2015)).toBe(0);
  });
});
