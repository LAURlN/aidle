/** Fleet (GDD §2.1, §2.4, §3.3; S2 acceptance in §7.3). Era 1: 1,080 sim seconds per in-game year. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { dayAtYear, secPerYear, simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { orderPrice } from './formula.ts';

const cal = content.pacing.calendar;
const fleetDef = content.tuning.fleet!;
const hw = (id: string) => content.byId.hardware.get(id)!;
const secs = (days: number, era = 1): number => simSecForDays(days, era, cal);

/** A fresh lab: one Gaming card I in the garage. Optionally moved to a later year with more cash. */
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

describe('compute from the fleet', () => {
  it('starts with one card: achieved = peak × MFU 0.25 × (1 − 6 % downtime), the S4 run anchor', () => {
    const g = lab();
    expect(g.stat('compute.accelerators')).toBe(1);
    expect(g.stat('compute.peak')).toBe(1.5e12);
    expect(g.stat('compute.mfu')).toBeCloseTo(0.25, 9);
    expect(g.stat('compute.downtime')).toBeCloseTo(0.06, 9);
    expect(g.stat('compute.flops')).toBeCloseTo(1.5e12 * 0.25 * 0.94, -3);
    const labels = g.explain('compute.flops').lines.map((l) => l.source.label);
    expect(labels).toEqual(['Gaming card I ×1', 'MFU 25 %', 'Downtime 6 %']);
  });

  it('infra coverage raises MFU and removes downtime (§2.4)', () => {
    const g = lab();
    // 2012: one engineer covers 50 cards; 1 card → c = 50, capped at 1.
    mod(g, 'staff.infra', 1);
    g.step(0.05);
    g.step(0.05);
    expect(g.stat('compute.mfu')).toBeCloseTo(0.4, 9);
    expect(g.stat('compute.downtime')).toBe(0);
    expect(g.stat('compute.flops')).toBeCloseTo(1.5e12 * 0.4, -3);
  });
});

describe('orders and deliveries', () => {
  it('a delivery arrives on its arriveDay whatever the step size', () => {
    for (const dt of [0.05, 0.7, 13, 60]) {
      const g = lab();
      expect(g.dispatch('fleet/buy', { gen: 'gpu_g1', n: 2 })).toEqual({ ok: true, count: 2 });
      const arrive = g.state.fleet.pending[0]!.arriveDay;
      expect(arrive).toBeCloseTo(3, 6);
      while (g.state.time.day + 1e-9 < arrive) {
        expect(g.stat('compute.accelerators'), `dt ${dt}: still on order before day ${arrive}`).toBe(1);
        g.step(Math.min(dt, Math.max(1e-3, secs(arrive - g.state.time.day))));
      }
      expect(g.state.time.day).toBeGreaterThanOrEqual(arrive - 1e-9);
      expect(g.stat('compute.accelerators'), `dt ${dt}`).toBe(3);
      expect(g.state.fleet.pending).toHaveLength(0);
    }
  });

  it('pays the price up front; cash may not go below minus the credit limit', () => {
    const g = lab({ cash: 1_200 });
    expect(g.dispatch('fleet/buy', { gen: 'gpu_g1', n: 2 }).ok).toBe(true);
    expect(g.state.resources['cash']).toBeCloseTo(200, 6);
    expect(g.dispatch('fleet/buy', { gen: 'gpu_g1', n: 1 })).toEqual({ ok: false, reason: 'Not enough cash ($500)' });
    expect(g.dispatch('fleet/buy', { gen: 'gpu_g2', n: 1 }).ok).toBe(false);
    // Lifetime counts earnings, not spending or the stake.
    expect(g.state.lifetime['cash']).toBe(0);
  });

  it('Max buys as many as fit in power and cash', () => {
    const g = lab({ cash: 2_600 });
    expect(g.dispatch('fleet/buy', { gen: 'gpu_g1', n: 'max' })).toEqual({ ok: true, count: 5 });
    const rich = lab({ cash: 1e6 });
    // The garage holds 3 kW = 10 cards at 0.3 kW; one is installed.
    expect(rich.dispatch('fleet/buy', { gen: 'gpu_g1', n: 'max' })).toEqual({ ok: true, count: 9 });
  });

  it('the allocation premium applies per full quota block while a generation is new (§3.3)', () => {
    const p = hw('gpu_p');
    const year = p.fromYear + 0.1;
    expect(orderPrice(p, fleetDef, year, 0, 256)).toBe(256 * 6_000);
    expect(orderPrice(p, fleetDef, year, 0, 257)).toBeCloseTo(256 * 6_000 + 6_000 * 1.15, 6);
    expect(orderPrice(p, fleetDef, year, 256, 256)).toBeCloseTo(256 * 6_000 * 1.15, 6);
    expect(orderPrice(p, fleetDef, year, 500, 100)).toBeCloseTo(12 * 6_900 + 88 * 6_000 * 1.15 ** 2, 6);
    // After 12 months, no premium.
    expect(orderPrice(p, fleetDef, p.fromYear + 1.01, 5_000, 10)).toBe(60_000);
    // Gaming cards have no quota.
    expect(orderPrice(hw('gpu_g1'), fleetDef, 2012, 1_000, 10)).toBe(5_000);
  });

  it('counts the quota per calendar quarter', () => {
    const g = lab({ year: 2016.45, cash: 1e8, unlock: ['facilities'] });
    g.state.fleet.facilities.push({ tier: 'colo_cage', readyDay: 0, ready: true });
    g.markDirty();
    expect(g.dispatch('fleet/buy', { gen: 'gpu_p', n: 256 }).ok).toBe(true);
    const before = g.state.resources['cash']!;
    expect(g.dispatch('fleet/buy', { gen: 'gpu_p', n: 1 }).ok).toBe(true);
    expect(before - g.state.resources['cash']!).toBeCloseTo(6_900, 6);
    // Next quarter (2016.5 → Q3) the counter resets.
    g.state.time.day = dayAtYear(2016.52, cal);
    const b2 = g.state.resources['cash']!;
    expect(g.dispatch('fleet/buy', { gen: 'gpu_p', n: 1 }).ok).toBe(true);
    expect(b2 - g.state.resources['cash']!).toBeCloseTo(6_000, 6);
  });

  it('installs are blocked over kW: orders need power, and arrivals wait for free power', () => {
    const g = lab({ cash: 1e6 });
    expect(g.dispatch('fleet/buy', { gen: 'gpu_g1', n: 10 })).toEqual({ ok: false, reason: 'Power for 9 more only' });
    expect(g.dispatch('fleet/buy', { gen: 'gpu_g1', n: 9 }).ok).toBe(true);
    expect(g.dispatch('fleet/buy', { gen: 'gpu_g1', n: 1 })).toEqual({ ok: false, reason: 'No free power: lease more space' });
    g.advance(secs(5));
    expect(g.stat('compute.accelerators')).toBe(10);
    expect(g.stat('fleet.kwShare')).toBeCloseTo(1, 9);
    // An office being built counts for orders, but its cards wait until it is ready.
    g.state.unlocks['facilities'] = 0;
    g.state.time.day = dayAtYear(2013.1, cal);
    expect(g.dispatch('fleet/lease', { tier: 'office' }).ok).toBe(true);
    expect(g.dispatch('fleet/buy', { gen: 'gpu_g1', n: 20 }).ok).toBe(true);
    g.advance(secs(10));
    expect(g.stat('compute.accelerators')).toBe(10);
    expect(g.state.fleet.pending[0]?.waiting).toBe(true);
    g.advance(secs(25));
    expect(g.stat('compute.accelerators')).toBe(30);
    expect(g.stat('facility.kwCap')).toBe(43);
  });

  it('refuses cards not yet on sale and unknown ids', () => {
    const g = lab();
    expect(g.dispatch('fleet/buy', { gen: 'gpu_b', n: 1 }).ok).toBe(false);
    expect(g.dispatch('fleet/buy', { gen: 'nope', n: 1 }).ok).toBe(false);
    expect(g.dispatch('fleet/buy', { gen: 'gpu_g1', n: 0 }).ok).toBe(false);
  });
});

describe('upkeep, resale and depreciation', () => {
  it('hardware cost = kW × 8,760 × elec × PUE + 4 % of the list price, paid idle or busy', () => {
    const g = lab();
    g.step(0.05);
    expect(g.stat('cost.hardware')).toBeCloseTo(0.3 * 8760 * 0.12 * 1.0 + 0.04 * 500, 6);
    expect(g.explain('cost.hardware').lines.map((l) => l.source.label)).toEqual(['Power: Garage', 'Maintenance 4 % of list price']);
  });

  it('resale = price × 0.7^age × 0.6 once a newer generation is on sale; depreciation is its yearly drop', () => {
    const g = lab();
    g.state.time.day = 365;
    g.step(0.05);
    // Jan 2013: one year old, Gaming card II not out yet (2013.4).
    expect(g.stat('fleet.resale')).toBeCloseTo(500 * 0.7, 6);
    expect(g.stat('fleet.depreciation')).toBeCloseTo(500 * 0.7 * Math.log(1 / 0.7), 6);
    g.state.time.day = dayAtYear(2013.5, cal);
    // Flows are computed at the start of the step (one step behind, decisions D17).
    const age = g.state.time.day / 365;
    g.step(0.05);
    expect(g.stat('fleet.resale')).toBeCloseTo(500 * 0.7 ** age * 0.6, 6);
  });

  it('selling returns resale and lowers upkeep', () => {
    const g = lab({ cash: 0 });
    expect(g.dispatch('fleet/sell', { gen: 'gpu_g1', n: 1 })).toEqual({ ok: true, count: 1 });
    expect(g.state.resources['cash']).toBeCloseTo(500, 6);
    g.step(0.05);
    expect(g.stat('cost.hardware')).toBe(0);
    expect(g.stat('compute.flops')).toBe(0);
    expect(g.dispatch('fleet/sell', { gen: 'gpu_g1', n: 1 }).ok).toBe(false);
  });

  it('upkeep accrual is dt-invariant (one advance vs many steps)', () => {
    const a = lab({ cash: 10_000 });
    const b = lab({ cash: 10_000 });
    a.advance(secs(200));
    for (let t = 0; t < secs(200); t += 0.05) b.step(Math.min(0.05, secs(200) - t));
    expect(a.state.resources['cash']).toBeCloseTo(b.state.resources['cash']!, 0);
    expect(a.state.resources['cash']).toBeCloseTo(10_000 - (200 / 365) * (0.3 * 8760 * 0.12 + 20), -1);
  }, 15_000);
});

describe('facilities', () => {
  it('leases cost setup now, rent once ready, and each extra lease of a tier ×1.15', () => {
    const g = lab({ year: 2013.1, cash: 1e6, unlock: ['facilities'] });
    expect(g.dispatch('fleet/lease', { tier: 'office' }).ok).toBe(true);
    expect(g.dispatch('fleet/lease', { tier: 'office' }).ok).toBe(true);
    expect(1e6 - g.state.resources['cash']!).toBeCloseTo(20_000 + 23_000, 6);
    expect(g.stat('cost.facilities')).toBe(0);
    g.advance(secs(31));
    expect(g.stat('cost.facilities')).toBeCloseTo(60_000 + 69_000, 6);
    expect(g.stat('facility.kwCap')).toBe(83);
    expect(g.dispatch('fleet/release', { tier: 'office' }).ok).toBe(true);
    g.step(0.05);
    expect(g.stat('cost.facilities')).toBeCloseTo(60_000, 6);
    expect(g.dispatch('fleet/release', { tier: 'garage' }).ok).toBe(false);
  });

  it('needs the unlock, allows leasing in any year once unlocked, and never strands installed cards', () => {
    expect(lab({ year: 2013.1, cash: 1e6 }).dispatch('fleet/lease', { tier: 'office' })).toEqual({ ok: false, reason: 'Not unlocked yet' });
    expect(lab({ cash: 1e6, unlock: ['facilities'] }).dispatch('fleet/lease', { tier: 'office' }).ok).toBe(true);
    const g = lab({ year: 2013.1, cash: 1e6, unlock: ['facilities'] });
    g.state.fleet.facilities.push({ tier: 'office', readyDay: 0, ready: true });
    g.state.fleet.lots[0]!.count = 20;
    g.markDirty();
    expect(g.dispatch('fleet/release', { tier: 'office' }).ok).toBe(false);
  });
});

describe('rent-out and the fire sale', () => {
  it('rental income = idle FLOP/s ÷ 1e15 × 8,760 × spot × 0.5 (§2.4)', () => {
    const g = lab({ year: 2025.2, unlock: ['exchange'] });
    expect(g.dispatch('fleet/setRentOut', { on: true }).ok).toBe(true);
    g.step(0.05);
    g.step(0.05);
    // Pre-Split rule: no job → all compute runs research, with no research work it all sits idle.
    const idle = g.stat('split.idle');
    expect(idle).toBeCloseTo(1.5e12 * 0.25 * 0.94, -3);
    expect(g.stat('fleet.spot')).toBeCloseTo(6, 9);
    expect(g.stat('income.rental')).toBeCloseTo((idle / 1e15) * 8760 * 6 * 0.5, 6);
    expect(lab().dispatch('fleet/setRentOut', { on: true }).ok).toBe(false);
  });

  it('consumes req.fleet.fireSale: sells that share of the fleet at 60 % of resale', () => {
    const g = lab({ cash: 0 });
    g.state.fleet.lots[0]!.count = 8;
    g.state.flags['req.fleet.fireSale'] = 0.25;
    g.markDirty();
    g.step(0.05);
    expect(g.state.flags['req.fleet.fireSale']).toBeUndefined();
    expect(g.stat('compute.accelerators')).toBe(6);
    expect(g.state.resources['cash']).toBeCloseTo(2 * 500 * 0.6, 0);
  });
});

describe('autopilot', () => {
  it('buys the newest generation monthly while busy, and never retires old cards until newer cards are installed', () => {
    const g = lab({ year: 2020.6, cash: 1e9, unlock: ['fleet_autopilot', 'facilities'] });
    g.state.fleet.facilities.push({ tier: 'colo_suite', readyDay: 0, ready: true });
    g.markDirty();
    expect(g.dispatch('fleet/setAutopilot', { on: true, targetUtil: 0, budgetPerMo: 160_000, retireAfterGens: 3 }).ok).toBe(true);
    g.step(0.05);
    // Gaming card I is old, but NO newer cards are installed yet: autopilot MUST keep it instead of stripping the fleet!
    expect(g.state.fleet.lots).toEqual([expect.objectContaining({ gen: 'gpu_g1', count: 1 })]);
    expect(g.state.fleet.pending).toEqual([expect.objectContaining({ gen: 'gpu_a', count: 10 })]);
    g.advance(secs(10, 2));
    expect(g.state.fleet.pending).toHaveLength(1);
    // Once the 10 Datacenter A cards arrive and install, the next monthly pass retires the obsolete Gaming card I safely.
    g.advance(secs(85, 2));
    expect(g.state.fleet.lots.some((l) => l.gen === 'gpu_a')).toBe(true);
    expect(g.state.fleet.lots.some((l) => l.gen === 'gpu_g1')).toBe(false);
    expect(lab().dispatch('fleet/setAutopilot', { on: true }).ok).toBe(false);
  });

  it('never sells unreplaced old cards when cash or budget is too low to buy newer ones', () => {
    const g = lab({ year: 2020.6, cash: 1_000, unlock: ['fleet_autopilot'] });
    g.state.fleet.lots[0]!.count = 4;
    g.markDirty();
    expect(g.dispatch('fleet/setAutopilot', { on: true, targetUtil: 0, budgetPerMo: 0, retireAfterGens: 2 }).ok).toBe(true);
    g.step(0.05);
    expect(g.state.fleet.lots).toEqual([expect.objectContaining({ gen: 'gpu_g1', count: 4 })]);
  });

  it('retires just enough old cards to free power for newer cards that arrived and are waiting', () => {
    const g = lab({ year: 2020.6, cash: 1e6, unlock: ['fleet_autopilot'] });
    // Garage has 3 kW: 10 × G1 = 3.0 kW (full). 1 × Datacenter A (0.9 kW) has arrived and is waiting for power.
    g.state.fleet.lots[0]!.count = 10;
    g.state.fleet.pending.push({ gen: 'gpu_a', count: 1, boughtDay: 0, arriveDay: 0, waiting: true });
    g.markDirty();
    expect(g.dispatch('fleet/setAutopilot', { on: true, targetUtil: 1, budgetPerMo: 0, retireAfterGens: 2 }).ok).toBe(true);
    g.step(0.05);
    // Retires exactly 3 × G1 (0.9 kW) so the waiting A installs on the next tick, keeping 7 × G1 + 1 × A.
    expect(g.state.fleet.lots.find((l) => l.gen === 'gpu_g1')?.count).toBe(7);
    g.step(0.05);
    expect(g.state.fleet.lots.some((l) => l.gen === 'gpu_a' && l.count === 1)).toBe(true);
  });
});

it('Era 1 speed check for the helpers', () => {
  expect(secPerYear(1, cal)).toBe(1080);
});

it('pulls newer GPU generations onto the market early when Lab C reaches unlockC', () => {
  const g = lab({ year: 2012.1, cash: 5e6 });
  expect(g.dispatch('fleet/buy', { gen: 'gpu_g2', n: 1 }).ok).toBe(false);
  g.dispatch('debug/mod', { stat: 'lab.c', value: 18.0 });
  expect(g.dispatch('fleet/buy', { gen: 'gpu_g2', n: 1 }).ok).toBe(true);
});
