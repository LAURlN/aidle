/**
 * Lab › Frontier view data: pure functions of the game, flattened to plain JSON
 * so `useView` can compare them as strings.
 *
 * Unified y-scale: **benchmark capability** (log10 C-equivalent).
 * - Player models: `benchCap(m)` (= base.cap + Σ RL gain, where base.cap = runC + size offset).
 * - Projected pre-training run: `baseCapability(jobC, size, sizes)`.
 * - Rivals: `r.bench` (= capability + benchBias), matching leaderboards and `bar.<area>`.
 * - World standard `W(t)` and investor promise bars are already on this exact scale.
 */
import { yearAtDay } from '#engine/core/calendar.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { baseCapability, benchCap, worldAt } from '#engine/systems/models/formula.ts';
import type { RivalModel } from '#engine/systems/models/index.ts';
import { jobC } from '#engine/systems/models/training.ts';
import { fmt } from '#ui/bridge/fmt.ts';

export type LabTone = 'research' | 'serve' | 'safety' | 'ok' | 'heat' | 'ink' | 'muted';
export type LabShape = 'diamond' | 'triangle' | 'square' | 'down' | 'cross' | 'star' | 'hollowDiamond';

export interface LabVisual {
  tone: LabTone;
  shape: LabShape;
}

const PALETTE: readonly LabVisual[] = [
  { tone: 'research', shape: 'diamond' },
  { tone: 'serve', shape: 'triangle' },
  { tone: 'safety', shape: 'square' },
  { tone: 'ok', shape: 'down' },
  { tone: 'heat', shape: 'cross' },
  { tone: 'ink', shape: 'star' },
  { tone: 'muted', shape: 'hollowDiamond' },
];

/** Deterministic token colour + glyph shape per rival lab (never colour alone). */
const LAB_VISUALS: Readonly<Record<string, LabVisual>> = {
  pondmind: PALETTE[0]!,
  ajar: PALETTE[1]!,
  para: PALETTE[2]!,
  caveat: PALETTE[3]!,
  deepseep: PALETTE[4]!,
  xenon: PALETTE[5]!,
  uni_team: PALETTE[6]!,
};

export function labVisual(labId: string, fallbackIndex = 0): LabVisual {
  return LAB_VISUALS[labId] ?? PALETTE[Math.abs(fallbackIndex) % PALETTE.length]!;
}

export interface PlayerRunView {
  id: string;
  name: string;
  area: string;
  areaName: string;
  year: number;
  date: string;
  /** Benchmark capability (unified y-scale). */
  bench: number;
  /** Pre-training effective compute C (for tooltip detail). */
  runC: number;
  distilled: boolean;
}

export interface RivalLabView {
  id: string;
  name: string;
  tone: LabTone;
  shape: LabShape;
  leaveYear: number | null;
  count: number;
  best: number;
}

export interface RivalReleaseView {
  id: string;
  lab: string;
  labName: string;
  area: string;
  areaName: string;
  name: string;
  year: number;
  date: string;
  /** Benchmark capability (unified y-scale). */
  bench: number;
  /** Real capability (shown in tooltip when bench bias differs). */
  cap: number;
  tone: LabTone;
  shape: LabShape;
}

export interface BoardRow {
  lab: string;
  name: string;
  who: string;
  c: number;
  you: boolean;
  tone?: LabTone;
  shape?: LabShape;
}

export interface FrontierAreaOption {
  id: string;
  name: string;
  count: number;
}

export interface FrontierData {
  now: number;
  labName: string;
  /** Active area filter (null when showing all areas combined). */
  area: string | null;
  areaName: string;
  areas: FrontierAreaOption[];
  runs: PlayerRunView[];
  labs: RivalLabView[];
  rivals: RivalReleaseView[];
  world: { area: string; name: string; pts: [number, number][] }[];
  ahead: { year: number; bench: number; runC: number; name: string } | null;
  promises: { bar: number; due: number }[];
  board: BoardRow[];
  labC: number;
}

const r2 = (x: number): number => Math.round(x * 100) / 100;

/** Areas selectable on Frontier: every open area plus any area with existing models or rival history. */
export function frontierAreas(g: Game): FrontierAreaOption[] {
  const counts = new Map<string, number>();
  for (const m of g.state.models.list) counts.set(m.area, (counts.get(m.area) ?? 0) + 1);
  for (const h of g.state.models.rivalHistory) counts.set(h.area, (counts.get(h.area) ?? 0) + 1);
  return g.content.areas
    .filter((a) => isUnlocked(g.state, a.unlock) || (counts.get(a.id) ?? 0) > 0)
    .map((a) => ({ id: a.id, name: a.name, count: counts.get(a.id) ?? 0 }));
}

export function frontierData(g: Game, areaFilter?: string | null): FrontierData {
  const cal = g.content.pacing.calendar;
  const now = r2(yearAtDay(g.state.time.day, cal));
  const areaNameOf = (id: string): string => g.content.byId.areas.get(id)?.name ?? id;
  const areas = frontierAreas(g);
  const area = areaFilter && areas.some((a) => a.id === areaFilter) ? areaFilter : null;
  const areaName = area ? areaNameOf(area) : 'All areas';
  const match = (id: string): boolean => area === null || id === area;

  const list = g.state.models.list.filter((m) => match(m.area));
  const runs: PlayerRunView[] = list.map((m) => ({
    id: m.id,
    name: m.name,
    area: m.area,
    areaName: areaNameOf(m.area),
    year: r2(yearAtDay(m.day, cal)),
    date: fmt.month(m.day, g.content),
    bench: r2(benchCap(m)),
    runC: r2(m.base.runC),
    distilled: m.teacher !== null,
  }));

  const world = g.content.areas
    .filter((a) => match(a.id) && (isUnlocked(g.state, a.unlock) || area === a.id) && g.content.byId.worldStandard.has(a.id))
    .map((a) => ({ area: a.id, name: a.name, pts: g.content.byId.worldStandard.get(a.id)?.points ?? [] }));

  const t = g.content.tuning.models;
  const job = g.state.models.queue.find((j) => j.kind === 'pretrain' && j.startDay >= 0 && match(j.area));
  const aheadC = t && job && job.rate0 > 0 ? jobC(t, job, job.target) : Number.NaN;
  const ahead =
    job && Number.isFinite(aheadC)
      ? {
          year: r2(yearAtDay(job.endDay, cal)),
          bench: r2(baseCapability(aheadC, job.size, g.content.byId.sizes)),
          runC: r2(aheadC),
          name: job.name,
        }
      : null;

  // Funding promises are benchmark bars settled against `lab.bench.text` (finance, S1).
  const promises =
    area === null || area === 'text'
      ? g.state.finance.rounds
          .filter((r) => r.status === 'open')
          .map((r) => ({ bar: r2(r.bar), due: r2(yearAtDay(r.dueDay, cal)) }))
      : [];

  const labOrder = new Map(g.content.rivals.map((def, idx) => [def.id, idx]));
  const labAgg = new Map<string, { count: number; best: number }>();
  const rivals: RivalReleaseView[] = g.state.models.rivalHistory
    .filter((h) => match(h.area))
    .map((h, i) => {
      const def = g.content.byId.rivals.get(h.lab);
      const vis = labVisual(h.lab, labOrder.get(h.lab) ?? i);
      const bench = r2(h.bench);
      const prev = labAgg.get(h.lab);
      labAgg.set(h.lab, { count: (prev?.count ?? 0) + 1, best: Math.max(prev?.best ?? -Infinity, bench) });
      return {
        id: `${h.lab}-${h.area}-${i}`,
        lab: h.lab,
        labName: def?.name ?? h.lab,
        area: h.area,
        areaName: areaNameOf(h.area),
        name: h.name,
        year: r2(yearAtDay(h.day, cal)),
        date: fmt.month(h.day, g.content),
        bench,
        cap: r2(h.cap),
        tone: vis.tone,
        shape: vis.shape,
      };
    });

  const labs: RivalLabView[] = [...labAgg.entries()]
    .toSorted(([a], [b]) => (labOrder.get(a) ?? 999) - (labOrder.get(b) ?? 999) || a.localeCompare(b))
    .map(([id, agg], idx) => {
      const def = g.content.byId.rivals.get(id);
      const vis = labVisual(id, labOrder.get(id) ?? idx);
      return {
        id,
        name: def?.name ?? id,
        tone: vis.tone,
        shape: vis.shape,
        leaveYear: def?.leaveYear ?? null,
        count: agg.count,
        best: agg.best,
      };
    });

  const labName = g.state.info.labName;
  const live = list.filter((m) => !m.retired);
  const best = live.reduce<(typeof live)[number] | undefined>((b, m) => (!b || benchCap(m) > benchCap(b) ? m : b), undefined);
  // Each rival lab's best current release in the active area(s), on the same benchmark scale as yours.
  const top = new Map<string, RivalModel>();
  const rivalPool = area ? (g.state.models.rivals[area as keyof typeof g.state.models.rivals] ?? []) : Object.values(g.state.models.rivals).flat();
  for (const r of rivalPool) if (!(r.bench <= (top.get(r.lab)?.bench ?? -Infinity))) top.set(r.lab, r);
  const board: BoardRow[] = [
    ...(best ? [{ lab: 'you', name: labName, who: best.name, c: r2(benchCap(best)), you: true }] : []),
    ...[...top.values()].map((r, i) => {
      const vis = labVisual(r.lab, labOrder.get(r.lab) ?? i);
      return { lab: r.lab, name: g.content.byId.rivals.get(r.lab)?.name ?? r.lab, who: r.name, c: r2(r.bench), you: false, tone: vis.tone, shape: vis.shape };
    }),
  ].toSorted((a, b) => b.c - a.c);

  return { now, labName, area, areaName, areas, runs, labs, rivals, world, ahead, promises, board, labC: g.stat('lab.c') };
}

/**
 * Thins dense rival markers to keep the chart readable: when there are more than
 * `maxPoints` releases, keep each lab's record-setting highs plus its latest release.
 */
export function thinRivalReleases(releases: readonly RivalReleaseView[], maxPoints = 36): { shown: RivalReleaseView[]; thinned: boolean } {
  if (releases.length <= maxPoints) return { shown: [...releases], thinned: false };
  const byLab = new Map<string, RivalReleaseView[]>();
  for (const r of releases) {
    const arr = byLab.get(r.lab);
    if (arr) arr.push(r);
    else byLab.set(r.lab, [r]);
  }
  const keep = new Set<string>();
  for (const arr of byLab.values()) {
    const ordered = arr.toSorted((a, b) => a.year - b.year);
    let best = -Infinity;
    for (const r of ordered) {
      if (r.bench > best) {
        best = r.bench;
        keep.add(r.id);
      }
    }
    const last = ordered.at(-1);
    if (last) keep.add(last.id);
  }
  const shown = releases.filter((r) => keep.has(r.id));
  return { shown, thinned: shown.length < releases.length };
}

/** Running-best step path held horizontally until `endYear`. */
export function stepPath(
  pts: readonly { year: number; bench: number }[],
  endYear: number,
  x: (yr: number) => number,
  y: (c: number) => number,
): { path: string; best: number } {
  let best = -Infinity;
  let lastYear = -Infinity;
  const cmds: string[] = [];
  for (const p of pts.toSorted((a, b) => a.year - b.year)) {
    if (p.bench <= best) continue;
    cmds.push(cmds.length === 0 ? `M${x(p.year).toFixed(1)},${y(p.bench).toFixed(1)}` : `H${x(p.year).toFixed(1)} V${y(p.bench).toFixed(1)}`);
    best = p.bench;
    lastYear = p.year;
  }
  if (cmds.length > 0 && endYear > lastYear) {
    cmds.push(`H${x(endYear).toFixed(1)}`);
  }
  return { path: cmds.join(' '), best };
}

/** Axis bounds and non-overlapping tick lists, including both player and rival history. */
export function chartBounds(d: FrontierData): { start: number; end: number; lo: number; hi: number; years: number[]; ticksC: number[] } {
  const allYears = [d.now, ...d.runs.map((r) => r.year), ...d.rivals.map((r) => r.year)];
  const start = Math.floor(Math.min(...allYears));
  const end = Math.max(start + 2, d.now + 0.5, d.ahead?.year ?? 0, ...d.promises.map((p) => p.due)) + 0.1;
  const worldSample = d.world.flatMap((w) => {
    const first = w.pts[0]?.[0];
    if (first === undefined || first > d.now) return [];
    return [worldAt(w.pts, Math.max(start, first)), worldAt(w.pts, d.now)];
  });
  const cs = [
    ...d.runs.map((r) => r.bench),
    ...d.rivals.map((r) => r.bench),
    d.ahead?.bench ?? Number.NaN,
    ...d.promises.map((p) => p.bar),
    ...worldSample,
  ].filter(Number.isFinite);
  const lo = cs.length > 0 ? Math.floor(Math.min(...cs) - 0.25) : 15;
  const hi = cs.length > 0 ? Math.ceil(Math.max(...cs) + 0.25) : 20;

  const firstYear = Math.ceil(start);
  const lastYear = Math.floor(end);
  const ySpan = Math.max(1, lastYear - firstYear);
  const yearStep = ySpan > 10 ? 3 : ySpan > 5 ? 2 : 1;
  const years: number[] = [];
  for (let yr = firstYear; yr <= lastYear; yr += yearStep) years.push(yr);

  const cSpan = Math.max(1, hi - lo);
  const cStep = cSpan > 8 ? 2 : 1;
  const ticksC: number[] = [];
  for (let c = lo; c <= hi; c += cStep) ticksC.push(c);

  return { start, end, lo, hi, years, ticksC };
}
