/**
 * Benchmarks, the Intelligence Index, arena scores and the Pareto frontier
 * (GDD §2.6–2.7, slice S7). Pure functions plus the benchmark lifecycle
 * (`benchTick`), which works on the models slice.
 *
 * - Score of a model on benchmark b: 100 × σ((bench + focusAdj_b − mid) / w).
 *   focusAdj_b = slope × (share of b's axis − pivot) + the RL methods' `benchAdj`.
 * - A benchmark activates in its year, when its area gets its first model
 *   (the first one only), or when an earlier one in its area retires. It
 *   retires once any model, rival or yours, scores ≥ `retireAt`.
 * - The Intelligence Index is the mean score over the newest `indexSize` live
 *   benchmarks of `indexArea`. Each change of that set bumps `bench.version`.
 */
import { dayAtYear } from '#engine/core/calendar.ts';
import type { BenchmarkDef, Content, RivalDef, RivalsDef, RlMethodDef } from '#engine/core/content.ts';
import type { AreaId, Id } from '#engine/core/types.ts';
import { benchCap } from './formula.ts';
import type { BenchState, ModelEntry, RivalModel } from './state.ts';

/** What a benchmark sees of a model: its benchmark capability, focus and post-training adjustments. */
export interface Contender {
  bench: number;
  focus: Readonly<Record<Id, number>>;
  /** Extra focusAdj per axis (RL methods' `benchAdj`). */
  extra: Readonly<Record<Id, number>>;
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

export const focusAdj = (t: RivalsDef, b: BenchmarkDef, c: Contender): number => t.focusSlope * ((c.focus[b.axis] ?? 0) - t.focusPivot) + (c.extra[b.axis] ?? 0);

/** Score 0–100 of a contender on a benchmark. */
export const benchScore = (t: RivalsDef, b: BenchmarkDef, c: Contender): number => 100 * sigmoid((c.bench + focusAdj(t, b, c) - b.mid) / b.w);

/** Arena score for a leaderboard row: round(base + slope × (bench − pivot)). */
export const arenaScore = (t: RivalsDef, bench: number): number => Math.round(t.arena.base + t.arena.slope * (bench - t.arena.pivot));

/** A player model as a contender: each RL method in its stack adds its `benchAdj` once. */
export function modelContender(m: Pick<ModelEntry, 'base' | 'post' | 'focus'>, methods: readonly RlMethodDef[]): Contender {
  const extra: Record<Id, number> = {};
  for (const id of new Set(m.post.map((p) => p.method))) {
    for (const [axis, v] of Object.entries(methods.find((x) => x.id === id)?.benchAdj ?? {})) extra[axis] = (extra[axis] ?? 0) + v;
  }
  return { bench: benchCap(m), focus: m.focus, extra };
}

/** A rival's focus profile: its own, or an even split over the focus axes. */
export function rivalFocus(def: RivalDef | undefined, content: Pick<Content, 'focus'>): Record<Id, number> {
  if (def?.focus) return def.focus;
  return Object.fromEntries(content.focus.map((f) => [f.id, 1 / Math.max(1, content.focus.length)]));
}

export const rivalContender = (r: RivalModel, def: RivalDef | undefined, content: Pick<Content, 'focus'>): Contender => ({ bench: r.bench, focus: rivalFocus(def, content), extra: {} });

/** Every model the benchmarks of an area see: the player's live models and the rivals' kept releases. */
export function contenders(content: Content, list: readonly ModelEntry[], rivals: readonly RivalModel[], area: AreaId): Contender[] {
  const methods = content.tuning.models?.rlMethods ?? [];
  return [
    ...list.filter((m) => !m.retired && m.area === area).map((m) => modelContender(m, methods)),
    ...rivals.map((r) => rivalContender(r, content.byId.rivals.get(r.lab), content)),
  ];
}

const inArea = (content: Content, area: AreaId): BenchmarkDef[] => content.benchmarks.filter((b) => b.area === area);

/** The benchmarks an index uses: the newest `size` live ones, or the newest activated when all are retired. */
export function indexBenches(content: Content, s: Readonly<BenchState>, area: AreaId, size: number): BenchmarkDef[] {
  const on = inArea(content, area).filter((b) => s.on[b.id] !== undefined);
  const live = on.filter((b) => s.off[b.id] === undefined);
  return (live.length > 0 ? live : on).slice(-Math.max(1, size));
}

/**
 * Benchmarks used to compute the Artificial Intelligence Index for `area`:
 * the active `indexBenches` if any have opened, otherwise the first `indexSize`
 * benchmarks defined for that area so scores share one 0–100 scale from day 1.
 */
export function areaIndexBenches(content: Content, s: Readonly<BenchState>, area: AreaId): BenchmarkDef[] {
  const size = content.tuning.rivals?.indexSize ?? 4;
  const active = indexBenches(content, s, area, size);
  return active.length > 0 ? active : inArea(content, area).slice(0, Math.max(1, size));
}

/** Mean score over a set of benchmarks (0 for an empty set). */
export function indexScore(t: RivalsDef, benches: readonly BenchmarkDef[], c: Contender): number {
  if (benches.length === 0) return 0;
  let sum = 0;
  for (const b of benches) sum += benchScore(t, b, c);
  return sum / benches.length;
}

/** Artificial Intelligence Index (0–100) for any contender in `area`. */
export function aiIndexFor(content: Content, s: Readonly<BenchState>, area: AreaId, c: Contender): number {
  const t = content.tuning.rivals;
  if (!t) return 0;
  return indexScore(t, areaIndexBenches(content, s, area), c);
}

/** Artificial Intelligence Index (0–100) for a raw capability + optional focus & RL extras in `area`. */
export function capToAiIndex(
  content: Content,
  s: Readonly<BenchState>,
  area: AreaId,
  cap: number,
  focus?: Readonly<Record<Id, number>>,
  extra: Readonly<Record<Id, number>> = {},
): number {
  const f = focus ?? Object.fromEntries(content.focus.map((x) => [x.id, 1 / Math.max(1, content.focus.length)]));
  return aiIndexFor(content, s, area, { bench: cap, focus: f, extra });
}

/** Artificial Intelligence Index (0–100) for a player model. */
export function modelAiIndex(content: Content, s: Readonly<BenchState>, m: Pick<ModelEntry, 'area' | 'base' | 'post' | 'focus'>): number {
  const methods = content.tuning.models?.rlMethods ?? [];
  return aiIndexFor(content, s, m.area, modelContender(m, methods));
}

/**
 * Activates and retires benchmarks for today. Returns true when anything
 * changed. `year` is the calendar year; activation days are exact.
 */
export function benchTick(content: Content, t: RivalsDef, s: BenchState, year: number, day: number, seen: (area: AreaId) => Contender[]): boolean {
  const cal = content.pacing.calendar;
  let changed = false;
  for (const area of new Set(content.benchmarks.map((b) => b.area))) {
    const list = inArea(content, area);
    const field = seen(area);
    let areaChanged = false;
    const activate = (b: BenchmarkDef, at: number): void => {
      s.on[b.id] = at;
      areaChanged = true;
    };
    for (const b of list) if (s.on[b.id] === undefined && year >= b.from) activate(b, Math.max(0, dayAtYear(b.from, cal)));
    const first = list[0];
    if (first && s.on[first.id] === undefined && field.length > 0) activate(first, day);
    // Each retirement opens the next benchmark in line; a cascade settles in one tick.
    for (let guard = 0; guard < list.length; guard++) {
      const done = list.find((b) => s.on[b.id] !== undefined && s.off[b.id] === undefined && field.some((c) => benchScore(t, b, c) >= t.retireAt));
      if (!done) break;
      s.off[done.id] = day;
      areaChanged = true;
      const next = list.find((b) => s.on[b.id] === undefined);
      if (next) activate(next, day);
    }
    if (areaChanged && area === t.indexArea) s.version += 1;
    changed ||= areaChanged;
  }
  return changed;
}

// ── Pareto (GDD §2.7) ───────────────────────────────────────────────────────

export interface ParetoPoint {
  /** Lower is better (price; for the speed view pass −speed). */
  x: number;
  y: number;
}

/**
 * The frontier: indices of points that no other point beats, sorted by x. A
 * point is on it when its y is higher than every point at a lower or equal x.
 */
export function paretoFront(pts: readonly ParetoPoint[]): number[] {
  const idx = pts.map((_, i) => i).filter((i) => Number.isFinite(pts[i]?.x) && Number.isFinite(pts[i]?.y));
  idx.sort((a, b) => (pts[a]?.x ?? 0) - (pts[b]?.x ?? 0) || (pts[b]?.y ?? 0) - (pts[a]?.y ?? 0));
  const out: number[] = [];
  let best = -Infinity;
  for (const i of idx) {
    const y = pts[i]?.y ?? -Infinity;
    if (y > best) {
      out.push(i);
      best = y;
    }
  }
  return out;
}

/** Best y on the frontier at or below x (−Infinity when nothing is that cheap). */
export function frontierAt(pts: readonly ParetoPoint[], front: readonly number[], x: number): number {
  let best = -Infinity;
  for (const i of front) {
    const p = pts[i];
    if (p && p.x <= x && p.y > best) best = p.y;
  }
  return best;
}

/** A point's distance to the frontier: its y minus the best y at or below its x (≤ 0; 0 on the frontier). */
export function frontierDelta(pts: readonly ParetoPoint[], front: readonly number[], p: ParetoPoint): number {
  const best = frontierAt(pts, front, p.x);
  return Number.isFinite(best) ? Math.min(0, p.y - best) : 0;
}

/**
 * Serving speed in tokens/s on one era-appropriate reference accelerator:
 * driven primarily by model size (`serveCost`), speed focus (`speedShare`),
 * and inference efficiency (`serveEff`), with only a gentle scale factor for
 * `runC` so being ahead in compute/algorithms does not penalise speed by 100×.
 */
export function tokensPerSec(refFlops: number, runC: number, serveCost: number, speedShare: number, serveEff = 1): number {
  const scaleDrag = 10 ** (0.12 * (runC - 20));
  const focusFactor = 1 - 0.55 * Math.min(1, Math.max(0, speedShare));
  const perToken = 1e9 * scaleDrag * Math.max(1e-9, serveCost) * focusFactor * Math.max(1e-9, serveEff);
  return refFlops / perToken;
}
