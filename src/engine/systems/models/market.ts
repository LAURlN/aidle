/**
 * The market (GDD §2.7, slice S6): adoption, logit shares, demand, serving,
 * revenue, gross margin and incident odds for the player's products against
 * the rivals' releases. Pure functions: the tick and the Launch Table preview
 * call the same `marketFlows`, so a preview matches what the launch then does.
 *
 * Per segment s:
 * - Sellers: the player's products whose form fits s, and each rival lab's best
 *   release in s's area once it sells a fitting form (content `rivals[].products`).
 * - Adoption A_s = σ((best real capability sold in s − q0) / w); 0 with no seller.
 *   So the chat boom starts when anyone sells an RLHF'd chat model near 24.5.
 * - Utility U = a·tanh((q − bar)/w) − b·log10(P/Pref) + hype + fit + polish
 *   + personality + penalties; share = e^U / (1 + Σ e^U).
 * - Demand tokens/yr = S·A·share/Pref (× 1e6, Pref is per million). Licences
 *   (b = 0) earn S·A·share and serve nothing.
 * - Every product gets the same served fraction f = min(1, serve alloc ÷ demand),
 *   demand including engineers' internal use; revenue = served × price.
 * - Segment sizes S(t) are read at the market year: the later of the date and
 *   the year the world standard reaches the field's best (owner answer #1).
 */
import type { Content, LaunchOptionDef, MarketDef, RivalDef, SegmentDef } from '#engine/core/content.ts';
import { curveAt } from '#engine/core/curve.ts';
import type { AreaId, Cond } from '#engine/core/types.ts';
import { modelContender, rivalContender, rivalFocus, tokensPerSec, type Contender } from './bench.ts';
import { benchCap, realCap, SEC_PER_DAY } from './formula.ts';
import { computeSegmentDynamics, type DynamicSeller } from './market-dynamics.ts';
import { modelTokenEfficiency, sizeProfile } from './params.ts';
import { isRivalInactive } from './rival-sim.ts';
import { playerBest, rivalBest, worldStandard } from './rivals.ts';
import { emptyMarket, type MarketFlows, type ModelEntry, type ModelsState, type Product, type ProductFlow, type RivalModel, type SegFlow } from './state.ts';

export { emptyMarket };
export type { MarketFlows, Product, ProductFlow, SegFlow };

/** In-game seconds per in-game year: serving FLOP/s = tokens/yr × FLOP/token ÷ this. */
export const SEC_PER_YEAR = 365 * SEC_PER_DAY;
/** Prices are per million tokens. */
const PER_M = 1e6;


/** What the market reads from the rest of the game this tick. */
export interface MarketEnv {
  content: Content;
  t: MarketDef;
  slice: Readonly<ModelsState>;
  day: number;
  /** Calendar year at `day`. */
  year: number;
  /** Lab hype (0–100). */
  hype: number;
  /** Bar per area today. */
  bar: Readonly<Record<string, number>>;
  check: (c: Cond) => boolean;
  unlocked: (id: string) => boolean;
  /** `split.alloc.serve`, `serve.internal` (engineer access), product staff, `serve.eff`. */
  serveAlloc: number;
  internal: number;
  staff: number;
  serveEff: number;
  /** Lab token efficiency multiplier (`token.eff`, default 1): higher = fewer tokens/task → lower effective price/task & serving FLOPs. */
  tokenEff?: number;
  /** Hardware and facility cost per achieved FLOP/s per year. */
  costPerFlops: number;
  safety: number;
  incidentMult: number;
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
const fin = (x: number): number => (Number.isFinite(x) ? x : 0);

/** FLOP per served token (GDD §2.7): 2 × sqrt(10^runC / 120) × N_size × (1 − 0.5 × speed share) × serve.eff. */
export function flopPerToken(runC: number, serveCost: number, speedShare: number, serveEff = 1): number {
  return 2 * Math.sqrt(10 ** runC / 120) * Math.max(0, serveCost) * (1 - 0.5 * Math.min(1, Math.max(0, speedShare))) * Math.max(1e-9, serveEff);
}

/** Year at which a world-standard table reaches `cap` (its first year below the table, its last above). */
export function yearAtW(points: readonly [number, number][], cap: number): number {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return -Infinity;
  if (cap <= first[1]) return first[0];
  if (cap >= last[1]) return last[0];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1] ?? first;
    const [x1, y1] = points[i] ?? last;
    if (cap <= y1) return y1 === y0 ? x0 : x0 + ((x1 - x0) * (cap - y0)) / (y1 - y0);
  }
  return last[0];
}

/** The year segment sizes are read at in an area: the date, or later when the field is ahead of history. */
export function marketYear(env: Pick<MarketEnv, 'content' | 't' | 'slice' | 'year'>, area: AreaId): number {
  if (!env.t.fieldYear) return env.year;
  const pts = env.content.byId.worldStandard.get(area)?.points ?? [];
  const you = playerBest(env.slice, area);
  const best = Math.max(worldStandard(env.content, area, env.year), rivalBest(env.slice.rivals[area] ?? []), you ? benchCap(you) : 0);
  return Math.max(env.year, yearAtW(pts, best));
}

/** S(t) of a segment at a year, $ per year. */
export const segmentSize = (s: SegmentDef, year: number): number => curveAt({ id: s.id, interp: 'log', points: s.size }, year);

/** Adoption A = σ((best − q0) / w); exactly 0 when nobody sells here. */
export const adoption = (t: MarketDef, s: SegmentDef, best: number, sellers: number): number => (sellers > 0 ? sigmoid((best - s.q0) / t.adoptWidth) : 0);

/** Logit shares against the outside option (U₀ = 0). The result sums to < 1. */
export function logitShares(us: readonly number[]): number[] {
  const top = Math.max(0, ...us);
  const ex = us.map((u) => Math.exp(u - top));
  const denom = Math.exp(-top) + ex.reduce((a, b) => a + b, 0);
  return ex.map((e) => e / denom);
}

/** The player may sell in this segment now. */
export const segmentOpen = (env: Pick<MarketEnv, 'check' | 'unlocked'>, s: SegmentDef): boolean => env.unlocked(s.unlock) && (s.when === undefined || env.check(s.when));

/** A launch form is available now. */
export const formOpen = (env: Pick<MarketEnv, 'check' | 'unlocked'>, f: LaunchOptionDef): boolean => f.kind === 'form' && (f.unlock === undefined || env.unlocked(f.unlock)) && (f.when === undefined || env.check(f.when));

/** Focus share a segment rewards: the sum of its (active) axes. */
function focusShare(env: Pick<MarketEnv, 'check'>, s: SegmentDef, focus: Readonly<Record<string, number>>): number {
  let x = 0;
  for (const f of s.focus) if (f.when === undefined || env.check(f.when)) x += focus[f.axis] ?? 0;
  return x;
}

/** Product fit in a segment: form fit + slope × (focus share − pivot) + personality and lab extras. */
const fitOf = (env: MarketEnv, s: SegmentDef, form: LaunchOptionDef, focus: Readonly<Record<string, number>>, extra: number): number =>
  (form.fit?.[s.id] ?? 0) + env.t.fitSlope * (focusShare(env, s, focus) - env.t.fitPivot) + extra;

/** Quality, price and hype terms of the utility. */
function baseUtility(env: MarketEnv, s: SegmentDef, q: number, price: number, pref: number, hype: number): number {
  const t = env.t;
  const bar = env.bar[s.area] ?? 0;
  const priceTerm = s.b > 0 ? s.b * Math.log10(Math.max(price, t.priceFloor * pref) / pref) : 0;
  return s.a * Math.tanh((q - bar) / t.qualityWidth) - priceTerm + (t.hypeWeight * (hype - t.hype.neutral)) / t.hype.neutral;
}

const opt = (content: Content, id: string): LaunchOptionDef | undefined => content.byId.launchOptions.get(id);

/** Best live model in an area by real capability (what a licence sells). */
export function bestReal(list: readonly ModelEntry[], area: AreaId): ModelEntry | undefined {
  let best: ModelEntry | undefined;
  for (const m of list) if (!m.retired && m.area === area && (!best || realCap(m) > realCap(best))) best = m;
  return best;
}

/** The model a product sells now (a licence follows the best one), or undefined when it is gone. */
export function productModel(list: readonly ModelEntry[], content: Content, p: Readonly<Product>): ModelEntry | undefined {
  if (opt(content, p.form)?.licence) return bestReal(list, p.area);
  return list.find((m) => m.id === p.model && !m.retired);
}

/** Price base of a form: the reference price of its first segment. */
export function formPref(content: Content, form: LaunchOptionDef): number {
  const first = Object.keys(form.fit ?? {})[0];
  return (first ? content.byId.segments.get(first)?.pref : undefined) ?? 1;
}

/** A product's price per million tokens (custom price when > 0, else preset price band × form refPrice). */
export function productPrice(content: Content, p: Pick<Product, 'form' | 'price'> & { customPrice?: number }): number {
  const form = opt(content, p.form);
  if (!form) return 0;
  if (form.licence) return formPref(content, form);
  if (p.customPrice && p.customPrice > 0) return p.customPrice;
  return (opt(content, p.price)?.mult ?? 1) * formPref(content, form);
}

/** Product hype: lab hype + the launch bonus, halving every `halfLifeDays`. */
export const productHype = (env: Pick<MarketEnv, 't' | 'hype' | 'day'>, p: Pick<Product, 'bonus' | 'day'>): number => env.hype + p.bonus * 2 ** (-Math.max(0, env.day - p.day) / env.t.launch.halfLifeDays);

interface Seller {
  /** Index into the products list, or −1 for a rival. */
  p: number;
  lab: string;
  q: number;
  price: number;
  speed: number;
  contender: Contender;
  u: number;
}

/** Whether a rival lab sells a form now: from its year, or `followDays` after the player first launched that form. */
function rivalSells(env: MarketEnv, f: { form: string; from?: number }, followDays: number): boolean {
  if (f.from === undefined || env.year >= f.from) return true;
  const first = env.slice.firstLaunch[f.form];
  return first !== undefined && env.day >= first + followDays;
}

/** Each rival lab's seller in a segment: its best release there, under the fitting form it rates highest. */
function rivalSellers(env: MarketEnv, s: SegmentDef, pref: number): Seller[] {
  const t = env.content.tuning.rivals;
  const out: Seller[] = [];
  const releases = env.slice.rivals[s.area] ?? [];
  for (const def of env.content.rivals) {
    if (isRivalInactive(env.slice, def.id)) continue;
    const forms = (def.products?.forms ?? []).filter((f) => opt(env.content, f.form)?.fit?.[s.id] !== undefined && rivalSells(env, f, t?.followDays ?? 180));
    const best = releases.filter((r) => r.lab === def.id).reduce<RivalModel | undefined>((b, r) => (!b || r.capability > b.capability ? r : b), undefined);
    if (forms.length === 0 || !best) continue;
    const age = Math.max(0, (env.day - best.day) / 365);
    const price = s.pref * def.priceMult * (1 - (t?.priceDecay ?? 0)) ** age;
    let u = -Infinity;
    for (const f of forms) u = Math.max(u, rivalUtility(env, s, def, opt(env.content, f.form), best, price, pref));
    const speedRef = t?.speedRefFlops ?? 1e15;
    const speed = tokensPerSec(speedRef, best.capability, 1, def.focus?.['speed'] ?? 0.2);
    out.push({ p: -1, lab: def.id, q: best.capability, price, speed, contender: rivalContender(best, def, env.content), u });
  }
  return out;
}

function rivalUtility(env: MarketEnv, s: SegmentDef, def: RivalDef, form: LaunchOptionDef | undefined, r: RivalModel, price: number, pref: number): number {
  if (!form) return -Infinity;
  const pers = form.personality && def.personality ? opt(env.content, def.personality) : undefined;
  const extra = (def.products?.segFit?.[s.id] ?? 0) + (pers?.segFit?.[s.id] ?? 0) + (pers?.utility ?? 0);
  return baseUtility(env, s, r.capability, price, pref, env.t.hype.neutral) + fitOf(env, s, form, rivalFocus(def, env.content), extra);
}

/** Reference price after rival price cuts: each lab with a cut and a recent release in the area applies it once. */
function cutPref(env: MarketEnv, s: SegmentDef): number {
  let pref = s.pref;
  for (const def of env.content.rivals) {
    const cut = def.products?.prefCut;
    if (cut && (env.slice.rivals[s.area] ?? []).some((r) => r.lab === def.id && env.day - r.day < cut.days)) pref *= cut.mult;
  }
  return pref;
}

/** All market flows for a list of products (the slice's, or with a hypothetical launch appended). */
export function marketFlows(env: MarketEnv, products: readonly Product[]): MarketFlows {
  const { content, t } = env;
  const sizes = content.byId.sizes;
  const models = products.map((p) => productModel(env.slice.list, content, p));
  const forms = products.map((p) => opt(content, p.form));
  const live = products.filter((_, i) => models[i] && forms[i] && !forms[i]?.licence).length;
  const polish = live > 0 ? -t.polish.penalty * (1 - Math.min(1, env.staff / (t.polish.perProduct * live))) : 0;
  const labTokenEff = Math.max(0.5, env.tokenEff ?? 1);
  const tokEffs = products.map((_, i) => {
    const m = models[i];
    return m && !forms[i]?.licence ? modelTokenEfficiency(m.size, m.paramsB ?? 0, m.focus['speed'] ?? 0, labTokenEff, sizes) : 1;
  });
  const perToken = products.map((_, i) => {
    const m = models[i];
    if (!m || forms[i]?.licence) return 0;
    const sc = sizeProfile(m.size, m.paramsB ?? 0, sizes).serveCost;
    return flopPerToken(m.base.runC, sc, m.focus['speed'] ?? 0, env.serveEff) / (tokEffs[i] ?? 1);
  });
  const prices = products.map((p) => productPrice(content, p));
  const hypes = products.map((p) => productHype(env, p));
  const tokens = products.map(() => 0);
  const licence = products.map(() => 0);
  const bySeg: { seg: number; p: number; tokens: number; revenue: number }[] = [];
  const pick = products.map(() => 0);
  const segs: SegFlow[] = [];
  const marketYears = new Map<AreaId, number>();
  const methods = content.tuning.models?.rlMethods ?? [];
  const speedRef = content.tuning.rivals?.speedRefFlops ?? 1e15;
  for (const s of content.segments) {
    const pref = cutPref(env, s);
    const sellers: Seller[] = [];
    products.forEach((p, i) => {
      const m = models[i];
      const form = forms[i];
      if (!m || !form || form.fit?.[s.id] === undefined || m.area !== s.area || !segmentOpen(env, s)) return;
      const pers = form.personality ? opt(content, p.personality) : undefined;
      const extra = (pers?.segFit?.[s.id] ?? 0) + (pers?.utility ?? 0) + (p.penaltyUntil > env.day ? p.penalty : 0) + (form.licence ? 0 : polish);
      const q = realCap(m);
      const sc = sizeProfile(m.size, m.paramsB ?? 0, sizes).serveCost;
      const speed = tokensPerSec(speedRef, m.base.runC, sc, m.focus['speed'] ?? 0, env.serveEff);
      const listPrice = prices[i] ?? 0;
      const taskPrice = listPrice / (tokEffs[i] ?? 1);
      sellers.push({
        p: i,
        lab: '',
        q,
        price: listPrice,
        speed,
        contender: modelContender(m, methods),
        u: baseUtility(env, s, q, taskPrice, pref, hypes[i] ?? 0) + fitOf(env, s, form, m.focus, extra),
      });
    });
    const rivals = rivalSellers(env, s, pref);
    const all = [...sellers, ...rivals];
    const dynSellers: DynamicSeller[] = all.map((x, idx) => ({ idx, q: x.q, price: x.price, speed: x.speed, contender: x.contender }));
    const dyn = computeSegmentDynamics(content, env.check, env.slice.bench, s, pref, env.bar[s.area] ?? 0, rivals.length, dynSellers);
    const best = all.reduce((b, x) => Math.max(b, x.q), 0);
    const A = adoption(t, s, best, all.length);
    if (!marketYears.has(s.area)) marketYears.set(s.area, marketYear(env, s.area));
    const size = segmentSize(s, marketYears.get(s.area) ?? env.year) * dyn.expansion;
    const shares = logitShares(all.map((x, idx) => x.u + (dyn.utilityDelta[idx] ?? 0)));
    let rivalRevenue = 0;
    all.forEach((x, j) => {
      const spend = size * A * (shares[j] ?? 0);
      // Licence segments (b = 0) charge everyone the reference fee and serve no tokens.
      const revenue = s.b > 0 ? (spend * x.price) / pref : spend;
      if (x.p < 0) {
        rivalRevenue += revenue;
        return;
      }
      if (Object.keys(forms[x.p]?.fit ?? {})[0] === s.id) pick[x.p] = shares[j] ?? 0;
      if (s.b > 0) {
        const tk = (spend / pref) * PER_M;
        tokens[x.p] = (tokens[x.p] ?? 0) + tk;
        bySeg.push({ seg: segs.length, p: x.p, tokens: tk, revenue });
      } else {
        licence[x.p] = (licence[x.p] ?? 0) + revenue;
        bySeg.push({ seg: segs.length, p: x.p, tokens: 0, revenue });
      }
    });
    segs.push({ id: s.id, size, adoption: A, best, pref, mine: 0, all: rivalRevenue, rivals: rivals.length, expansion: dyn.expansion, driver: dyn.driver });
  }
  // Serving: one fill for all, engineers' internal use included.
  const flops = products.map((_, i) => ((tokens[i] ?? 0) * (perToken[i] ?? 0)) / SEC_PER_YEAR);
  const productFlops = flops.reduce((a, b) => a + b, 0);
  const demand = productFlops + Math.max(0, env.internal);
  const fill = demand > 0 ? Math.min(1, Math.max(0, env.serveAlloc) / demand) : 1;
  const revenue = products.map((_, i) => licence[i] ?? 0);
  const served = products.map((_, i) => (tokens[i] ?? 0) * fill);
  const segServed = new Map<string, number>();
  for (const x of bySeg) {
    const r = x.tokens > 0 ? x.revenue * fill : x.revenue;
    if (x.tokens > 0) revenue[x.p] = (revenue[x.p] ?? 0) + r;
    const seg = segs[x.seg];
    if (seg) {
      seg.mine += r;
      seg.all += r;
    }
    segServed.set(`${x.p}/${x.seg}`, x.tokens * fill);
  }
  const cover = 1 - t.incident.safetyCut * Math.min(1, Math.max(0, env.safety));
  const flows: ProductFlow[] = products.map((p, i) => {
    const m = models[i];
    const form = forms[i];
    const price = prices[i] ?? 0;
    const costPerToken = (env.costPerFlops * (perToken[i] ?? 0)) / SEC_PER_YEAR;
    const pers = form?.personality ? opt(content, p.personality) : undefined;
    const risk = (m?.traits.risk ?? 1) * (pers?.risk ?? 1);
    let incident = 0;
    for (const x of bySeg) if (x.p === i) incident += (content.segments[x.seg]?.incident ?? 0) * Math.sqrt((segServed.get(`${i}/${x.seg}`) ?? 0) / t.incident.ref);
    const first = Object.keys(form?.fit ?? {})[0];
    const seg = segs.find((s) => s.id === first);
    const mine = bySeg.filter((x) => x.p === i && segs[x.seg]?.id === first).reduce((a, x) => a + (x.tokens > 0 ? x.revenue * fill : x.revenue), 0);
    return {
      id: p.id,
      model: m?.id ?? '',
      tokens: fin(tokens[i] ?? 0),
      served: fin(served[i] ?? 0),
      revenue: fin(revenue[i] ?? 0),
      flops: fin(flops[i] ?? 0),
      price,
      margin: form?.licence || !(price > 0) ? 1 : fin(1 - costPerToken / (price / PER_M)),
      incident: fin(incident * risk * cover * Math.max(0, env.incidentMult)),
      hype: hypes[i] ?? 0,
      quality: m ? realCap(m) : 0,
      pick: pick[i] ?? 0,
      share: seg && seg.all > 0 ? mine / seg.all : 0,
    };
  });
  const isLicence = (i: number): boolean => forms[i]?.licence === true;
  const sumIf = (pred: (i: number) => boolean, xs: readonly number[]): number => xs.reduce((a, x, i) => a + (pred(i) ? x : 0), 0);
  const area = segs.filter((s) => content.byId.segments.get(s.id)?.area === t.shareArea);
  const areaAll = area.reduce((a, s) => a + s.all, 0);
  const heatFlops = sumIf((i) => t.unserved.heatForms.includes(products[i]?.form ?? ''), flops);
  return {
    products: flows,
    segs,
    licensing: fin(sumIf(isLicence, revenue)),
    market: fin(sumIf((i) => !isLicence(i), revenue)),
    users: fin(served.reduce((a, b) => a + b, 0)),
    incident: flows.reduce((a, f) => a + f.incident, 0),
    share: areaAll > 0 ? area.reduce((a, s) => a + s.mine, 0) / areaAll : 0,
    flops: fin(productFlops),
    fill,
    heatShare: productFlops > 0 ? heatFlops / productFlops : 0,
    launchDelta: env.slice.launch.delta,
    launchDay: env.slice.launch.day,
  };
}
