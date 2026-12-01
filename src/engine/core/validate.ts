/**
 * Content validation: catches broken references and malformed data before
 * they reach a player. Runs in tests (`content.test.ts`) and on dev startup.
 * Returns human-readable problems; an empty list means valid.
 */
import type { Content } from './content.ts';
import { END_REQUEST } from './ending.ts';
import { AREAS, HUBS, RL_METHODS, SIZE_TIERS, type Cond, type Effect, type ModSpec } from './types.ts';
import { validateData } from './validate-data.ts';
import { validateInfra } from './validate-infra.ts';
import { validatePeople } from './validate-people.ts';
import { validateMarket } from './validate-market.ts';
import { validateRivals } from './validate-rivals.ts';
import { validateWorld } from './validate-world.ts';

const ID_RE = /^[a-z][a-z0-9_]*$/;
/** Stat ids are dotted, with lowerCamel segments allowed (e.g. "compute.flopsPeak"). */
const STAT_SEGMENT_RE = /^[a-z][a-zA-Z0-9_]*$/;

export function validateContent(c: Content): string[] {
  const errors: string[] = [];
  const err = (where: string, msg: string): void => {
    errors.push(`${where}: ${msg}`);
  };
  const has = { resources: c.byId.resources, stats: c.byId.stats, buyables: c.byId.buyables, unlocks: c.byId.unlocks, panels: c.byId.panels };

  // Ids: unique per kind and snake_case. Stat ids are dotted ("insight.rate").
  for (const [kind, list] of Object.entries({ resources: c.resources, buyables: c.buyables, actions: c.actions, unlocks: c.unlocks, panels: c.panels, events: c.events, feed: c.feed, news: c.news, focus: c.focus, stats: c.stats, curves: c.curves, endings: c.endings })) {
    const seen = new Set<string>();
    for (const item of list as { id: string }[]) {
      if (seen.has(item.id)) err(kind, `duplicate id "${item.id}"`);
      seen.add(item.id);
      const ok = kind === 'stats' ? item.id.split('.').every((p) => STAT_SEGMENT_RE.test(p)) : ID_RE.test(item.id);
      if (!ok) err(kind, `id "${item.id}" is not snake_case`);
    }
  }

  const cond = (where: string, x: Cond): void => {
    if ('all' in x) x.all.forEach((y) => cond(where, y));
    else if ('any' in x) x.any.forEach((y) => cond(where, y));
    else if ('not' in x) cond(where, x.not);
    else if ('res' in x && !has.resources.has(x.res)) err(where, `unknown resource "${x.res}"`);
    else if ('lifetime' in x && !has.resources.has(x.lifetime)) err(where, `unknown resource "${x.lifetime}"`);
    else if ('owned' in x && !has.buyables.has(x.owned)) err(where, `unknown buyable "${x.owned}"`);
    else if ('stat' in x && !has.stats.has(x.stat)) err(where, `unknown stat "${x.stat}"`);
    else if ('unlocked' in x && !has.unlocks.has(x.unlocked)) err(where, `unknown unlock "${x.unlocked}"`);
    else if ('since' in x && !has.unlocks.has(x.since)) err(where, `unknown unlock "${x.since}"`);
  };
  const mod = (where: string, m: ModSpec): void => {
    if (!has.stats.has(m.stat)) err(where, `modifier targets unknown stat "${m.stat}"`);
    if (!Number.isFinite(m.value)) err(where, `modifier value must be finite`);
  };
  const effects = (where: string, list: readonly Effect[]): void => {
    for (const e of list) {
      if ('mod' in e) mod(where, e.mod);
      else if ('grant' in e && !has.resources.has(e.grant)) err(where, `grants unknown resource "${e.grant}"`);
      else if ('setFlag' in e && e.setFlag === END_REQUEST && !c.byId.endings.has(String(e.value))) err(where, `ends the game with unknown ending "${String(e.value)}"`);
    }
  };

  for (const s of c.stats) if (s.min !== undefined && s.max !== undefined && s.min > s.max) err(`stat ${s.id}`, 'min > max');

  for (const r of c.resources) {
    if (r.rateStat && !has.stats.has(r.rateStat)) err(`resource ${r.id}`, `unknown rateStat "${r.rateStat}"`);
    for (const s of r.incomeStats ?? []) if (!has.stats.has(s)) err(`resource ${r.id}`, `unknown income stat "${s}"`);
    for (const s of r.upkeepStats ?? []) if (!has.stats.has(s)) err(`resource ${r.id}`, `unknown upkeep stat "${s}"`);
    if (r.reveal) cond(`resource ${r.id}`, r.reveal);
  }

  for (const b of c.buyables) {
    const where = `buyable ${b.id}`;
    if (!has.panels.has(b.panel)) err(where, `unknown panel "${b.panel}"`);
    if (b.unlock && !has.unlocks.has(b.unlock)) err(where, `unknown unlock "${b.unlock}"`);
    if (b.cost.length === 0) err(where, 'needs at least one cost line');
    for (const k of b.cost) {
      if (!has.resources.has(k.res)) err(where, `costs unknown resource "${k.res}"`);
      if (!(k.base > 0)) err(where, 'cost base must be > 0');
      // Non-monotonic costs (growth < 1) make "max" buying runaway-cheap.
      if ((k.growth ?? 1) < 1) err(where, 'cost growth must be ≥ 1');
    }
    b.mods.forEach((m) => mod(where, m));
  }

  for (const a of c.actions) {
    if (!has.panels.has(a.panel)) err(`action ${a.id}`, `unknown panel "${a.panel}"`);
    for (const g of a.grants) {
      if (!has.resources.has(g.res)) err(`action ${a.id}`, `grants unknown resource "${g.res}"`);
      if (!has.stats.has(g.amountStat)) err(`action ${a.id}`, `unknown amountStat "${g.amountStat}"`);
    }
  }

  const orders = new Set<number>();
  const hubTargets = new Set<string>();
  for (const u of c.unlocks) {
    const where = `unlock ${u.id}`;
    if (orders.has(u.order)) err(where, `order ${u.order} is used twice; the schedule must be strictly ordered`);
    orders.add(u.order);
    cond(where, u.when);
    if ('hub' in u.target) {
      if (!(HUBS as readonly string[]).includes(u.target.hub)) err(where, `unknown hub "${u.target.hub}"`);
      if (u.target.hub === 'lab') err(where, 'the Lab hub is always open');
      if (hubTargets.has(u.target.hub)) err(where, `hub "${u.target.hub}" already has an unlock`);
      hubTargets.add(u.target.hub);
    }
    if ('panel' in u.target && !has.panels.has(u.target.panel)) err(where, `unknown panel "${u.target.panel}"`);
  }

  for (const p of c.panels) {
    if (!(HUBS as readonly string[]).includes(p.hub)) err(`panel ${p.id}`, `unknown hub "${p.hub}"`);
    if (p.unlock && !has.unlocks.has(p.unlock)) err(`panel ${p.id}`, `unknown unlock "${p.unlock}"`);
  }

  for (const e of c.events) {
    const where = `event ${e.id}`;
    cond(where, e.trigger.when);
    if (!(e.trigger.ratePerHour > 0)) err(where, 'ratePerHour must be > 0');
    if (e.trigger.boost) {
      cond(where, e.trigger.boost.when);
      if (!(e.trigger.boost.mult > 0)) err(where, 'boost mult must be > 0');
    }
    const def = e.choices.find((x) => x.id === e.defaultChoice);
    if (!def) err(where, `defaultChoice "${e.defaultChoice}" is not a choice`);
    // The governor must always be able to auto-resolve, so the default is free.
    else if (def.cost?.length || def.requires) err(where, 'the default choice must have no cost or requirement');
    for (const ch of e.choices) {
      if (ch.requires) cond(`${where}/${ch.id}`, ch.requires);
      for (const k of ch.cost ?? []) if (!has.resources.has(k.res)) err(`${where}/${ch.id}`, `costs unknown resource "${k.res}"`);
      effects(`${where}/${ch.id}`, ch.effects);
    }
  }

  for (const s of c.staff) {
    for (const id of [s.payrollStat, s.countStat]) if (!has.stats.has(id)) err(`staff ${s.id}`, `unknown stat "${id}"`);
    (s.mods ?? []).forEach((m) => mod(`staff ${s.id}`, m));
  }
  if (c.split.length > 0 && !has.stats.has('compute.flops')) err('split', 'the Split needs the "compute.flops" capacity stat');
  for (const s of c.split) if (!has.stats.has(s.demandStat)) err(`split ${s.id}`, `unknown demand stat "${s.demandStat}"`);

  for (const f of c.feed) cond(`feed ${f.id}`, f.when);
  for (const n of c.news) if (n.when) cond(`news ${n.id}`, n.when);
  for (const a of c.areas) if (!(AREAS as readonly string[]).includes(a.id)) err('areas', `unknown area "${a.id}"`);
  for (const s of c.sizes) if (!(SIZE_TIERS as readonly string[]).includes(s.id)) err('sizes', `unknown size tier "${s.id}"`);
  for (const m of c.pacing.milestones) cond(`milestone ${m.id}`, m.when);
  const cal = c.pacing.calendar;
  if (!(cal.startMonth >= 1 && cal.startMonth <= 12)) err('pacing.calendar', 'needs startMonth 1–12');
  if (cal.segments.length === 0 || (cal.segments[0]?.fromYear ?? Infinity) > cal.startYear) err('pacing.calendar', 'the first segment must start by startYear');
  cal.segments.forEach((s, i) => {
    if (!(s.realMinPerYear > 0)) err('pacing.calendar', `segment ${i + 1} needs realMinPerYear > 0`);
    if (i > 0 && !(s.fromYear > (cal.segments[i - 1]?.fromYear ?? -Infinity))) err('pacing.calendar', `segment ${i + 1} must start after the one before`);
  });

  for (const cv of c.curves) {
    if (cv.points.length === 0) err(`curve ${cv.id}`, 'needs at least one point');
    cv.points.forEach(([x, y], i) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) err(`curve ${cv.id}`, 'points must be finite');
      if (i > 0 && !(x > (cv.points[i - 1]?.[0] ?? -Infinity))) err(`curve ${cv.id}`, 'points must be sorted by x');
      if (cv.interp === 'log' && !(y > 0)) err(`curve ${cv.id}`, 'log curves need positive values');
    });
  }
  const fin = c.tuning.finance;
  if (fin) {
    if (!has.resources.has(fin.cash)) err('tuning.finance', `unknown cash resource "${fin.cash}"`);
    for (const id of [fin.interestCurve, fin.premiumCurve]) if (!c.byId.curves.has(id)) err('tuning.finance', `unknown curve "${id}"`);
    for (const id of [fin.creditUnlock, fin.hypeDebtUnlock, fin.hypeUnlock]) if (!has.unlocks.has(id)) err('tuning.finance', `unknown unlock "${id}"`);
    if (!c.byId.events.has(fin.crisis.event)) err('tuning.finance', `unknown crisis event "${fin.crisis.event}"`);
  }

  errors.push(...validateInfra(c));
  errors.push(...validateRivals(c, cond));
  errors.push(...validateMarket(c, cond));
  const tm = c.tuning.models;
  if (tm) {
    if (!has.resources.has(tm.freshData)) err('tuning.models', `unknown data resource "${tm.freshData}"`);
    if (tm.lengths.length === 0 || tm.lengths.some((l) => !(l.days > 0))) err('tuning.models', 'run lengths must be > 0 days');
    if (tm.intensities.length === 0 || tm.intensities.some((i) => !(i.share > 0))) err('tuning.models', 'RL intensities must be > 0');
    if (!(tm.reusedWeight > 0) || !(tm.checkpoints >= 1)) err('tuning.models', 'reusedWeight and checkpoints must be positive');
    for (const m of tm.rlMethods) if (!(RL_METHODS as readonly string[]).includes(m.id)) err('tuning.models', `unknown RL method "${m.id}"`);
    for (const s of c.sizes) if (!(s.dataMult > 0)) err(`size ${s.id}`, 'dataMult must be > 0');
    if (c.focus.length === 0) err('tuning.models', 'training needs at least one focus axis');
  }

  errors.push(...validateData(c, cond));
  errors.push(...validatePeople(c, cond));
  errors.push(...validateWorld(c, cond));
  return errors;
}
