/**
 * Products (GDD §3.7 Market, §5.5; slice S6): launching, repricing and
 * unlaunching, the launch preview, the launch report and what the market
 * publishes. The math lives in market.ts; this file wires it to the game.
 *
 * - A launch picks a model, a form, a price band, a personality (Chat) and an
 *   announcement. A licence (Contracts) needs no model: it always sells the
 *   best one in its area.
 * - The preview runs `marketFlows` with the draft appended, so it matches the
 *   steady state after launch when nothing else changes.
 * - Cross-system effects go through request flags, accumulated as numbers:
 *   `req.world.launchHype` (launch buzz, × `hype.launchMult` in the world),
 *   `req.world.hypeDelta` (a flop, unserved demand), `req.world.heatDelta`
 *   (Edgy personality, unserved Chat demand), `req.world.boardDelta` (a flopped
 *   world tour), `req.models.playerLaunch` (= area, read by rivals.ts).
 * - Consumes `req.models.scandal` (= product id, or `true` for the riskiest live
 *   product): its utility penalty. The world sends `true` on a scandal (S8).
 */
import type { Content, LaunchOptionDef, MarketDef } from '#engine/core/content.ts';
import type { CommandResult, SystemCtx } from '#engine/core/system.ts';
import type { Modifier } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { yearAtDay } from '#engine/core/calendar.ts';
import { benchCap, launchScore } from './formula.ts';
import { emptyMarket, formOpen, formPref, marketFlows, type MarketEnv, type MarketFlows, type ProductFlow } from './market.ts';
import { priceClassOf } from './pricing.ts';
import { pushReport } from './reports.ts';
import { RIVAL_REQ } from './rivals.ts';
import { PRODUCT, type ModelsState, type Product } from './state.ts';

type Ctx = SystemCtx<ModelsState>;
type View = Pick<Ctx, 'state' | 'content' | 'stat' | 'check' | 'slice'>;

export const MARKET_READS = {
  serve: 'split.alloc.serve',
  serveEff: 'serve.eff',
  tokenEff: 'token.eff',
  hardware: 'cost.hardware',
  facilities: 'cost.facilities',
  flops: 'compute.flops',
  safety: 'safety.coverage',
  incidentMult: 'incident.mult',
  valuation: 'finance.valuation',
  credit: 'finance.creditLimit',
} as const;

export const MARKET_REQ = { hype: 'req.world.hypeDelta', launchHype: 'req.world.launchHype', heat: 'req.world.heatDelta', board: 'req.world.boardDelta', scandal: 'req.models.scandal' } as const;

export interface LaunchDraft {
  form: string;
  /** Model id (ignored for a licence). */
  model?: string;
  price?: string;
  /** Optional custom price per M tokens (0 / omitted = use `price` band). */
  customPrice?: number;
  personality?: string;
  announce?: string;
  name?: string;
}

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const ok: CommandResult = { ok: true };

/** A stat, or `fallback` when the stat does not exist yet (another slice's stub) or is not finite. */
function read(v: Pick<View, 'content' | 'stat'>, id: string, fallback: number): number {
  if (!v.content.byId.stats.has(id)) return fallback;
  const x = v.stat(id);
  return Number.isFinite(x) ? x : fallback;
}

/** Lab hype as the market sees it: the gauge once it is live, else neutral (the same rule as finance). */
export function labHype(v: Pick<View, 'state'>, t: MarketDef): number {
  const x = v.state.resources[t.hype.resource];
  return x !== undefined && isUnlocked(v.state, t.hype.unlock) ? x : t.hype.neutral;
}

/** What the market reads this tick (stats, gates and the bar). */
export function marketEnv(v: View, t: MarketDef): MarketEnv {
  const flops = read(v, MARKET_READS.flops, 0);
  const upkeep = read(v, MARKET_READS.hardware, 0) + read(v, MARKET_READS.facilities, 0);
  const day = v.state.time.day;
  return {
    content: v.content,
    t,
    slice: v.slice,
    day,
    year: yearAtDay(day, v.content.pacing.calendar),
    hype: labHype(v, t),
    bar: v.slice.flows.bar,
    check: v.check,
    unlocked: (id) => isUnlocked(v.state, id),
    serveAlloc: Math.max(0, read(v, MARKET_READS.serve, 0)),
    internal: Math.max(0, v.slice.flows.internal ?? 0),
    staff: Math.max(0, read(v, t.polish.staffStat, 0)),
    serveEff: Math.max(1e-9, read(v, MARKET_READS.serveEff, 1)),
    tokenEff: Math.max(0.5, read(v, MARKET_READS.tokenEff, 1)),
    costPerFlops: flops > 0 ? upkeep / flops : 0,
    safety: read(v, MARKET_READS.safety, 0),
    incidentMult: Math.max(0, read(v, MARKET_READS.incidentMult, 1)),
  };
}

const opt = (c: Content, id: string | undefined, kind: LaunchOptionDef['kind']): LaunchOptionDef | undefined => {
  const o = id === undefined ? undefined : c.byId.launchOptions.get(id);
  return o?.kind === kind ? o : undefined;
};
const firstOf = (c: Content, kind: LaunchOptionDef['kind'], prefer: string): LaunchOptionDef | undefined => opt(c, prefer, kind) ?? c.launchOptions.find((o) => o.kind === kind);

/** Live products allowed (licences don't count): 4 + ⌊product staff ÷ 4⌋ so specialized lineups fit cleanly. */
export const productCap = (v: Pick<View, 'content' | 'stat'>, t: MarketDef): number => 4 + Math.floor(read(v, t.polish.staffStat, 0) / 4);

/** Area a form sells in: the area of its first segment. */
export function formArea(c: Content, form: LaunchOptionDef): string | undefined {
  const first = Object.keys(form.fit ?? {})[0];
  return first ? c.byId.segments.get(first)?.area : undefined;
}

/** One-off cost of an announcement: its share of the fair valuation. */
export const announceCost = (v: Pick<View, 'content' | 'stat'>, a: LaunchOptionDef | undefined): number => Math.max(0, (a?.costShare ?? 0) * read(v, MARKET_READS.valuation, 0));

/** Validates a draft and builds the product it would launch (not yet added), or says why not. */
export function draftProduct(v: View, t: MarketDef, d: LaunchDraft): Product | string {
  const c = v.content;
  const s = v.slice;
  const form = opt(c, d.form, 'form');
  const unlocked = (id: string): boolean => isUnlocked(v.state, id);
  if (!form || !formOpen({ check: v.check, unlocked }, form)) return 'That form is not open yet'; // [NEON]
  if (!form.licence && !unlocked(t.gates.launch)) return 'Launches are not open yet'; // [NEON]
  const area = formArea(c, form);
  if (!area) return 'That form sells nowhere'; // [NEON]
  const day = v.state.time.day;
  const hasCustom = !form.licence && d.customPrice !== undefined && Number.isFinite(d.customPrice) && d.customPrice > 0;
  if (!form.licence && d.customPrice !== undefined && d.customPrice !== 0 && !(d.customPrice >= 0.01 && d.customPrice <= 10_000)) {
    return 'Custom price must be between $0.01 and $10,000 per M tokens';
  }
  const customPrice = hasCustom ? Math.round(d.customPrice! * 10000) / 10000 : 0;
  const pc = hasCustom ? priceClassOf(customPrice, formPref(c, form)) : undefined;
  const priceBandId = pc ? (pc === 'flagship' ? 'premium' : pc) : (d.price ?? 'standard');
  const price = form.licence ? undefined : opt(c, priceBandId, 'price');
  const announce = form.licence ? undefined : opt(c, d.announce ?? 'quiet', 'announce');
  const personality = form.personality ? firstOf(c, 'personality', d.personality ?? 'balanced') : undefined;
  if (!form.licence && (!price || !announce)) return 'Pick a price and an announcement'; // [NEON]
  if (form.personality && d.personality !== undefined && !opt(c, d.personality, 'personality')) return 'Unknown personality'; // [NEON]
  let model = '';
  let name = d.name?.trim() ?? '';
  if (form.licence) {
    if (s.products.some((p) => p.form === form.id && p.area === area)) return 'That licence is already signed'; // [NEON]
    if (!s.list.some((m) => !m.retired && m.area === area)) return 'Train a model in this area first'; // [NEON]
    name ||= c.byId.segments.get(Object.keys(form.fit ?? {})[0] ?? '')?.name ?? form.name;
  } else {
    const m = s.list.find((x) => x.id === d.model && !x.retired);
    if (!m) return 'Pick a model'; // [NEON]
    if (m.area !== area) return 'That model is for another area'; // [NEON]
    if (form.needsRl && !m.post.some((r) => r.method === form.needsRl)) return 'This form needs a post-trained model'; // [NEON]
    if (s.products.some((p) => p.model === m.id && p.form === form.id)) return 'That model is already on sale in this form'; // [NEON]
    const live = s.products.filter((p) => !opt(c, p.form, 'form')?.licence).length;
    if (live >= productCap(v, t)) return 'Hire product staff to run more products'; // [NEON]
    model = m.id;
    name ||= `${m.name} ${form.name}`; // [NEON] default product names
  }
  if (name.length > 40) return 'Names are 1–40 characters'; // [NEON]
  const m = s.list.find((x) => x.id === model);
  const bar = s.flows.bar[area] ?? 0;
  const priceScore = hasCustom ? Math.max(-1, Math.min(1, -0.5 * Math.log10(Math.max(0.01, customPrice) / Math.max(0.01, formPref(c, form))))) : (price?.score ?? 0);
  const score = m ? Math.min(10, Math.max(1, launchScore(benchCap(m), bar) + priceScore)) : 0;
  const bonus = m ? t.launch.perScore * (score - t.launch.pivot) * (announce?.bonus ?? 1) : 0;
  return { ...PRODUCT, id: '', name, model, area: area as Product['area'], form: form.id, price: price?.id ?? '', customPrice, personality: personality?.id ?? '', announce: announce?.id ?? '', day, score, bonus };
}

export interface LaunchPreview {
  product: Product;
  flow: ProductFlow;
  /** The whole market with the draft live. */
  market: MarketFlows;
  /** Its serving FLOP/s against the Serve allocation. */
  cost: number;
  /** Lab hype the launch adds (or costs). */
  hype: number;
  heat: number;
  board: number;
}

/** Lab hype, Heat and board change at launch. */
function launchEffects(c: Content, t: MarketDef, p: Product): { hype: number; heat: number; board: number } {
  const a = opt(c, p.announce, 'announce');
  const flop = a?.flop && p.score < a.flop.below ? a.flop : undefined;
  return { hype: t.launch.labShare * p.bonus + (flop?.hype ?? 0), heat: opt(c, p.personality, 'personality')?.heat ?? 0, board: flop?.board ?? 0 };
}

/** The Launch Table preview: the market with the draft live, as the next tick would see it. */
export function launchPreview(v: View, d: LaunchDraft): LaunchPreview | string {
  const t = v.content.tuning.market;
  if (!t) return 'No market rules'; // [NEON]
  const p = draftProduct(v, t, d);
  if (typeof p === 'string') return p;
  const draft = { ...p, id: '__draft' };
  const market = marketFlows(marketEnv(v, t), [...v.slice.products, draft]);
  const flow = market.products.at(-1);
  if (!flow) return 'No market rules'; // [NEON]
  return { product: draft, flow, market, cost: announceCost(v, opt(v.content, p.announce, 'announce')), ...launchEffects(v.content, t, p) };
}

function addReq(ctx: Ctx, flag: string, x: number): void {
  if (!(x !== 0 && Number.isFinite(x))) return;
  const prev = ctx.state.flags[flag];
  ctx.state.flags[flag] = (typeof prev === 'number' ? prev : 0) + x;
}

function launch(ctx: Ctx, d: LaunchDraft): CommandResult {
  const t = ctx.content.tuning.market;
  if (!t) return fail('No market rules'); // [NEON]
  const p = draftProduct(ctx, t, d);
  if (typeof p === 'string') return fail(p);
  const cost = announceCost(ctx, opt(ctx.content, p.announce, 'announce'));
  const cashId = ctx.content.tuning.finance?.cash ?? 'cash';
  const cash = ctx.state.resources[cashId] ?? 0;
  if (cost > 0 && cash - cost < -read(ctx, MARKET_READS.credit, 0) - 1e-6) return fail('Not enough cash for that launch'); // [NEON]
  if (cost > 0) ctx.state.resources[cashId] = cash - cost;
  const s = ctx.slice;
  s.idSeq += 1;
  const product: Product = { ...p, id: `p${s.idSeq}` };
  s.products.push(product);
  s.firstLaunch[p.form] ??= p.day;
  const fx = launchEffects(ctx.content, t, product);
  // Launch buzz goes through the world's launch multiplier (board seats, a conference talk); a flop's cost does not.
  addReq(ctx, fx.hype > 0 ? MARKET_REQ.launchHype : MARKET_REQ.hype, fx.hype);
  addReq(ctx, MARKET_REQ.heat, fx.heat);
  addReq(ctx, MARKET_REQ.board, fx.board);
  if (product.model !== '') {
    const launched = s.list.find((x) => x.id === product.model);
    if (launched) launched.internal = false;
    s.launch = { delta: fx.hype, day: p.day };
    ctx.state.flags[RIVAL_REQ.launch] = p.area;
  }
  ctx.log(product.model === '' ? `Signed: ${product.name}.` : `Launched ${product.name}. Review score ${product.score.toFixed(1)}.`); // [NEON]
  s.flows.market = marketFlows(marketEnv(ctx, t), s.products);
  ctx.markDirty();
  return ok;
}

function reprice(ctx: Ctx, p: { id: string; price?: string; customPrice?: number }): CommandResult {
  const prod = ctx.slice.products.find((x) => x.id === p.id);
  if (!prod || prod.price === '') return fail('Unknown product'); // [NEON]
  const t = ctx.content.tuning.market;
  if (p.customPrice !== undefined && p.customPrice > 0) {
    if (!(Number.isFinite(p.customPrice) && p.customPrice >= 0.01 && p.customPrice <= 10_000)) {
      return fail('Custom price must be between $0.01 and $10,000 per M tokens');
    }
    const form = opt(ctx.content, prod.form, 'form');
    prod.customPrice = Math.round(p.customPrice * 10000) / 10000;
    const pc = form ? priceClassOf(prod.customPrice, formPref(ctx.content, form)) : undefined;
    prod.price = pc ? (pc === 'flagship' ? 'premium' : pc) : prod.price;
    if (t) ctx.slice.flows.market = marketFlows(marketEnv(ctx, t), ctx.slice.products);
    ctx.markDirty();
    return ok;
  }
  if (!p.price || !opt(ctx.content, p.price, 'price')) return fail('Unknown price band'); // [NEON]
  prod.price = p.price;
  prod.customPrice = 0;
  if (t) ctx.slice.flows.market = marketFlows(marketEnv(ctx, t), ctx.slice.products);
  ctx.markDirty();
  return ok;
}

function unlaunch(ctx: Ctx, p: { id: string }): CommandResult {
  const i = ctx.slice.products.findIndex((x) => x.id === p.id);
  if (i < 0) return fail('Unknown product'); // [NEON]
  const [gone] = ctx.slice.products.splice(i, 1);
  if (gone) ctx.log(`${gone.name} is off the market.`); // [NEON]
  const t = ctx.content.tuning.market;
  if (t) {
    ctx.slice.flows.market =
      ctx.slice.products.length > 0
        ? marketFlows(marketEnv(ctx, t), ctx.slice.products)
        : { ...emptyMarket(), launchDelta: ctx.slice.launch.delta, launchDay: ctx.slice.launch.day };
  }
  ctx.markDirty();
  return ok;
}

/** Handler map spread into the models system's `commands` (decisions D19). */
export const productCommands = { launch, reprice, unlaunch };

/** Launch report (GDD §3.7): score; demand vs capacity; share; revenue per month; hype Δ; incident odds. */
function launchReports(ctx: Ctx, t: MarketDef, flows: MarketFlows): void {
  const day = ctx.state.time.day;
  for (const p of ctx.slice.products) {
    if (p.reported || p.model === '' || day < p.day + t.reportDays) continue;
    p.reported = true;
    const f = flows.products.find((x) => x.id === p.id);
    if (!f) continue;
    pushReport(ctx.slice, {
      kind: 'launch',
      day,
      model: p.model,
      tag: p.id,
      nums: { score: p.score, demand: f.tokens, served: f.served, fill: f.tokens > 0 ? f.served / f.tokens : 1, flops: f.flops, share: f.share, pick: f.pick, revenueMo: f.revenue / 12, margin: f.margin, hype: ctx.slice.launch.day === p.day ? ctx.slice.launch.delta : 0, incident: f.incident, price: f.price },
    });
    ctx.requestPause('Launch report', false); // [NEON]
  }
}

/** Removes products whose model is gone; applies scandal requests. */
function tidyProducts(ctx: Ctx, t: MarketDef): void {
  const s = ctx.slice;
  const before = s.products.length;
  s.products = s.products.filter((p) => p.model === '' || s.list.some((m) => m.id === p.model && !m.retired));
  if (s.products.length !== before) ctx.markDirty();
  const flags = ctx.state.flags;
  const hit = flags[MARKET_REQ.scandal];
  if (hit === undefined) return;
  delete flags[MARKET_REQ.scandal];
  const risk = (id: string): number => s.flows.market?.products.find((f) => f.id === id)?.incident ?? 0;
  const p = hit === true ? s.products.toSorted((a, b) => risk(b.id) - risk(a.id))[0] : s.products.find((x) => x.id === String(hit));
  if (p) {
    p.penalty = t.scandal.utility;
    p.penaltyUntil = ctx.state.time.day + t.scandal.days;
  }
}

const moved = (a: number, b: number): boolean => Math.abs(a - b) > 0.005 * Math.max(Math.abs(a), Math.abs(b));

/** Rebuild stats only when a market flow moves by more than 0.5 %. */
export function marketChanged(a: MarketFlows, b: MarketFlows): boolean {
  if (a.products.length !== b.products.length || a.launchDay !== b.launchDay) return true;
  return moved(a.market, b.market) || moved(a.licensing, b.licensing) || moved(a.users, b.users) || moved(a.incident, b.incident) || moved(a.flops, b.flops) || moved(a.share, b.share) || moved(a.fill, b.fill);
}

/**
 * The market tick: flows, unserved-demand drain, reports. Returns the new
 * flows; the caller stores them in `flows.market`.
 */
export function marketTick(ctx: Ctx): MarketFlows {
  const t = ctx.content.tuning.market;
  if (!t) return emptyMarket();
  tidyProducts(ctx, t);
  if (ctx.slice.products.length === 0) return { ...emptyMarket(), launchDelta: ctx.slice.launch.delta, launchDay: ctx.slice.launch.day };
  const flows = marketFlows(marketEnv(ctx, t), ctx.slice.products);
  // Unserved demand (GDD §2.7): hype −0.5/mo and Chat Heat +0.3/mo per 10 % unserved, as accumulated requests.
  const steps = (1 - flows.fill) / t.unserved.step;
  if (steps > 0 && flows.flops > 0 && ctx.dtYears > 0) {
    addReq(ctx, MARKET_REQ.hype, t.unserved.hypePerMonth * 12 * steps * ctx.dtYears);
    addReq(ctx, MARKET_REQ.heat, t.unserved.heatPerMonth * 12 * steps * flows.heatShare * ctx.dtYears);
  }
  launchReports(ctx, t, flows);
  return flows;
}

/** The modifiers the market publishes (GDD §3.7 Publishes). [NEON] labels */
export function marketMods(s: Readonly<ModelsState>, content: Content): Modifier[] {
  const f = s.flows.market ?? emptyMarket();
  const t = content.tuning.market;
  if (!t) return [];
  const src = (label: string) => ({ kind: 'system', id: 'models', label }) as const;
  const out: Modifier[] = [];
  const names = new Map(s.products.map((p) => [p.id, p.name]));
  for (const p of f.products) {
    const name = names.get(p.id) ?? p.id;
    const licence = s.products.find((x) => x.id === p.id)?.model === '';
    out.push({ stat: licence ? 'income.licensing' : 'income.market', op: 'flat', value: p.revenue, source: src(name) });
    if (p.flops > 0) out.push({ stat: 'serve.demand', op: 'flat', value: p.flops, source: src(name) });
    if (p.served > 0) out.push({ stat: 'users.tokens', op: 'flat', value: p.served, source: src(name) });
    if (p.incident > 0) out.push({ stat: 'risk.incidentRate', op: 'flat', value: p.incident, source: src(name) });
  }
  out.push({ stat: 'safety.need', op: 'flat', value: 0.03 * f.flops, source: src('3 % of product serving') });
  out.push({ stat: `market.share.${t.shareArea}`, op: 'flat', value: f.share, source: src('Your revenue ÷ all revenue') });
  out.push({ stat: 'market.products', op: 'flat', value: s.products.filter((p) => p.model !== '').length, source: src('Products on sale') });
  // Live products per form (`market.live.<form>`): unlock triggers and pacing milestones read them.
  const forms = new Map<string, number>();
  for (const p of s.products) forms.set(p.form, (forms.get(p.form) ?? 0) + 1);
  for (const [form, n] of forms) if (content.byId.stats.has(`market.live.${form}`)) out.push({ stat: `market.live.${form}`, op: 'flat', value: n, source: src('Live products') }); // [NEON]
  out.push({ stat: 'market.fill', op: 'flat', value: f.flops > 0 ? f.fill - 1 : 0, source: src('Serve allocation ÷ demand') });
  if (f.launchDay >= 0) out.push({ stat: 'hype.launchDelta', op: 'flat', value: f.launchDelta, source: src('Newest launch') });
  return out;
}
