/** Benchmarks, the Intelligence Index, arena scores and the Pareto frontier (GDD §2.6–2.7; S7 acceptance in §7.3). */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { dayAtYear } from '#engine/core/calendar.ts';
import { rngFrom, seedStream } from '#engine/core/rng.ts';
import { Game } from '#engine/game.ts';
import { arenaScore, benchScore, focusAdj, frontierDelta, indexBenches, indexScore, modelContender, paretoFront, tokensPerSec, type Contender, type ParetoPoint } from './bench.ts';
import { MODEL, RL_RUN, type ModelEntry } from './state.ts';

const rt = content.tuning.rivals!;
const bench = (id: string) => content.byId.benchmarks.get(id)!;
const even: Record<string, number> = { reasoning: 0.2, coding: 0.2, creative: 0.2, agentic: 0.2, speed: 0.2 };
const at = (b: number, focus = even): Contender => ({ bench: b, focus, extra: {} });

describe('benchmark scores', () => {
  it('score 50 at the midpoint with an even focus, rising with capability', () => {
    const b = bench('b_reading');
    expect(benchScore(rt, b, at(b.mid))).toBeCloseTo(50, 9);
    expect(benchScore(rt, b, at(b.mid + b.w * Math.log(19)))).toBeCloseTo(95, 9);
    expect(benchScore(rt, b, at(b.mid + 1))).toBeGreaterThan(benchScore(rt, b, at(b.mid)));
  });

  it('focus shifts the score: focusSlope × (share − 0.2), plus each RL method once', () => {
    const b = bench('b_code');
    expect(focusAdj(rt, b, at(24, { coding: 0.7 }))).toBeCloseTo(rt.focusSlope * 0.5, 9);
    const rlvr = content.tuning.models!.rlMethods.find((m) => m.id === 'rlvr')!;
    const m: ModelEntry = { ...MODEL, focus: even, base: { ...MODEL.base, cap: 24 }, post: [{ ...RL_RUN, method: 'rlvr', gain: 0.1 }, { ...RL_RUN, method: 'rlvr', gain: 0.05 }] };
    const c = modelContender(m, [rlvr]);
    expect(c.bench).toBeCloseTo(24.15, 9);
    expect(focusAdj(rt, b, c)).toBeCloseTo(0.3, 9);
    expect(focusAdj(rt, bench('b_swe_agent'), c)).toBeCloseTo(0, 9);
  });

  it('arena score = round(1000 + 120 × (bench − 20))', () => {
    expect(arenaScore(rt, 20)).toBe(1000);
    expect(arenaScore(rt, 21.5)).toBe(1180);
    expect(arenaScore(rt, 17.2)).toBe(664);
  });
});

describe('benchmark lifecycle and the Intelligence Index', () => {
  function lab(year: number): Game {
    const g = Game.create(content, { seed: 2, nowMs: 0, checks: true });
    g.meta.settings.autoPause = 'never';
    g.state.time.day = dayAtYear(year, content.pacing.calendar);
    g.markDirty();
    g.step(1e-6);
    return g;
  }

  it('activates by year, retires at 95, opens the next one and bumps the index version', () => {
    const g = lab(2018.1);
    const s = g.state.models.bench;
    expect(s.on['b_imagenet']).toBe(0);
    expect(s.on['b_reading']).toBeCloseTo(dayAtYear(2018, content.pacing.calendar), 6);
    expect(s.on['b_trivia']).toBeUndefined();
    expect(s.version).toBe(1);
    expect(g.dispatch('models/register', { name: 'Reader', area: 'text', size: 'pro', focus: even, runC: 22.5 }).ok).toBe(true);
    g.step(0.05);
    expect(s.off['b_reading']).toBeDefined();
    expect(s.on['b_trivia']).toBeDefined();
    expect(s.on['b_knowledge']).toBeUndefined();
    expect(s.version).toBe(2);
    g.step(0.05);
    expect(g.stat('bench.version')).toBe(2);
    // The index now reads Trivia Bowl alone.
    const set = indexBenches(content, s, 'text', rt.indexSize).map((b) => b.id);
    expect(set).toEqual(['b_trivia']);
    expect(g.stat('lab.ii')).toBeCloseTo(benchScore(rt, bench('b_trivia'), at(22.5)), 6);
  });

  it('an area gets its first benchmark as soon as anyone ships there, whatever the year', () => {
    const g = lab(2014);
    expect(g.state.models.bench.on['b_reading']).toBeUndefined();
    expect(g.dispatch('models/register', { name: 'Early', area: 'text', size: 'pro', focus: even, runC: 19 }).ok).toBe(true);
    g.step(0.05);
    expect(g.state.models.bench.on['b_reading']).toBeDefined();
  });

  it('the index is the mean over the newest four live benchmarks', () => {
    const s = { on: { b_reading: 1, b_trivia: 2, b_knowledge: 3, b_code: 4, b_gradeschool_math: 5 }, off: { b_reading: 2 }, version: 3 };
    const set = indexBenches(content, s, 'text', 4);
    expect(set.map((b) => b.id)).toEqual(['b_trivia', 'b_knowledge', 'b_code', 'b_gradeschool_math']);
    const c = at(24);
    expect(indexScore(rt, set, c)).toBeCloseTo(set.reduce((a, b) => a + benchScore(rt, b, c), 0) / 4, 9);
    expect(indexScore(rt, [], c)).toBe(0);
  });
});

describe('Pareto frontier', () => {
  /** Brute force: p is beaten when another point is at most as expensive and strictly smarter, or cheaper and as smart. */
  const beaten = (pts: ParetoPoint[], i: number): boolean => pts.some((q, j) => j !== i && q.x <= pts[i]!.x && q.y >= pts[i]!.y && (q.x < pts[i]!.x || q.y > pts[i]!.y));

  it('is exactly the set of unbeaten points, sorted by price (property test)', () => {
    const rng = rngFrom(seedStream(99, 'pareto'));
    for (let trial = 0; trial < 300; trial++) {
      const n = 1 + Math.floor(rng.next() * 12);
      // Coarse values so ties in price and in score happen often.
      const pts = Array.from({ length: n }, () => ({ x: Math.round(rng.next() * 6), y: Math.round(rng.next() * 6) }));
      const front = paretoFront(pts);
      for (let k = 1; k < front.length; k++) {
        expect(pts[front[k]!]!.x).toBeGreaterThan(pts[front[k - 1]!]!.x);
        expect(pts[front[k]!]!.y).toBeGreaterThan(pts[front[k - 1]!]!.y);
      }
      for (let i = 0; i < n; i++) {
        const onFront = front.includes(i);
        // A point off the frontier is beaten or duplicates a frontier point.
        const dup = front.some((f) => pts[f]!.x === pts[i]!.x && pts[f]!.y === pts[i]!.y);
        // On the frontier: unbeaten and zero delta. Off it: beaten (or a duplicate) and delta ≤ 0.
        expect(onFront ? !beaten(pts, i) : beaten(pts, i) || dup).toBe(true);
        const d = frontierDelta(pts, front, pts[i]!);
        expect(onFront ? d === 0 : d <= 0).toBe(true);
      }
    }
  });

  it('ignores non-finite points; the speed view passes −speed', () => {
    expect(paretoFront([{ x: Number.NaN, y: 9 }, { x: 1, y: 1 }])).toEqual([1]);
    const fast = tokensPerSec(1e15, 20, 1, 0.6);
    const slow = tokensPerSec(1e15, 22, 1, 0.2);
    expect(fast).toBeGreaterThan(slow);
    expect(paretoFront([{ x: -fast, y: 30 }, { x: -slow, y: 80 }])).toEqual([0, 1]);
    // A Nano speed-focused model far ahead in runC is still dramatically faster than an older rival Pro.
    const nanoAhead = tokensPerSec(1e15, 24, 0.05, 1.0, 1);
    const oldRivalPro = tokensPerSec(1e15, 19, 1.0, 0.2, 1);
    expect(nanoAhead).toBeGreaterThan(oldRivalPro * 5);
  });
});
