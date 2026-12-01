/**
 * Rival labs and the field (GDD §2.6, §5.7; owner answer #1; slice S7).
 *
 * - Each rival lab releases one model per area about every `cadence` days, at
 *   `reference + offset + N(0, σ)` (benchmark capability adds its bench bias).
 * - **History is free**: the reference is the world standard W(t), pulled up
 *   toward a player who is ahead of it (`catchUp × aggr × lead over W`). A
 *   player who leads the bar also makes rivals release sooner and aim higher.
 *   A lab enters an area in its historical year, or `followDays` after the
 *   player first ships there, whichever comes first (once the lab exists).
 * - Entries and releases are processed in day order with exact days, so one
 *   big step draws the same rolls as many small ones.
 * - The bar = max(W, best rival benchmark capability).
 * - The field-state era (`field.era`) is the highest era whose threshold the
 *   field (W, rivals or the player) has reached. It never goes back.
 *
 * Stats written (via `rivalPub` and `index.ts`): `rival.best.<area>`,
 * `lab.rank.<area>`, `lab.no1Days.<area>`, `lab.leadAreas`, `lab.ii`,
 * `bench.version`, `talent.pressure`, `field.era`; `bar.<area>` through `barOf`.
 * Request flags: `req.models.rivalBoost` (added to the next release),
 * `req.models.playerLaunch` (= area id; S6 sets it when the player launches).
 */
import { dayAtYear, yearAtDay } from '#engine/core/calendar.ts';
import type { Content, RivalDef, RivalsDef } from '#engine/core/content.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import { AREAS, type AreaId } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { benchTick, contenders, indexBenches, indexScore, modelContender } from './bench.ts';
import { benchCap, worldAt } from './formula.ts';
import { DIFFICULTY_CATCHUP, isRivalInactive, rivalSimCapBonus } from './rival-sim.ts';
import { RIVAL_HISTORY_LIMIT, type ModelEntry, type ModelsState, type RivalHistoryEntry, type RivalModel } from './state.ts';

type Ctx = SystemCtx<ModelsState>;

export const RIVAL_REQ = { boost: 'req.models.rivalBoost', launch: 'req.models.playerLaunch' } as const;
/** The player's row id on leaderboards and in `crown`. */
export const YOU = 'you';

const key = (lab: string, area: string): string => `${lab}/${area}`;

/** The player's released live model with the best benchmark capability in an area. */
export function playerBest(s: Readonly<ModelsState>, area: AreaId): ModelEntry | undefined {
  let best: ModelEntry | undefined;
  for (const m of s.list) if (!m.retired && !m.internal && m.area === area && (!best || benchCap(m) > benchCap(best))) best = m;
  return best;
}

/** Best rival benchmark capability in a list (0 for none). */
export const rivalBest = (list: readonly RivalModel[]): number => list.reduce((b, r) => Math.max(b, r.bench), 0);

/** World standard in an area at a year: held before its first anchor (the bar), or 0 there (`started`: the field). */
export function worldStandard(content: Content, area: AreaId, year: number, started = false): number {
  const pts = content.byId.worldStandard.get(area)?.points ?? [];
  if (started && !(year >= (pts[0]?.[0] ?? Infinity))) return 0;
  return worldAt(pts, year);
}

/** The bar today (GDD §2.6): max(W, best rival benchmark capability). */
export function barOf(content: Content, s: Readonly<ModelsState>, area: AreaId, day: number): number {
  return Math.max(worldStandard(content, area, yearAtDay(day, content.pacing.calendar)), rivalBest(s.rivals[area] ?? []));
}

/** Breakdown label for `bar.<area>`: who sets it. [NEON] */
export function barLabel(content: Content, s: Readonly<ModelsState>, area: AreaId, day: number): string {
  const list = s.rivals[area] ?? [];
  const top = list.reduce<RivalModel | undefined>((b, r) => (!b || r.bench > b.bench ? r : b), undefined);
  const w = worldStandard(content, area, yearAtDay(day, content.pacing.calendar));
  return top && top.bench > w ? `Best rival: ${top.name}` : 'World standard';
}

/** Today's price of a rival model: launch price falling by `priceDecay` per year of age. */
export const rivalPrice = (t: RivalsDef, r: RivalModel, day: number): number => r.price * (1 - t.priceDecay) ** Math.max(0, (day - r.day) / 365);

export interface BoardRow {
  /** Rival lab id, or `YOU`. */
  lab: string;
  /** Model id (rival release id or the player's model id). */
  model: string;
  name: string;
  bench: number;
}

/** A leaderboard (GDD §2.6): each lab's best kept model and the player's best, highest first. */
export function leaderboard(s: Readonly<ModelsState>, area: AreaId): BoardRow[] {
  const best = new Map<string, RivalModel>();
  for (const r of s.rivals[area] ?? []) {
    const b = best.get(r.lab);
    if (!b || r.bench > b.bench) best.set(r.lab, r);
  }
  const rows: BoardRow[] = [...best.values()].map((r) => ({ lab: r.lab, model: r.id, name: r.name, bench: r.bench }));
  const you = playerBest(s, area);
  if (you) rows.push({ lab: YOU, model: you.id, name: you.name, bench: benchCap(you) });
  // Ties go to whoever got there first: incumbents (rivals) sort ahead.
  return rows.toSorted((a, b) => b.bench - a.bench || (a.lab === YOU ? 1 : 0) - (b.lab === YOU ? 1 : 0));
}

/** The player's 1-based rank in a board, 0 when not on it. */
export const rankOf = (rows: readonly BoardRow[]): number => rows.findIndex((r) => r.lab === YOU) + 1;

/** Standard normal from two uniform draws (Box–Muller). */
function normal(next: () => number): number {
  const u = 1 - next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
}

const gone = (def: RivalDef, year: number): boolean => def.leaveYear !== undefined && year >= def.leaveYear;

/**
 * Day a lab enters an area: its historical year, or `followDays` after the
 * player's first model there, whichever comes first. A lab only follows once
 * it exists (its earliest entry year): history is free, founding dates are not.
 */
function enterDay(ctx: Ctx, t: RivalsDef, def: RivalDef, from: number, area: AreaId): number {
  const cal = ctx.content.pacing.calendar;
  let first = Infinity;
  for (const m of ctx.slice.list) if (!m.internal && m.area === area && m.day < first) first = m.day;
  const founded = Math.min(...def.areas.map((a) => a.from));
  return Math.max(0, Math.min(dayAtYear(from, cal), Math.max(dayAtYear(founded, cal), first + t.followDays)));
}

function release(ctx: Ctx, t: RivalsDef, def: RivalDef, area: AreaId, day: number): void {
  const s = ctx.slice;
  const list = (s.rivals[area] ??= []);
  const w = worldStandard(ctx.content, area, yearAtDay(day, ctx.content.pacing.calendar));
  const you = playerBest(s, area);
  const yb = you ? benchCap(you) : 0;
  const leading = you !== undefined && yb - Math.max(w, rivalBest(list)) > t.leadMargin;
  const diffCatch = DIFFICULTY_CATCHUP[ctx.state.info.difficulty ?? 'standard'] ?? DIFFICULTY_CATCHUP.standard;
  const effCatch = Math.min(1.02, diffCatch * (0.65 + 0.45 * def.aggr));
  const chase = effCatch * Math.max(0, yb - w - t.leadMargin);
  const lab = s.rivalLabs[def.id];
  const yoloMult = lab?.playstyle === 'frontier' ? 1.15 : 1;
  const luck = def.sigma * yoloMult * normal(() => ctx.rng.next());
  const simBonus = rivalSimCapBonus(def, lab, day, ctx.content.pacing.calendar);
  let cap = w + chase + def.offset + (leading ? t.offsetAdd * def.aggr : 0) + luck + simBonus + s.rivalBoost;
  if (lab) {
    lab.lastLuck = Math.round(luck * 100) / 100;
    lab.runsDone += 1;
  }
  s.rivalBoost = 0;
  let straw = '';
  if (def.distills && leading && you && ctx.check(def.distills.when)) {
    cap += def.distills.bonus;
    straw = you.id;
    // The world raises the "caught distilling" card (D18).
    ctx.state.flags['req.world.distilled'] = true;
  }
  const top = Math.max(rivalBest(list), yb);
  const mine = list.filter((r) => r.lab === def.id);
  const gen = mine.reduce((g, r) => Math.max(g, r.gen), 0) + 1;
  const areaName = ctx.content.byId.areas.get(area)?.name ?? area;
  ctx.slice.idSeq += 1;
  const r: RivalModel = { id: `x${s.idSeq}`, lab: def.id, name: `${def.name} ${areaName} ${gen}`, capability: cap, bench: cap + (def.benchBias ?? 0), price: (t.refPrice[area] ?? 0) * def.priceMult, day, gen, straw }; // [NEON] model names
  list.push(r);
  s.rivalHistory.push({ lab: r.lab, area, day: r.day, cap: r.capability, bench: r.bench, name: r.name });
  if (s.rivalHistory.length > RIVAL_HISTORY_LIMIT) {
    s.rivalHistory.splice(0, s.rivalHistory.length - RIVAL_HISTORY_LIMIT);
  }
  if (mine.length + 1 > t.keep) {
    const oldest = mine.reduce((o, x) => (x.gen < o.gen ? x : o));
    list.splice(list.indexOf(oldest), 1);
  }
  const jitter = 1 + t.cadenceJitter * (2 * ctx.rng.next() - 1);
  s.rivalNext[key(def.id, area)] = day + def.cadence * jitter * (leading ? 1 - t.cadenceCut * def.aggr : 1);
  // Only news makes the log: a release that takes #1 or beats your best (GDD §4: "a rival release beats your best").
  const news = r.bench > top || (you !== undefined && r.bench > yb);
  if (news && isUnlocked(ctx.state, t.gates.board) && ctx.content.areas.some((a) => a.id === area && isUnlocked(ctx.state, a.unlock))) {
    ctx.log(`${def.name} released ${r.name}${straw ? ', distilled from your model' : ''}.`); // [NEON]
  }
}

function consumeRequests(ctx: Ctx): void {
  const flags = ctx.state.flags;
  const boost = Number(flags[RIVAL_REQ.boost] ?? 0);
  if (RIVAL_REQ.boost in flags) {
    if (Number.isFinite(boost)) ctx.slice.rivalBoost += boost;
    delete flags[RIVAL_REQ.boost];
  }
  const launched = flags[RIVAL_REQ.launch];
  if (launched === undefined) return;
  delete flags[RIVAL_REQ.launch];
  const day = ctx.state.time.day;
  for (const def of ctx.content.rivals) {
    const k = key(def.id, String(launched));
    const next = ctx.slice.rivalNext[k];
    if (!def.answersLaunch || next === undefined || !ctx.rng.chance(def.answersLaunch.chance)) continue;
    ctx.slice.rivalNext[k] = Math.min(next, day + ctx.rng.next() * def.answersLaunch.days);
  }
}

/** Next pending entry or release up to `day`, earliest first (ties: content order). */
function nextEvent(ctx: Ctx, t: RivalsDef, day: number): { def: RivalDef; area: AreaId; at: number; enter: boolean } | undefined {
  let best: { def: RivalDef; area: AreaId; at: number; enter: boolean } | undefined;
  const areas = new Set(ctx.content.areas.map((a) => a.id));
  for (const def of ctx.content.rivals) {
    if (isRivalInactive(ctx.slice, def.id)) continue;
    for (const e of def.areas) {
      if (!areas.has(e.area)) continue;
      const next = ctx.slice.rivalNext[key(def.id, e.area)];
      const at = next ?? enterDay(ctx, t, def, e.from, e.area);
      if (at > day || (best && at >= best.at) || gone(def, yearAtDay(at, ctx.content.pacing.calendar))) continue;
      best = { def, area: e.area, at, enter: next === undefined };
    }
  }
  return best;
}

/** A cheap fingerprint of the player's live models: changes when one ships, retires or gains from RL. */
export function playerSig(s: Readonly<ModelsState>): number {
  let sig = s.list.length;
  for (const m of s.list) if (!m.retired && !m.internal) sig += 1 + benchCap(m);
  return sig;
}

/**
 * Whether the field needs a look this step: a day boundary was crossed, a
 * request flag is waiting, or the player's models changed. Releases keep their
 * exact days either way, so skipping the steps in between changes nothing but
 * the cost (about 60 steps a day at 1×).
 */
export function fieldDue(ctx: Ctx): boolean {
  const day = ctx.state.time.day;
  if (Math.floor(day + ctx.dtDays) > Math.floor(day)) return true;
  const flags = ctx.state.flags;
  return RIVAL_REQ.boost in flags || RIVAL_REQ.launch in flags || playerSig(ctx.slice) !== ctx.slice.flows.fieldSig;
}

/** One tick of the field: requests, entries and releases up to today, departures, benchmarks, crowns, the era. */
export function rivalsTick(ctx: Ctx, t: RivalsDef): boolean {
  const s = ctx.slice;
  const cal = ctx.content.pacing.calendar;
  const day = ctx.state.time.day;
  const year = yearAtDay(day, cal);
  let changed = false;
  consumeRequests(ctx);
  for (let guard = 0; guard < 256; guard++) {
    const e = nextEvent(ctx, t, day);
    if (!e) break;
    if (e.enter) s.rivalNext[key(e.def.id, e.area)] = e.at + e.def.cadence * (t.firstRelease[0] + (t.firstRelease[1] - t.firstRelease[0]) * ctx.rng.next());
    else release(ctx, t, e.def, e.area, e.at);
    changed = true;
  }
  for (const def of ctx.content.rivals) {
    if (!gone(def, year)) continue;
    for (const e of def.areas) {
      const list = s.rivals[e.area] ?? [];
      if (list.some((r) => r.lab === def.id)) {
        s.rivals[e.area] = list.filter((r) => r.lab !== def.id);
        changed = true;
      }
    }
  }
  changed = benchTick(ctx.content, t, s.bench, year, day, (area) => contenders(ctx.content, s.list, s.rivals[area] ?? [], area)) || changed;
  for (const a of ctx.content.areas) {
    const top = leaderboard(s, a.id)[0]?.lab ?? '';
    if (s.crown[a.id] !== top) {
      s.crown[a.id] = top;
      s.crownDay[a.id] = day;
      changed = true;
    }
  }
  const era = fieldEra(ctx.content, t, s, year, (row) => row.when !== undefined && ctx.check(row.when));
  if (era > s.fieldEra) {
    s.fieldEra = era;
    changed = true;
  }
  return changed;
}

/** The field's best benchmark capability in an area: W (once its table has started), the rivals and the player. */
export function fieldBest(content: Content, s: Readonly<ModelsState>, area: AreaId, year: number): number {
  const you = playerBest(s, area);
  return Math.max(worldStandard(content, area, year, true), rivalBest(s.rivals[area] ?? []), you ? benchCap(you) : 0);
}

/** The highest era whose threshold the field has reached (1 when none). `check` evaluates a row's `when`. */
export function fieldEra(content: Content, t: RivalsDef, s: Readonly<ModelsState>, year: number, check?: (row: RivalsDef['eras'][number]) => boolean): number {
  let era = 1;
  for (const row of t.eras) if (row.era > era && (fieldBest(content, s, row.area, year) >= row.cap || check?.(row))) era = row.era;
  return era;
}

/** Stats this file publishes, by stat id (cached in `flows.pub`). */
export function rivalPub(content: Content, t: RivalsDef, s: Readonly<ModelsState>, day: number): Record<string, number> {
  const out: Record<string, number> = {};
  let no1 = 0;
  for (const a of content.areas) {
    out[`rival.best.${a.id}`] = rivalBest(s.rivals[a.id] ?? []);
    const rank = rankOf(leaderboard(s, a.id));
    out[`lab.rank.${a.id}`] = rank;
    if (rank === 1) no1 += 1;
    out[`lab.no1Days.${a.id}`] = rank === 1 && s.crown[a.id] === YOU ? Math.floor(day - (s.crownDay[a.id] ?? day)) : 0;
  }
  out['lab.leadAreas'] = no1;
  // One poaching pulse per lab, from its newest release, for `poachDays`.
  const newest = new Map<string, number>();
  for (const list of Object.values(s.rivals)) for (const r of list) newest.set(r.lab, Math.max(newest.get(r.lab) ?? -Infinity, r.day));
  let pressure = 0;
  for (const [lab, last] of newest) {
    const poach = content.byId.rivals.get(lab)?.poach ?? 0;
    if (poach > 0 && day - last < t.poachDays) pressure += poach;
  }
  out['talent.pressure'] = Math.min(t.poachCap, pressure);
  const benches = indexBenches(content, s.bench, t.indexArea, t.indexSize);
  const methods = content.tuning.models?.rlMethods ?? [];
  const live = s.bench.version > 0 ? s.list.filter((m) => !m.retired && m.area === t.indexArea) : [];
  out['lab.ii'] = live.reduce((b, m) => Math.max(b, indexScore(t, benches, modelContender(m, methods))), 0);
  out['bench.version'] = s.bench.version;
  return out;
}

/** Seeds `rivalHistory` once from active `rivals` lists when loading an older save with empty history. */
export function seedRivalHistory(s: ModelsState): void {
  if (s.rivalHistory.length > 0) return;
  const seeded: RivalHistoryEntry[] = [];
  for (const area of AREAS) {
    for (const r of s.rivals[area] ?? []) {
      seeded.push({ lab: r.lab, area, day: r.day, cap: r.capability, bench: r.bench, name: r.name });
    }
  }
  if (seeded.length === 0) return;
  seeded.sort((a, b) => a.day - b.day);
  if (seeded.length > RIVAL_HISTORY_LIMIT) seeded.splice(0, seeded.length - RIVAL_HISTORY_LIMIT);
  s.rivalHistory = seeded;
}
