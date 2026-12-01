/**
 * Content definitions for S5 Data (GDD §2.5, §3.8, §5.8): data sources, Corpus
 * Garden combos and the data tuning. Re-exported through `content-m1.ts` and
 * `content.ts`, which content packs import.
 */
import type { Cond, Id } from './types.ts';

/**
 * How a source delivers tokens:
 * - `public`: free sets for vision runs; not part of the text corpus.
 * - `crawl`: the web, crawled in batches (GDD §3.8).
 * - `licence`: a recurring licence; each unit yields tokens per year and costs $ per year.
 * - `oneoff`: bought once, delivered at once.
 * - `optin`: a share of served tokens while the toggle is on.
 * - `synthetic`: made by training jobs (models) and handed over by request flag.
 */
export type DataSourceKind = 'public' | 'crawl' | 'licence' | 'oneoff' | 'optin' | 'synthetic';

/** A data source (GDD §5.8). */
export interface DataSourceDef {
  id: Id;
  name: string;
  /** Short garden label (1–3 characters), shown on its plots next to the name. */
  short: string;
  kind: DataSourceKind;
  /** Fractional calendar year it becomes available. */
  fromYear: number;
  /** Token quality; the corpus quality is the token-weighted mean. */
  quality: number;
  /** Garden tag that combos match ("code", "science"). Defaults to the id. */
  tag?: string;
  /** Licence: tokens per in-game year per unit. */
  yieldPerYear?: number;
  /** Licence: $ per in-game year per unit. */
  costPerYear?: number;
  /** One-off: tokens delivered and the price paid. */
  tokens?: number;
  price?: number;
  /** Most licence units or one-off purchases held at once (default 1 for one-offs, unlimited for licences). */
  maxUnits?: number;
  /** Most garden plots this source takes; later batches join the plots it has. Default: one per unit. */
  maxPlots?: number;
  /** Counts toward `data.scrapedShare` (lawsuits). */
  scraped?: boolean;
  /** Extra condition to offer it (a research flag, a launch). */
  when?: Cond;
  /** Fit bonuses while held, published as `data.fit.<key>` (GDD §5.8: coding fit +0.1). */
  fit?: Record<Id, number>;
  description?: string;
}

/**
 * A Corpus Garden combo (GDD §3.8): two orthogonally adjacent, weed-free plots
 * whose tags match. `'*'` matches any plot. Each matching pair counts once.
 */
export interface GardenComboDef {
  id: Id;
  name: string;
  tags: [string, string];
  /** Added to `data.quality` per pair. */
  quality?: number;
  /** Yield bonus for both plots of the pair (0.2 = +20 %). */
  yieldBonus?: number;
  /** Fit bonuses per pair, published as `data.fit.<key>`. */
  fit?: Record<Id, number>;
}

/** Data tuning (GDD §2.5, §3.8). Year tables are curves. */
export interface DataDef {
  /** Resources: cash pays for data; `fresh` and `seen` are the token stocks (owner answer #5). */
  cash: Id;
  fresh: Id;
  seen: Id;
  /** Reused tokens count at this weight toward a run's need. */
  reusedWeight: number;
  /** Unlock that opens text data (crawls and licences). */
  textUnlock: Id;
  /** Unlock that shows the Corpus Garden. Plots are placed and work before it. */
  gardenUnlock: Id;
  crawl: {
    source: Id;
    /** Curve: tokens on the web by year. Remaining = stock − crawled. */
    stockCurve: Id;
    days: number;
    /** Largest share of what remains one crawl may take. */
    maxShare: number;
    pricePerToken: number;
    /** Share choices offered in the UI. */
    choices: number[];
  };
  synthetic: {
    source: Id;
    /** Tokens per FLOP of a synthetic-data job (models runs the job). */
    tokensPerFlop: number;
    /** A teacher's benchmark capability must be at least the bar minus this. */
    teacherBarGap: number;
    /** Above this share of the corpus, quality × (1 − (share − freeShare)). */
    freeShare: number;
  };
  optIn: {
    source: Id;
    /** Share of served tokens (`users.tokens`, per year) kept as data. */
    share: number;
    /** Heat per in-game year while on (a request flag the world system consumes). */
    heatPerYear: number;
    /** When the toggle is offered. */
    when: Cond;
  };
  garden: {
    cols: number;
    rows: number;
    combos: GardenComboDef[];
    /** Tag that breeds weeds when two plots of it touch. */
    weedTag: string;
    /** Hazard per in-game year per touching pair. */
    weedSpawnPerYear: number;
    /** Hazard per in-game year per weed to spread to a neighbouring plot. */
    weedSpreadPerYear: number;
    /** Quality lost per weed. */
    weedQuality: number;
    /** Pulling costs one month of the plot's licence, at least this. */
    pullMin: number;
  };
}
