import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { ENDED_FLAG } from '#engine/core/ending.ts';
import { Game } from '#engine/game.ts';
import { boardTarget, canOust, runwayTerm, seatTerm, severityWeights, yearGrowth } from './formula.ts';

const w = content.tuning.world!;
const newGame = (seed = 1): Game => Game.create(content, { seed, nowMs: 0, checks: true });
const heat = (g: Game): number => g.state.resources['heat'] ?? 0;
const hype = (g: Game): number => g.state.resources['hype'] ?? 0;
const reqFlags = (g: Game): string[] => Object.keys(g.state.flags).filter((k) => k.startsWith('req.'));

describe('world gauges', () => {
  it('request flags move the gauges, book a source, and are consumed', () => {
    const g = newGame();
    g.state.flags['req.world.heatDelta'] = 20;
    g.state.flags['req.world.hype.launch'] = 10;
    g.step(0.05);
    expect(heat(g)).toBeCloseTo(20, 1);
    expect(hype(g)).toBeCloseTo(40, 1);
    expect(g.state.world.heatSrc['other']).toBeCloseTo(20, 1);
    expect(g.state.world.hypeSrc['launch']).toBeCloseTo(10, 1);
    expect(reqFlags(g)).toEqual([]);
  });

  it('launch buzz from the market goes through hype.launchMult (Hype Merchant ×1.25)', () => {
    const g = newGame();
    g.state.flags['req.world.seat'] = 'hype_merchant';
    g.step(0.05);
    const before = hype(g);
    g.state.flags['req.world.launchHype'] = 8;
    g.step(0.05);
    expect(hype(g) - before).toBeCloseTo(10, 1);
    expect(g.state.world.hypeSrc['launch']).toBeCloseTo(10, 1);
  });

  it('clamps to 0–100 and books only what moved', () => {
    const g = newGame();
    g.state.flags['req.world.heatDelta'] = 250;
    g.step(0.05);
    expect(heat(g)).toBeLessThanOrEqual(100);
    expect(g.state.world.heatSrc['other']).toBeCloseTo(heat(g), 6);
  });

  it('Heat halves in its half-life and sources fade with it', () => {
    const g = newGame();
    g.state.flags['req.world.heatDelta'] = 40;
    g.step(0.05);
    const start = heat(g);
    const day0 = g.state.time.day;
    while (g.state.time.day - day0 < w.gauges.heatHalfLifeDays) g.step(1);
    const days = g.state.time.day - day0;
    expect(heat(g)).toBeCloseTo(start * 2 ** (-days / w.gauges.heatHalfLifeDays), 1);
    expect(g.state.world.heatSrc['other']).toBeCloseTo(heat(g), 1);
  });

  it('is dt-invariant: one big step equals many small ones', () => {
    const a = newGame();
    const b = newGame();
    for (const g of [a, b]) {
      g.state.flags['req.world.heatDelta'] = 60;
      g.state.flags['req.world.hypeDelta'] = 30;
      g.step(0.05);
    }
    a.advance(120);
    for (let i = 0; i < 2400; i++) b.step(0.05);
    expect(heat(a)).toBeCloseTo(heat(b), 4);
    expect(hype(a)).toBeCloseTo(hype(b), 4);
  });
});

describe('world outcomes', () => {
  it('an outcome request applies once and is consumed (D18 round-trip)', () => {
    const g = newGame();
    g.state.flags['req.world.outcome.senate_ignore'] = true;
    g.step(0.05);
    expect(heat(g)).toBeCloseTo(5, 1);
    expect(g.state.world.heatSrc['senate_ignore']).toBeCloseTo(5, 1);
    expect(reqFlags(g)).toEqual([]);
  });

  it('a delayed outcome waits for its day', () => {
    const g = newGame();
    const def = w.outcomes.find((o) => o.id === 'breach_quiet')!;
    g.state.flags['req.world.outcome.breach_quiet'] = true;
    g.step(0.05);
    expect(g.state.world.pending).toHaveLength(1);
    const due = g.state.world.pending[0]!.day;
    expect(due - g.state.time.day).toBeCloseTo(def.delayDays!, 0);
    while (g.state.time.day < due + 1) g.step(1);
    expect(g.state.world.pending).toHaveLength(0);
  });

  it('timed modifiers expire on their day', () => {
    const g = newGame();
    g.state.flags['req.world.outcome.gpu_wait'] = true;
    g.step(0.05);
    expect(g.stat('fleet.priceMult')).toBeCloseTo(1.5);
    const until = g.state.world.timed[0]!.untilDay;
    while (g.state.time.day <= until) g.step(1);
    // Dropped on the first tick that starts past its day.
    g.step(0.05);
    expect(g.stat('fleet.priceMult')).toBeCloseTo(1);
  });

  it('outcomes send other systems their request flags, which they consume', () => {
    const g = newGame();
    g.state.flags['req.world.outcome.angel_accept'] = true;
    const cash = g.state.resources['cash'] ?? 0;
    g.step(0.05);
    g.step(0.05);
    expect(g.state.resources['cash']).toBeGreaterThan(cash + 900_000);
    expect(g.stat('finance.ownership')).toBeCloseTo(0.9, 3);
    expect(reqFlags(g)).toEqual([]);
  });

  it('every event resolves its default choice, and every request it sends is consumed', () => {
    for (const def of content.events) {
      const g = newGame();
      g.state.events.tray.push({ cardId: `${def.id}#t`, event: def.id, openedAt: 0, pinned: false });
      const r = g.dispatch('events/choose', { cardId: `${def.id}#t`, choiceId: def.defaultChoice });
      expect(r.ok ? def.id : `${def.id}: ${r.reason}`).toBe(def.id);
      for (let i = 0; i < 4; i++) g.step(0.05);
      expect([def.id, ...reqFlags(g)]).toEqual([def.id]);
      for (const [id, v] of Object.entries(g.state.resources)) expect(Number.isFinite(v) ? '' : `${def.id}: ${id}`).toBe('');
    }
  });
});

describe('incidents', () => {
  it('a scandal raises Heat, the board hit, its card, the seen flag, and asks the market for the product hit', () => {
    const g = newGame();
    expect(g.dispatch('world/incident', { severity: 'scandal' }).ok).toBe(true);
    g.step(0.05);
    expect(heat(g)).toBeCloseTo(12, 0);
    expect(g.state.flags['world.card.scandal']).toBe(true);
    expect(g.state.flags['world.seen.scandal']).toBe(true);
    // The market applies the product hit (S6); with no products the request is just dropped.
    expect(g.state.flags['req.models.scandal']).toBeUndefined();
    expect(g.state.world.incidents).toHaveLength(1);
  });

  it('scandals get likelier with capability', () => {
    const low = severityWeights(w, 20);
    const high = severityWeights(w, 28);
    const share = (ws: number[]): number => ws[1]! / ws.reduce((a, b) => a + b, 0);
    expect(share(high)).toBeGreaterThan(share(low));
    expect(low).toEqual([70, 25, 5]);
  });

  it('with no exposure there are no incidents', () => {
    const g = newGame();
    g.advance(600);
    expect(g.state.world.incidents).toHaveLength(0);
  });
});

describe('board', () => {
  it('seat terms follow the GDD table', () => {
    const x = { heat: 50, hype: 70, net: -1, margin: 0.6, growth: 0.6, moonshots: 2 };
    expect(seatTerm({ kind: 'growth', growth: 0.5, good: 5, bad: -5 }, x)).toBe(5);
    expect(seatTerm({ kind: 'growth', growth: 0.5, good: 5, bad: -5 }, { ...x, growth: null })).toBe(-5);
    expect(seatTerm({ kind: 'heat', over: 30, slope: 0.2 }, x)).toBeCloseTo(-4);
    expect(seatTerm({ kind: 'moonshot', value: -8 }, x)).toBe(-16);
    expect(seatTerm({ kind: 'margin', min: 0.5, value: 5 }, x)).toBe(5);
    expect(seatTerm({ kind: 'hype', min: 60, value: 5 }, x)).toBe(5);
    expect(seatTerm({ kind: 'burn', value: -10 }, x)).toBe(-10);
  });

  it('runwayTerm and yearly growth', () => {
    expect(runwayTerm(-1, 30)).toBe(-2);
    expect(runwayTerm(10, 20)).toBe(1);
    expect(runwayTerm(10, 10)).toBe(0);
    expect(runwayTerm(10, 3)).toBe(-1);
    expect(yearGrowth([1, 1, 1], 2)).toBeNull();
    expect(yearGrowth(Array.from({ length: 13 }, () => 100), 150)).toBeCloseTo(0.5);
  });

  it('a lead investor takes a seat; its upside and term apply', () => {
    const g = newGame();
    g.state.flags['req.world.seat'] = 'safety_hawk';
    g.step(0.05);
    expect(g.state.world.seats).toEqual(['safety_hawk', '', '']);
    expect(g.stat('board.seats')).toBe(1);
    expect(g.stat('incident.mult')).toBeCloseTo(0.8);
  });

  it('confidence drifts toward B* once the board exists', () => {
    const g = newGame();
    g.state.unlocks['board'] = 0;
    g.dispatch('world/setConfidence', { value: 100 });
    g.advance(60);
    const target = boardTarget(w, g.state.world.flows);
    expect(g.state.world.confidence).toBeLessThan(100);
    expect(g.state.world.confidence).toBeGreaterThan(Math.min(100, target) - 1);
  });

  it('ousting is impossible while the founder owns half the company', () => {
    const g = newGame();
    g.state.unlocks['board'] = 0;
    g.state.flags['req.world.seat'] = 'growth_hawk';
    g.step(0.05);
    g.state.flags['req.world.seat'] = 'academic';
    g.step(0.05);
    g.dispatch('world/setConfidence', { value: 0 });
    g.state.flags['req.finance.dilute'] = 0.5;
    g.step(0.05);
    g.step(0.05);
    expect(g.stat('finance.ownership')).toBeCloseTo(0.5, 6);
    expect(canOust(g.state, w, g.state.world, (id) => g.stat(id))).toBe(false);
    expect(g.stat('board.ouster')).toBe(0);
    // Even a direct request can't oust a founder in control.
    g.state.flags['req.world.outcome.ousted'] = true;
    g.step(0.05);
    expect(g.state.flags[ENDED_FLAG]).toBeUndefined();
  });

  it('under half, with two seats and no confidence, the ouster ends the game', () => {
    const g = newGame();
    g.state.unlocks['board'] = 0;
    for (const seat of ['growth_hawk', 'academic']) {
      g.state.flags['req.world.seat'] = seat;
      g.step(0.05);
    }
    g.state.flags['req.finance.dilute'] = 0.6;
    g.step(0.05);
    g.dispatch('world/setConfidence', { value: 0 });
    g.step(0.05);
    expect(g.stat('board.ouster')).toBe(1);
    g.state.flags['req.world.outcome.ousted'] = true;
    g.step(0.05);
    g.step(0.05);
    expect(g.state.flags[ENDED_FLAG]).toBe('ousted');
    expect(g.meta.endings['ousted']).toBe(1);
  });
});

describe('remarks and notebook', () => {
  it('a remark logs once per cooldown, and mute keeps it out of the log', () => {
    const g = newGame();
    g.state.flags['req.world.heatDelta'] = 90;
    g.step(0.05);
    const said = (): number => g.state.log.filter((l) => l.text.includes('Reporters call')).length;
    expect(said()).toBe(1);
    g.step(1);
    expect(said()).toBe(1);
    expect(g.dispatch('world/mute', { muted: true }).ok).toBe(true);
    g.state.world.remarkLast = {};
    g.step(1);
    expect(said()).toBe(1);
  });

  it('notebook entries unlock when their concept appears, across playthroughs', () => {
    const g = newGame();
    g.step(0.05);
    expect(g.meta.notebook['experiment']).toBeDefined();
    expect(g.meta.notebook['board']).toBeUndefined();
    g.state.unlocks['board'] = 0;
    // The notebook looks once per in-game day.
    const day = Math.floor(g.state.time.day);
    while (Math.floor(g.state.time.day) === day) g.step(1);
    g.step(0.05);
    expect(g.meta.notebook['board']).toBeDefined();
  });
});
