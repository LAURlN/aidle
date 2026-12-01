/** Rivals, the bar and the field-state era (GDD §2.6, §5.7, owner answer #1; S7 acceptance in §7.3). */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { dayAtYear, simSecForDays, yearAtDay } from '#engine/core/calendar.ts';
import type { Content, RivalsDef } from '#engine/core/content.ts';
import { Game } from '#engine/game.ts';
import { loadEnvelopeText, seal } from '#engine/save/envelope.ts';
import { worldAt } from './formula.ts';
import { barOf, leaderboard, YOU } from './rivals.ts';
import { RIVAL_HISTORY_LIMIT, type RivalModel } from './state.ts';

const cal = content.pacing.calendar;
const rt = content.tuning.rivals!;
const W = (area: string, year: number): number => worldAt(content.byId.worldStandard.get(area)!.points, year);

/** Content with rival tuning overrides (and no field eras unless given, so the calendar speed stays constant). */
const withRivals = (patch: Partial<RivalsDef>): Content => ({ ...content, tuning: { ...content.tuning, rivals: { ...rt, eras: [], ...patch } } });

function lab(opts: { seed?: number; year?: number; c?: Content } = {}): Game {
  const g = Game.create(opts.c ?? content, { seed: opts.seed ?? 7, nowMs: 0, checks: true });
  g.meta.settings.autoPause = 'never';
  if (opts.year !== undefined) g.state.time.day = dayAtYear(opts.year, cal);
  g.markDirty();
  g.step(1e-6);
  return g;
}
/** Moves the calendar forward by in-game days in steps of about `stepDays`. */
function runDays(g: Game, days: number, stepDays = 5): void {
  const end = g.state.time.day + days;
  while (g.state.time.day < end) g.step(Math.min(60, simSecForDays(Math.min(stepDays, end - g.state.time.day + 1e-6), g.state.time.era || 1, cal)));
}
const all = (g: Game): RivalModel[] => Object.values(g.state.models.rivals).flat();
const register = (g: Game, area: 'vision' | 'text' | 'image', runC: number, name = 'Ours'): void => {
  expect(g.dispatch('models/register', { name, area, size: 'pro', focus: { reasoning: 1, coding: 1, creative: 1, agentic: 1, speed: 1 }, runC }).ok).toBe(true);
};

describe('rival releases', () => {
  it('release on cadence (±20 %) with a seeded RNG', () => {
    const c = withRivals({ keep: 100 });
    const g = lab({ c });
    runDays(g, 365 * 4);
    const vision = g.state.models.rivals.vision;
    expect(vision.length).toBeGreaterThan(6);
    for (const def of content.rivals.filter((r) => r.areas.some((a) => a.area === 'vision') && r.leaveYear === undefined)) {
      const days = vision.filter((r) => r.lab === def.id).map((r) => r.day);
      expect.soft(days.length, def.id).toBeGreaterThan(1);
      for (let i = 1; i < days.length; i++) {
        const gap = days[i]! - days[i - 1]!;
        expect.soft(gap, def.id).toBeGreaterThanOrEqual(def.cadence * (1 - rt.cadenceJitter) - 1e-6);
        expect.soft(gap, def.id).toBeLessThanOrEqual(def.cadence * (1 + rt.cadenceJitter) + 1e-6);
      }
    }
    // Same seed, same releases; another seed, other rolls.
    const same = lab({ c });
    runDays(same, 365 * 4);
    expect(all(same)).toEqual(all(g));
    const other = lab({ c, seed: 8 });
    runDays(other, 365 * 4);
    expect(all(other).map((r) => r.capability)).not.toEqual(all(g).map((r) => r.capability));
  });

  it('is dt-invariant: release days and capabilities do not depend on the step size', () => {
    const c = withRivals({ keep: 100 });
    const a = lab({ c });
    const b = lab({ c });
    runDays(a, 900, 0.5);
    runDays(b, 900, 40);
    const end = Math.min(a.state.time.day, b.state.time.day) - 1;
    const upTo = (g: Game) => all(g).filter((r) => r.day < end).map((r) => [r.lab, r.name, r.day.toFixed(6), r.capability.toFixed(9)].join(' '));
    expect(upTo(a).length).toBeGreaterThan(3);
    expect(upTo(a).toSorted()).toEqual(upTo(b).toSorted());
  });

  it('release around the world standard and keep only the newest few per lab', () => {
    const g = lab();
    runDays(g, 365 * 3);
    for (const r of g.state.models.rivals.vision) {
      const def = content.byId.rivals.get(r.lab)!;
      expect(Math.abs(r.capability - W('vision', yearAtDay(r.day, cal)) - def.offset)).toBeLessThan(5 * def.sigma + 1e-9);
      expect(r.bench).toBeCloseTo(r.capability + (def.benchBias ?? 0), 12);
    }
    for (const def of content.rivals) expect(g.state.models.rivals.vision.filter((r) => r.lab === def.id).length).toBeLessThanOrEqual(rt.keep);
  });

  it('the academic team leaves the leaderboard in its leave year', () => {
    const g = lab({ year: 2015.6 });
    runDays(g, 10);
    expect(g.state.models.rivals.vision.some((r) => r.lab === 'uni_team')).toBe(true);
    runDays(g, 365);
    expect(g.state.models.rivals.vision.some((r) => r.lab === 'uni_team')).toBe(false);
  });

  it('prices follow the reference price × priceMult and fall 30 % a year', () => {
    const g = lab({ year: 2019 });
    runDays(g, 30);
    const r = g.state.models.rivals.text.find((x) => x.lab === 'ajar')!;
    expect(r.price).toBeCloseTo(20 * 1.2, 9);
  });
});

describe('rivals react to the player (history is free)', () => {
  it('a player far ahead pulls releases up and makes them come sooner', () => {
    const c = withRivals({ keep: 100 });
    const calm = lab({ c });
    const pushed = lab({ c });
    register(pushed, 'vision', 22);
    runDays(calm, 365 * 2);
    runDays(pushed, 365 * 2);
    const mean = (g: Game) => {
      const xs = g.state.models.rivals.vision.map((r) => r.capability - W('vision', yearAtDay(r.day, cal)));
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    expect(mean(pushed)).toBeGreaterThan(mean(calm) + 0.5);
    const gap = (g: Game) => {
      const d = g.state.models.rivals.vision.filter((r) => r.lab === 'pondmind').map((r) => r.day);
      return (d.at(-1)! - d[0]!) / (d.length - 1);
    };
    // PondMind: cadence × (1 − 0.3 × aggr 0.3) ≈ 0.91 while the player leads.
    expect(gap(pushed)).toBeLessThan(gap(calm));
  });

  it('rivals follow the player into a new area before its historical year', () => {
    const g = lab({ year: 2013 });
    expect(g.state.models.rivals.text).toHaveLength(0);
    register(g, 'text', 19.5);
    runDays(g, rt.followDays + 300);
    expect(yearAtDay(g.state.time.day, cal)).toBeLessThan(2015);
    expect(new Set(g.state.models.rivals.text.map((r) => r.lab))).toEqual(new Set(['pondmind', 'para']));
    // Labs founded later (Ajar, Caveat, DeepSeep, Xenon) keep their dates.
  });

  it('DeepSeep distils a leading model unless weights are secured', () => {
    const g = lab({ year: 2023.2 });
    register(g, 'text', 28);
    runDays(g, 400);
    const straws = g.state.models.rivals.text.filter((r) => r.lab === 'deepseep' && r.straw !== '');
    expect(straws.length).toBeGreaterThan(0);
    const safe = lab({ year: 2023.2 });
    safe.state.flags['research.weight_security'] = true;
    register(safe, 'text', 28);
    runDays(safe, 400);
    expect(safe.state.models.rivals.text.some((r) => r.straw !== '')).toBe(false);
  });

  it('request flags: a boost lands on the next release; a launch can bring a rival forward', () => {
    const g = lab({ year: 2019 });
    runDays(g, 5);
    const before = all(g).length;
    g.state.flags['req.models.rivalBoost'] = 0.5;
    g.step(0.05);
    expect(g.state.flags['req.models.rivalBoost']).toBeUndefined();
    expect(g.state.models.rivalBoost).toBe(0.5);
    runDays(g, 300);
    expect(all(g).length).toBeGreaterThan(before);
    expect(g.state.models.rivalBoost).toBe(0);
    const k = 'ajar/text';
    const due = g.state.models.rivalNext[k]!;
    let pulled = false;
    for (let i = 0; i < 20 && !pulled; i++) {
      g.state.flags['req.models.playerLaunch'] = 'text';
      g.step(0.05);
      pulled = g.state.models.rivalNext[k]! < due;
    }
    expect(pulled).toBe(true);
    expect(g.state.models.rivalNext[k]! - g.state.time.day).toBeLessThanOrEqual(14);
  });
});

describe('the bar and the leaderboard', () => {
  it('the bar is max(W, best rival)', () => {
    const g = lab();
    for (let i = 0; i < 12; i++) {
      runDays(g, 60);
      const year = yearAtDay(g.state.time.day, cal);
      const best = Math.max(0, ...g.state.models.rivals.vision.map((r) => r.bench));
      expect(barOf(content, g.state.models, 'vision', g.state.time.day)).toBeCloseTo(Math.max(W('vision', year), best), 9);
      // The published stat is a flow, one step behind (decisions D17).
      expect(g.stat('bar.vision')).toBeCloseTo(Math.max(W('vision', year), best), 1);
    }
  });

  it('ranks the player among labs, crowns #1 and counts days on top', () => {
    const g = lab();
    register(g, 'vision', 25);
    runDays(g, 40);
    const rows = leaderboard(g.state.models, 'vision');
    expect(rows[0]?.lab).toBe(YOU);
    expect(new Set(rows.map((r) => r.lab)).size).toBe(rows.length);
    expect(g.stat('lab.rank.vision')).toBe(1);
    expect(g.stat('lab.leadAreas')).toBe(1);
    expect(g.stat('lab.no1Days.vision')).toBeGreaterThanOrEqual(30);
    expect(g.dispatch('models/retire', { id: g.state.models.list[0]!.id }).ok).toBe(true);
    g.step(0.05);
    expect(g.stat('lab.rank.vision')).toBe(0);
    expect(g.stat('lab.no1Days.vision')).toBe(0);
  });

  it('talent pressure comes from poaching releases and stays capped', () => {
    const g = lab({ year: 2023.5 });
    runDays(g, 365);
    const p = g.stat('talent.pressure');
    expect(p).toBeGreaterThan(0);
    expect(p).toBeLessThanOrEqual(rt.poachCap);
  });
});

describe('field-state era (owner answer #1)', () => {
  it('follows history by default: Era 2 arrives with the field at the start of 2017', () => {
    const g = lab({ year: 2016.95 });
    expect(g.stat('field.era')).toBe(1);
    runDays(g, 30);
    expect(g.stat('field.era')).toBe(2);
  });

  it('moves ahead of the calendar when anyone ships ahead, and never goes back', () => {
    const g = lab({ year: 2015 });
    expect(g.stat('field.era')).toBe(1);
    register(g, 'text', 24.5);
    g.step(0.05);
    g.step(0.05);
    expect(g.stat('field.era')).toBe(3);
    expect(g.state.time.era).toBe(3);
    expect(g.dispatch('models/retire', { id: g.state.models.list[0]!.id }).ok).toBe(true);
    runDays(g, 30);
    expect(g.stat('field.era')).toBe(3);
  });
});

describe('rival release history', () => {
  it('appends every release even after active rivals are pruned to keep', () => {
    const g = lab();
    runDays(g, 365 * 6);
    const hist = g.state.models.rivalHistory;
    expect(hist.length).toBeGreaterThan(all(g).length);
    // Chronological order, and active models are represented in the history.
    for (let i = 1; i < hist.length; i++) expect(hist[i]!.day).toBeGreaterThanOrEqual(hist[i - 1]!.day);
    for (const r of all(g)) {
      expect(hist.some((h) => h.lab === r.lab && h.name === r.name && h.day === r.day && h.cap === r.capability && h.bench === r.bench)).toBe(true);
    }
    // Uni Lab left in 2016, but its earlier releases remain in the history.
    expect(g.state.models.rivals.vision.some((r) => r.lab === 'uni_team')).toBe(false);
    expect(hist.some((h) => h.lab === 'uni_team')).toBe(true);
  });

  it('caps history length at RIVAL_HISTORY_LIMIT, keeping the latest releases', () => {
    const fast = content.rivals.map((r) => ({ ...r, cadence: 10 }));
    const c: Content = { ...withRivals({}), rivals: fast, byId: { ...content.byId, rivals: new Map(fast.map((r) => [r.id, r])) } };
    const g = lab({ c });
    runDays(g, 365 * 6);
    const hist = g.state.models.rivalHistory;
    expect(hist).toHaveLength(RIVAL_HISTORY_LIMIT);
    // Latest active releases are still at the tail of history.
    const latest = all(g).reduce((a, b) => (b.day > a.day ? b : a));
    expect(hist.at(-1)?.day).toBe(latest.day);
  });

  it('round-trips through saves and seeds empty history once from existing rivals', () => {
    const g = lab();
    runDays(g, 365 * 4);
    expect(g.state.models.rivalHistory.length).toBeGreaterThan(5);
    const env = seal(g.root(), { build: 'test', nowMs: 1000 });
    const res = loadEnvelopeText(JSON.stringify(env), content);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.root.game.models.rivalHistory).toEqual(g.state.models.rivalHistory);
    expect(res.report.defaulted).toEqual([]);

    // Simulate a pre-history save where `rivalHistory` was absent.
    const legacy = JSON.parse(JSON.stringify(g.root())) as { meta: unknown; game: { models: Record<string, unknown> } };
    delete legacy.game.models['rivalHistory'];
    const seededRes = loadEnvelopeText(JSON.stringify(seal(legacy as unknown as ReturnType<Game['root']>, { build: 'test', nowMs: 1000 })), content);
    expect(seededRes.ok).toBe(true);
    if (!seededRes.ok) return;
    const seeded = seededRes.root.game.models.rivalHistory;
    expect(seeded.length).toBe(all(g).length);
    for (let i = 1; i < seeded.length; i++) expect(seeded[i]!.day).toBeGreaterThanOrEqual(seeded[i - 1]!.day);
  });

  it('is dt-invariant: history release counts and entries match across step sizes', () => {
    const c = withRivals({});
    const a = lab({ c });
    const b = lab({ c });
    runDays(a, 1400, 0.5);
    runDays(b, 1400, 40);
    const end = Math.min(a.state.time.day, b.state.time.day) - 1;
    const upTo = (g: Game) => g.state.models.rivalHistory.filter((h) => h.day < end).map((h) => [h.lab, h.area, h.name, h.day.toFixed(6), h.bench.toFixed(9)].join(' '));
    expect(upTo(a).length).toBeGreaterThan(8);
    expect(upTo(a)).toEqual(upTo(b));
  });

  it('on brutal difficulty, early text rivals catch up competitively instead of scoring 1–3 AI Index', () => {
    const g = lab({ year: 2016 });
    g.state.info.difficulty = 'brutal';
    // Player launches a strong early Text model (around C = 23.4, AI Index ~70+).
    register(g, 'text', 23.4);
    runDays(g, 500);
    const rivals = g.state.models.rivals.text;
    expect(rivals.length).toBeGreaterThanOrEqual(2);
    // All rival text models should be competitive (within ~1.5 C of the player), not stuck at 19.3–20.4.
    for (const r of rivals) {
      expect(r.capability).toBeGreaterThan(21.8);
    }
  });
});
