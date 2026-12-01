/**
 * Model standing classification & auto-retire of strictly outclassed models (pure).
 *
 * Evaluates every live model in an area across all benchmark tracks (General,
 * Coding, Creative, Fast), Total AI Index, cumulative dynamic price classes
 * (≤ Economy / ≤ Budget / ≤ Standard / Flagship), and Pareto efficiency:
 * - `world_top`: #1 across all labs (you + rivals) on at least one list.
 * - `lab_top`: not #1 worldwide, but #1 among your own live models on at least one list.
 * - `not_top`: not #1 among your own models on any single list, yet not strictly dominated.
 * - `outclassed`: strictly dominated by another single live model in your lab
 *   (same or better on every benchmark/index, same or cheaper price, same or faster speed).
 */
import type { BenchmarkDef, Content } from '#engine/core/content.ts';
import type { CoreState } from '#engine/core/state.ts';
import type { CommandResult, SystemCtx } from '#engine/core/system.ts';
import type { AreaId } from '#engine/core/types.ts';
import { benchScore, indexBenches, indexScore, modelContender, rivalContender, tokensPerSec, type Contender } from './bench.ts';
import { benchCap } from './formula.ts';
import { modelTokenEfficiency, sizeProfile } from './params.ts';
import { areaRefPrice, bestAtOrUnderClasses, effectiveModelPrice, PRICE_CLASSES, PRICE_CLASS_LABEL, priceClassOf, priceForClass, type PriceClass } from './pricing.ts';
import { rivalPrice } from './rivals.ts';
import type { ModelEntry, ModelsState } from './state.ts';

export type StandingTier = 'world_top' | 'lab_top' | 'not_top' | 'outclassed';

export interface ModelStanding {
  id: string;
  tier: StandingTier;
  /** Lists where this model is #1 across ALL labs (you + rivals). */
  worldLists: string[];
  /** Lists where this model is #1 among your own live models. */
  labLists: string[];
  /** Name of a single live model in your lab that strictly dominates this one, or ''. */
  outclassedBy: string;
  /** True when currently serving a live product or referenced by a queued job (protected from auto-retire). */
  inUse: boolean;
}

const AXES: readonly { id: string; label: string; axes: readonly string[] }[] = [
  { id: 'general', label: 'General', axes: ['reasoning'] },
  { id: 'coding', label: 'Coding', axes: ['coding', 'agentic'] },
  { id: 'creative', label: 'Creative', axes: ['creative'] },
  { id: 'fast', label: 'Fast', axes: ['speed'] },
];

const EPS = 1e-6;

function activeForAxes(content: Content, s: Readonly<ModelsState>, area: AreaId, axes: readonly string[]): BenchmarkDef[] {
  const pool = content.benchmarks.filter((b) => b.area === area && axes.includes(b.axis));
  if (pool.length === 0) return [];
  const on = pool.filter((b) => s.bench.on[b.id] !== undefined);
  const live = on.filter((b) => s.bench.off[b.id] === undefined);
  if (live.length > 0) return live;
  if (on.length > 0) return on.slice(-2);
  return [pool[0]!];
}

interface ScoredItem {
  id: string;
  name: string;
  you: boolean;
  aiIndex: number;
  bench: number;
  price: number;
  serveCost: number;
  speed: number;
  tracks: Record<string, number>;
}

function meanScore(content: Content, benches: readonly BenchmarkDef[], c: Contender): number {
  const rt = content.tuning.rivals;
  if (!rt || benches.length === 0) return c.bench;
  return benches.reduce((acc, b) => acc + benchScore(rt, b, c), 0) / benches.length;
}

function isProtected(s: Readonly<ModelsState>, modelId: string): boolean {
  if (s.products.some((p) => p.model === modelId)) return true;
  if (s.queue.some((j) => j.model === modelId)) return true;
  return false;
}

/** Computes standing for every live (non-retired) player model. */
export function modelStandings(
  content: Content,
  state: Readonly<CoreState>,
  s: Readonly<ModelsState>,
  serveEff = 1,
  tokenEff = 1,
): Map<string, ModelStanding> {
  const out = new Map<string, ModelStanding>();
  const rt = content.tuning.rivals;
  const methods = content.tuning.models?.rlMethods ?? [];
  const day = state.time.day;

  for (const a of content.areas) {
    const mine = s.list.filter((m) => !m.retired && m.area === a.id);
    if (mine.length === 0) continue;
    const refPrice = areaRefPrice(content, a.id);
    const activeTotal = rt ? indexBenches(content, s.bench, a.id, rt.indexSize) : [];
    const totalBenches = activeTotal.length > 0 ? activeTotal : content.benchmarks.filter((b) => b.area === a.id).slice(0, rt?.indexSize ?? 4);
    const trackBenches = AXES.map((ax) => ({ ...ax, benches: activeForAxes(content, s, a.id, ax.axes) })).filter((x) => x.benches.length > 0);

    const playerItems: ScoredItem[] = mine.map((m) => {
      const serveCost = sizeProfile(m.size, m.paramsB ?? 0, content.byId.sizes).serveCost;
      const { price } = effectiveModelPrice(content, m, s, serveEff);
      const tokEff = modelTokenEfficiency(m.size, m.paramsB ?? 0, m.focus['speed'] ?? 0, tokenEff, content.byId.sizes);
      const taskPrice = price / tokEff;
      const contender = modelContender(m, methods);
      const aiIndex = rt && totalBenches.length > 0 ? indexScore(rt, totalBenches, contender) : benchCap(m);
      const tracks: Record<string, number> = {};
      for (const tb of trackBenches) tracks[tb.id] = meanScore(content, tb.benches, contender);
      return {
        id: m.id,
        name: m.name,
        you: true,
        aiIndex,
        bench: benchCap(m),
        price: taskPrice,
        serveCost,
        speed: tokensPerSec(1, m.base.runC, serveCost, m.focus['speed'] ?? 0, serveEff),
        tracks,
      };
    });

    const rivalItems: ScoredItem[] = (s.rivals[a.id] ?? []).map((r) => {
      const def = content.byId.rivals.get(r.lab);
      const price = rt && r.price > 0 ? rivalPrice(rt, r, day) : 0;
      const contender = rivalContender(r, def, content);
      const aiIndex = rt && totalBenches.length > 0 ? indexScore(rt, totalBenches, contender) : r.bench;
      const tracks: Record<string, number> = {};
      for (const tb of trackBenches) tracks[tb.id] = meanScore(content, tb.benches, contender);
      return {
        id: `rival-${r.id}`,
        name: r.name,
        you: false,
        aiIndex,
        bench: r.bench,
        price,
        serveCost: 1,
        speed: tokensPerSec(1, r.capability, 1, def?.focus?.['speed'] ?? 0.2),
        tracks,
      };
    });

    const allItems = [...playerItems, ...rivalItems];
    const worldPriceWinners = bestAtOrUnderClasses(allItems, refPrice, (x) => x.aiIndex);
    const labPriceWinners = bestAtOrUnderClasses(playerItems, refPrice, (x) => x.aiIndex);

    const topId = (pool: readonly ScoredItem[], score: (x: ScoredItem) => number): string => {
      let best: ScoredItem | undefined;
      let bestVal = -Infinity;
      for (const x of pool) {
        const v = score(x);
        if (!best || v > bestVal + EPS || (Math.abs(v - bestVal) <= EPS && x.price < best.price)) {
          best = x;
          bestVal = v;
        }
      }
      return best?.id ?? '';
    };

    const worldOverall = topId(allItems, (x) => x.aiIndex);
    const labOverall = topId(playerItems, (x) => x.aiIndex);
    const worldTracks = new Map(trackBenches.map((tb) => [tb.id, topId(allItems, (x) => x.tracks[tb.id] ?? 0)]));
    const labTracks = new Map(trackBenches.map((tb) => [tb.id, topId(playerItems, (x) => x.tracks[tb.id] ?? 0)]));

    for (const item of playerItems) {
      const worldLists: string[] = [];
      const labLists: string[] = [];

      if (worldOverall === item.id) worldLists.push('AI Index');
      if (labOverall === item.id) labLists.push('AI Index');

      for (const tb of trackBenches) {
        if (worldTracks.get(tb.id) === item.id) worldLists.push(tb.label);
        if (labTracks.get(tb.id) === item.id) labLists.push(tb.label);
      }

      for (const pc of PRICE_CLASSES) {
        if (pc === 'flagship') continue;
        const label = `≤ ${PRICE_CLASS_LABEL[pc]}`;
        if (worldPriceWinners[pc] === item.id) worldLists.push(label);
        if (labPriceWinners[pc] === item.id) labLists.push(label);
      }

      // Strictly outclassed by another single live model in your lab in the same area:
      // `other` is >= on AI Index and every specialization track (incl. Fast), <= on price,
      // and at least as light/fast (`serveCost <=` or `speed >=`), with at least one strict improvement.
      let outclassedBy = '';
      for (const other of playerItems) {
        if (other.id === item.id) continue;
        const geIndex = other.aiIndex >= item.aiIndex - EPS;
        const geBench = other.bench >= item.bench - EPS;
        const lePrice = other.price <= item.price + EPS;
        const leWeightOrFaster = other.serveCost <= item.serveCost + EPS || other.speed >= item.speed * (1 - 1e-4);
        const geTracks = trackBenches.every((tb) => (other.tracks[tb.id] ?? 0) >= (item.tracks[tb.id] ?? 0) - EPS);
        const strictlyBetter =
          other.aiIndex > item.aiIndex + 0.05 ||
          other.bench > item.bench + 0.01 ||
          other.price < item.price * 0.99 ||
          other.serveCost < item.serveCost - EPS ||
          trackBenches.some((tb) => (other.tracks[tb.id] ?? 0) > (item.tracks[tb.id] ?? 0) + 0.05);
        if (geIndex && geBench && lePrice && leWeightOrFaster && geTracks && strictlyBetter) {
          outclassedBy = other.name;
          break;
        }
      }

      const tier: StandingTier =
        worldLists.length > 0
          ? 'world_top'
          : labLists.length > 0
            ? 'lab_top'
            : outclassedBy
              ? 'outclassed'
              : 'not_top';

      out.set(item.id, {
        id: item.id,
        tier,
        worldLists,
        labLists,
        outclassedBy,
        inUse: isProtected(s, item.id),
      });
    }
  }
  return out;
}

/** Retires all live models strictly outclassed by another live model in your lab (skipping live products/queued jobs). */
export function retireOutclassedModels(ctx: SystemCtx<ModelsState>, area?: AreaId): ModelEntry[] {
  const serveEff = ctx.content.byId.stats.has('serve.eff') ? ctx.stat('serve.eff') || 1 : 1;
  const tokenEff = ctx.content.byId.stats.has('token.eff') ? ctx.stat('token.eff') || 1 : 1;
  const standings = modelStandings(ctx.content, ctx.state, ctx.slice, serveEff, tokenEff);
  const retired: ModelEntry[] = [];
  for (const m of ctx.slice.list) {
    if (m.retired || (area && m.area !== area)) continue;
    const st = standings.get(m.id);
    if (st && st.tier === 'outclassed' && !st.inUse) {
      m.retired = true;
      retired.push(m);
    }
  }
  if (retired.length > 0) {
    ctx.log(`Retired ${retired.length} outclassed ${retired.length === 1 ? 'model' : 'models'}: ${retired.map((m) => m.name).join(', ')}.`);
    ctx.markDirty();
  }
  return retired;
}

/** Days an unreleased internal model sits before a reminder toast/log fires. */
export const STALE_INTERNAL_DAYS = 60;

/** Sends a one-time deterministic reminder when an internal model sits unreleased for 60+ in-game days. */
export function tickInternalReminders(ctx: SystemCtx<ModelsState>): void {
  const day = ctx.state.time.day;
  for (const m of ctx.slice.list) {
    if (!m.internal || m.retired || m.id === ctx.slice.pendingReview) continue;
    if (m.internalReminded === 0 && day - m.day >= STALE_INTERNAL_DAYS) {
      m.internalReminded = m.day + STALE_INTERNAL_DAYS;
      const text = `${m.name} has been sitting unreleased for 2 months — release or retire it in Lab › Models.`;
      ctx.log(text);
      ctx.outbox.push({ type: 'toast', text, key: `unreleased:${m.id}` });
    }
  }
}

/** Runs auto-retire during tick if enabled and there are ≥ 2 live models in any area. */
export function tickAutoRetire(ctx: SystemCtx<ModelsState>): void {
  if (!ctx.slice.autoRetireOutclassed) return;
  retireOutclassedModels(ctx);
}

export const standingCommands = {
  setAutoRetire(ctx: SystemCtx<ModelsState>, p: { on: boolean }): CommandResult {
    ctx.slice.autoRetireOutclassed = p.on;
    if (ctx.slice.autoRetireOutclassed) retireOutclassedModels(ctx);
    ctx.markDirty();
    return { ok: true };
  },

  retireOutclassed(ctx: SystemCtx<ModelsState>, p: { area?: AreaId }): CommandResult {
    retireOutclassedModels(ctx, p.area);
    return { ok: true };
  },

  /** Release an internal model (or update a released model's public name, price class, or custom $/M price). */
  release(ctx: SystemCtx<ModelsState>, p: { id: string; name?: string; priceClass?: PriceClass; customPrice?: number }): CommandResult {
    const m = ctx.slice.list.find((x) => x.id === p.id);
    if (!m || m.retired) return { ok: false, reason: 'Unknown model' };
    if (p.name !== undefined) {
      const next = p.name.trim();
      if (next.length === 0 || next.length > 40) return { ok: false, reason: 'Names are 1–40 characters' };
      m.name = next;
    }
    if (p.customPrice !== undefined && p.customPrice > 0) {
      if (!(Number.isFinite(p.customPrice) && p.customPrice >= 0.01 && p.customPrice <= 10_000)) {
        return { ok: false, reason: 'Custom price must be between $0.01 and $10,000 per M tokens' };
      }
      m.releasePrice = Math.round(p.customPrice * 10000) / 10000;
      m.releasePriceClass = priceClassOf(m.releasePrice, areaRefPrice(ctx.content, m.area));
    } else if (p.priceClass !== undefined) {
      if (!PRICE_CLASSES.includes(p.priceClass)) return { ok: false, reason: 'Unknown price class' };
      m.releasePriceClass = p.priceClass;
      m.releasePrice = priceForClass(ctx.content, m.area, p.priceClass);
    }
    const wasInternal = m.internal;
    m.internal = false;
    m.internalReminded = 0;
    if (ctx.slice.pendingReview === p.id) ctx.slice.pendingReview = '';
    if (wasInternal) {
      const tier = m.releasePrice > 0 ? ` at $${m.releasePrice}/M` : m.releasePriceClass ? ` in ${PRICE_CLASS_LABEL[m.releasePriceClass as PriceClass]} class` : '';
      ctx.log(`Released ${m.name}${tier}.`);
    }
    ctx.markDirty();
    return { ok: true };
  },

  /** Acknowledge a newly trained model and keep it internal for now (can be released later anytime). */
  keepInternal(ctx: SystemCtx<ModelsState>, p: { id: string }): CommandResult {
    const m = ctx.slice.list.find((x) => x.id === p.id);
    if (!m || m.retired) return { ok: false, reason: 'Unknown model' };
    m.internal = true;
    if (ctx.slice.pendingReview === p.id) ctx.slice.pendingReview = '';
    ctx.log(`Kept ${m.name} internal. Release it anytime from Lab › Models.`);
    ctx.markDirty();
    return { ok: true };
  },

  /** Pull an unlaunched model back to internal preview status. */
  unrelease(ctx: SystemCtx<ModelsState>, p: { id: string }): CommandResult {
    const m = ctx.slice.list.find((x) => x.id === p.id);
    if (!m || m.retired) return { ok: false, reason: 'Unknown model' };
    if (ctx.slice.products.some((prod) => prod.model === m.id)) return { ok: false, reason: 'Take the product off the market first' };
    m.internal = true;
    m.internalReminded = 0;
    if (ctx.slice.pendingReview === p.id) ctx.slice.pendingReview = '';
    ctx.markDirty();
    return { ok: true };
  },
};
