/**
 * Lab › Frontier view data: pure functions of the game, flattened to plain JSON
 * so `useView` can compare them as strings.
 *
 * Unified y-scale: **Artificial Intelligence Index** (0–100), identical to the
 * live Artificial Analysis Index, training forecasts, model cards, and reports.
 */
import { yearAtDay } from '#engine/core/calendar.ts';
import type { AreaId } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { capToAiIndex, modelAiIndex, rivalFocus } from '#engine/systems/models/bench.ts';
import { baseCapability, worldAt } from '#engine/systems/models/formula.ts';
import type { RivalModel } from '#engine/systems/models/index.ts';
import { sizeProfile } from '#engine/systems/models/params.ts';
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
  /** Artificial Intelligence Index (0–100). */
  aiIndex: number;
  size: string;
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
  /** Artificial Intelligence Index (0–100). */
  aiIndex: number;
  /** Real AI Index (shown in tooltip when bench bias differs). */
  realAiIndex: number;
  tone: LabTone;
  shape: LabShape;
}

export interface BoardRow {
  lab: string;
  name: string;
  who: string;
  aiIndex: number;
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
  /** World standard curves sampled as [year, aiIndex] pairs. */
  world: { area: string; name: string; pts: [number, number][] }[];
  ahead: { year: number; aiIndex: number; name: string } | null;
  promises: { barAi: number; due: number }[];
  board: BoardRow[];
  /** Best live AI Index for your lab in the active area (−1 when none yet). */
  bestAi: number;
}

const r1 = (x: number): number => Math.round(x * 10) / 10;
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
  const bench = g.state.models.bench;

  const list = g.state.models.list.filter((m) => match(m.area));
  const runs: PlayerRunView[] = list.map((m) => ({
    id: m.id,
    name: m.name,
    area: m.area,
    areaName: areaNameOf(m.area),
    year: r2(yearAtDay(m.day, cal)),
    date: fmt.month(m.day, g.content),
    aiIndex: r1(modelAiIndex(g.content, bench, m)),
    size: sizeProfile(m.size, m.paramsB ?? 0, g.content.byId.sizes).label,
    distilled: m.teacher !== null,
  }));

  const t = g.content.tuning.models;
  const job = g.state.models.queue.find((j) => j.kind === 'pretrain' && j.startDay >= 0 && match(j.area));
  const aheadC = t && job && job.rate0 > 0 ? jobC(t, job, job.target) : Number.NaN;
  const ahead =
    job && Number.isFinite(aheadC)
      ? {
          year: r2(yearAtDay(job.endDay, cal)),
          aiIndex: r1(capToAiIndex(g.content, bench, job.area, baseCapability(aheadC, job.size, g.content.byId.sizes, job.paramsB), job.focus)),
          name: job.name,
        }
      : null;

  // Funding promises are benchmark bars settled against `lab.bench.text` (finance, S1).
  const promises =
    area === null || area === 'text'
      ? g.state.finance.rounds
          .filter((r) => r.status === 'open')
          .map((r) => ({ barAi: r1(capToAiIndex(g.content, bench, 'text', r.bar)), due: r2(yearAtDay(r.dueDay, cal)) }))
      : [];

  const labOrder = new Map(g.content.rivals.map((def, idx) => [def.id, idx]));
  const labAgg = new Map<string, { count: number; best: number }>();
  const rivals: RivalReleaseView[] = g.state.models.rivalHistory
    .filter((h) => match(h.area))
    .map((h, i) => {
      const def = g.content.byId.rivals.get(h.lab);
      const vis = labVisual(h.lab, labOrder.get(h.lab) ?? i);
      const focus = rivalFocus(def, g.content);
      const aiIndex = r1(capToAiIndex(g.content, bench, h.area, h.bench, focus));
      const realAiIndex = r1(capToAiIndex(g.content, bench, h.area, h.cap, focus));
      const prev = labAgg.get(h.lab);
      labAgg.set(h.lab, { count: (prev?.count ?? 0) + 1, best: Math.max(prev?.best ?? -Infinity, aiIndex) });
      return {
        id: `${h.lab}-${h.area}-${i}`,
        lab: h.lab,
        labName: def?.name ?? h.lab,
        area: h.area,
        areaName: areaNameOf(h.area),
        name: h.name,
        year: r2(yearAtDay(h.day, cal)),
        date: fmt.month(h.day, g.content),
        aiIndex,
        realAiIndex,
        tone: vis.tone,
        shape: vis.shape,
      };
    });

  const allYears = [now, ...runs.map((r) => r.year), ...rivals.map((r) => r.year)];
  const xStart = Math.floor(Math.min(...allYears));
  const xEnd = Math.max(xStart + 2, now + 0.5, ahead?.year ?? 0, ...promises.map((p) => p.due)) + 0.1;

  const world = g.content.areas
    .filter((a) => match(a.id) && (isUnlocked(g.state, a.unlock) || area === a.id) && g.content.byId.worldStandard.has(a.id))
    .map((a) => {
      const rawPts = g.content.byId.worldStandard.get(a.id)?.points ?? [];
      const wStart = Math.max(xStart, rawPts[0]?.[0] ?? xStart);
      const pts: [number, number][] =
        wStart >= xEnd
          ? []
          : Array.from({ length: 41 }, (_, i) => {
              const yr = wStart + ((xEnd - wStart) * i) / 40;
              return [r2(yr), r1(capToAiIndex(g.content, bench, a.id, worldAt(rawPts, yr)))] as [number, number];
            });
      return { area: a.id, name: a.name, pts };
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
  let bestModel: (typeof live)[number] | undefined;
  let bestAi = -1;
  for (const m of live) {
    const score = r1(modelAiIndex(g.content, bench, m));
    if (score > bestAi) {
      bestAi = score;
      bestModel = m;
    }
  }
  // Each rival lab's best current release in the active area(s), on the same AI Index scale.
  const top = new Map<string, { r: RivalModel; ai: number }>();
  const rivalAreas = area ? ([area] as AreaId[]) : (Object.keys(g.state.models.rivals) as AreaId[]);
  for (const aid of rivalAreas) {
    for (const r of g.state.models.rivals[aid] ?? []) {
      const def = g.content.byId.rivals.get(r.lab);
      const ai = r1(capToAiIndex(g.content, bench, aid, r.bench, rivalFocus(def, g.content)));
      if (!(ai <= (top.get(r.lab)?.ai ?? -Infinity))) top.set(r.lab, { r, ai });
    }
  }
  const board: BoardRow[] = [
    ...(bestModel ? [{ lab: 'you', name: labName, who: bestModel.name, aiIndex: bestAi, you: true }] : []),
    ...[...top.values()].map(({ r, ai }, i) => {
      const vis = labVisual(r.lab, labOrder.get(r.lab) ?? i);
      return { lab: r.lab, name: g.content.byId.rivals.get(r.lab)?.name ?? r.lab, who: r.name, aiIndex: ai, you: false, tone: vis.tone, shape: vis.shape };
    }),
  ].toSorted((a, b) => b.aiIndex - a.aiIndex);

  return { now, labName, area, areaName, areas, runs, labs, rivals, world, ahead, promises, board, bestAi };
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
      if (r.aiIndex > best) {
        best = r.aiIndex;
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
  pts: readonly { year: number; aiIndex: number }[],
  endYear: number,
  x: (yr: number) => number,
  y: (score: number) => number,
): { path: string; best: number } {
  let best = -Infinity;
  let lastYear = -Infinity;
  const cmds: string[] = [];
  for (const p of pts.toSorted((a, b) => a.year - b.year)) {
    if (p.aiIndex <= best) continue;
    cmds.push(cmds.length === 0 ? `M${x(p.year).toFixed(1)},${y(p.aiIndex).toFixed(1)}` : `H${x(p.year).toFixed(1)} V${y(p.aiIndex).toFixed(1)}`);
    best = p.aiIndex;
    lastYear = p.year;
  }
  if (cmds.length > 0 && endYear > lastYear) {
    cmds.push(`H${x(endYear).toFixed(1)}`);
  }
  return { path: cmds.join(' '), best };
}

/** Axis bounds and non-overlapping tick lists, including both player and rival history (0–100 AI Index). */
export function chartBounds(d: FrontierData): { start: number; end: number; lo: number; hi: number; years: number[]; ticks: number[] } {
  const allYears = [d.now, ...d.runs.map((r) => r.year), ...d.rivals.map((r) => r.year)];
  const start = Math.floor(Math.min(...allYears));
  const end = Math.max(start + 2, d.now + 0.5, d.ahead?.year ?? 0, ...d.promises.map((p) => p.due)) + 0.1;
  const scores = [
    ...d.runs.map((r) => r.aiIndex),
    ...d.rivals.map((r) => r.aiIndex),
    d.ahead?.aiIndex ?? Number.NaN,
    ...d.promises.map((p) => p.barAi),
    ...d.world.flatMap((w) => w.pts.map((p) => p[1])),
  ].filter(Number.isFinite);
  const lo = scores.length > 0 ? Math.max(0, Math.floor((Math.min(...scores) - 5) / 10) * 10) : 0;
  const hi = scores.length > 0 ? Math.min(100, Math.max(lo + 20, Math.ceil((Math.max(...scores) + 5) / 10) * 10)) : 100;

  const firstYear = Math.ceil(start);
  const lastYear = Math.floor(end);
  const ySpan = Math.max(1, lastYear - firstYear);
  const yearStep = ySpan > 10 ? 3 : ySpan > 5 ? 2 : 1;
  const years: number[] = [];
  for (let yr = firstYear; yr <= lastYear; yr += yearStep) years.push(yr);

  const step = hi - lo > 50 ? 20 : 10;
  const ticks: number[] = [];
  for (let v = lo; v <= hi; v += step) ticks.push(v);

  return { start, end, lo, hi, years, ticks };
}
