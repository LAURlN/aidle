/** Staff (GDD §2.1, §2.9, §3.6; S3 acceptance in §7.3). Era 1: 1,080 sim seconds per in-game year. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { dayAtYear, simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { loadEnvelopeText, seal } from '#engine/save/envelope.ts';
import { drift, hazardAt, hireFee, layoffPlan, shockAt, talentIndex } from './formula.ts';

const cal = content.pacing.calendar;
const rules = content.tuning.staff!;
const secs = (days: number): number => simSecForDays(days, 1, cal);

function lab(opts: { year?: number; cash?: number; unlock?: string[] } = {}): Game {
  const g = Game.create(content, { seed: 1, nowMs: 0, checks: true });
  if (opts.year !== undefined) g.state.time.day = dayAtYear(opts.year, cal);
  if (opts.cash !== undefined) g.state.resources['cash'] = opts.cash;
  for (const id of opts.unlock ?? []) g.state.unlocks[id] = 0;
  g.markDirty();
  g.step(1e-6);
  return g;
}
const mod = (g: Game, stat: string, value: number): void => {
  g.state.mods.push({ stat, op: 'flat', value, source: { kind: 'debug', id: 'test' }, expiresAt: null });
  g.markDirty();
};

describe('hiring', () => {
  it('opens with its unlock, charges the recruiting fee, and the head joins after the hiring days', () => {
    const g = lab({ cash: 100_000 });
    expect(g.dispatch('staff/hire', { role: 'research', count: 1 })).toEqual({ ok: false, reason: 'Researchers are not open yet' });
    g.state.unlocks['talent'] = 0;
    expect(g.dispatch('staff/hire', { role: 'research', count: 1 })).toEqual({ ok: true, count: 1 });
    // 2012.0: T = 1, fee = 0.25 × $90k × 1.07^0.
    expect(g.state.resources['cash']).toBeCloseTo(100_000 - 22_500, 2);
    expect(g.state.staff.feesPaid).toBeCloseTo(22_500, 2);
    expect(g.stat('staff.pending')).toBe(1);
    g.advance(secs(29.5));
    expect(g.stat('staff.research')).toBe(0);
    g.advance(secs(1));
    expect(g.stat('staff.research')).toBe(1);
    expect(g.stat('staff.total')).toBe(1);
    expect(g.stat('staff.pending')).toBe(0);
    g.step(0.05);
    const year = 2012 + (g.state.time.day - dayAtYear(2012, cal)) / 365;
    // Salaries follow the talent index through the flow cache (refreshed on a 0.5 % move).
    expect(Math.abs(g.stat('cost.payroll') / (90_000 * 1.18 ** (year - 2012)) - 1)).toBeLessThan(0.005);
  });

  it('fees grow with the role and salaries with the talent index', () => {
    expect(hireFee(rules, 100_000, 0, 1)).toBeCloseTo(25_000, 6);
    expect(hireFee(rules, 100_000, 25, 1)).toBeCloseTo(25_000 * 1.07, 6);
    expect(hireFee(rules, 100_000, 0, 2)).toBeCloseTo(25_000 * (1 + 1.07 ** (1 / 25)), 6);
    expect(talentIndex(rules, 2014, 0)).toBeCloseTo(1.18 ** 2, 9);
    expect(talentIndex(rules, 2014, 0.5)).toBeCloseTo(1.18 ** 2 * 1.5, 9);
  });

  it('offers batches by era, refuses locked roles, missing cash and bad counts', () => {
    const g = lab({ unlock: ['talent'], cash: 30_000 });
    expect(g.dispatch('staff/hire', { role: 'research', count: 5 })).toEqual({ ok: false, reason: 'At most 1 at a time for now' });
    expect(g.dispatch('staff/hire', { role: 'infra', count: 1 }).ok).toBe(false);
    expect(g.dispatch('staff/hire', { role: 'wizard' as 'safety', count: 1 }).ok).toBe(false);
    expect(g.dispatch('staff/hire', { role: 'research', count: 0 }).ok).toBe(false);
    expect(g.dispatch('staff/hire', { role: 'research', count: 1 }).ok).toBe(true);
    // $7.5k left, no credit line yet: the next fee doesn't fit.
    expect(g.dispatch('staff/hire', { role: 'research', count: 1 }).ok).toBe(false);
    expect(g.dispatch('staff/layoff', { role: 'safety', count: 1 }).ok).toBe(false);
  });
});

describe('morale (§2.9)', () => {
  it('drifts toward its target with a 90-day half-life; events move the target', () => {
    expect(drift(70, 30, 90, 90)).toBeCloseTo(50, 9);
    expect(drift(drift(70, 30, 45, 90), 30, 45, 90)).toBeCloseTo(50, 9);
    const g = lab();
    expect(g.stat('staff.morale')).toBe(70);
    mod(g, 'staff.moraleTarget', -40);
    g.advance(secs(90));
    expect(g.state.staff.morale).toBeCloseTo(50, 3);
  });

  it('drift is dt-invariant (one advance vs many steps)', () => {
    const a = lab();
    const b = lab();
    for (const g of [a, b]) mod(g, 'staff.moraleTarget', -50);
    a.advance(secs(200));
    for (let t = 0; t < secs(200); t += 0.05) b.step(Math.min(0.05, secs(200) - t));
    expect(a.state.staff.morale).toBeCloseTo(b.state.staff.morale, 6);
    expect(a.state.staff.morale).toBeCloseTo(20 + 50 * 2 ** (-200 / 90), 3);
  }, 15_000);

  it('negative cash lowers the target; a down round sends a one-off delta', () => {
    const g = lab({ cash: -10 });
    g.step(0.05);
    g.step(0.05);
    expect(g.stat('staff.moraleTarget')).toBe(60);
    g.state.flags['req.staff.moraleDelta'] = -10;
    g.step(1e-6);
    expect(g.state.flags['req.staff.moraleDelta']).toBeUndefined();
    expect(g.state.staff.morale).toBeCloseTo(60, 2);
  });

  it('a layoff hits morale and the hit fades over 180 days', () => {
    expect(shockAt({ amount: -15, day: 10 }, 10, 180)).toBe(-15);
    expect(shockAt({ amount: -15, day: 10 }, 100, 180)).toBeCloseTo(-7.5, 9);
    expect(shockAt({ amount: -15, day: 10 }, 400, 180)).toBe(-0);
    const g = lab();
    g.state.staff.roster.research = 10;
    g.markDirty();
    expect(g.dispatch('staff/layoff', { role: 'research', count: 1 })).toEqual({ ok: true, count: 1 });
    expect(g.state.staff.roster.research).toBe(9);
    // 1 of 10 is half a 20 % step: −7.5. A second one adds its own share on top of what is left.
    expect(g.state.staff.layoffShock.amount).toBeCloseTo(-7.5, 9);
    expect(g.stat('staff.morale')).toBeCloseTo(62.5, 3); // at once, even while paused
    expect(g.dispatch('staff/layoff', { role: 'research', count: 1 }).ok).toBe(true);
    expect(g.state.staff.layoffShock.amount).toBeCloseTo(-7.5 - (15 * (1 / 9)) / 0.2, 2);
  });
});

describe('the crisis layoff request (D18)', () => {
  it('cuts the asked share across roles, at least one head, and hits morale by the share', () => {
    expect(layoffPlan({ research: 6, infra: 3, product: 1, safety: 0 }, 0.2)).toEqual({ research: 1, infra: 1, product: 0, safety: 0 });
    expect(layoffPlan({ research: 2, infra: 1, product: 0, safety: 0 }, 0.2)).toEqual({ research: 1, infra: 0, product: 0, safety: 0 });
    const g = lab();
    g.state.staff.roster.research = 10;
    g.state.staff.roster.infra = 5;
    g.markDirty();
    g.state.flags['req.staff.layoff'] = 0.4;
    g.step(1e-6);
    expect(g.state.flags['req.staff.layoff']).toBeUndefined();
    expect(g.state.staff.roster.research + g.state.staff.roster.infra).toBe(9);
    expect(g.state.staff.layoffShock.amount).toBeCloseTo(-30, 9);
  });
});

describe('attrition (§2.9)', () => {
  it('follows the hazard: low morale and poaching make people leave', () => {
    expect(hazardAt(rules, 70, 0)).toBeCloseTo(0.05, 9);
    expect(hazardAt(rules, 20, 0)).toBeCloseTo(0.05 * (1 + (3 * 30) / 50), 9);
    expect(hazardAt(rules, 70, 0.5)).toBeCloseTo(0.1, 9);
  });

  it('is dt-invariant and matches the expected survivors', () => {
    const make = (): Game => {
      const g = lab({ cash: 1e12 }); // payroll never takes cash below zero
      g.state.staff.roster.research = 200;
      g.state.staff.morale = 20;
      mod(g, 'staff.moraleTarget', -50); // target 20: the hazard holds at 0.14 a year
      return g;
    };
    const a = make();
    const b = make();
    a.advance(secs(365));
    for (let t = 0; t < secs(365); t += 0.5) b.step(Math.min(0.5, secs(365) - t));
    const expected = 200 * Math.exp(-hazardAt(rules, 20, 0));
    expect(Math.abs(a.state.staff.roster.research - expected)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.state.staff.roster.research - b.state.staff.roster.research)).toBeLessThanOrEqual(1);
  });
});

describe('demand and history', () => {
  it('publishes research and safety demand from c_need, and one sample per in-game month', () => {
    const g = lab({ year: 2020 });
    g.state.staff.roster.research = 3;
    g.state.staff.roster.safety = 2;
    g.markDirty();
    g.step(1e-6);
    g.step(1e-6);
    expect(g.stat('research.demand')).toBeCloseTo(3 * 1e14, -9);
    expect(g.stat('safety.demand')).toBeCloseTo(2 * 0.5 * 1e14, -9);
    const before = g.state.staff.history.length;
    g.advance(simSecForDays(95, g.state.time.era, cal));
    expect(g.state.staff.history.length - before).toBe(3);
    expect(g.state.staff.history.at(-1)).toEqual(expect.objectContaining({ research: 3, safety: 2 }));
  });
});

describe('saves', () => {
  it('papers, hires on the way, history and morale survive seal → load', () => {
    const g = lab({ cash: 1e6, unlock: ['talent', 'research_hub'] });
    g.state.resources['insight'] = 500;
    expect(g.dispatch('research/buy', { node: 'cuda_kernels' }).ok).toBe(true);
    expect(g.dispatch('research/buy', { node: 'multi_gpu' }).ok).toBe(true);
    g.state.staff.roster.research = 4;
    expect(g.dispatch('staff/layoff', { role: 'research', count: 1 })).toEqual({ ok: true, count: 1 });
    expect(g.dispatch('staff/hire', { role: 'research', count: 1 }).ok).toBe(true);
    g.advance(secs(20));
    const res = loadEnvelopeText(JSON.stringify(seal(g.root(), { build: 'test', nowMs: 1000 })), content);
    if (!res.ok) throw new Error(res.reason);
    expect(res.root).toEqual(g.root());
    expect(res.report.defaulted).toEqual([]);
    const h = new Game({ content, state: res.root.game, meta: res.root.meta });
    expect(Object.keys(h.state.research.done)).toEqual(['cuda_kernels', 'multi_gpu']);
    expect(h.stat('cluster.cap')).toBe(64);
    expect(h.state.staff.pending[0]?.readyDay).toBeCloseTo(g.state.staff.pending[0]!.readyDay, 9);
    expect(h.state.staff.history.length).toBeGreaterThan(0);
    expect(h.state.staff.layoffShock.amount).toBe(g.state.staff.layoffShock.amount);
  });
});
