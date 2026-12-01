/**
 * Model efficiency, estimated serving price, and price-class tiering (owner, 2026-12-01).
 * Pure helpers used by Lab › Training previews, Lab › Models cards, Lab › Frontier
 * price-vs-performance charts, and Market › Rivals Pareto views.
 */
import type { Content } from '#engine/core/content.ts';
import type { AreaId } from '#engine/core/types.ts';

export type PriceClass = 'economy' | 'budget' | 'standard' | 'flagship';

export const PRICE_CLASSES: readonly PriceClass[] = ['economy', 'budget', 'standard', 'flagship'];

export const PRICE_CLASS_LABEL: Readonly<Record<PriceClass, string>> = {
  economy: 'Economy',
  budget: 'Budget',
  standard: 'Standard',
  flagship: 'Flagship',
};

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
): number {
  const ref = areaRefPrice(content, area);
  const serveCost = content.byId.sizes.get(size)?.serveCost ?? 1;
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
