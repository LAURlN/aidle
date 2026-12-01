import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { dateAt, simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';

describe('time controls', () => {
  it('sets speed, pause and auto-pause level, rejecting bad values', () => {
    const g = Game.newCareer(content, { seed: 1, nowMs: 0 });
    expect(g.state.clock).toEqual({ speed: 1, paused: false, pauseReason: null });
    expect(g.dispatch('clock/setSpeed', { speed: 3 }).ok).toBe(true);
    expect(g.dispatch('clock/setSpeed', { speed: 5 as 3 }).ok).toBe(false);
    expect(g.dispatch('clock/setPaused', { paused: true }).ok).toBe(true);
    expect(g.state.clock).toEqual({ speed: 3, paused: true, pauseReason: null });
    expect(g.dispatch('clock/setAutoPause', { level: 'never' }).ok).toBe(true);
    expect(g.meta.settings.autoPause).toBe('never');
    expect(g.dispatch('clock/setAutoPause', { level: 'sometimes' as 'never' }).ok).toBe(false);
  });
});

describe('calendar', () => {
  const cal = content.pacing.calendar;

  it('starts on the configured date and advances one year per realMinPerYear at 1×', () => {
    expect(dateAt(0, cal)).toEqual({ year: 2012, month: 1, day: 1, quarter: 1 });
    expect(dateAt(cal.realMinPerYear * 60, cal)).toMatchObject({ year: 2013, month: 1, day: 1 });
    expect(dateAt(simSecForDays(31 + 28 + 14, cal), cal)).toEqual({ year: 2012, month: 3, day: 15, quarter: 1 });
    expect(dateAt(simSecForDays(200, cal), cal).quarter).toBe(3);
  });

  it('honours a start month other than January', () => {
    expect(dateAt(simSecForDays(31, { ...cal, startMonth: 12 }), { ...cal, startMonth: 12 })).toMatchObject({ year: 2013, month: 1, day: 1 });
  });

  it('converts in-game durations to sim seconds', () => {
    // A three-month pre-training run is several real minutes at 1× (§2d).
    const sec = simSecForDays(90, cal);
    expect(sec / 60).toBeGreaterThan(5);
    expect(sec / 60).toBeLessThan(20);
  });
});

describe('dev and ui commands', () => {
  it('debug commands work and mark the career as touched', () => {
    const g = Game.newCareer(content, { seed: 1, nowMs: 0 });
    expect(g.dispatch('debug/grant', { res: 'cash', amount: -50 }).ok).toBe(true);
    expect(g.state.resources['cash']).toBe(-50);
    expect(g.state.info.debugTouched).toBe(true);
    expect(g.dispatch('debug/unlockAll', {})).toEqual({ ok: true, count: content.unlocks.length });
    expect(g.dispatch('events/fire', { id: 'demo_conference' }).ok).toBe(true);
    expect(g.state.events.tray).toHaveLength(1);
  });

  it('marks panels as seen', () => {
    const g = Game.newCareer(content, { seed: 1, nowMs: 0 });
    g.advance(5);
    expect(g.dispatch('seen/mark', { panel: 'lab_training' }).ok).toBe(true);
    expect(g.state.seen['lab_training']).toBe(5);
    expect(g.dispatch('seen/mark', { panel: 'nope' }).ok).toBe(false);
  });
});
