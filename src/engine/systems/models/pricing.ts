/**
 * Model efficiency, estimated serving price, and price-class tiering (owner, 2026-12-01).
 * Pure helpers used by Lab › Training previews, Lab › Models cards, Lab › Frontier
 * price-vs-performance charts, and Market › Rivals Pareto views.
 */
import type { Content } from '#engine/core/content.ts';
import type { AreaId } from '#engine/core/types.ts';
import { sizeProfile } from './params.ts';
import type { ModelEntry, ModelsState } from './state.ts';

export type PriceClass = 'economy' | 'budget' | 'standard' | 'flagship';

export const PRICE_CLASSES: readonly PriceClass[] = ['economy', 'budget', 'standard', 'flagship'];

export const PRICE_CLASS_LABEL: Readonly<Record<PriceClass, string>> = {
  economy: 'Economy',
  budget: 'Budget',
  standard: 'Standard',
  flagship: 'Flagship',
};

/** Listed price multiplier (× area refPrice) when deliberately releasing a model into a chosen price class. */
export const PRICE_CLASS_MULT: Readonly<Record<PriceClass, number>> = {
  economy: 0.15,
  budget: 0.4,
  standard: 1.0,
  flagship: 2.5,
};

/** Public $/M tokens price when releasing a model in `area` at `tier`. */
export function priceForClass(content: Content, area: string, tier: PriceClass): number {
  return Math.max(0.01, Math.round(areaRefPrice(content, area) * PRICE_CLASS_MULT[tier] * 10000) / 10000);
}

/** Direct $/M price for a live product (never lags behind `flows.market` when paused). */
export function liveProductPrice(content: Content, p: Pick<ModelsState['products'][number], 'form' | 'price' | 'customPrice'>): number {
  const form = content.byId.launchOptions.get(p.form);
  if (!form || form.licence) return 0;
  if (p.customPrice > 0) return p.customPrice;
  const firstSeg = Object.keys(form.fit ?? {})[0];
  const pref = (firstSeg ? content.byId.segments.get(firstSeg)?.pref : undefined) ?? 1;
  return (content.byId.launchOptions.get(p.price)?.mult ?? 1) * pref;
}

/**
 * Effective price of a player model: live launched product price first, then
 * explicit release price if set by the player, else estimated serving price.
 */
export function effectiveModelPrice(
  content: Content,
  m: Pick<ModelEntry, 'id' | 'area' | 'size' | 'focus' | 'releasePrice'> & { paramsB?: number },
  s: Pick<ModelsState, 'products' | 'flows'>,
  serveEff = 1,
): { price: number; estimated: boolean } {
  const liveProd = s.products.find((p) => p.model === m.id);
  if (liveProd) {
    const direct = liveProductPrice(content, liveProd);
    if (direct > 0) return { price: direct, estimated: false };
    const liveFlow = s.flows.market.products.find((f) => f.id === liveProd.id && f.price > 0);
    if (liveFlow) return { price: liveFlow.price, estimated: false };
  }
  if (m.releasePrice > 0) return { price: m.releasePrice, estimated: false };
  return { price: estimatedModelPrice(content, m.area, m.size, m.focus, serveEff, m.paramsB ?? 0), estimated: true };
}

/** Upper price ceiling (× area refPrice) for each cumulative budget tier. */
export const PRICE_CLASS_CAP: Readonly<Record<PriceClass, number>> = {
  economy: 0.25,
  budget: 0.65,
  standard: 1.5,
  flagship: Infinity,
};

/** True when a priced model qualifies for `tier` (its price is at or under `tier`'s ceiling). */
export function withinPriceClass(price: number, refPrice: number, tier: PriceClass): boolean {
  if (!(price > 0)) return false;
  const ref = refPrice > 0 ? refPrice : 1;
  return price <= ref * PRICE_CLASS_CAP[tier] + 1e-9;
}

/**
 * Dynamic cumulative best-in-class winner for each price tier:
 * the highest-scoring model whose price is AT OR UNDER that tier's ceiling.
 * A cheaper model that outperforms every costlier model wins the higher tier too.
 */
export function bestAtOrUnderClasses<T extends { id: string; price: number }>(
  items: readonly T[],
  refPrice: number,
  scoreOf: (item: T) => number,
): Record<PriceClass, string | null> {
  const out: Record<PriceClass, string | null> = { economy: null, budget: null, standard: null, flagship: null };
  for (const tier of PRICE_CLASSES) {
    let best: T | undefined;
    let bestScore = -Infinity;
    for (const item of items) {
      if (!withinPriceClass(item.price, refPrice, tier)) continue;
      const sc = scoreOf(item);
      if (!best || sc > bestScore || (sc === bestScore && item.price < best.price)) {
        best = item;
        bestScore = sc;
      }
    }
    out[tier] = best?.id ?? null;
  }
  return out;
}

/** Short label for the price tiers a model currently leads (e.g. "≤ Economy–Standard" or "Flagship"). */
export function wonClassesLabel(id: string, bestByClass: Readonly<Record<PriceClass, string | null>>): string {
  const won = PRICE_CLASSES.filter((c) => bestByClass[c] === id);
  if (won.length === 0) return '';
  if (won.length === 1) return won[0] === 'flagship' ? 'Best overall' : `Best ≤ ${PRICE_CLASS_LABEL[won[0]!]}`;
  const first = PRICE_CLASS_LABEL[won[0]!];
  const last = won.at(-1) === 'flagship' ? 'Overall' : PRICE_CLASS_LABEL[won.at(-1)!];
  return `Best ${first}–${last}`;
}

/** Reference price per million tokens for a model area (falls back to 1). */
export function areaRefPrice(content: Content, area: string): number {
  return content.tuning.rivals?.refPrice[area as AreaId] ?? 1;
}

/**
 * Estimated competitive price per million tokens for a model based on its area's
 * reference price, size serving multiplier, speed focus, and lab `serve.eff`.
 */
export function estimatedModelPrice(
  content: Content,
  area: string,
  size: string,
  focus: Readonly<Record<string, number>>,
  serveEff = 1,
  paramsB = 0,
): number {
  const ref = areaRefPrice(content, area);
  const serveCost = sizeProfile(size, paramsB, content.byId.sizes).serveCost;
  const speedShare = Math.min(1, Math.max(0, focus['speed'] ?? 0));
  const speedFactor = 1 - 0.5 * speedShare;
  const eff = Math.max(0.05, Number.isFinite(serveEff) ? serveEff : 1);
  return Math.max(0.01, ref * serveCost * speedFactor * eff);
}

/** Classifies a price per M tokens into Economy / Budget / Standard / Flagship relative to the area's refPrice. */
export function priceClassOf(price: number, refPrice: number): PriceClass {
  const ref = refPrice > 0 ? refPrice : 1;
  const ratio = price / ref;
  if (ratio <= 0.25) return 'economy';
  if (ratio <= 0.65) return 'budget';
  if (ratio <= 1.5) return 'standard';
  return 'flagship';
}
