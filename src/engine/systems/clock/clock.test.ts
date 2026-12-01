import { describe, expect, it } from 'vitest';
import { withGame as content } from '../../../../tests/fixtures/content/basic/with-game.ts';
import { dateAt, dayAtYear, simSecForDays, stepDays, yearAtDay, type CalendarDef } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';

describe('time controls', () => {
  it('sets speed, pause and auto-pause level, rejecting bad values', () => {
    const g = Game.create(content, { seed: 1, nowMs: 0 });
    expect(g.state.clock).toEqual({ speed: 1, paused: false, pauseReason: null });
    expect(g.dispatch('clock/setSpeed', { speed: 3 }).ok).toBe(true);
    expect(g.dispatch('clock/setSpeed', { speed: 5 }).ok).toBe(true);
    expect(g.dispatch('clock/setSpeed', { speed: 10 }).ok).toBe(true);
    expect(g.dispatch('clock/setSpeed', { speed: 4 as 3 }).ok).toBe(false);
    expect(g.dispatch('clock/setPaused', { paused: true }).ok).toBe(true);
    expect(g.state.clock).toEqual({ speed: 10, paused: true, pauseReason: null });
    expect(g.dispatch('clock/setAutoPause', { level: 'never' }).ok).toBe(true);
    expect(g.meta.settings.autoPause).toBe('never');
    expect(g.dispatch('clock/setAutoPause', { level: 'sometimes' as 'never' }).ok).toBe(false);
  });
});

describe('uneven calendar (GDD §1)', () => {
  const cal = content.pacing.calendar;
  /** Sim seconds to reach a calendar year from the start, at the calendar's default speeds. */
  const secTo = (year: number): number => {
    let sec = 0;
    for (let y = 2012; y < year; y++) sec += simSecForDays(365, y < 2017 ? 1 : y < 2021 ? 2 : 3, cal);
    return sec;
  };

  it('runs Eras 1–3 at 18 / 30 / 45 real minutes per year', () => {
    expect(stepDays(0, 18 * 60, 0, cal)).toBeCloseTo(365, 9);
    expect(stepDays(dayAtYear(2017, cal), 30 * 60, 0, cal)).toBeCloseTo(365, 9);
    expect(stepDays(dayAtYear(2021, cal), 45 * 60, 0, cal)).toBeCloseTo(365, 9);
    // Era 1–3 take 7 h 15 at 1× (GDD §1 table).
    expect(secTo(2026) / 3600).toBeCloseTo(7.25, 9);
  });

  it('dates are exact across an era edge: 31 Dec 2016 → 1 Jan 2017', () => {
    const edge = dayAtYear(2017, cal);
    expect(dateAt(edge - 1, cal)).toEqual({ year: 2016, month: 12, day: 31, quarter: 4 });
    expect(dateAt(edge, cal)).toEqual({ year: 2017, month: 1, day: 1, quarter: 1 });
    // One big step from mid-2016 equals the sum of many small ones across the edge.
    const start = dayAtYear(2016.5, cal);
    const big = stepDays(start, 1200, 0, cal);
    let small = 0;
    for (let i = 0; i < 1200 / 0.05; i++) small += stepDays(start + small, 0.05, 0, cal);
    expect(small).toBeCloseTo(big, 6);
    // 0.5 yr of Era 1 takes 540 s; the remaining 660 s at 30 min/yr add 660/1800 yr.
    expect(yearAtDay(start + big, cal)).toBeCloseTo(2017 + 660 / 1800, 9);
  });

  it('follows the field-state era when one is published (owner answer #1)', () => {
    // A field already in Era 3 in 2018 slows the calendar to 45 min per year.
    expect(stepDays(dayAtYear(2018, cal), 45 * 60, 3, cal)).toBeCloseTo(365, 9);
    expect(stepDays(dayAtYear(2018, cal), 45 * 60, 0, cal)).toBeCloseTo(365 * 1.5, 9);
  });

  it('honours a start month other than January', () => {
    const dec: CalendarDef = { ...cal, startMonth: 12 };
    expect(dateAt(31, dec)).toMatchObject({ year: 2013, month: 1, day: 1 });
    expect(dateAt(0, cal)).toEqual({ year: 2012, month: 1, day: 1, quarter: 1 });
    expect(dateAt(31 + 28 + 14, cal)).toEqual({ year: 2012, month: 3, day: 15, quarter: 1 });
  });

  it('the game advances the day, publishes time.year and announces a new era', () => {
    const g = Game.create(content, { seed: 1, nowMs: 0, checks: true });
    g.advance(18 * 60 * 2.5);
    expect(g.state.time.day).toBeCloseTo(365 * 2.5, 6);
    expect(g.stat('time.year')).toBeCloseTo(2014.5, 2);
    expect(g.state.time.era).toBe(1);
    g.advance(secTo(2017) - g.state.time.simSec + 60);
    expect(g.state.time.era).toBe(2);
    expect(g.stat('time.era')).toBe(2);
    expect(g.state.log.map((e) => e.text)).toContainEqual(expect.stringContaining('A new era'));
  });

  it('is dt-invariant: one big advance equals many small steps', () => {
    // Without the field-state era (no rivals tuning) the calendar year sets the speed, integrated exactly.
    const plain = { ...content, tuning: { ...content.tuning, rivals: undefined } };
    const a = Game.create(plain, { seed: 1, nowMs: 0 });
    const b = Game.create(plain, { seed: 1, nowMs: 0 });
    const target = secTo(2017) + 300;
    a.advance(target);
    for (let t = 0; t < target; t += 0.05) b.step(0.05);
    expect(a.state.time.day).toBeCloseTo(b.state.time.day, 3);
    // ~100k steps (~3 s alone); the full parallel suite can push it past the 5 s default.
  }, 20_000);

  it('with the field-state era, the era edge lags by at most a step or two (decisions D16)', () => {
    const a = Game.create(content, { seed: 1, nowMs: 0 });
    const b = Game.create(content, { seed: 1, nowMs: 0 });
    const target = secTo(2017) + 300;
    a.advance(target);
    // Quarter-second steps: still 10× finer than an advance chunk, and quick.
    for (let t = 0; t < target; t += 0.25) b.step(0.25);
    expect(b.stat('field.era')).toBe(2);
    // One advance chunk is target / 2000 s; the field era is read from the previous step's stats.
    const chunkDays = (target / 2000) * 365 * (1 / (18 * 60) - 1 / (30 * 60));
    expect(Math.abs(a.state.time.day - b.state.time.day)).toBeLessThan(2 * chunkDays + 1e-3);
  });
});

describe('dev and ui commands', () => {
  it('debug commands work and mark the game as touched', () => {
    const g = Game.create(content, { seed: 1, nowMs: 0 });
    expect(g.dispatch('debug/grant', { res: 'cash', amount: -40_050 }).ok).toBe(true);
    expect(g.state.resources['cash']).toBe(-50);
    expect(g.state.info.debugTouched).toBe(true);
    expect(g.dispatch('debug/unlockAll', {})).toEqual({ ok: true, count: content.unlocks.length });
    expect(g.dispatch('events/fire', { id: 'demo_conference' }).ok).toBe(true);
    expect(g.state.events.tray).toHaveLength(1);
  });

  it('marks panels as seen', () => {
    const g = Game.create(content, { seed: 1, nowMs: 0 });
    g.advance(5);
    expect(g.dispatch('seen/mark', { panel: 'lab_training' }).ok).toBe(true);
    expect(g.state.seen['lab_training']).toBe(5);
    expect(g.dispatch('seen/mark', { panel: 'nope' }).ok).toBe(false);
  });
});
