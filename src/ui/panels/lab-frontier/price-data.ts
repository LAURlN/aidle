/**
 * Lab › Frontier — Artificial Analysis Index & scatter view data (pure selectors).
 * Excludes retired models: compares only current live player models and current
 * rival releases on Total Artificial Intelligence Index (0–100), specialization
 * sub-indices (General, Coding, Creative, Fast), blended price ($/M), output
 * speed (tok/s), latency (TTFT s), value (Index/$), and cumulative dynamic
 * price-class winners ("at or under" budget caps).
 */
import type { BenchmarkDef } from '#engine/core/content.ts';
import type { AreaId } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { areaIndexBenches, benchScore, frontierDelta, indexScore, modelContender, paretoFront, rivalContender, tokensPerSec, type Contender, type ParetoPoint } from '#engine/systems/models/bench.ts';
import { benchCap } from '#engine/systems/models/formula.ts';
import { modelTokenEfficiency, sizeProfile } from '#engine/systems/models/params.ts';
import { areaRefPrice, bestAtOrUnderClasses, effectiveModelPrice, PRICE_CLASS_LABEL, priceClassOf, type PriceClass } from '#engine/systems/models/pricing.ts';
import { rivalPrice } from '#engine/systems/models/rivals.ts';
import { frontierAreas, labVisual, type LabShape, type LabTone } from './data.ts';

export type FrontierPriceAxis = 'price' | 'speed';
export type AAMetric = 'total' | 'general' | 'coding' | 'creative' | 'fast' | 'value';

export interface FrontierPricePoint {
  id: string;
  /** Player model id ('' for rivals), used to open model details from chart tooltips & tables. */
  modelId: string;
  lab: string;
  labName: string;
  name: string;
  size: string;
  serveCost: number;
  /** Raw benchmark capability (log10 C-equivalent). */
  bench: number;
  /** Total Artificial Intelligence Index (0–100) for the active area. */
  aiIndex: number;
  /** Specialization sub-indices (0–100), null when this area has no benchmark on that axis. */
  sub: {
    general: number | null;
    coding: number | null;
    creative: number | null;
    fast: number | null;
  };
  price: number;
  /** Token efficiency multiplier (higher = fewer tokens per task). */
  tokenEff: number;
  /** Effective price per task (list price ÷ tokenEff). */
  taskPrice: number;
  priceClass: PriceClass;
  priceClassLabel: string;
  estimated: boolean;
  /** Relative serving speed (fastest = 1). */
  speed: number;
  /** Realistic output speed in tokens/sec on reference inference hardware. */
  tps: number;
  /** Estimated time-to-first-token latency in seconds. */
  ttft: number;
  /** Intelligence points per $1/M tokens (0 when unpriced). */
  value: number;
  you: boolean;
  internal: boolean;
  distilled: boolean;
  tone?: LabTone;
  shape: LabShape | 'you' | 'youHollow';
}

export interface FrontierPriceLab {
  id: string;
  name: string;
  tone: LabTone;
  shape: LabShape;
}

export interface FrontierPriceData {
  area: string;
  areaName: string;
  refPrice: number;
  version: number;
  points: FrontierPricePoint[];
  labs: FrontierPriceLab[];
}

const round = (x: number, d = 2): number => Math.round(x * 10 ** d) / 10 ** d;

function axisBenches(g: Game, area: AreaId, axes: readonly string[]): BenchmarkDef[] {
  const pool = g.content.benchmarks.filter((b) => b.area === area && axes.includes(b.axis));
  if (pool.length === 0) return [];
  const s = g.state.models.bench;
  const on = pool.filter((b) => s.on[b.id] !== undefined);
  const live = on.filter((b) => s.off[b.id] === undefined);
  if (live.length > 0) return live;
  if (on.length > 0) return on.slice(-2);
  return [pool[0]!];
}

function meanBench(g: Game, benches: readonly BenchmarkDef[], c: Contender): number | null {
  const rt = g.content.tuning.rivals;
  if (!rt || benches.length === 0) return null;
  return round(benches.reduce((acc, b) => acc + benchScore(rt, b, c), 0) / benches.length, 1);
}

/** Realistic Artificial Analysis output speed (tok/s) driven by size, speed focus, serve efficiency, and gentle capability scale. */
function displayTps(cap: number, areaBar: number, serveCost: number, speedShare: number, serveEff: number): number {
  const scaleDrag = 10 ** (0.08 * Math.max(-2, Math.min(4, cap - (areaBar || cap))));
  const focusFactor = 1 - 0.55 * Math.min(1, Math.max(0, speedShare));
  const raw = 120 / (Math.max(0.04, serveCost) * focusFactor * Math.max(0.08, serveEff) * scaleDrag);
  return Math.max(10, Math.min(2500, Math.round(raw)));
}

function displayTtft(serveCost: number, speedShare: number, serveEff: number): number {
  const raw = 0.38 * Math.sqrt(Math.max(0.05, serveCost)) * (1 - 0.45 * Math.min(1, Math.max(0, speedShare))) * Math.sqrt(Math.max(0.1, serveEff));
  return Math.max(0.06, Math.min(3.5, round(raw, 2)));
}

export function frontierPriceData(g: Game, areaFilter?: string | null): FrontierPriceData {
  const areas = frontierAreas(g);
  const area = (areaFilter && areas.some((a) => a.id === areaFilter) ? areaFilter : (areas.find((a) => a.id === 'text')?.id ?? areas[0]?.id ?? 'vision')) as AreaId;
  const areaName = g.content.byId.areas.get(area)?.name ?? area;
  const t = g.content.tuning.rivals;
  const refPrice = areaRefPrice(g.content, area);
  const s = g.state.models;
  const day = g.state.time.day;
  const serveEff = g.stat('serve.eff') || 1;
  const labTokEff = g.content.byId.stats.has('token.eff') ? g.stat('token.eff') || 1 : 1;
  const methods = g.content.tuning.models?.rlMethods ?? [];
  const labOrder = new Map(g.content.rivals.map((def, idx) => [def.id, idx]));

  const totalBenches = areaIndexBenches(g.content, s.bench, area);
  const genB = axisBenches(g, area, ['reasoning']);
  const codeB = axisBenches(g, area, ['coding', 'agentic']);
  const creB = axisBenches(g, area, ['creative']);
  const fastB = axisBenches(g, area, ['speed']);

  const raw: (FrontierPricePoint & { rawSpeed: number; speedShare: number })[] = [];
  const labSeen = new Map<string, FrontierPriceLab>();

  // Only current LIVE (non-retired) player models compete on the current Artificial Analysis Index.
  for (const m of s.list) {
    if (m.retired || m.area !== area) continue;
    const sp = sizeProfile(m.size, m.paramsB ?? 0, g.content.byId.sizes);
    const liveProd = s.products.find((p) => p.model === m.id);
    const liveFlow = liveProd ? s.flows.market.products.find((f) => f.id === liveProd.id && f.price > 0) : undefined;
    const { price, estimated } = effectiveModelPrice(g.content, m, s, serveEff);
    const serveCost = sp.serveCost;
    const speedShare = m.focus['speed'] ?? 0;
    const tokenEff = modelTokenEfficiency(m.size, m.paramsB ?? 0, speedShare, labTokEff, g.content.byId.sizes);
    const taskPrice = price > 0 ? round(price / tokenEff, 4) : 0;
    const pc = priceClassOf(taskPrice > 0 ? taskPrice : price, refPrice);
    const contender = modelContender(m, methods);
    const aiIndex = t && totalBenches.length > 0 ? round(indexScore(t, totalBenches, contender), 1) : round(benchCap(m), 1);
    raw.push({
      id: `you-${m.id}`,
      modelId: m.id,
      lab: 'you',
      labName: g.state.info.labName,
      name: liveProd && liveFlow ? liveProd.name : m.name,
      size: sp.label,
      serveCost,
      bench: round(benchCap(m), 2),
      aiIndex,
      sub: {
        general: meanBench(g, genB, contender),
        coding: meanBench(g, codeB, contender),
        creative: meanBench(g, creB, contender),
        fast: meanBench(g, fastB, contender),
      },
      price,
      tokenEff,
      taskPrice,
      priceClass: pc,
      priceClassLabel: PRICE_CLASS_LABEL[pc],
      estimated,
      speed: 1,
      rawSpeed: tokensPerSec(1, m.base.runC, serveCost, speedShare, serveEff),
      speedShare,
      tps: 100,
      ttft: displayTtft(serveCost, speedShare, serveEff),
      value: taskPrice > 0 ? round(aiIndex / taskPrice, 1) : 0,
      you: true,
      internal: m.internal,
      distilled: m.teacher !== null,
      shape: m.internal || m.teacher !== null ? 'youHollow' : 'you',
    });
  }

  // Current rival models in this area.
  const rivalPool = s.rivals[area] ?? [];
  const openArea = g.content.areas.some((a) => a.id === area && isUnlocked(g.state, a.unlock));
  if (t && (openArea || rivalPool.length > 0)) {
    for (const r of rivalPool) {
      const def = g.content.byId.rivals.get(r.lab);
      const vis = labVisual(r.lab, labOrder.get(r.lab) ?? 0);
      const price = r.price > 0 ? rivalPrice(t, r, day) : 0;
      const pc = priceClassOf(price > 0 ? price : refPrice, refPrice);
      const speedShare = def?.focus?.['speed'] ?? 0.2;
      const contender = rivalContender(r, def, g.content);
      const aiIndex = totalBenches.length > 0 ? round(indexScore(t, totalBenches, contender), 1) : round(r.bench, 1);
      if (!labSeen.has(r.lab)) {
        labSeen.set(r.lab, { id: r.lab, name: def?.name ?? r.lab, tone: vis.tone, shape: vis.shape });
      }
      raw.push({
        id: r.id,
        modelId: '',
        lab: r.lab,
        labName: def?.name ?? r.lab,
        name: r.name,
        size: '',
        serveCost: 1,
        bench: round(r.bench, 2),
        aiIndex,
        sub: {
          general: meanBench(g, genB, contender),
          coding: meanBench(g, codeB, contender),
          creative: meanBench(g, creB, contender),
          fast: meanBench(g, fastB, contender),
        },
        price,
        tokenEff: 1,
        taskPrice: round(price, 4),
        priceClass: pc,
        priceClassLabel: PRICE_CLASS_LABEL[pc],
        estimated: false,
        speed: 1,
        rawSpeed: tokensPerSec(1, r.capability, 1, speedShare),
        speedShare,
        tps: 100,
        ttft: displayTtft(1, speedShare, 1),
        value: price > 0 ? round(aiIndex / price, 1) : 0,
        you: false,
        internal: false,
        distilled: false,
        tone: vis.tone,
        shape: vis.shape,
      });
    }
  }

  const fastest = Math.max(...raw.map((p) => p.rawSpeed), 1e-300);
  const areaBar = s.flows.bar[area] ?? 20;
  const points: FrontierPricePoint[] = raw.map(({ rawSpeed, speedShare, ...p }) => ({
    ...p,
    price: round(p.price, 4),
    speed: round(rawSpeed / fastest, 4),
    tps: displayTps(p.bench, areaBar, p.serveCost, speedShare, p.you ? serveEff : (s.rivalLabs?.[p.lab]?.serveEff ?? 1)),
  }));
  const labs = [...labSeen.values()].toSorted((a, b) => (labOrder.get(a.id) ?? 999) - (labOrder.get(b.id) ?? 999));

  return { area, areaName, refPrice, version: g.stat('bench.version'), points, labs };
}

/**
 * Frontier indices, Δ score to frontier (≤ 0), and cumulative dynamic best-in-class
 * winners ("at or under" each price tier, so a cheaper smarter model wins higher tiers too).
 */
export function priceFrontierOf(
  points: readonly FrontierPricePoint[],
  axis: FrontierPriceAxis,
  refPrice = 1,
  useCap = false,
): { front: number[]; delta: number[]; bestByClass: Record<PriceClass, string | null> } {
  const scoreOf = (p: FrontierPricePoint): number => (useCap ? p.bench : p.aiIndex);
  const pts: ParetoPoint[] = points.map((p) => ({ x: axis === 'price' ? p.taskPrice : -p.tps, y: scoreOf(p) }));
  const front = paretoFront(pts);
  const delta = pts.map((p) => frontierDelta(pts, front, p));
  const bestByClass = bestAtOrUnderClasses(
    points.map((p) => ({ id: p.id, price: p.taskPrice, p })),
    refPrice,
    (x) => scoreOf(x.p),
  );
  return { front, delta, bestByClass };
}
