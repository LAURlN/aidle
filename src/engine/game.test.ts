import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { pack } from '../../tests/fixtures/content/basic/index.ts';
import { pacing } from '#content/pacing.ts';
import { mergePacks } from './core/content.ts';
import { Game } from './game.ts';

const newGame = (c = content): Game => Game.create(c, { seed: 7, nowMs: 0, checks: true });

/** Demo content without decisions: their hazard rolls depend on step size by design. */
const calm = mergePacks([{ ...pack, events: [] }], pacing);

describe('Game', () => {
  it('picked experiments grant insight on completion', () => {
    const g = newGame();
    expect(g.dispatch('research/startExperiment', { id: 'lr_sweep' })).toEqual({ ok: true });
    g.advance(16); // > 5 in-game days in Era 1 (~14.8 s)
    expect(g.state.resources['insight']).toBeGreaterThanOrEqual(8);
    expect(g.outbox.drain()).toContainEqual({ type: 'toast', text: 'Learning-rate sweep: +8 ✦', key: 'exp:lr_sweep' });
  });

  it('refuses locked and unaffordable buys with a reason', () => {
    const g = newGame(calm);
    expect(g.dispatch('economy/buy', { id: 'grad_student', qty: 1 })).toEqual({ ok: false, reason: 'Not unlocked yet' });
    g.state.unlocks['grad_students'] = 0;
    expect(g.dispatch('economy/buy', { id: 'grad_student', qty: 1 })).toEqual({ ok: false, reason: 'Not enough Insight' });
  });

  it('buy max reports the count and spends exactly the geometric total', () => {
    const g = newGame(calm);
    g.state.unlocks['grad_students'] = 0;
    g.state.resources['insight'] = 100;
    const res = g.dispatch('economy/buy', { id: 'grad_student', qty: 'max' });
    expect(res).toEqual({ ok: true, count: 6 });
    expect(g.state.resources['insight']).toBeCloseTo(100 - (10 * (1.15 ** 6 - 1)) / 0.15, 9);
    // Rates are per in-game year (D16): 0.5 per second × 1,080 s per year in Era 1.
    expect(g.stat('insight.rate')).toBe(3 * 1080);
  });

  it('explains a stat with its modifier sources', () => {
    const g = newGame(calm);
    g.state.owned['grad_student'] = 4;
    g.state.owned['coffee_machine'] = 1;
    g.markDirty();
    const ex = g.explain('insight.rate');
    expect(ex.lines.map((l) => [l.source.id, l.op, l.value])).toEqual([
      ['grad_student', 'flat', 2 * 1080],
      ['coffee_machine', 'mul', 1.5],
    ]);
    expect(ex.total).toBe(3 * 1080);
  });

  it('fires unlocks strictly in schedule order', () => {
    const g = newGame();
    // "models_tab" holds (a model exists), but waits for "train_runs" (40 s in and 8 ✦ earned)...
    g.dispatch('models/register', { name: 'M', area: 'vision', size: 'pro', focus: { speed: 1 }, runC: 17 });
    g.step(0.05);
    expect(Object.keys(g.state.unlocks)).toEqual([]);
    g.state.lifetime['insight'] = 20;
    g.advance(40);
    expect(Object.keys(g.state.unlocks)).toEqual(['train_runs']);
    // ...then fires 40 s later (GDD §4 spacing).
    g.advance(39);
    expect(Object.keys(g.state.unlocks)).toEqual(['train_runs']);
    g.advance(2);
    expect(Object.keys(g.state.unlocks)).toEqual(['train_runs', 'models_tab']);
    expect(g.outbox.drain().filter((m) => m.type === 'unlock')).toHaveLength(2);
  });

  it('fast-forwards exactly the requested span, treating negative and NaN spans as zero', () => {
    // Demo content only: the M1 experiments line would add insight from the starting card.
    const g = newGame(calm);
    g.state.owned['grad_student'] = 2;
    g.markDirty();
    g.advance(3600);
    expect(g.state.time.simSec).toBe(3600);
    expect(g.state.resources['insight']).toBeCloseTo(3600, 6);
    g.advance(-500);
    g.advance(Number.NaN);
    expect(g.state.time.simSec).toBe(3600);
  });

  it('expires timed modifiers', () => {
    const g = newGame();
    g.state.mods.push({ stat: 'experiment.yield', op: 'flat', value: 4, source: { kind: 'debug', id: 't' }, expiresAt: 1 });
    g.markDirty();
    expect(g.stat('experiment.yield')).toBe(5);
    g.advance(2);
    expect(g.stat('experiment.yield')).toBe(1);
  });

  it('ends timed modifiers exactly on time during long fast-forward chunks', () => {
    const g = newGame(calm);
    g.state.owned['grad_student'] = 2;
    g.state.mods.push({ stat: 'insight.rate', op: 'flat', value: 3 * 1080, source: { kind: 'debug', id: 't' }, expiresAt: 100 });
    g.markDirty();
    // One hour stays inside Era 1 (1,080 s per year), so per-year rates read as per second × 1,080.
    g.advance(3600);
    expect(g.state.lifetime['insight']).toBeCloseTo(3600 + 300, 6);
  });

  it('is dt-invariant: one advance(T) matches many fixed steps', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 30 }), fc.integer({ min: 0, max: 3 }), fc.integer({ min: 10, max: 1500 }), (students, coffee, seconds) => {
        const make = (): Game => {
          const g = newGame(calm);
          g.state.owned['grad_student'] = students;
          g.state.owned['coffee_machine'] = coffee;
          g.state.owned['grant_writer'] = 1;
          g.markDirty();
          return g;
        };
        const chunked = make();
        chunked.advance(seconds);
        const fine = make();
        for (let i = 0; i < Math.round(seconds / 0.05); i++) fine.step(0.05);
        for (const id of ['insight', 'cash']) {
          const a = chunked.state.resources[id] ?? 0;
          const b = fine.state.resources[id] ?? 0;
          expect(Math.abs(a - b)).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(b)));
        }
        expect(Object.keys(chunked.state.unlocks)).toEqual(Object.keys(fine.state.unlocks));
      }),
      { numRuns: 20 },
    );
  }, 30_000);

  it('rejects unknown commands', () => {
    const g = newGame();
    expect(g.dispatch('economy/nope' as 'economy/buy', { id: 'x', qty: 1 }).ok).toBe(false);
  });
});
