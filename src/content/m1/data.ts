/**
 * Data (GDD §2.5, §3.8, §5.8; slice S5): the token stocks, sources, web
 * crawls, licences, synthetic data, quality and the Corpus Garden. Every rate
 * is per in-game year; durations are in-game days.
 *
 * [NEON] every name, label and text in this file is a placeholder.
 */
import type { CurveDef, DataDef, DataSourceDef, PanelDef, ResourceDef, StatDef, UnlockDef } from '#engine/core/content.ts';

/** Fresh tokens are consumed by training; reused ones count at ¼ (owner answer #5). */
export const dataResources: ResourceDef[] = [
  { id: 'data', name: 'Data', unit: 'tokens', hud: 3, reveal: { unlocked: 'text_area' } },
  { id: 'data_seen', name: 'Reused data', unit: 'tokens' },
];

export const dataSources: DataSourceDef[] = [
  { id: 'public_sets', name: 'Public datasets', short: 'Pub', kind: 'public', fromYear: 2012, quality: 1, description: 'Free image sets. Vision runs need nothing else.' },
  { id: 'web_crawl', name: 'Web crawl', short: 'W', kind: 'crawl', tag: 'web', fromYear: 2012, quality: 0.9, scraped: true, maxPlots: 4, description: 'Cheap and plentiful. The web grows each year; crawled text is gone.' },
  { id: 'code_repos', name: 'Code repositories', short: 'C', kind: 'licence', tag: 'code', fromYear: 2019, quality: 1.1, yieldPerYear: 2e11, costPerYear: 1.5e7, fit: { coding: 0.1 } },
  { id: 'forum_licence', name: 'Forum archive', short: 'F', kind: 'licence', tag: 'forum', fromYear: 2019, quality: 1.15, yieldPerYear: 3e11, costPerYear: 2e7 },
  { id: 'news_licence', name: 'News archive', short: 'N', kind: 'licence', tag: 'news', fromYear: 2020, quality: 1.2, yieldPerYear: 1e11, costPerYear: 3e7 },
  { id: 'science_licence', name: 'Science journals', short: 'S', kind: 'licence', tag: 'science', fromYear: 2020, quality: 1.2, yieldPerYear: 1e11, costPerYear: 2.5e7 },
  { id: 'book_scans', name: 'Book scans', short: 'B', kind: 'oneoff', tag: 'books', fromYear: 2021, quality: 1.25, tokens: 5e11, price: 3e8, maxUnits: 1 },
  { id: 'user_optin', name: 'User opt-in', short: 'U', kind: 'optin', tag: 'users', fromYear: 2012, quality: 1, description: 'A share of what users send. Raises Heat while on.' },
  { id: 'synthetic', name: 'Synthetic data', short: 'Syn', kind: 'synthetic', tag: 'synthetic', fromYear: 2012, quality: 1, maxPlots: 6, when: { flag: 'research.synthetic_data' }, description: 'Made by your own models. Above 30 % of the corpus it lowers quality.' },
];

export const dataCurves: CurveDef[] = [
  // Tokens on the web by year (GDD §3.8).
  { id: 'web_stock', interp: 'log', points: [[2017, 3e12], [2019, 6e12], [2021, 1.5e13], [2023, 3e13], [2025, 5e13]] },
];

export const dataTuning: DataDef = {
  cash: 'cash',
  fresh: 'data',
  seen: 'data_seen',
  reusedWeight: 0.25,
  textUnlock: 'text_area',
  gardenUnlock: 'corpus_garden',
  crawl: { source: 'web_crawl', stockCurve: 'web_stock', days: 30, maxShare: 0.25, pricePerToken: 1e-9, choices: [0.05, 0.1, 0.25] },
  synthetic: { source: 'synthetic', tokensPerFlop: 1e-10, teacherBarGap: 0.5, freeShare: 0.3 },
  // GDD: from the first Chat launch. Until models publishes that, any served token counts.
  optIn: { source: 'user_optin', share: 0.01, heatPerYear: 1, when: { stat: 'users.tokens', gte: 1 } },
  garden: {
    cols: 4,
    rows: 4,
    combos: [
      { id: 'math_corpus', name: 'Math corpus', tags: ['code', 'science'], quality: 0.05, yieldBonus: 0.2 },
      { id: 'chat_corpus', name: 'Chat corpus', tags: ['news', 'forum'], fit: { chat: 0.1 } },
      { id: 'well_read', name: 'Well read', tags: ['books', '*'], quality: 0.02 },
    ],
    weedTag: 'synthetic',
    weedSpawnPerYear: 0.5,
    weedSpreadPerYear: 0.3,
    weedQuality: 0.03,
    pullMin: 1e6,
  },
};

const tokens = (id: string, name: string, description?: string): StatDef => ({ id, name, base: 0, unit: 'tokens', min: 0, ...(description ? { description } : {}) });

export const dataStats: StatDef[] = [
  { id: 'data.quality', name: 'Data quality', base: 1, unit: 'mult', min: 0.8, max: 1.5, description: 'Token-weighted quality of everything you hold, plus garden combos. Multiplies a run’s effective compute.' },
  tokens('data.rate', 'Data per year', 'Licences and opt-in. Crawls and one-off buys arrive in batches.'),
  tokens('data.have', 'Data for the next run', 'Fresh tokens, plus reused ones at a quarter.'),
  tokens('data.shortfall', 'Data short', 'What the next queued run needs beyond what you have.'),
  tokens('data.webRemaining', 'Web left to crawl', 'The web grows every year; what you crawled is gone.'),
  { id: 'data.licences', name: 'Licences held', base: 0, unit: 'count', min: 0 },
  { id: 'data.weeds', name: 'Model Collapse weeds', base: 0, unit: 'count', min: 0 },
  { id: 'data.synthShare', name: 'Synthetic share', base: 0, unit: 'pct', min: 0, max: 1, description: 'Above 30 % it drags quality down.' },
  { id: 'data.scrapedShare', name: 'Scraped share', base: 0, unit: 'pct', min: 0, max: 1, description: 'Crawled tokens as a share of your corpus. Raises lawsuit risk.' },
  { id: 'data.fit.chat', name: 'Chat fit from data', base: 0, unit: 'count' },
  { id: 'data.fit.coding', name: 'Coding fit from data', base: 0, unit: 'count' },
];

/** Placeholder rows until S8 owns the whole schedule (GDD §4); orders follow the GDD minute × 10. */
export const dataUnlocks: UnlockDef[] = [
  { id: 'text_area', order: 1050, name: 'Text', when: { flag: 'research.transformer' }, target: { panel: 'lab_data' }, blurb: 'Text runs need tokens. Crawl the web.' },
  {
    id: 'corpus_garden',
    order: 1520,
    name: 'Corpus Garden',
    when: { all: [{ any: [{ stat: 'data.shortfall', gte: 1 }, { stat: 'data.licences', gte: 1 }] }, { since: 'text_area', sec: 240 }] },
    target: { system: 'corpus_garden' },
    blurb: 'Put sources side by side. Some mix well.',
  },
];

export const dataPanels: PanelDef[] = [{ id: 'lab_data', hub: 'lab', order: 35, title: 'Data', unlock: 'text_area' }];
