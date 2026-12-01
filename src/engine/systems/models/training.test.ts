/** Training (GDD §2.5, S4 acceptance in §7.3). Era 1: 1,080 sim seconds per in-game year. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { dataNeed, lossAt } from './formula.ts';

const t = content.tuning.models!;
const days = (d: number): number => simSecForDays(d, 1, content.pacing.calendar);

const mod = (g: Game, stat: string, value: number, op: 'flat' | 'mul' = 'flat'): void => {
  g.state.mods.push({ stat, op, value, source: { kind: 'debug', id: 'test' }, expiresAt: null });
  g.markDirty();
};

/** The starting lab's compute as fleet will publish it: one gpu_g1, mfu 0.25, 6 % downtime (GDD §2.4, §5.1). */
const ONE_CARD = 1.5e12 * 0.25 * (1 - 0.06);

/** A lab with training open and fleet's starting card. One step lets fleet's flows (downtime) settle. */
function lab(unlocks: string[] = []): Game {
  const g = Game.create(content, { seed: 7, nowMs: 0, checks: true });
  g.meta.settings.autoPause = 'never';
  for (const id of ['train_runs', ...unlocks]) g.state.unlocks[id] = 0;
  g.markDirty();
  g.step(1e-6);
  return g;
}
const vision = (extra: object = {}) => ({ kind: 'pretrain', area: 'vision', days: 7, ...extra }) as const;

describe('pre-training', () => {
  it('reproduces the anchor: one gpu_g1 for 7 days, no infra staff → C 17.23 ± 0.02', () => {
    const g = lab();
    expect(g.stat('compute.flops')).toBeCloseTo(ONE_CARD, -6);
    expect(g.dispatch('models/queueRun', vision()).ok).toBe(true);
    g.advance(days(7) + 1);
    const m = g.state.models.list[0]!;
    expect(m.base.runC).toBeGreaterThan(17.21);
    expect(m.base.runC).toBeLessThan(17.25);
    expect(g.stat('lab.c')).toBeCloseTo(m.base.runC, 9);
    expect(g.stat('models.count')).toBe(1);
    expect(g.state.models.queue).toEqual([]);
  });

  it('is dt-invariant: one advance equals many fixed steps (C and the loss curve)', () => {
    const a = lab();
    const b = lab();
    for (const g of [a, b]) g.dispatch('models/queueRun', vision());
    a.advance(days(7) + 5);
    for (let i = 0; i < Math.ceil((days(7) + 5) / 0.05); i++) b.step(0.05);
    const [ma, mb] = [a.state.models.list[0]!, b.state.models.list[0]!];
    expect(ma.base.runC).toBeCloseTo(mb.base.runC, 9);
    expect(a.state.models.reports[0]!.nums['flop']).toBeCloseTo(b.state.models.reports[0]!.nums['flop']!, -3);
  });

  it('samples the live loss curve at every checkpoint and publishes train demand while running', () => {
    const g = lab();
    g.dispatch('models/queueRun', vision());
    g.advance(days(3.5));
    const job = g.state.models.queue[0]!;
    expect(job.pts.length).toBe(t.checkpoints / 2);
    expect(job.pts[1]!).toBeGreaterThan(job.pts[0]!);
    expect(g.stat('train.jobs')).toBe(1);
    expect(g.stat('train.demand')).toBeCloseTo(g.stat('compute.flops'), -6);
    // Loss falls as C rises (display only).
    expect(lossAt(t, 18)).toBeLessThan(lossAt(t, 17));
  });

  it('a 14-day run gains log10(2) over a 7-day one; YOLO skips the 20 % ablations', () => {
    const c = (extra: object): number => {
      const g = lab(['run_lengths']);
      g.dispatch('models/queueRun', vision(extra));
      g.advance(days(30));
      return g.state.models.list[0]!.base.runC;
    };
    const base = c({});
    expect(c({ days: 14 }) - base).toBeCloseTo(Math.log10(2), 6);
    expect(c({ yolo: true }) - base).toBeCloseTo(Math.log10(1 / 0.8), 6);
  });

  it('extra compute mid-run beats the forecast, and the report says by how much', () => {
    const g = lab();
    g.dispatch('models/queueRun', vision());
    g.advance(days(3.5));
    mod(g, 'compute.flops', 2, 'mul');
    g.advance(days(4));
    const r = g.state.models.reports[0]!;
    expect(r.kind).toBe('run');
    expect(r.nums['delta']!).toBeCloseTo(Math.log10(1.5), 3);
    expect(r.nums['util']).toBeCloseTo(1, 9);
  });

  it('freezes the algorithmic multiplier at the start', () => {
    const g = lab();
    mod(g, 'algo.eff.vision', 1.2, 'mul');
    g.dispatch('models/queueRun', vision());
    g.advance(days(1));
    mod(g, 'algo.eff.vision', 10, 'mul');
    g.advance(days(7));
    expect(g.state.models.reports[0]!.nums['algo']).toBeCloseTo(1.2, 9);
  });
});

describe('data', () => {
  it('a text run consumes fresh tokens and pays 0.5 × log10(need / have) when short', () => {
    const g = lab(['text_area']);
    g.dispatch('models/queueRun', { kind: 'pretrain', area: 'text', days: 7 });
    const rate = g.stat('compute.flops');
    const need = dataNeed(t, rate * 7 * 86_400, 1);
    g.state.resources['data'] = need / 10;
    g.step(0.05);
    const job = g.state.models.queue[0]!;
    expect(job.need).toBeCloseTo(need, -3);
    expect(job.penalty).toBeCloseTo(0.5, 6);
    expect(g.state.resources['data']).toBe(0);
    g.advance(days(8));
    const r = g.state.models.reports[0]!;
    expect(r.nums['fresh']).toBeCloseTo(need / 10, -3);
    expect(r.nums['penalty']).toBeCloseTo(0.5, 6);
  });

  it('vision runs need no data', () => {
    const g = lab();
    g.state.resources['data'] = 1e9;
    g.dispatch('models/queueRun', vision());
    g.advance(days(8));
    expect(g.state.resources['data']).toBe(1e9);
    expect(g.state.models.reports[0]!.nums['penalty']).toBe(0);
  });
});

describe('compute', () => {
  it('the cluster cap limits the cards one job can use', () => {
    const g = lab();
    mod(g, 'compute.accelerators', 15);
    mod(g, 'compute.flops', 15 * ONE_CARD);
    g.step(1e-6);
    const perCard = g.stat('compute.flops') / g.stat('compute.accelerators');
    g.dispatch('models/queueRun', vision());
    g.step(0.05);
    g.step(0.05);
    // cluster.cap 8 → half the 16 cards, both as demand and as the job's rate.
    expect(g.stat('train.demand')).toBeCloseTo(8 * perCard, -6);
    expect(g.state.models.queue[0]!.rate0).toBeCloseTo(8 * perCard, -6);
  });

  it('after the Split a job gets the train slice, while its demand stays what it could use', () => {
    const g = lab(['split']);
    g.dispatch('models/queueRun', vision());
    g.step(0.05);
    g.step(0.05);
    const alloc = g.stat('split.alloc.train');
    expect(alloc).toBeGreaterThan(0);
    expect(alloc).toBeLessThan(g.stat('compute.flops'));
    expect(g.state.models.queue[0]!.rate0).toBeCloseTo(alloc, -3);
    // Demand is not capped by the allocation (compute reads it as "could use if given everything").
    expect(g.stat('train.demand')).toBeCloseTo(g.stat('compute.flops'), -3);
    expect(g.stat('split.used.train')).toBeCloseTo(alloc, -3);
  });

  it('runs one job at a time, or two with the job scheduler', () => {
    const g = lab();
    g.dispatch('models/queueRun', vision());
    g.dispatch('models/queueRun', vision());
    g.step(0.05);
    expect(g.state.models.queue.filter((j) => j.startDay >= 0).length).toBe(1);
    g.state.flags[t.gates.concurrencyFlag] = true;
    g.step(0.05);
    const live = g.state.models.queue.filter((j) => j.startDay >= 0);
    expect(live.length).toBe(2);
    expect(live[1]!.rate0).toBeCloseTo(g.stat('compute.flops') / 2, -3);
  });
});

describe('the queue', () => {
  it('validates, caps at 3, cancels, reorders and repeats the last run', () => {
    const g = Game.create(content, { seed: 1, nowMs: 0 });
    expect(g.dispatch('models/queueRun', vision()).ok).toBe(false);
    g.state.unlocks['train_runs'] = 0;
    expect(g.dispatch('models/queueRun', vision({ days: 14 })).ok).toBe(false);
    expect(g.dispatch('models/queueRun', { kind: 'pretrain', area: 'text', days: 7 }).ok).toBe(false);
    for (let i = 0; i < 3; i++) expect(g.dispatch('models/queueRun', vision()).ok).toBe(true);
    expect(g.dispatch('models/queueRun', vision()).ok).toBe(false);
    const [a, b, c] = g.state.models.queue.map((j) => j.id);
    expect(g.dispatch('models/reorder', { id: c!, to: 0 }).ok).toBe(true);
    expect(g.state.models.queue.map((j) => j.id)).toEqual([c, a, b]);
    expect(g.dispatch('models/cancel', { id: a! }).ok).toBe(true);
    expect(g.dispatch('models/repeatLast', {}).ok).toBe(true);
    expect(g.state.models.queue).toHaveLength(3);
  });

  it('before sizes and focus unlock, runs are Pro with an even focus', () => {
    const g = lab();
    g.dispatch('models/queueRun', vision({ size: 'ultra', focus: { coding: 1 } }));
    const job = g.state.models.queue[0]!;
    expect(job.size).toBe('pro');
    expect(job.focus['coding']).toBeCloseTo(0.2, 9);
  });

  it('a loss spike can be rolled back (−15 % progress) or pushed through', () => {
    const g = lab();
    g.dispatch('models/queueRun', vision());
    g.advance(days(4));
    const before = g.state.models.queue[0]!;
    const [F, end] = [before.F, before.endDay];
    g.state.flags['req.models.rollback'] = true;
    g.step(0.05);
    expect(g.state.flags['req.models.rollback']).toBeUndefined();
    expect(before.F).toBeLessThan(F);
    expect(before.endDay).toBeGreaterThan(end);
  });
});
