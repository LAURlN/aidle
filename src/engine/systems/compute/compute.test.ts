/** The Split (GDD §2.4, §3.4). Capacity comes from the fleet: one Gaming card I at start. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { utilization } from './index.ts';

const cal = content.pacing.calendar;
const secs = (days: number): number => simSecForDays(days, 1, cal);
const ONE_CARD = 1.5e12 * 0.25 * 0.94;

function lab(unlocks: string[] = []): Game {
  const g = Game.create(content, { seed: 1, nowMs: 0, checks: true });
  for (const id of unlocks) g.state.unlocks[id] = 0;
  g.markDirty();
  g.step(1e-6);
  return g;
}
const mod = (g: Game, stat: string, value: number): void => {
  g.state.mods.push({ stat, op: 'flat', value, source: { kind: 'debug', id: 'test' }, expiresAt: null });
  g.markDirty();
};
const settle = (g: Game): void => {
  g.step(0.05);
  g.step(0.05);
};
const alloc = (g: Game, s: string): number => g.stat(`split.alloc.${s}`);

describe('before the Split (Era 1)', () => {
  it('a running job takes all compute; otherwise it all runs experiments', () => {
    const g = lab();
    settle(g);
    expect(alloc(g, 'research')).toBeCloseTo(ONE_CARD, -3);
    expect(alloc(g, 'train')).toBe(0);
    mod(g, 'train.demand', 1e11);
    settle(g);
    expect(alloc(g, 'train')).toBeCloseTo(ONE_CARD, -3);
    expect(alloc(g, 'research')).toBe(0);
    // The job can use only 1e11 (cluster cap): the rest of its allocation sits idle.
    expect(g.stat('split.used.train')).toBeCloseTo(1e11, -3);
    expect(g.stat('split.idle')).toBeCloseTo(ONE_CARD - 1e11, -3);
    expect(g.stat('split.idleShare')).toBeCloseTo(1 - 1e11 / ONE_CARD, 3);
  });

  it('refuses shares for slices that are not open yet', () => {
    expect(lab().dispatch('compute/setSplit', { shares: { train: 1 } }).ok).toBe(false);
  });
});

describe('the Split', () => {
  it('starts Balanced and renormalises over the open slices (train and research first)', () => {
    const g = lab(['split']);
    settle(g);
    // Balanced 40/30/25/5 over train + research only: 40/65 and 25/65.
    expect(alloc(g, 'train')).toBeCloseTo((ONE_CARD * 40) / 65, -3);
    expect(alloc(g, 'research')).toBeCloseTo((ONE_CARD * 25) / 65, -3);
    expect(alloc(g, 'serve')).toBe(0);
    g.state.unlocks['launch_table'] = 0;
    settle(g);
    expect(alloc(g, 'serve')).toBeCloseTo((ONE_CARD * 30) / 95, -3);
  });

  it('only uses compute where there is work; idle capacity shows as low utilization', () => {
    const g = lab(['split']);
    mod(g, 'research.demand', ONE_CARD / 4);
    expect(g.dispatch('compute/setSplit', { shares: { research: 3, train: 1 } }).ok).toBe(true);
    expect(g.state.compute.preset).toBe('');
    settle(g);
    const use = Object.fromEntries(utilization(g.state.compute, content, (id) => g.stat(id)).map((u) => [u.slice, u]));
    expect(use['research']?.allocated).toBeCloseTo(0.75 * ONE_CARD, -3);
    expect(use['research']?.used).toBeCloseTo(0.25 * ONE_CARD, -3);
    expect(use['research']?.utilization).toBeCloseTo(1 / 3, 3);
    expect(use['train']?.utilization).toBe(0);
    expect(g.stat('split.idle')).toBeCloseTo(0.75 * ONE_CARD, -3);
  });

  it('applies presets and rejects bad splits', () => {
    const g = lab(['split', 'launch_table', 'safety']);
    expect(g.dispatch('compute/setPreset', { id: 'cash' }).ok).toBe(true);
    settle(g);
    expect(alloc(g, 'serve')).toBeCloseTo(0.7 * ONE_CARD, -3);
    expect(g.state.compute.preset).toBe('cash');
    expect(g.dispatch('compute/setPreset', { id: 'nope' }).ok).toBe(false);
    expect(g.dispatch('compute/setSplit', { shares: {} }).ok).toBe(false);
    expect(g.dispatch('compute/setSplit', { shares: { train: -1, serve: 2 } }).ok).toBe(false);
  });
});

describe('the idle streak', () => {
  it('counts in-game days with ≥ 20 % idle, resets when busy, and is dt-invariant', () => {
    const a = lab();
    const b = lab();
    a.advance(secs(30));
    for (let t = 0; t < secs(30); t += 0.05) b.step(Math.min(0.05, secs(30) - t));
    expect(a.state.compute.idleDays).toBeCloseTo(30, 0);
    expect(a.state.compute.idleDays).toBeCloseTo(b.state.compute.idleDays, 1);
    expect(a.stat('split.idleDays')).toBe(Math.floor(a.state.compute.idleDays));
    mod(a, 'research.demand', 1e15);
    settle(a);
    expect(a.state.compute.idleDays).toBe(0);
  });
});
