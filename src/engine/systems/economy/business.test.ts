/** Running costs, staff and the Split (direction.md §2b). */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { Game } from '#engine/game.ts';
import { utilization } from '../compute/index.ts';
import { netRate, runwayMonths } from './selectors.ts';

const newGame = (): Game => Game.create(content, { seed: 1, nowMs: 0, checks: true });
const stat = (g: Game) => (id: string): number => g.stat(id);

/** A lab burning cash: 10 GPU rigs (−$6,480/yr upkeep) against one grant writer (+$1,080/yr). Era 1: 1,080 s per year. */
function burningLab(cash: number): Game {
  const g = newGame();
  g.state.owned['gpu_rig'] = 10;
  g.state.owned['grant_writer'] = 1;
  g.state.resources['cash'] = cash;
  g.markDirty();
  return g;
}

describe('running costs', () => {
  it('pays upkeep every tick and lets cash go negative', () => {
    const g = burningLab(10);
    expect(netRate(content, 'cash', stat(g))).toBeCloseTo(-5 * 1080);
    g.advance(10);
    expect(g.state.resources['cash']).toBeCloseTo(-40);
    // Lifetime counts gross income only (the starting stake is not earned).
    expect(g.state.lifetime['cash']).toBeCloseTo(10);
  });

  it('reports runway', () => {
    expect(runwayMonths(100, -1200)).toBe(1);
    expect(runwayMonths(100, 5)).toBe(Infinity);
    expect(runwayMonths(-3, -5)).toBe(0);
  });

  it('explains upkeep by source', () => {
    const g = burningLab(0);
    expect(g.explain('cost.hardware').lines).toEqual([expect.objectContaining({ source: { kind: 'buyable', id: 'gpu_rig' }, level: 10 })]);
    expect(g.stat('cost.hardware')).toBeCloseTo(6 * 1080);
  });
});

describe('staff', () => {
  it('hires after a delay, pays salaries and publishes headcount', () => {
    const g = newGame();
    expect(g.dispatch('staff/hire', { role: 'research', count: 2 })).toEqual({ ok: true, count: 2 });
    expect(g.stat('staff.research')).toBe(0);
    g.advance(61);
    expect(g.stat('staff.research')).toBe(2);
    expect(g.stat('cost.payroll')).toBeCloseTo(1080);
    expect(g.dispatch('staff/layoff', { role: 'research', count: 5 })).toEqual({ ok: true, count: 2 });
    expect(g.stat('cost.payroll')).toBe(0);
  });

  it('rejects unknown roles and empty hires', () => {
    const g = newGame();
    expect(g.dispatch('staff/hire', { role: 'wizard' as 'safety', count: 1 }).ok).toBe(false);
    expect(g.dispatch('staff/hire', { role: 'safety', count: 0 }).ok).toBe(false);
    expect(g.dispatch('staff/layoff', { role: 'safety', count: 1 }).ok).toBe(false);
  });
});

describe('the Split', () => {
  it('only uses compute where there is work; idle capacity shows as low utilization', () => {
    const g = newGame();
    g.state.owned['gpu_rig'] = 4; // 4e12 FLOP/s
    g.state.staff.roster.research = 2; // 1e12 FLOP/s of research work
    g.markDirty();
    expect(g.dispatch('compute/setSplit', { shares: { research: 3, serve: 1 } }).ok).toBe(true);
    const use = Object.fromEntries(utilization(g.state.compute, content, stat(g)).map((u) => [u.slice, u]));
    expect(use['research']).toMatchObject({ allocated: 3e12, demand: 1e12, used: 1e12 });
    expect(use['research']?.utilization).toBeCloseTo(1 / 3);
    expect(use['serve']?.utilization).toBe(0);
    expect(use['train']?.allocated).toBe(0);
  });

  it('rejects empty or invalid splits', () => {
    const g = newGame();
    expect(g.dispatch('compute/setSplit', { shares: {} }).ok).toBe(false);
    expect(g.dispatch('compute/setSplit', { shares: { train: -1, serve: 2 } }).ok).toBe(false);
  });
});
