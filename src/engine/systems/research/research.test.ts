/** Research (GDD §2.8, §3.5; S3 acceptance in §7.3). Era 1: 1,080 sim seconds per in-game year. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { dayAtYear, simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { accessSpeedup, experimentInsight, fieldMaturity, internalFlopPerToken, nodeCost, teamInsight, visibleNodes } from './formula.ts';

const cal = content.pacing.calendar;
const rules = content.tuning.research!;
const node = (id: string) => content.byId.research.get(id)!;
const secs = (days: number): number => simSecForDays(days, 1, cal);

function lab(opts: { year?: number; insight?: number; unlock?: string[] } = {}): Game {
  const g = Game.create(content, { seed: 1, nowMs: 0, checks: true });
  if (opts.year !== undefined) g.state.time.day = dayAtYear(opts.year, cal);
  if (opts.insight !== undefined) g.state.resources['insight'] = opts.insight;
  for (const id of opts.unlock ?? []) g.state.unlocks[id] = 0;
  g.markDirty();
  g.step(1e-6);
  return g;
}
const mod = (g: Game, stat: string, value: number): void => {
  g.state.mods.push({ stat, op: 'flat', value, source: { kind: 'debug', id: 'test' }, expiresAt: null });
  g.markDirty();
};
/** Two steps: the first refreshes the flows from the new stats, the second publishes them. */
const settle = (g: Game): void => {
  g.step(1e-6);
  g.step(1e-6);
};

describe('papers', () => {
  it('cost doubles per year read ahead of history, and is flat once history catches up', () => {
    const t = node('transformer');
    expect(t.hist).toBe(2017);
    expect(nodeCost(t, rules, 2014)).toBeCloseTo(1_800 * 8, 6);
    expect(nodeCost(t, rules, 2015)).toBeCloseTo(1_800 * 4, 6);
    expect(nodeCost(t, rules, 2016)).toBeCloseTo(1_800 * 2, 6);
    expect(nodeCost(t, rules, 2016.5)).toBeCloseTo(1_800 * Math.SQRT2, 6);
    expect(nodeCost(t, rules, 2017)).toBe(1_800);
    expect(nodeCost(t, rules, 2020)).toBe(1_800);
  });

  it('a read paper pays insight, sets its flag and applies its modifiers as explained lines', () => {
    const g = lab({ insight: 100, unlock: ['research_hub'] });
    expect(g.dispatch('research/buy', { node: 'relu_dropout' })).toEqual({ ok: true });
    expect(g.dispatch('research/buy', { node: 'cuda_kernels' })).toEqual({ ok: true });
    expect(g.state.resources['insight']).toBeCloseTo(40, 9);
    expect(g.state.flags['research.relu_dropout']).toBe(true);
    for (const area of ['vision', 'text', 'image']) expect(g.stat(`algo.eff.${area}`)).toBeCloseTo(1.2, 9);
    expect(g.stat('research.papers')).toBe(2);
    g.step(0.05);
    g.step(0.05);
    // The MFU bonus is a flat line on compute.mfu next to fleet's coverage line.
    expect(g.stat('compute.mfu')).toBeCloseTo(0.28, 9);
    expect(g.explain('compute.mfu').lines.map((l) => l.source.label)).toContain('Custom GPU kernels');
    expect(g.stat('compute.flops')).toBeCloseTo(1.5e12 * 0.28 * 0.94, -3);
  });

  it('refuses before the hub, without prerequisites, twice, or without enough insight', () => {
    expect(lab({ insight: 1e6 }).dispatch('research/buy', { node: 'relu_dropout' }).ok).toBe(false);
    const g = lab({ insight: 30, unlock: ['research_hub'] });
    expect(g.dispatch('research/buy', { node: 'data_aug' })).toEqual({ ok: false, reason: 'Read the papers it builds on first' });
    expect(g.dispatch('research/buy', { node: 'nope' }).ok).toBe(false);
    expect(g.dispatch('research/buy', { node: 'relu_dropout' }).ok).toBe(true);
    expect(g.dispatch('research/buy', { node: 'relu_dropout' })).toEqual({ ok: false, reason: 'Already read' });
    expect(g.dispatch('research/buy', { node: 'cuda_kernels' }).ok).toBe(false);
    expect(g.state.resources['insight']).toBeCloseTo(10, 9);
  });

  it('chained cluster caps reach the GDD steps', () => {
    const g = lab({ insight: 1e9, unlock: ['research_hub'], year: 2025 });
    const caps: number[] = [];
    for (const id of ['cuda_kernels', 'multi_gpu', 'parallel_sgd', 'mixed_precision', 'model_parallel', 'zero_sharding', 'job_scheduler', 'multi_site']) {
      expect(g.dispatch('research/buy', { node: id })).toEqual({ ok: true });
      caps.push(Math.round(g.stat('cluster.cap')));
    }
    expect(caps).toEqual([8, 64, 512, 512, 4_096, 32_768, 32_768, 200_000]);
  });

  it('shows read and open papers plus one step of look-ahead', () => {
    const ids = (done: Record<string, number>) => visibleNodes(content.research, done).map((n) => n.id);
    const fresh = ids({});
    expect(fresh).toContain('relu_dropout');
    expect(fresh).toContain('data_aug'); // prerequisite open
    expect(fresh).not.toContain('deep_rl'); // two steps away
    expect(ids({ relu_dropout: 0 })).toContain('deep_rl');
  });
});

describe('insight (§2.8)', () => {
  it('matches the formula at research-need met u = 0, 0.5 and 1', () => {
    const y = fieldMaturity(rules, 2013);
    expect(y).toBeCloseTo(150 * 1.45, 9);
    const at = (u: number) => teamInsight(rules, 2013, 3, u, 70, 1);
    const base = y * 3 ** 0.85 * 1.12;
    expect(at(0)).toBeCloseTo(base * 0.4, 6);
    expect(at(0.5)).toBeCloseTo(base * 0.7, 6);
    expect(at(1)).toBeCloseTo(base, 6);
    // M_team: +10 % at 10 heads; research.mult multiplies.
    expect(teamInsight(rules, 2013, 10, 1, 70, 1.5)).toBeCloseTo(y * 10 ** 0.85 * 1.1 * 1.12 * 1.5, 6);
    expect(teamInsight(rules, 2013, 0, 1, 70, 1)).toBe(0);
  });

  it('in the game: researchers after the Split are slowed when their compute need is not met', () => {
    const g = lab({ year: 2017.2, unlock: ['split'] });
    g.state.staff.roster.research = 4;
    g.markDirty();
    settle(g);
    const need = g.stat('research.demand');
    const alloc = g.stat('split.alloc.research');
    expect(need).toBeGreaterThan(alloc); // one garage card can't feed 4 researchers
    const u = alloc / need;
    settle(g);
    const expected = teamInsight(rules, g.state.research.flows.year, 4, u, g.stat('staff.morale'), 1);
    expect(g.stat('insight.team')).toBeCloseTo(expected, 3);
    expect(g.stat('insight.rate')).toBeCloseTo(expected, 3);
    const labels = g.explain('insight.team').lines.map((l) => l.source.label);
    expect(labels[0]).toBe('Field maturity in 2017');
    expect(labels).toContain('Morale 70');
  });

  it('before the Split, compute not on a run does experiments; a researcher adds about ×2–3 (§4.1, Dec 2012)', () => {
    const g = lab();
    const flops = g.stat('split.alloc.research');
    expect(flops).toBeCloseTo(1.5e12 * 0.25 * 0.94, -3);
    expect(g.stat('insight.rate')).toBeCloseTo(experimentInsight(rules, flops), 6);
    expect(g.explain('insight.rate').lines.map((l) => l.source.label)).toContain('Experiments on spare compute');
    const three = experimentInsight(rules, 3 * flops);
    const ratio = (three + teamInsight(rules, 2012.92, 1, 1, 70, 1)) / three;
    expect(ratio).toBeGreaterThan(2);
    expect(ratio).toBeLessThan(3.5);
  });

  it('insight accrual is dt-invariant (one advance vs many steps)', () => {
    const a = lab();
    const b = lab();
    a.advance(secs(120));
    for (let t = 0; t < secs(120); t += 0.05) b.step(Math.min(0.05, secs(120) - t));
    const x = a.state.resources['insight']!;
    expect(x).toBeGreaterThan(20);
    expect(b.state.resources['insight']!).toBeCloseTo(x, 1);
  });
});

describe('engineer access (§2.8)', () => {
  it('raises research.mult and serve.internal; leaks scale with (1 − security)', () => {
    const g = lab({ year: 2024, unlock: ['split'] });
    expect(g.dispatch('research/setAccess', { a: 1 }).ok).toBe(false);
    g.state.unlocks['engineer_access'] = 0;
    mod(g, 'lab.bestReal.text', 26.7);
    mod(g, 'lab.c', 25);
    mod(g, 'staff.total', 200);
    g.step(1e-6); // flows pick up the stand-in stats
    expect(g.dispatch('research/setAccess', { a: 1 })).toEqual({ ok: true });
    // No step needed: the dial shows its effect at once, even while paused.
    expect(g.stat('research.mult')).toBeCloseTo(accessSpeedup(rules, 1, 26.7), 9);
    expect(g.stat('research.mult')).toBeCloseTo(1.77, 9);
    const fpt = internalFlopPerToken(rules, 25, 1);
    expect(fpt).toBeCloseTo(2 * Math.sqrt(1e25 / 120), 0);
    expect(g.stat('serve.internal')).toBeCloseTo((200 * 3.65e8 * fpt) / (365 * 86_400), -6);
    expect(g.stat('research.leakRate')).toBeCloseTo(0.3, 9);
    expect(g.dispatch('research/setAccess', { a: 0.5 }).ok).toBe(true);
    expect(g.stat('research.mult')).toBeCloseTo(1 + 0.5 * 0.7 * 1.1, 9);
    expect(g.stat('serve.internal')).toBeCloseTo((0.5 * 200 * 3.65e8 * fpt) / (365 * 86_400), -6);
    // Models counts it as serving work (GDD §2.4) on its next tick.
    settle(g);
    expect(g.stat('serve.demand')).toBeCloseTo(g.stat('serve.internal'), -6);
    expect(g.explain('serve.demand').lines.map((l) => l.source.label)).toContain('Engineers using the model');
  });
});
