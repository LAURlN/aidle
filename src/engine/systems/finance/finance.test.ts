/** Finance (GDD §2.1–2.3, S1 acceptance in §7.3). Era 1: 1,080 sim seconds per in-game year. */
import { describe, expect, it } from 'vitest';
import { content as full } from '#content/index.ts';
import { simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';

/** The world system off: request flags sent to it stay in `flags`, where these tests read them (world.test.ts covers consuming them). */
const content = { ...full, tuning: { ...full.tuning, world: undefined } };

const cal = content.pacing.calendar;
const days = (d: number): number => simSecForDays(d, 1, cal);

/** A lab with no demo decisions interfering: auto-pause off unless a test turns it on. */
function lab(cash: number, opts: { funding?: boolean; hypeDebt?: boolean } = {}): Game {
  const g = Game.create(content, { seed: 1, nowMs: 0, checks: true });
  g.state.resources['cash'] = cash;
  // No starting card: its upkeep and resale would blur the hand-computed numbers.
  g.state.fleet.lots = [];
  if (opts.funding) g.state.unlocks['funding'] = 0;
  if (opts.hypeDebt) g.state.unlocks['hype_debt'] = 0;
  g.markDirty();
  return g;
}
const mod = (g: Game, stat: string, value: number): void => {
  g.state.mods.push({ stat, op: 'flat', value, source: { kind: 'debug', id: 'test' }, expiresAt: null });
  g.markDirty();
};
const flag = (g: Game, key: string): unknown => g.state.flags[key];
const crisisOpen = (g: Game): boolean => g.state.events.tray.some((c) => c.event === 'ev_cash_crisis');

describe('net and runway', () => {
  it('match a hand-computed fixture: net −$20k/mo, credit $60k, runway 5 months', () => {
    const g = lab(40_000, { funding: true });
    mod(g, 'income.licensing', 120_000);
    mod(g, 'cost.payroll', 360_000);
    g.step(1e-6);
    expect(g.stat('finance.creditLimit')).toBeCloseTo(60_000, 6);
    // (cash + credit) / (−net / 12) = (40k + 60k) / 20k.
    expect(g.stat('finance.runwayMo')).toBeCloseTo(5, 3);
  });

  it('counts the fleet in the credit limit, and shows no runway limit when not burning', () => {
    const g = lab(40_000, { funding: true });
    mod(g, 'fleet.resale', 200_000);
    g.step(1e-6);
    expect(g.stat('finance.creditLimit')).toBeCloseTo(100_000, 6);
    expect(g.stat('finance.runwayMo')).toBe(999);
  });

  it('charges interest on negative cash only once the credit line exists', () => {
    const g = lab(-1e6);
    g.advance(100);
    expect(g.stat('cost.interest')).toBe(0);
    expect(g.state.resources['cash']).toBe(-1e6);
    g.state.unlocks['funding'] = g.state.time.simSec;
    g.step(0.05);
    // 9 % a year until 2022.
    expect(g.stat('cost.interest')).toBeCloseTo(90_000, -2);
    expect(g.explain('cost.interest').lines[0]?.source.label).toBe('Interest at 9 %');
  });

  it('interest accrual is dt-invariant (one advance vs many steps, within the 0.5 % flow cache)', () => {
    const a = lab(-1e6, { funding: true });
    const b = lab(-1e6, { funding: true });
    a.advance(600);
    for (let t = 0; t < 600; t += 0.05) b.step(0.05);
    const debt = (g: Game): number => -(g.state.resources['cash'] ?? 0) - 1e6;
    expect(debt(a)).toBeGreaterThan(40_000);
    expect(Math.abs(debt(a) - debt(b)) / debt(b)).toBeLessThan(0.01);
  });
});

describe('the cash crisis', () => {
  it('fires only after funding plus the 90-day grace, as an urgent important card', () => {
    const g = lab(-1.5e6);
    g.advance(days(200));
    expect(crisisOpen(g)).toBe(false);
    g.state.unlocks['funding'] = g.state.time.simSec;
    g.advance(days(80));
    expect(crisisOpen(g)).toBe(false);
    g.advance(days(15));
    expect(crisisOpen(g)).toBe(true);
    expect(g.state.clock).toMatchObject({ paused: true, pauseReason: 'Cash crisis' });
  });

  it('a choice closes it and gives 30 days of grace (60 after layoffs)', () => {
    const g = lab(-1.5e6, { funding: true });
    g.advance(days(95));
    const card = g.state.events.tray.find((c) => c.event === 'ev_cash_crisis');
    expect(card).toBeDefined();
    expect(g.dispatch('events/choose', { cardId: card?.cardId ?? '', choiceId: 'fire_sale_25' }).ok).toBe(true);
    expect(flag(g, 'req.fleet.fireSale')).toBe(0.25);
    g.advance(days(20));
    expect(crisisOpen(g)).toBe(false);
    expect(g.stat('finance.crisis')).toBe(0);
    g.advance(days(15));
    expect(crisisOpen(g)).toBe(true);
  });

  it('accepting the acquisition ends the playthrough', () => {
    const g = lab(-1.5e6, { funding: true });
    g.advance(days(95));
    const card = g.state.events.tray.find((c) => c.event === 'ev_cash_crisis');
    expect(g.dispatch('events/choose', { cardId: card?.cardId ?? '', choiceId: 'sell_company' }).ok).toBe(true);
    expect(g.ending()).toBe('acquired');
    expect(g.meta.endings).toEqual({ acquired: 1 });
  });

  it('with nothing possible the lab goes bankrupt, and time stops for good', () => {
    // V_fair in 2012 is $2M (premium × 0.1): too little to raise against or sell a $3M debt.
    const g = lab(-3e6, { funding: true });
    g.advance(days(95));
    expect(g.ending()).toBe('bankrupt');
    expect(g.meta).toMatchObject({ playthroughs: 1, endings: { bankrupt: 1 } });
    expect(g.state.clock.paused).toBe(true);
    const at = g.state.time.simSec;
    g.advance(100);
    g.step(1);
    expect(g.state.time.simSec).toBe(at);
    expect(g.dispatch('clock/setPaused', { paused: false }).ok).toBe(false);
    expect(g.state.log.at(-1)?.text).toContain('Bankrupt');
  });

  it('the emergency raise closes a down round with a vulture lead', () => {
    const g = lab(-0.5e6, { funding: true });
    g.advance(days(95));
    const card = g.state.events.tray.find((c) => c.event === 'ev_cash_crisis');
    expect(g.stat('finance.canRaise')).toBe(1);
    const v = g.stat('finance.valuation');
    expect(g.dispatch('events/choose', { cardId: card?.cardId ?? '', choiceId: 'emergency_raise' }).ok).toBe(true);
    g.step(0.05);
    const r = g.state.finance.rounds[0];
    expect(r).toMatchObject({ kind: 'emergency', dilution: 0.3, lead: 'vulture' });
    expect(r?.post).toBeCloseTo(0.5 * v, -3);
    expect(g.state.finance.ownership).toBeCloseTo(0.7, 9);
    expect(flag(g, 'req.world.seat')).toBe('vulture');
  });

  it('auto-pauses at 60 and 30 days of runway', () => {
    const g = lab((75 / 365) * 1.2e6, { funding: true });
    mod(g, 'cost.payroll', 1.2e6);
    g.advance(days(20));
    expect(g.state.clock).toMatchObject({ paused: true, pauseReason: expect.stringContaining('Runway: 5') });
    g.dispatch('clock/setPaused', { paused: false });
    g.advance(days(30));
    expect(g.state.clock.pauseReason).toContain('Runway: 2');
    expect(g.state.log.filter((e) => e.text.startsWith('Runway')).length).toBe(2);
  });
});

describe('cash history', () => {
  it('samples cash once per in-game month and keeps the last 36', () => {
    const g = lab(1000);
    mod(g, 'income.licensing', 12_000);
    g.advance(days(365 / 12) * 2.5);
    expect(g.state.finance.history).toHaveLength(3);
    expect(g.state.finance.history[1]).toBeCloseTo(2000, -1);
    g.advance(days(365) * 4);
    expect(g.state.finance.history).toHaveLength(36);
  });
});

describe('funding rounds and Hype Debt', () => {
  it('the Era 2 offer: fixed terms at V_fair, 15 % dilution, one round per 270 days', () => {
    const g = lab(0);
    expect(g.dispatch('finance/acceptOffer', {}).ok).toBe(false);
    g.state.unlocks['funding'] = 0;
    g.step(0.05);
    const v = g.stat('finance.valuation');
    // 2012: $20M premium × 0.1 (no text model) × rank 1 × hype factor 1.0.
    expect(v).toBeCloseTo(2e6, -2);
    expect(g.dispatch('finance/acceptOffer', {})).toEqual({ ok: true });
    expect(g.state.resources['cash']).toBeCloseTo(0.15 * v, -1);
    expect(g.state.lifetime['cash']).toBe(0);
    expect(g.state.finance.ownership).toBeCloseTo(0.85, 9);
    g.step(0.05);
    expect(g.dispatch('finance/acceptOffer', {})).toEqual({ ok: false, reason: 'Too soon after the last round' });
    g.advance(days(271));
    expect(g.dispatch('finance/acceptOffer', {}).ok).toBe(true);
  });

  it('a stretch round sets a promise; keeping it raises board and hype', () => {
    const g = lab(0, { funding: true, hypeDebt: true });
    g.step(0.05);
    expect(g.dispatch('finance/acceptOffer', {}).ok).toBe(false);
    expect(g.dispatch('finance/raise', { k: 3, dilution: 0.2, lead: '' }).ok).toBe(false);
    expect(g.dispatch('finance/raise', { k: 2.5, dilution: 0.2, lead: '' })).toEqual({ ok: true });
    const r = g.state.finance.rounds[0];
    // Bar = W_text(t + 1 yr) + 0.3 × log₂ 2.5. In 2013 the text table holds its first anchor.
    const w = content.byId.worldStandard.get('text')!.points[0]![1];
    expect(r?.bar).toBeCloseTo(w + 0.3 * Math.log2(2.5), 9);
    expect(r?.status).toBe('open');
    g.step(0.05);
    expect(g.stat('finance.promiseDueDays')).toBeCloseTo(365, 0);
    mod(g, 'lab.bench.text', w + 0.5);
    g.step(0.05);
    expect(g.state.finance.rounds[0]?.status).toBe('kept');
    expect(flag(g, 'req.world.boardDelta')).toBe(10);
    expect(flag(g, 'req.world.hypeDelta')).toBe(10);
  });

  it('a missed promise costs board and hype and marks the next valuation down', () => {
    const g = lab(0, { funding: true, hypeDebt: true });
    g.step(0.05);
    g.dispatch('finance/raise', { k: 2.5, dilution: 0.1, lead: '' });
    g.advance(days(300));
    const before = g.stat('finance.valuation');
    g.advance(days(70));
    expect(g.state.finance.rounds[0]?.status).toBe('missed');
    expect(flag(g, 'req.world.boardDelta')).toBeCloseTo(-(15 * Math.log2(2.5) + 5), 9);
    expect(flag(g, 'req.world.hypeDelta')).toBe(-20);
    expect(g.stat('finance.valuation') / before).toBeCloseTo(0.7, 1);
  });

  it('the extension request pushes the promise back 90 days for board −5', () => {
    const g = lab(0, { funding: true, hypeDebt: true });
    g.step(0.05);
    g.dispatch('finance/raise', { k: 1.5, dilution: 0.1, lead: '' });
    const due = g.state.finance.rounds[0]?.dueDay ?? 0;
    g.state.flags['req.finance.extendPromise'] = true;
    g.step(0.05);
    expect(g.state.finance.rounds[0]?.dueDay).toBe(due + 90);
    expect(flag(g, 'req.world.boardDelta')).toBe(-5);
  });

  it('a round priced below the last post-money is a down round', () => {
    const g = lab(0, { funding: true, hypeDebt: true });
    g.step(0.05);
    g.dispatch('finance/raise', { k: 2.5, dilution: 0.1, lead: '' });
    g.advance(days(275));
    delete g.state.flags['req.world.boardDelta'];
    // From the second round on, a lead takes a board seat: pick one of the two offered.
    const lead = g.state.finance.offeredLeads[0] ?? '';
    expect(lead).not.toBe('');
    expect(g.dispatch('finance/raise', { k: 0.8, dilution: 0.1, lead }).ok).toBe(true);
    expect(flag(g, 'req.world.seat')).toBe(lead);
    expect(flag(g, 'req.staff.moraleDelta')).toBe(-10);
    expect(flag(g, 'req.world.boardDelta')).toBe(-10);
  });
});
