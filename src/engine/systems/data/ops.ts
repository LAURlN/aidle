/**
 * Data actions as plain functions over the system ctx: paying, adding tokens
 * to the corpus, planting and removing garden plots, crawl arrivals and the
 * Model Collapse weed (GDD §3.8).
 */
import type { DataDef, DataSourceDef } from '#engine/core/content.ts';
import { addResource } from '#engine/core/effects.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import type { Id } from '#engine/core/types.ts';
import { byUnit } from '#shared/format/index.ts';
import { adjacentPairs, autoPlace, neighbours, plotRoom, READS, safeStat, tagOf } from './formula.ts';
import type { DataState } from './state.ts';

type Ctx = SystemCtx<DataState>;

const cash = (ctx: Ctx, dd: DataDef): number => ctx.state.resources[dd.cash] ?? 0;

/** Spending may take cash down to minus the credit limit (0 before investors), never further. */
export const canSpend = (ctx: Pick<Ctx, 'state' | 'stat'>, dd: DataDef, cost: number): boolean =>
  (ctx.state.resources[dd.cash] ?? 0) - cost >= -safeStat(ctx.stat, READS.creditLimit) - 1e-6;

/** Purchases move cash directly: they are not income, so lifetime earnings don't count them. */
export function pay(ctx: Ctx, dd: DataDef, amount: number): void {
  ctx.state.resources[dd.cash] = cash(ctx, dd) - amount;
}

/** New fresh tokens from a source: the resource (and its lifetime) and the corpus mix. */
export function addTokens(ctx: Ctx, dd: DataDef, source: Id, tokens: number): void {
  if (!(tokens > 0) || !Number.isFinite(tokens)) return;
  addResource(ctx.state, dd.fresh, tokens);
  ctx.slice.corpus[source] = (ctx.slice.corpus[source] ?? 0) + tokens;
}

/** Plants one plot of a source where the default layout puts it, if it has room. Returns the cell or −1. */
export function plant(ctx: Ctx, dd: DataDef, def: DataSourceDef): number {
  if (plotRoom(ctx.slice, def) <= 0) return -1;
  const i = autoPlace(ctx.slice.garden, def.id, ctx.content, dd);
  const cell = ctx.slice.garden[i];
  if (!cell) return -1;
  cell.source = def.id;
  cell.weed = false;
  ctx.markDirty();
  return i;
}

/** Removes plots of a per-unit source (licence, opt-in) beyond the units it holds, newest cell first. */
export function prune(ctx: Ctx, def: DataSourceDef): void {
  const g = ctx.slice.garden;
  const units = def.kind === 'optin' ? (ctx.slice.optIn ? 1 : 0) : (ctx.slice.licences[def.id] ?? 0);
  let extra = g.filter((p) => p.source === def.id).length - units;
  for (let i = g.length - 1; i >= 0 && extra > 0; i--) {
    const cell = g[i];
    if (cell?.source !== def.id) continue;
    cell.source = '';
    cell.weed = false;
    extra -= 1;
    ctx.markDirty();
  }
}

/** Crawls due by `dayEnd` arrive in order: tokens, a plot, a log line. */
export function deliverCrawls(ctx: Ctx, dd: DataDef, dayEnd: number): void {
  const s = ctx.slice;
  const due = s.crawls.filter((c) => c.arriveDay <= dayEnd);
  if (due.length === 0) return;
  s.crawls = s.crawls.filter((c) => c.arriveDay > dayEnd);
  const def = ctx.content.byId.dataSources.get(dd.crawl.source);
  for (const c of due) {
    addTokens(ctx, dd, dd.crawl.source, c.tokens);
    if (def) plant(ctx, dd, def);
    ctx.log(`The crawl is in: ${byUnit('tokens', c.tokens)} of fresh text.`); // [NEON]
  }
  ctx.markDirty();
}

/**
 * Model Collapse (GDD §3.8): every touching pair of weed-tag plots spawns a
 * weed on one of them (hazard per year); every weed spreads to a planted
 * neighbour (hazard per year). Seeded by this system's RNG stream.
 */
export function growWeeds(ctx: Ctx, dd: DataDef, years: number): void {
  const g = ctx.slice.garden;
  // Nothing can grow without a weed-tag plot or a weed: skip the rolls.
  if (!(years > 0) || !g.some((p) => p.weed || (p.source !== '' && tagOf(ctx.content, p.source) === dd.garden.weedTag))) return;
  const { cols, rows, weedTag, weedSpawnPerYear, weedSpreadPerYear } = dd.garden;
  const spawnP = 1 - Math.exp(-weedSpawnPerYear * years);
  const spreadP = 1 - Math.exp(-weedSpreadPerYear * years);
  // Weeds standing at the start of the step spread; new ones wait for the next step.
  const standing = g.flatMap((p, i) => (p.source !== '' && p.weed ? [i] : []));
  let changed = false;
  for (const [a, b] of adjacentPairs(cols, rows)) {
    const pa = g[a];
    const pb = g[b];
    if (!pa || !pb || pa.source === '' || pb.source === '') continue;
    if (tagOf(ctx.content, pa.source) !== weedTag || tagOf(ctx.content, pb.source) !== weedTag) continue;
    const open = [pa, pb].filter((p) => !p.weed);
    if (open.length === 0 || !ctx.rng.chance(spawnP)) continue;
    const hit = open[open.length > 1 ? Math.floor(ctx.rng.next() * open.length) : 0];
    if (hit) hit.weed = true;
    changed = true;
  }
  for (const i of standing) {
    if (!ctx.rng.chance(spreadP)) continue;
    const open = neighbours(i, cols, rows).filter((j) => g[j]?.source !== '' && g[j]?.weed === false);
    const j = open[Math.floor(ctx.rng.next() * open.length)];
    const target = j === undefined ? undefined : g[j];
    if (!target) continue;
    target.weed = true;
    changed = true;
  }
  if (changed) {
    ctx.log('Model Collapse weed in the Corpus Garden. Pull it before it spreads.'); // [NEON]
    ctx.markDirty();
  }
}
