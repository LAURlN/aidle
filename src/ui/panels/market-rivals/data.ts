/**
 * Market › Rivals view data: pure functions of the game, flattened to plain
 * JSON so `useView` can compare them as strings. [NEON] copy is placeholder.
 */
import type { AreaId } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { arenaScore, indexBenches, indexScore, modelContender, paretoFront, rivalContender, tokensPerSec, frontierDelta, type ParetoPoint } from '#engine/systems/models/bench.ts';
import { sizeProfile } from '#engine/systems/models/params.ts';
import { effectiveModelPrice, liveProductPrice, PRICE_CLASS_LABEL, priceClassOf, type PriceClass } from '#engine/systems/models/pricing.ts';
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
  /** Player model id ('' for rivals), used to open model details from the Pareto table. */
  modelId?: string;
  name: string;
  labName: string;
  /** Size class name for player models (Nano, Mini, Pro, Ultra), omitted or empty for rivals. */
  size?: string;
  price: number;
  priceClass: PriceClass;
  priceClassLabel: string;
  /** True when the price is an estimated serving price for an unlaunched trained model. */
  estimated?: boolean;
  /** Relative serving speed (fastest model = 1). */
  speed: number;
  ii: number;
  /** The player model it distilled, by name ('' for none). */
  straw: string;
  /** Your product or trained model, with its share of its market. */
  you: boolean;
  share: number;
}

export interface ParetoAreaView {
  area: string;
  name: string;
  refPrice: number;
  dots: DotView[];
  /** Your best live model's benchmark score in this area (0 if none). */
  youBest: number;
  /** True when this area is the main Intelligence Index area. */
  isIndex: boolean;
}

export interface RivalsView {
  boards: BoardView[];
  ii: number;
  version: number;
  lead: number;
  pressure: number;
  /** null until the `pareto` unlock (priced dots in the index area). */
  pareto: DotView[] | null;
  /** null until the `pareto` unlock (one Pareto view per open model area). */
  paretoAreas: ParetoAreaView[] | null;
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

/** Rival models in `area` plus your live products (and unlaunched models when `!pricedOnly`), scored on the area's newest benchmarks. */
export function paretoOf(g: Game, area?: AreaId, pricedOnly = true): DotView[] {
  const t = g.content.tuning.rivals;
  if (!t) return [];
  const target = area ?? t.indexArea;
  const s = g.state.models;
  const refPrice = t.refPrice[target] ?? 1;
  const active = indexBenches(g.content, s.bench, target, t.indexSize);
  const benches = active.length > 0 ? active : g.content.benchmarks.filter((b) => b.area === target).slice(0, t.indexSize);
  const day = g.state.time.day;
  const raw: DotView[] = (s.rivals[target] ?? [])
    .filter((r) => !pricedOnly || r.price > 0)
    .map((r) => {
      const def = g.content.byId.rivals.get(r.lab);
      const straw = r.straw === '' ? '' : (s.list.find((m) => m.id === r.straw)?.name ?? r.straw);
      const price = r.price > 0 ? rivalPrice(t, r, day) : 0;
      const pc = priceClassOf(price > 0 ? price : refPrice, refPrice);
      return {
        id: r.id,
        name: r.name,
        labName: def?.name ?? r.lab,
        price,
        priceClass: pc,
        priceClassLabel: PRICE_CLASS_LABEL[pc],
        speed: tokensPerSec(1, r.capability, 1, def?.focus?.['speed'] ?? 0.2),
        ii: indexScore(t, benches, rivalContender(r, def, g.content)),
        straw,
        you: false,
        share: 0,
      };
    });
  const methods = g.content.tuning.models?.rlMethods ?? [];
  const launchedModelIds = new Set<string>();
  for (const p of s.products) {
    const m = s.list.find((x) => x.id === p.model && !x.retired);
    const f = s.flows.market.products.find((x) => x.id === p.id);
    const livePrice = liveProductPrice(g.content, p) || f?.price || 0;
    if (!m || m.area !== target || (!f && !(livePrice > 0)) || (pricedOnly && !(livePrice > 0))) continue;
    launchedModelIds.add(m.id);
    const sp = sizeProfile(m.size, m.paramsB ?? 0, g.content.byId.sizes);
    const speed = tokensPerSec(1, m.base.runC, sp.serveCost, m.focus['speed'] ?? 0);
    const pc = priceClassOf(livePrice > 0 ? livePrice : refPrice, refPrice);
    raw.push({
      id: p.id,
      modelId: m.id,
      name: p.name,
      labName: g.state.info.labName,
      size: sp.label,
      price: livePrice,
      priceClass: pc,
      priceClassLabel: PRICE_CLASS_LABEL[pc],
      speed,
      ii: indexScore(t, benches, modelContender(m, methods)),
      straw: '',
      you: true,
      share: Math.round((f?.share ?? 0) * 1000) / 1000,
    });
  }
  if (!pricedOnly) {
    const serveEff = g.stat('serve.eff') || 1;
    for (const m of s.list) {
      if (m.retired || m.internal || m.area !== target || launchedModelIds.has(m.id)) continue;
      const sp = sizeProfile(m.size, m.paramsB ?? 0, g.content.byId.sizes);
      const { price: est, estimated } = effectiveModelPrice(g.content, m, s, serveEff);
      const pc = priceClassOf(est, refPrice);
      raw.push({
        id: `model-${m.id}`,
        modelId: m.id,
        name: m.name,
        labName: g.state.info.labName,
        size: sp.label,
        price: est,
        priceClass: pc,
        priceClassLabel: PRICE_CLASS_LABEL[pc],
        estimated,
        speed: tokensPerSec(1, m.base.runC, sp.serveCost, m.focus['speed'] ?? 0, serveEff),
        ii: indexScore(t, benches, modelContender(m, methods)),
        straw: '',
        you: true,
        share: 0,
      });
    }
  }
  const fastest = Math.max(...raw.map((d) => d.speed), 1e-300);
  return raw.map((d) => ({ ...d, price: round(d.price, 4), speed: round(d.speed / fastest, 4), ii: round(d.ii, 1) }));
}

/** One Pareto dataset per open model area (Vision, Text, Image). */
export function paretoAreasOf(g: Game): ParetoAreaView[] {
  const t = g.content.tuning.rivals;
  if (!t) return [];
  const s = g.state.models;
  const methods = g.content.tuning.models?.rlMethods ?? [];
  const out: ParetoAreaView[] = [];
  for (const a of g.content.areas) {
    if (!isUnlocked(g.state, a.unlock)) continue;
    const active = indexBenches(g.content, s.bench, a.id, t.indexSize);
    const benches = active.length > 0 ? active : g.content.benchmarks.filter((b) => b.area === a.id).slice(0, t.indexSize);
    const bestModel = s.list
      .filter((m) => !m.retired && m.area === a.id)
      .reduce<number>((best, m) => Math.max(best, indexScore(t, benches, modelContender(m, methods))), 0);
    out.push({
      area: a.id,
      name: a.name,
      refPrice: t.refPrice[a.id] ?? 1,
      dots: paretoOf(g, a.id, false),
      youBest: round(bestModel, 1),
      isIndex: a.id === t.indexArea,
    });
  }
  return out;
}

export function rivalsView(g: Game): RivalsView {
  const gate = g.content.tuning.rivals?.gates.pareto ?? 'pareto';
  const paretoOpen = isUnlocked(g.state, gate) || isUnlocked(g.state, 'pareto');
  return {
    boards: boardsOf(g),
    ii: round(g.stat('lab.ii'), 1),
    version: g.stat('bench.version'),
    lead: g.stat('lab.leadAreas'),
    pressure: round(g.stat('talent.pressure'), 3),
    pareto: paretoOpen ? paretoOf(g) : null,
    paretoAreas: paretoOpen ? paretoAreasOf(g) : null,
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
