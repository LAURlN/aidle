/**
 * Lab › Frontier — Price & performance view data (pure selectors).
 * Compares all live player models (using live product price or estimated serving
 * price) and rival models in the selected area by price class, capability (C),
 * serving cost, and relative speed.
 */
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { frontierDelta, paretoFront, tokensPerSec, type ParetoPoint } from '#engine/systems/models/bench.ts';
import { benchCap } from '#engine/systems/models/formula.ts';
import { areaRefPrice, estimatedModelPrice, PRICE_CLASSES, PRICE_CLASS_LABEL, priceClassOf, type PriceClass } from '#engine/systems/models/pricing.ts';
import { rivalPrice } from '#engine/systems/models/rivals.ts';
import { frontierAreas, labVisual, type LabShape, type LabTone } from './data.ts';

export type FrontierPriceAxis = 'price' | 'speed';

export interface FrontierPricePoint {
  id: string;
  lab: string;
  labName: string;
  name: string;
  size: string;
  serveCost: number;
  bench: number;
  price: number;
  priceClass: PriceClass;
  priceClassLabel: string;
  estimated: boolean;
  speed: number;
  you: boolean;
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
  points: FrontierPricePoint[];
  labs: FrontierPriceLab[];
}

const round = (x: number, d = 2): number => Math.round(x * 10 ** d) / 10 ** d;

export function frontierPriceData(g: Game, areaFilter?: string | null): FrontierPriceData {
  const areas = frontierAreas(g);
  const area = areaFilter && areas.some((a) => a.id === areaFilter) ? areaFilter : (areas[0]?.id ?? 'vision');
  const areaName = g.content.byId.areas.get(area)?.name ?? area;
  const t = g.content.tuning.rivals;
  const refPrice = areaRefPrice(g.content, area);
  const s = g.state.models;
  const day = g.state.time.day;
  const serveEff = g.stat('serve.eff') || 1;
  const labOrder = new Map(g.content.rivals.map((def, idx) => [def.id, idx]));

  const raw: FrontierPricePoint[] = [];
  const labSeen = new Map<string, FrontierPriceLab>();

  // Player's live models in this area: use live product price if launched, else estimated serving price.
  for (const m of s.list) {
    if (m.retired || m.area !== area) continue;
    const sizeDef = g.content.byId.sizes.get(m.size);
    const liveProd = s.products.find((p) => p.model === m.id);
    const liveFlow = liveProd ? s.flows.market.products.find((f) => f.id === liveProd.id && f.price > 0) : undefined;
    const price = liveFlow ? liveFlow.price : estimatedModelPrice(g.content, m.area, m.size, m.focus, serveEff);
    const pc = priceClassOf(price, refPrice);
    const serveCost = sizeDef?.serveCost ?? 1;
    raw.push({
      id: `you-${m.id}`,
      lab: 'you',
      labName: g.state.info.labName,
      name: liveProd && liveFlow ? liveProd.name : m.name,
      size: sizeDef?.name ?? m.size,
      serveCost,
      bench: round(benchCap(m), 2),
      price,
      priceClass: pc,
      priceClassLabel: PRICE_CLASS_LABEL[pc],
      estimated: !liveFlow,
      speed: tokensPerSec(1, m.base.runC, serveCost, m.focus['speed'] ?? 0),
      you: true,
      distilled: m.teacher !== null,
      shape: m.teacher !== null ? 'youHollow' : 'you',
    });
  }

  // Current rival models in this area.
  const rivalPool = s.rivals[area as keyof typeof s.rivals] ?? [];
  const openArea = g.content.areas.some((a) => a.id === area && isUnlocked(g.state, a.unlock));
  if (t && (openArea || rivalPool.length > 0)) {
    for (const r of rivalPool) {
      const def = g.content.byId.rivals.get(r.lab);
      const vis = labVisual(r.lab, labOrder.get(r.lab) ?? 0);
      const price = r.price > 0 ? rivalPrice(t, r, day) : 0;
      const pc = priceClassOf(price > 0 ? price : refPrice, refPrice);
      if (!labSeen.has(r.lab)) {
        labSeen.set(r.lab, { id: r.lab, name: def?.name ?? r.lab, tone: vis.tone, shape: vis.shape });
      }
      raw.push({
        id: r.id,
        lab: r.lab,
        labName: def?.name ?? r.lab,
        name: r.name,
        size: '',
        serveCost: 1,
        bench: round(r.bench, 2),
        price,
        priceClass: pc,
        priceClassLabel: PRICE_CLASS_LABEL[pc],
        estimated: false,
        speed: tokensPerSec(1, r.capability, 1, def?.focus?.['speed'] ?? 0.2),
        you: false,
        distilled: false,
        tone: vis.tone,
        shape: vis.shape,
      });
    }
  }

  const fastest = Math.max(...raw.map((p) => p.speed), 1e-300);
  const points = raw.map((p) => ({
    ...p,
    price: round(p.price, 4),
    speed: round(p.speed / fastest, 4),
  }));
  const labs = [...labSeen.values()].toSorted((a, b) => (labOrder.get(a.id) ?? 999) - (labOrder.get(b.id) ?? 999));

  return { area, areaName, refPrice, points, labs };
}

/** Frontier indices, Δ capability to frontier (≤ 0), and #1 model id per price class. */
export function priceFrontierOf(
  points: readonly FrontierPricePoint[],
  axis: FrontierPriceAxis,
): { front: number[]; delta: number[]; bestByClass: Record<PriceClass, string | null> } {
  const pts: ParetoPoint[] = points.map((p) => ({ x: axis === 'price' ? p.price : -p.speed, y: p.bench }));
  const front = paretoFront(pts);
  const delta = pts.map((p) => frontierDelta(pts, front, p));
  const bestByClass: Record<PriceClass, string | null> = { economy: null, budget: null, standard: null, flagship: null };
  for (const pc of PRICE_CLASSES) {
    const top = points
      .filter((p) => p.price > 0 && p.priceClass === pc)
      .reduce<FrontierPricePoint | undefined>((b, p) => (!b || p.bench > b.bench ? p : b), undefined);
    bestByClass[pc] = top?.id ?? null;
  }
  return { front, delta, bestByClass };
}
