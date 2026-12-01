/**
 * Market › Rivals view data: pure functions of the game, flattened to plain
 * JSON so `useView` can compare them as strings. [NEON] copy is placeholder.
 */
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { arenaScore, indexBenches, indexScore, modelContender, paretoFront, rivalContender, tokensPerSec, frontierDelta, type ParetoPoint } from '#engine/systems/models/bench.ts';
import { leaderboard, rivalPrice, YOU } from '#engine/systems/models/rivals.ts';

export interface BoardRowView {
  /** Stable key for the sliding row: the lab id (one row per lab). */
  lab: string;
  labName: string;
  model: string;
  /** Your model id ('' for a rival row). */
  modelId: string;
  arena: number;
  you: boolean;
}

export interface BoardView {
  area: string;
  name: string;
  rows: BoardRowView[];
  /** Your rank (0 = not on the board) and days at #1. */
  rank: number;
  days: number;
}

export interface DotView {
  id: string;
  name: string;
  labName: string;
  price: number;
  /** Relative serving speed (fastest model = 1). */
  speed: number;
  ii: number;
  /** The player model it distilled, by name ('' for none). */
  straw: string;
  /** Your product (S6), with its share of its market. */
  you: boolean;
  share: number;
}

export interface RivalsView {
  boards: BoardView[];
  ii: number;
  version: number;
  lead: number;
  pressure: number;
  /** null until the `pareto` unlock. */
  pareto: DotView[] | null;
}

const round = (x: number, d = 2): number => Math.round(x * 10 ** d) / 10 ** d;

export function boardsOf(g: Game): BoardView[] {
  const t = g.content.tuning.rivals;
  if (!t) return [];
  const s = g.state.models;
  const out: BoardView[] = [];
  for (const a of g.content.areas) {
    if (!isUnlocked(g.state, a.unlock)) continue;
    const rows = leaderboard(s, a.id).map(
      (r): BoardRowView => ({
        lab: r.lab,
        labName: r.lab === YOU ? g.state.info.labName : (g.content.byId.rivals.get(r.lab)?.name ?? r.lab),
        model: r.name,
        modelId: r.lab === YOU ? r.model : '',
        arena: arenaScore(t, r.bench),
        you: r.lab === YOU,
      }),
    );
    if (rows.length === 0) continue;
    out.push({ area: a.id, name: a.name, rows, rank: g.stat(`lab.rank.${a.id}`), days: g.stat(`lab.no1Days.${a.id}`) });
  }
  return out;
}

/** Rival models in the index area that have a price, scored on today's index, then your priced products there. */
export function paretoOf(g: Game): DotView[] {
  const t = g.content.tuning.rivals;
  if (!t) return [];
  const s = g.state.models;
  const benches = indexBenches(g.content, s.bench, t.indexArea, t.indexSize);
  const day = g.state.time.day;
  const raw = (s.rivals[t.indexArea] ?? [])
    .filter((r) => r.price > 0)
    .map((r) => {
      const def = g.content.byId.rivals.get(r.lab);
      const straw = r.straw === '' ? '' : (s.list.find((m) => m.id === r.straw)?.name ?? r.straw);
      return {
        id: r.id,
        name: r.name,
        labName: def?.name ?? r.lab,
        price: rivalPrice(t, r, day),
        speed: tokensPerSec(1, r.capability, 1, def?.focus?.['speed'] ?? 0.2),
        ii: indexScore(t, benches, rivalContender(r, def, g.content)),
        straw,
        you: false,
        share: 0,
      };
    });
  const methods = g.content.tuning.models?.rlMethods ?? [];
  for (const p of s.products) {
    const m = s.list.find((x) => x.id === p.model && !x.retired);
    const f = s.flows.market.products.find((x) => x.id === p.id);
    if (!m || m.area !== t.indexArea || !f || !(f.price > 0)) continue;
    const speed = tokensPerSec(1, m.base.runC, g.content.byId.sizes.get(m.size)?.serveCost ?? 1, m.focus['speed'] ?? 0);
    raw.push({ id: p.id, name: p.name, labName: g.state.info.labName, price: f.price, speed, ii: indexScore(t, benches, modelContender(m, methods)), straw: '', you: true, share: Math.round(f.share * 1000) / 1000 });
  }
  const fastest = Math.max(...raw.map((d) => d.speed), 1e-300);
  return raw.map((d) => ({ ...d, price: round(d.price, 4), speed: round(d.speed / fastest, 4), ii: round(d.ii, 1) }));
}

export function rivalsView(g: Game): RivalsView {
  return {
    boards: boardsOf(g),
    ii: round(g.stat('lab.ii'), 1),
    version: g.stat('bench.version'),
    lead: g.stat('lab.leadAreas'),
    pressure: round(g.stat('talent.pressure'), 3),
    pareto: isUnlocked(g.state, 'pareto') ? paretoOf(g) : null,
  };
}

export type Axis = 'price' | 'speed';

/** Points for `paretoFront`: lower x is better, so the speed view negates speed. */
export const paretoPoints = (dots: readonly DotView[], axis: Axis): ParetoPoint[] => dots.map((d) => ({ x: axis === 'price' ? d.price : -d.speed, y: d.ii }));

/** Frontier indices and each dot's Δ to the frontier (≤ 0). */
export function frontierOf(dots: readonly DotView[], axis: Axis): { front: number[]; delta: number[] } {
  const pts = paretoPoints(dots, axis);
  const front = paretoFront(pts);
  return { front, delta: pts.map((p) => frontierDelta(pts, front, p)) };
}
