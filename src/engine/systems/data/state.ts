/**
 * Data slice (GDD §3.8). Flat records so hydration stays simple. Days are
 * absolute in-game days. The fresh and reused token stocks are core resources
 * (`data`, `data_seen`): models spends them directly when a run starts.
 */
import type { Content } from '#engine/core/content.ts';
import type { Id } from '#engine/core/types.ts';

/** A crawl on its way. Its tokens are reserved from the web when ordered. */
export interface Crawl {
  arriveDay: number;
  tokens: number;
}

/**
 * One Corpus Garden cell. `source` '' is an empty cell (hydration turns a
 * null list item into the template, so empty is explicit). A weed sits on a
 * plot, zeroes it and costs quality until pulled.
 */
export interface Plot {
  source: Id;
  weed: boolean;
}

/**
 * Flow cache (decisions D17): values that depend on stats or the date,
 * computed in `tick` and published through `modifiers()`. Never read by
 * other systems.
 */
export interface DataFlows {
  /** Tokens per year from opt-in (reads `users.tokens`). */
  optIn: number;
  /** Fresh + reused × weight, and the next run's shortfall against it. */
  have: number;
  shortfall: number;
  /** Tokens left on the web this year (stock − crawled). */
  webRemaining: number;
  /** Corpus mix: token-weighted mean quality (1 when empty), synthetic and scraped shares. */
  mean: number;
  synthShare: number;
  scrapedShare: number;
}

export interface DataState {
  /** Tokens taken from the web, including crawls still on their way. */
  crawled: number;
  crawls: Crawl[];
  /** Licence units and one-off purchases held, per source. */
  licences: Record<Id, number>;
  /** Tokens acquired per source this playthrough (the corpus mix behind quality). */
  corpus: Record<Id, number>;
  optIn: boolean;
  /** cols × rows cells, row by row. */
  garden: Plot[];
  flows: DataFlows;
}

export const CRAWL_TEMPLATE: Crawl = { arriveDay: 0, tokens: 0 };
export const PLOT_TEMPLATE: Plot = { source: '', weed: false };

export const emptyPlot = (): Plot => ({ source: '', weed: false });
export const emptyFlows = (): DataFlows => ({ optIn: 0, have: 0, shortfall: 0, webRemaining: 0, mean: 1, synthShare: 0, scrapedShare: 0 });

export const gardenSize = (content: Content): number => {
  const g = content.tuning.data?.garden;
  return g ? Math.max(0, g.cols * g.rows) : 0;
};

export function initData(content: Content): DataState {
  return {
    crawled: 0,
    crawls: [],
    licences: {},
    corpus: {},
    optIn: false,
    garden: Array.from({ length: gardenSize(content) }, emptyPlot),
    flows: emptyFlows(),
  };
}
