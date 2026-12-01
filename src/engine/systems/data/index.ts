/**
 * Data (GDD §2.5, §3.8, §5.8): tokens for text and image runs. Web crawls,
 * licences, one-off buys, user opt-in and synthetic batches feed the fresh
 * stock (`data`); models moves what a run consumes into `data_seen`, where it
 * counts at ¼ (owner answer #5). The Corpus Garden lays sources on a grid:
 * neighbours combine into better corpora, synthetic next to synthetic breeds
 * the spreading Model Collapse weed. Tuning lives in `content.tuning.data`.
 *
 * Stats read:    `users.tokens` (served tokens per year, models), `train.dataNeed`
 *                (next queued run's need, models), `finance.creditLimit`.
 * Stats written: `data.quality` (corpus mean + combos − weeds, × the synthetic
 *                rule), `cost.data`, `data.rate`, `data.have`, `data.shortfall`,
 *                `data.licences`, `data.webRemaining`, `data.synthShare`,
 *                `data.scrapedShare`, `data.weeds`, `data.fit.<key>`.
 * Request flags: consumes `req.data.synth` (synthetic tokens from a models job);
 *                sets `req.world.heatDelta` while opt-in is on.
 *
 * [NEON] fail reasons, log lines and breakdown labels here are placeholders.
 */
import type { DataDef, DataSourceDef } from '#engine/core/content.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import type { Id, Modifier } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { money } from '#shared/format/index.ts';
import { corpusMix, crawlQuote, dataHave, gardenEffects, licenceYields, pullCost, READS, REQ, safeStat, synthMult, webRemaining, yearOf } from './formula.ts';
import { addTokens, canSpend, deliverCrawls, growWeeds, pay, plant, prune } from './ops.ts';
import { CRAWL_TEMPLATE, emptyPlot, gardenSize, initData, PLOT_TEMPLATE, type DataFlows, type DataState } from './state.ts';

export type { Crawl, DataFlows, DataState, Plot } from './state.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<DataState>;

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const src = (label: string) => ({ kind: 'system', id: 'data', label }) as const;
const pct = (x: number): string => `${Math.round(x * 1000) / 10} %`;

function rules(ctx: Ctx): DataDef | string {
  return ctx.content.tuning.data ?? 'No data rules';
}

/** A source the player can sign or buy now, or why not. */
function offer(ctx: Ctx, dd: DataDef, id: Id, kinds: DataSourceDef['kind'][]): DataSourceDef | string {
  const def = ctx.content.byId.dataSources.get(id);
  if (!def || !kinds.includes(def.kind)) return 'Unknown data source';
  if (!isUnlocked(ctx.state, dd.textUnlock)) return 'Not unlocked yet';
  if (def.fromYear > yearOf(ctx.state, ctx.content)) return `${def.name} is not on offer yet`;
  if (def.when && !ctx.check(def.when)) return `${def.name} is not on offer yet`;
  return def;
}

/** Flows from stats and the date (decisions D17). */
function computeFlows(ctx: Ctx, dd: DataDef): DataFlows {
  const s = ctx.slice;
  const res = ctx.state.resources;
  const have = dataHave(dd, res[dd.fresh] ?? 0, res[dd.seen] ?? 0);
  const mix = corpusMix(s.corpus, ctx.content);
  return {
    optIn: s.optIn ? dd.optIn.share * Math.max(0, safeStat(ctx.stat, READS.users)) : 0,
    have,
    shortfall: Math.max(0, safeStat(ctx.stat, READS.need) - have),
    webRemaining: webRemaining(ctx.content, dd, yearOf(ctx.state, ctx.content), s.crawled),
    mean: mix.mean,
    synthShare: mix.synthShare,
    scrapedShare: mix.scrapedShare,
  };
}

const moved = (a: number, b: number): boolean => Math.abs(a - b) > 0.005 * Math.max(Math.abs(a), Math.abs(b), 1e-12);
const flowsChanged = (a: DataFlows, b: DataFlows): boolean => (Object.keys(b) as (keyof DataFlows)[]).some((k) => moved(a[k], b[k]) || (a[k] === 0) !== (b[k] === 0));

export const data = defineSystem({
  id: 'data',
  // After fleet and compute, before models (50) spends the tokens.
  order: 40,
  init: initData,
  shapes: {
    crawls: { list: CRAWL_TEMPLATE },
    licences: { map: 0 },
    corpus: { map: 0 },
    garden: { list: PLOT_TEMPLATE },
  },

  tick(ctx) {
    const dd = ctx.content.tuning.data;
    if (!dd) return;
    const s = ctx.slice;
    deliverCrawls(ctx, dd, ctx.state.time.day + ctx.dtDays);
    const years = ctx.dtYears;
    if (years > 0 && Object.keys(s.licences).length > 0) {
      // Integrate from the slice as it stands, so signing or cancelling is exact at any dt.
      const yields = licenceYields(s, ctx.content, gardenEffects(s.garden, ctx.content, dd));
      for (const [id, perYear] of Object.entries(yields)) addTokens(ctx, dd, id, perYear * years);
    }
    if (years > 0 && s.optIn) {
      addTokens(ctx, dd, dd.optIn.source, dd.optIn.share * Math.max(0, safeStat(ctx.stat, READS.users)) * years);
      const heat = ctx.state.flags[REQ.heat];
      ctx.state.flags[REQ.heat] = (typeof heat === 'number' ? heat : 0) + dd.optIn.heatPerYear * years;
    }
    const synth = ctx.state.flags[REQ.synth];
    if (synth !== undefined) {
      delete ctx.state.flags[REQ.synth];
      const def = ctx.content.byId.dataSources.get(dd.synthetic.source);
      if (typeof synth === 'number' && synth > 0 && def) {
        addTokens(ctx, dd, def.id, synth);
        plant(ctx, dd, def);
      }
    }
    growWeeds(ctx, dd, years);
    const next = computeFlows(ctx, dd);
    if (flowsChanged(s.flows, next)) ctx.markDirty();
    s.flows = next;
  },

  repair(slice, content) {
    const known = (id: Id): boolean => content.byId.dataSources.has(id);
    for (const key of ['licences', 'corpus'] as const) for (const id of Object.keys(slice[key])) if (!known(id)) delete slice[key][id];
    const size = gardenSize(content);
    slice.garden = Array.from({ length: size }, (_, i) => {
      const p = slice.garden[i];
      return p && (p.source === '' || known(p.source)) ? p : emptyPlot();
    });
  },

  modifiers(_state, s, content) {
    const dd = content.tuning.data;
    if (!dd) return [];
    const f = s.flows;
    const out: Modifier[] = [];
    const add = (stat: string, value: number, label: string, op: Modifier['op'] = 'flat'): void => {
      if (content.byId.stats.has(stat) && (op === 'mul' ? value !== 1 : value !== 0)) out.push({ stat, op, value, source: src(label) });
    };
    const fx = gardenEffects(s.garden, content, dd);
    const yields = licenceYields(s, content, fx);
    for (const def of content.dataSources) {
      const units = s.licences[def.id] ?? 0;
      if (def.kind === 'licence' && units > 0) {
        add('cost.data', units * (def.costPerYear ?? 0), `${def.name} ×${units}`);
        add('data.rate', yields[def.id] ?? 0, `${def.name} ×${units}`);
        add('data.licences', units, def.name);
      }
      if (units > 0 || (def.kind === 'optin' && s.optIn)) for (const [k, v] of Object.entries(def.fit ?? {})) add(`data.fit.${k}`, v, def.name);
    }
    add('data.rate', f.optIn, 'Users who opted in');
    add('data.quality', f.mean - 1, 'Corpus mix (token-weighted)');
    for (const combo of dd.garden.combos) {
      const n = fx.combos[combo.id] ?? 0;
      if (n <= 0) continue;
      add('data.quality', n * (combo.quality ?? 0), `${combo.name} ×${n}`);
      for (const [k, v] of Object.entries(combo.fit ?? {})) add(`data.fit.${k}`, n * v, `${combo.name} ×${n}`);
    }
    add('data.quality', -fx.weeds * dd.garden.weedQuality, `Model Collapse weeds ×${fx.weeds}`);
    add('data.quality', synthMult(dd, f.synthShare), `Synthetic ${pct(f.synthShare)} of the corpus`, 'mul');
    add('data.weeds', fx.weeds, 'Weeds in the garden');
    add('data.have', f.have, 'Fresh + ¼ × reused');
    add('data.shortfall', f.shortfall, 'Next run’s need − what you have');
    add('data.webRemaining', f.webRemaining, 'Web stock − crawled');
    add('data.synthShare', f.synthShare, 'Synthetic tokens ÷ corpus');
    add('data.scrapedShare', f.scrapedShare, 'Crawled tokens ÷ corpus');
    return out;
  },

  commands: {
    /** Crawls `share` of what is left on the web (at most `maxShare`). Pays now; tokens arrive after `days`. */
    crawl(ctx: Ctx, p: { share: number }): CommandResult {
      const dd = rules(ctx);
      if (typeof dd === 'string') return fail(dd);
      if (!isUnlocked(ctx.state, dd.textUnlock)) return fail('Not unlocked yet');
      if (!(Number.isFinite(p.share) && p.share > 0)) return fail('Crawl a share above zero');
      const left = webRemaining(ctx.content, dd, yearOf(ctx.state, ctx.content), ctx.slice.crawled);
      const q = crawlQuote(dd, left, p.share);
      if (!(q.tokens >= 1)) return fail('The web is crawled out for now');
      if (!canSpend(ctx, dd, q.price)) return fail(`Not enough cash (${money(q.price)})`);
      pay(ctx, dd, q.price);
      ctx.slice.crawled += q.tokens;
      ctx.slice.crawls.push({ arriveDay: ctx.state.time.day + dd.crawl.days, tokens: q.tokens });
      ctx.markDirty();
      return { ok: true };
    },

    /** Signs one licence unit (recurring) or buys a one-off source. */
    license(ctx: Ctx, p: { source: Id }): CommandResult {
      const dd = rules(ctx);
      if (typeof dd === 'string') return fail(dd);
      const def = offer(ctx, dd, p.source, ['licence', 'oneoff']);
      if (typeof def === 'string') return fail(def);
      const held = ctx.slice.licences[def.id] ?? 0;
      if (held >= (def.maxUnits ?? (def.kind === 'oneoff' ? 1 : Infinity))) return fail(def.kind === 'oneoff' ? 'Already bought' : 'No more units on offer');
      if (def.kind === 'oneoff') {
        const price = def.price ?? 0;
        if (!canSpend(ctx, dd, price)) return fail(`Not enough cash (${money(price)})`);
        pay(ctx, dd, price);
        addTokens(ctx, dd, def.id, def.tokens ?? 0);
      }
      ctx.slice.licences[def.id] = held + 1;
      plant(ctx, dd, def);
      ctx.markDirty();
      return { ok: true };
    },

    /** Ends one licence unit; its newest plot leaves the garden. */
    cancel(ctx: Ctx, p: { source: Id }): CommandResult {
      const dd = rules(ctx);
      if (typeof dd === 'string') return fail(dd);
      const def = ctx.content.byId.dataSources.get(p.source);
      if (def?.kind !== 'licence') return fail('Only licences can be cancelled');
      const held = ctx.slice.licences[def.id] ?? 0;
      if (held <= 0) return fail('No licence to cancel');
      if (held === 1) delete ctx.slice.licences[def.id];
      else ctx.slice.licences[def.id] = held - 1;
      prune(ctx, def);
      ctx.markDirty();
      return { ok: true };
    },

    /** Turns user opt-in on or off: a share of served tokens becomes data, and it draws Heat. */
    setOptIn(ctx: Ctx, p: { on: boolean }): CommandResult {
      const dd = rules(ctx);
      if (typeof dd === 'string') return fail(dd);
      const def = ctx.content.byId.dataSources.get(dd.optIn.source);
      if (!def) return fail('Unknown data source');
      if (p.on && !ctx.check(dd.optIn.when)) return fail(`${def.name} is not on offer yet`);
      ctx.slice.optIn = p.on;
      if (p.on) plant(ctx, dd, def);
      else prune(ctx, def);
      ctx.markDirty();
      return { ok: true };
    },

    /** Moves a plot to another cell, swapping with whatever is there. */
    move(ctx: Ctx, p: { from: number; to: number }): CommandResult {
      const dd = rules(ctx);
      if (typeof dd === 'string') return fail(dd);
      if (!isUnlocked(ctx.state, dd.gardenUnlock)) return fail('Not unlocked yet');
      const g = ctx.slice.garden;
      const a = g[p.from];
      const b = g[p.to];
      if (!Number.isInteger(p.from) || !Number.isInteger(p.to) || !a || !b) return fail('No such cell');
      if (a.source === '') return fail('Nothing planted there');
      if (p.from === p.to) return { ok: true };
      g[p.from] = b;
      g[p.to] = a;
      ctx.markDirty();
      return { ok: true };
    },

    /** Pulls a Model Collapse weed for one month of the plot's licence (or the minimum). */
    weed(ctx: Ctx, p: { cell: number }): CommandResult {
      const dd = rules(ctx);
      if (typeof dd === 'string') return fail(dd);
      const cell = Number.isInteger(p.cell) ? ctx.slice.garden[p.cell] : undefined;
      if (!cell?.weed) return fail('No weed there');
      const cost = pullCost(ctx.content.byId.dataSources.get(cell.source), dd);
      if (!canSpend(ctx, dd, cost)) return fail(`Not enough cash (${money(cost)})`);
      pay(ctx, dd, cost);
      cell.weed = false;
      ctx.markDirty();
      return { ok: true };
    },
  },
});
