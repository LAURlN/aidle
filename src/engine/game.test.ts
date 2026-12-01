import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { pack } from '#content/demo/index.ts';
import { pacing } from '#content/pacing.ts';
import { mergePacks } from './core/content.ts';
import { Game } from './game.ts';

const newGame = (c = content): Game => Game.newRun(c, { seed: 7, nowMs: 0, checks: true });

/** Demo content without decisions: their hazard rolls depend on step size by design. */
const calm = mergePacks([{ ...pack, events: [] }], pacing);

describe('Game', () => {
  it('taps grant the action yield', () => {
    const g = newGame();
    expect(g.dispatch('economy/tap', { id: 'run_experiment' })).toEqual({ ok: true, count: 1 });
    expect(g.state.resources['insight']).toBe(1);
    expect(g.outbox.drain()).toContainEqual({ type: 'fx', name: 'gain', target: 'run_experiment', value: 1 });
  });

  it('refuses locked and unaffordable buys with a reason', () => {
    const g = newGame();
    expect(g.dispatch('economy/buy', { id: 'grad_student', qty: 1 })).toEqual({ ok: false, reason: 'Not unlocked yet' });
    g.state.unlocks['grad_students'] = 0;
    expect(g.dispatch('economy/buy', { id: 'grad_student', qty: 1 })).toEqual({ ok: false, reason: 'Not enough Insight' });
  });

  it('buy max reports the count and spends exactly the geometric total', () => {
    const g = newGame();
    g.state.unlocks['grad_students'] = 0;
    g.state.resources['insight'] = 100;
    const res = g.dispatch('economy/buy', { id: 'grad_student', qty: 'max' });
    expect(res).toEqual({ ok: true, count: 6 });
    expect(g.state.resources['insight']).toBeCloseTo(100 - (10 * (1.15 ** 6 - 1)) / 0.15, 9);
    expect(g.stat('insight.rate')).toBe(3);
  });

  it('explains a stat with its modifier sources', () => {
    const g = newGame();
    g.state.owned['grad_student'] = 4;
    g.state.owned['coffee_machine'] = 1;
    g.markDirty();
    const ex = g.explain('insight.rate');
    expect(ex.lines.map((l) => [l.source.id, l.op, l.value])).toEqual([
      ['grad_student', 'flat', 2],
      ['coffee_machine', 'mul', 1.5],
    ]);
    expect(ex.total).toBe(3);
  });

  it('fires unlocks strictly in schedule order', () => {
    const g = newGame();
    // Both conditions hold, but "models_tab" (order 20) waits for "grad_students" (order 10)...
    g.state.owned['grad_student'] = 7;
    g.step(0.05);
    expect(Object.keys(g.state.unlocks)).toEqual([]);
    // ...until its predecessor fires; then both fire in order.
    g.state.lifetime['insight'] = 20;
    g.step(0.05);
    expect(Object.keys(g.state.unlocks)).toEqual(['grad_students', 'models_tab']);
    expect(g.outbox.drain().filter((m) => m.type === 'unlock')).toHaveLength(2);
  });

  it('caps offline time at offline.capSec and reports gains', () => {
    const g = newGame();
    g.state.owned['grad_student'] = 2;
    g.markDirty();
    const summary = g.advance(10 * 3600, { offline: true });
    expect(summary.capped).toBe(true);
    expect(summary.simulatedSec).toBe(8 * 3600);
    expect(summary.gains['insight']).toBeCloseTo(8 * 3600, 6);
    expect(g.state.time.offlineSec).toBeCloseTo(8 * 3600, 6);
    expect(g.outbox.drain().some((m) => m.type === 'away')).toBe(true);
  });

  it('treats clock rollback and NaN as zero elapsed time', () => {
    const g = newGame();
    expect(g.advance(-500, { offline: true }).simulatedSec).toBe(0);
    expect(g.advance(Number.NaN, { offline: true }).simulatedSec).toBe(0);
  });

  it('expires timed modifiers', () => {
    const g = newGame();
    g.state.mods.push({ stat: 'experiment.yield', op: 'flat', value: 4, source: { kind: 'debug', id: 't' }, expiresAt: 1 });
    g.markDirty();
    expect(g.stat('experiment.yield')).toBe(5);
    g.advance(2);
    expect(g.stat('experiment.yield')).toBe(1);
  });

  it('ends timed modifiers exactly on time during long offline chunks', () => {
    const g = newGame(calm);
    g.state.owned['grad_student'] = 2;
    g.state.mods.push({ stat: 'insight.rate', op: 'flat', value: 3, source: { kind: 'debug', id: 't' }, expiresAt: 100 });
    g.markDirty();
    g.advance(8 * 3600, { offline: true });
    expect(g.state.lifetime['insight']).toBeCloseTo(8 * 3600 + 300, 6);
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
        chunked.advance(seconds, { offline: true });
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
    expect(g.dispatch('economy/nope' as 'economy/tap', { id: 'x' }).ok).toBe(false);
  });
});
