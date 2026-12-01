/**
 * Data formulas (GDD §2.5, §3.8, §5.8), pure: web stock and crawls, licence
 * yields, corpus quality and the Corpus Garden (adjacency, combos, weeds,
 * auto-placement). Shared by the system and the UI.
 */
import { yearAtDay } from '#engine/core/calendar.ts';
import type { Content, DataDef, DataSourceDef, GardenComboDef } from '#engine/core/content.ts';
import { curveAt } from '#engine/core/curve.ts';
import type { CoreState } from '#engine/core/state.ts';
import type { Id } from '#engine/core/types.ts';
import type { DataState, Plot } from './state.ts';

type StatFn = (id: string) => number;

/** Stats data reads (writers per GDD §7.1; the stat's base is the stub until they exist). */
export const READS = {
  /** Tokens served per year (models, S6): opt-in keeps a share. */
  users: 'users.tokens',
  /** Tokens the next queued pre-training run needs (models, S4). */
  need: 'train.dataNeed',
  /** How far purchases may take cash below zero (finance). */
  creditLimit: 'finance.creditLimit',
} as const;

/** Request flags (decisions D18). */
export const REQ = {
  /** Consumed: synthetic tokens a models job made (number, accumulates). */
  synth: 'req.data.synth',
  /** Set: Heat from opt-in, consumed by the world system (number, accumulates). */
  heat: 'req.world.heatDelta',
} as const;

/** A stat that may be missing from content reads `fallback` instead of NaN. */
export const safeStat = (stat: StatFn, id: string, fallback = 0): number => {
  const v = stat(id);
  return Number.isFinite(v) ? v : fallback;
};

export const yearOf = (state: Readonly<CoreState>, content: Content): number => yearAtDay(state.time.day, content.pacing.calendar);

const sourceDef = (content: Content, id: Id): DataSourceDef | undefined => content.byId.dataSources.get(id);
export const tagOf = (content: Content, id: Id): string => {
  const def = sourceDef(content, id);
  return def?.tag ?? def?.id ?? '';
};

// ── the web ───────────────────────────────────────────────────────────────

export function webStock(content: Content, dd: DataDef, year: number): number {
  const c = content.byId.curves.get(dd.crawl.stockCurve);
  return c ? curveAt(c, year) : 0;
}

/** Tokens still on the web: stock(t) − crawled (never negative). */
export const webRemaining = (content: Content, dd: DataDef, year: number, crawled: number): number => Math.max(0, webStock(content, dd, year) - crawled);

/** A crawl of `share` of what remains: tokens and price. */
export function crawlQuote(dd: DataDef, remaining: number, share: number): { tokens: number; price: number } {
  const tokens = Math.max(0, Math.min(dd.crawl.maxShare, share)) * remaining;
  return { tokens, price: tokens * dd.crawl.pricePerToken };
}

/** Reused tokens count at `reusedWeight` toward a run's need (GDD §2.5). */
export const dataHave = (dd: DataDef, fresh: number, seen: number): number => Math.max(0, fresh) + dd.reusedWeight * Math.max(0, seen);

// ── the garden ────────────────────────────────────────────────────────────

/** Orthogonal neighbours of a cell, in index order. */
export function neighbours(i: number, cols: number, rows: number): number[] {
  const r = Math.floor(i / cols);
  const c = i % cols;
  const out: number[] = [];
  if (r > 0) out.push(i - cols);
  if (c > 0) out.push(i - 1);
  if (c < cols - 1) out.push(i + 1);
  if (r < rows - 1) out.push(i + cols);
  return out;
}

const pairCache = new Map<string, readonly [number, number][]>();

/** Each touching pair once (right and down neighbours), in index order. Cached per grid size. */
export function adjacentPairs(cols: number, rows: number): readonly [number, number][] {
  const key = `${cols}x${rows}`;
  const hit = pairCache.get(key);
  if (hit) return hit;
  const out: [number, number][] = [];
  for (let i = 0; i < cols * rows; i++) {
    const c = i % cols;
    if (c < cols - 1) out.push([i, i + 1]);
    if (i + cols < cols * rows) out.push([i, i + cols]);
  }
  pairCache.set(key, out);
  return out;
}

const tagMatch = (want: string, tag: string): boolean => want === '*' || want === tag;
export const comboMatches = (combo: GardenComboDef, a: string, b: string): boolean =>
  (tagMatch(combo.tags[0], a) && tagMatch(combo.tags[1], b)) || (tagMatch(combo.tags[0], b) && tagMatch(combo.tags[1], a));

/** A plot that yields and counts for combos: planted and weed-free. */
const live = (p: Plot | undefined): p is Plot => p !== undefined && p.source !== '' && !p.weed;

export interface GardenEffects {
  /** Matching pairs per combo id. */
  combos: Record<Id, number>;
  /** Pairs as [combo id, cell, cell], for the UI. */
  pairs: [Id, number, number][];
  /** Yield multiplier per cell (0 for a weed, 1 + bonuses for a combo). */
  yieldMult: number[];
  /** Quality added by combos. */
  quality: number;
  weeds: number;
  /** Fit bonuses from combos, per fit key. */
  fit: Record<Id, number>;
}

export function gardenEffects(garden: readonly Plot[], content: Content, dd: DataDef): GardenEffects {
  const { cols, rows, combos } = dd.garden;
  const out: GardenEffects = { combos: {}, pairs: [], yieldMult: garden.map((p) => (p.weed ? 0 : 1)), quality: 0, weeds: 0, fit: {} };
  for (const p of garden) if (p.source !== '' && p.weed) out.weeds += 1;
  for (const [a, b] of adjacentPairs(cols, rows)) {
    const pa = garden[a];
    const pb = garden[b];
    if (!live(pa) || !live(pb)) continue;
    const ta = tagOf(content, pa.source);
    const tb = tagOf(content, pb.source);
    for (const combo of combos) {
      if (!comboMatches(combo, ta, tb)) continue;
      out.combos[combo.id] = (out.combos[combo.id] ?? 0) + 1;
      out.pairs.push([combo.id, a, b]);
      out.quality += combo.quality ?? 0;
      if (combo.yieldBonus) {
        out.yieldMult[a] = (out.yieldMult[a] ?? 1) + combo.yieldBonus;
        out.yieldMult[b] = (out.yieldMult[b] ?? 1) + combo.yieldBonus;
      }
      for (const [k, v] of Object.entries(combo.fit ?? {})) out.fit[k] = (out.fit[k] ?? 0) + v;
    }
  }
  return out;
}

/** Plots a source holds in the garden. */
export const plotsOf = (garden: readonly Plot[], source: Id): number => garden.reduce((n, p) => n + (p.source === source ? 1 : 0), 0);

/** Licence units and one-offs held, or 1 for opt-in while on. */
export function unitsOf(s: Readonly<DataState>, def: DataSourceDef): number {
  if (def.kind === 'optin') return s.optIn ? 1 : 0;
  return s.licences[def.id] ?? 0;
}

/** Most plots a source may take now: one per unit (licences, one-offs, opt-in) or per batch, capped by `maxPlots`. */
export function plotRoom(s: Readonly<DataState>, def: DataSourceDef): number {
  const cap = def.maxPlots ?? Infinity;
  const perUnit = def.kind === 'licence' || def.kind === 'oneoff' || def.kind === 'optin';
  return Math.max(0, Math.min(cap, perUnit ? unitsOf(s, def) : Infinity) - plotsOf(s.garden, def.id));
}

/**
 * Where a new plot of `source` goes by default: the empty cell that forms the
 * most combos, lowest index on a tie. A plot of the weed tag never touches
 * another one, so the untouched default layout never breeds weeds. −1 when no
 * cell is left (the batch joins the plots the source has).
 */
export function autoPlace(garden: readonly Plot[], source: Id, content: Content, dd: DataDef): number {
  const { cols, rows, combos, weedTag } = dd.garden;
  const tag = tagOf(content, source);
  let best = -1;
  let bestScore = -Infinity;
  garden.forEach((cell, i) => {
    if (cell.source !== '') return;
    let score = 0;
    for (const j of neighbours(i, cols, rows)) {
      const n = garden[j];
      if (!n || n.source === '') continue;
      const nt = tagOf(content, n.source);
      if (tag === weedTag && nt === weedTag) return;
      if (!n.weed) score += combos.filter((c) => comboMatches(c, tag, nt)).length;
    }
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

/** Pulling a weed costs one month of the plot's licence, at least `pullMin`. */
export const pullCost = (def: DataSourceDef | undefined, dd: DataDef): number => Math.max(dd.garden.pullMin, (def?.costPerYear ?? 0) / 12);

// ── yields and quality ────────────────────────────────────────────────────

/**
 * Licence tokens per year per source, from the slice as it stands: each
 * planted unit yields × its cell's multiplier, unplanted units yield plainly.
 */
export function licenceYields(s: Readonly<DataState>, content: Content, effects: GardenEffects): Record<Id, number> {
  const out: Record<Id, number> = {};
  for (const def of content.dataSources) {
    if (def.kind !== 'licence') continue;
    const units = s.licences[def.id] ?? 0;
    if (units <= 0 || !(def.yieldPerYear && def.yieldPerYear > 0)) continue;
    let mult = 0;
    let planted = 0;
    s.garden.forEach((p, i) => {
      if (p.source !== def.id || planted >= units) return;
      planted += 1;
      mult += effects.yieldMult[i] ?? 1;
    });
    out[def.id] = def.yieldPerYear * (mult + (units - planted));
  }
  return out;
}

export interface CorpusMix {
  total: number;
  /** Token-weighted mean quality (1 for an empty corpus). */
  mean: number;
  synthShare: number;
  scrapedShare: number;
}

/** The corpus mix: every token acquired so far, by source. */
export function corpusMix(corpus: Readonly<Record<Id, number>>, content: Content): CorpusMix {
  let total = 0;
  let weighted = 0;
  let synth = 0;
  let scraped = 0;
  for (const [id, tokens] of Object.entries(corpus)) {
    const def = sourceDef(content, id);
    if (!def || !(tokens > 0)) continue;
    total += tokens;
    weighted += tokens * def.quality;
    if (def.kind === 'synthetic') synth += tokens;
    if (def.scraped) scraped += tokens;
  }
  return total > 0 ? { total, mean: weighted / total, synthShare: synth / total, scrapedShare: scraped / total } : { total: 0, mean: 1, synthShare: 0, scrapedShare: 0 };
}

/** Quality × this once synthetic data passes its free share (GDD §3.8). */
export const synthMult = (dd: DataDef, share: number): number => (share > dd.synthetic.freeShare ? Math.max(0, 1 - (share - dd.synthetic.freeShare)) : 1);
