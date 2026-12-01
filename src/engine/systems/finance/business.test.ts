/** Running costs, staff, the Split and standing orders (direction.md §2b). */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { Game } from '#engine/game.ts';
import { utilization } from '../compute/index.ts';
import { netRate, runwaySec } from './index.ts';

const newGame = (): Game => Game.newRun(content, { seed: 1, nowMs: 0, checks: true });
const stat = (g: Game) => (id: string): number => g.stat(id);

/** A lab burning cash: 10 GPU rigs (−$6/s upkeep) against one grant writer (+$1/s). */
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
    expect(netRate(content, 'cash', stat(g))).toBeCloseTo(-5);
    g.advance(10);
    expect(g.state.resources['cash']).toBeCloseTo(-40);
    // Lifetime counts gross income only.
    expect(g.state.lifetime['cash']).toBeCloseTo(10);
  });

  it('reports runway', () => {
    expect(runwaySec(100, -5)).toBe(20);
    expect(runwaySec(100, 5)).toBe(Infinity);
    expect(runwaySec(-3, -5)).toBe(0);
  });

  it('explains upkeep by source', () => {
    const g = burningLab(0);
    expect(g.explain('compute.upkeep').lines).toEqual([expect.objectContaining({ source: { kind: 'buyable', id: 'gpu_rig' }, value: 6, level: 10 })]);
  });
});

describe('standing orders', () => {
  it('a long offline span with negative net income does not silently bankrupt the player', () => {
    const g = burningLab(2000);
    g.advance(8 * 3600, { offline: true });
    expect(g.state.resources['cash']).toBeGreaterThan(0);
    expect(g.state.log.map((l) => l.text)).toContain('Standing order: Power down idle rigs and pause hiring.');
    // Lifted on return, with a toast saying what happened.
    expect(g.state.finance.orders['conserve_cash']?.active).toBe(false);
    expect(g.outbox.drain().some((m) => m.type === 'toast' && m.text.startsWith('While you were away'))).toBe(true);
    expect(netRate(content, 'cash', stat(g))).toBeCloseTo(-5);
  });

  it('does nothing while the player is present, or when disabled', () => {
    const online = burningLab(100);
    online.advance(60);
    expect(online.state.finance.orders['conserve_cash']?.active).toBe(false);

    const off = burningLab(100);
    expect(off.dispatch('finance/setOrder', { id: 'conserve_cash', enabled: false }).ok).toBe(true);
    off.advance(3600, { offline: true });
    expect(off.state.resources['cash']).toBeLessThan(0);
  });
});

describe('staff', () => {
  it('hires after a delay, pays salaries and publishes headcount', () => {
    const g = newGame();
    expect(g.dispatch('staff/hire', { role: 'research', count: 2 })).toEqual({ ok: true, count: 2 });
    expect(g.stat('staff.research')).toBe(0);
    g.advance(61);
    expect(g.stat('staff.research')).toBe(2);
    expect(g.stat('payroll.total')).toBeCloseTo(1);
    expect(g.dispatch('staff/layoff', { role: 'research', count: 5 })).toEqual({ ok: true, count: 2 });
    expect(g.stat('payroll.total')).toBe(0);
  });

  it('holds pending hires while hiring is paused', () => {
    const g = newGame();
    g.dispatch('staff/hire', { role: 'safety', count: 1 });
    g.state.flags['hiring.paused'] = true;
    g.advance(200);
    expect(g.state.staff.roster.safety).toBe(0);
    delete g.state.flags['hiring.paused'];
    g.advance(1);
    expect(g.state.staff.roster.safety).toBe(1);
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
