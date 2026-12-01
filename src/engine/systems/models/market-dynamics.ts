/**
 * Artificial-Analysis-driven market dynamics (pure, dt-invariant).
 *
 * Connects benchmark leadership, Pareto price-efficiency, output speed, and
 * pioneer breakthroughs directly to buyer utility and total segment growth:
 * - Topping a segment's benchmarks draws new buyers (and even more in an
 *   underserved/pioneer category where nobody was strong yet).
 * - Sitting on the segment's Price × Benchmark Pareto frontier earns a value
 *   halo; high intelligence at low price triggers Jevons-paradox market growth.
 * - Faster output speed (tok/s) boosts utility in speed-sensitive markets.
 */
import type { BenchmarkDef, Content, SegmentDef } from '#engine/core/content.ts';
import type { Cond } from '#engine/core/types.ts';
import { benchScore, paretoFront, type Contender } from './bench.ts';

export interface DynamicSeller {
  /** Seller index in `all`. */
  idx: number;
  q: number;
  price: number;
  speed: number;
  contender: Contender;
}

export interface SegmentDynamics {
  /** Utility delta to add to each seller in `all` (same length as input). */
  utilityDelta: number[];
  /** Total market size growth multiplier (≥ 1, capped cleanly). */
  expansion: number;
  /** Short human-readable summary of what is growing this market ('' when base). */
  driver: string;
}

/** Active benchmarks relevant to a market segment (matching area + active focus axes). */
export function segmentBenches(
  content: Content,
  check: (c: Cond) => boolean,
  on: Readonly<Record<string, number>>,
  off: Readonly<Record<string, number>>,
  s: SegmentDef,
): BenchmarkDef[] {
  const axes = s.focus.filter((f) => f.when === undefined || check(f.when)).map((f) => f.axis);
  const matching = content.benchmarks.filter((b) => b.area === s.area && (axes.length === 0 || axes.includes(b.axis)));
  const pool = matching.length > 0 ? matching : content.benchmarks.filter((b) => b.area === s.area);
  if (pool.length === 0) return [];
  const active = pool.filter((b) => on[b.id] !== undefined);
  const live = active.filter((b) => off[b.id] === undefined);
  if (live.length > 0) return live;
  if (active.length > 0) return active.slice(-2);
  return [pool[0]!];
}

/** Computes utility bonuses (benchmark #1 halo, Pareto value, output speed) and market expansion. */
export function computeSegmentDynamics(
  content: Content,
  check: (c: Cond) => boolean,
  benchState: { on: Readonly<Record<string, number>>; off: Readonly<Record<string, number>> },
  s: SegmentDef,
  pref: number,
  bar: number,
  rivalCount: number,
  sellers: readonly DynamicSeller[],
): SegmentDynamics {
  const utilityDelta = sellers.map(() => 0);
  if (sellers.length === 0) return { utilityDelta, expansion: 1, driver: '' };

  const rt = content.tuning.rivals;
  const benches = segmentBenches(content, check, benchState.on, benchState.off, s);
  const scores = sellers.map((x) => {
    if (!rt || benches.length === 0) return Math.min(100, Math.max(0, (x.q - s.q0 + 1) * 35));
    return benches.reduce((acc, b) => acc + benchScore(rt, b, x.contender), 0) / benches.length;
  });

  // 1. Benchmark #1 Chart-Topper Halo + Pioneer Breakthrough
  let bestScore = -1;
  let secondScore = -1;
  let bestIdx = -1;
  for (let i = 0; i < scores.length; i++) {
    const sc = scores[i] ?? 0;
    if (sc > bestScore) {
      secondScore = bestScore;
      bestScore = sc;
      bestIdx = i;
    } else if (sc > secondScore) {
      secondScore = sc;
    }
  }
  const bestQ = sellers.reduce((m, x) => Math.max(m, x.q), 0);
  const leadGap = secondScore >= 0 ? Math.max(0, bestScore - secondScore) / 25 : 0.6;
  const underserved = rivalCount <= 1 ? 1.35 : 1;
  if (bestIdx >= 0 && bestScore >= 25) {
    // Topping the benchmark draws attention; dominating an underserved niche draws even more.
    utilityDelta[bestIdx] = (utilityDelta[bestIdx] ?? 0) + (0.45 + 0.45 * Math.min(1, leadGap)) * underserved;
  }

  // 2. Pareto Price-Efficiency Halo & Jevons-Paradox Expansion (priced markets only)
  let effExpansion = 1;
  if (s.b > 0) {
    const pts = sellers.map((x, i) => ({ x: x.price > 0 ? x.price : Infinity, y: scores[i] ?? 0 }));
    const front = paretoFront(pts);
    for (const fi of front) {
      if ((scores[fi] ?? 0) >= 20) {
        utilityDelta[fi] = (utilityDelta[fi] ?? 0) + 0.35;
      }
    }
    // High capability at low price unlocks new buyers (strongest when cheap & smart).
    for (const fi of front) {
      const p = sellers[fi]?.price ?? 0;
      const sc = scores[fi] ?? 0;
      if (p > 0 && p < pref && sc >= 35) {
        const cheapness = Math.min(1.5, Math.log10(pref / p));
        const boost = 1 + 0.65 * (sc / 100) * cheapness;
        if (boost > effExpansion) effExpansion = boost;
      }
    }
  }

  // 3. Output Speed Advantage in speed/coding/high-volume segments
  const speedMatters = s.b >= 3 || s.focus.some((f) => f.axis === 'speed' || f.axis === 'coding');
  if (speedMatters && sellers.length > 0) {
    const sortedSpeeds = sellers.map((x) => x.speed).filter((v) => v > 0).toSorted((a, b) => a - b);
    const median = sortedSpeeds[Math.floor(sortedSpeeds.length / 2)] ?? 1;
    for (let i = 0; i < sellers.length; i++) {
      const sp = sellers[i]?.speed ?? 0;
      if (sp > 0 && median > 0) {
        const delta = Math.max(-0.2, Math.min(0.45, 0.35 * Math.log10(sp / median)));
        utilityDelta[i] = (utilityDelta[i] ?? 0) + delta;
      }
    }
  }

  // 4. Breakthrough Market Growth: pushing past q0 & the prior bar pulls new buyers into the category.
  let breakthroughMult = 1;
  const aboveFloor = Math.max(0, bestQ - s.q0);
  if (aboveFloor > 0 && bestScore >= 30) {
    const overBar = Math.max(0, bestQ - Math.max(s.q0, bar - 0.35));
    const pioneer = rivalCount <= 1 ? 0.3 : 0;
    breakthroughMult = 1 + (0.55 + pioneer) * Math.tanh((aboveFloor * 0.5 + overBar) / 0.9);
  }

  const expansion = Math.min(2.8, Math.round(breakthroughMult * effExpansion * 100) / 100);
  const reasons: string[] = [];
  if (breakthroughMult >= 1.1) reasons.push(`breakthrough +${Math.round((breakthroughMult - 1) * 100)} %`);
  if (effExpansion >= 1.08) reasons.push(`price-efficiency +${Math.round((effExpansion - 1) * 100)} %`);
  return { utilityDelta, expansion, driver: reasons.join(' · ') };
}
