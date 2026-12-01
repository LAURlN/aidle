/**
 * What changes the world from outside (decisions D18): request flags from
 * other systems and event choices, delayed outcomes, board seats, incidents
 * and the weight-leak hazard.
 *
 * Consumes:
 *   req.world.heatDelta, req.world.hypeDelta   numbers, accumulated (source "other")
 *   req.world.heat.<src>, req.world.hype.<src> numbers by named source
 *   req.world.launchHype      number: launch buzz, × `hype.launchMult` (S6 sends it on launch)
 *   req.world.boardDelta      number, accumulated
 *   req.world.seat            board-seat archetype id of a new lead (finance)
 *   req.world.promiseBroken   number: log₂ k of a missed Hype Debt promise (finance)
 *   req.world.moonshot        number of Moonshot rounds closed (finance)
 *   req.world.distilled       a rival distilled the lab's API (rivals)
 *   req.world.outcome.<id>    an event choice's outcome (`tuning.world.outcomes`)
 * Sends: whatever an outcome's `send` names, `req.staff.moraleDelta`, `req.game.end`,
 *   `req.models.scandal` (true: the market hits its riskiest product).
 */
import type { SeverityDef, WorldDef, WorldOutcomeDef } from '#engine/core/content.ts';
import { END_REQUEST } from '#engine/core/ending.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import type { Id, Primitive } from '#engine/core/types.ts';
import { canOust, cashBase, promiseWeight, safe, severityWeights } from './formula.ts';
import { bump } from './gauges.ts';
import { NO_SEAT, type WorldState } from './state.ts';

type Ctx = SystemCtx<WorldState>;

export const REQ = {
  heat: 'req.world.heatDelta',
  hype: 'req.world.hypeDelta',
  launchHype: 'req.world.launchHype',
  board: 'req.world.boardDelta',
  seat: 'req.world.seat',
  promiseBroken: 'req.world.promiseBroken',
  moonshot: 'req.world.moonshot',
  distilled: 'req.world.distilled',
  outcome: 'req.world.outcome.',
  heatFrom: 'req.world.heat.',
  hypeFrom: 'req.world.hype.',
  morale: 'req.staff.moraleDelta',
  scandal: 'req.models.scandal',
} as const;

/** Card flags the world raises; each card's choices clear its flag. */
export const DISTILL_CARD = 'world.card.distill';

const num = (v: Primitive | undefined): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Adds to a numeric flag, or sets a non-numeric one. */
export function sendFlag(ctx: Ctx, key: string, value: Primitive): void {
  const prev = ctx.state.flags[key];
  ctx.state.flags[key] = typeof value === 'number' ? num(prev) + value : value;
}

function take(ctx: Ctx, key: string): Primitive | undefined {
  const v = ctx.state.flags[key];
  if (v !== undefined) delete ctx.state.flags[key];
  return v;
}

export function moveBoard(s: WorldState, delta: number): void {
  if (Number.isFinite(delta)) s.confidence = Math.min(100, Math.max(0, s.confidence + delta));
}

/** Seats a new lead investor (finance sends the archetype); with every seat taken, the longest-serving leaves. */
export function takeSeat(ctx: Ctx, w: WorldDef, id: Id): void {
  const def = ctx.content.byId.boardSeats.get(id);
  if (!def) return;
  const s = ctx.slice;
  const free = s.seats.indexOf(NO_SEAT);
  if (free >= 0) s.seats[free] = id;
  else s.seats = [...s.seats.slice(1), id];
  while (s.seats.length < w.board.maxSeats) s.seats.push(NO_SEAT);
  if (def.heatOnSigning) bump(ctx.state, s, w, 'heat', id, def.heatOnSigning);
  ctx.log(`${def.name} takes a board seat.`); // [NEON]
  ctx.markDirty();
}

/** Consumes every request flag addressed to the world. */
export function consumeRequests(ctx: Ctx, w: WorldDef): void {
  const s = ctx.slice;
  const flags = ctx.state.flags;
  bump(ctx.state, s, w, 'heat', 'other', num(take(ctx, REQ.heat)));
  bump(ctx.state, s, w, 'hype', 'other', num(take(ctx, REQ.hype)));
  bump(ctx.state, s, w, 'hype', 'launch', num(take(ctx, REQ.launchHype)) * safe(ctx.stat, 'hype.launchMult', 1));
  moveBoard(s, num(take(ctx, REQ.board)));
  const seat = take(ctx, REQ.seat);
  if (typeof seat === 'string') takeSeat(ctx, w, seat);
  const broken = take(ctx, REQ.promiseBroken);
  if (broken !== undefined) {
    s.promises.push({ day: ctx.state.time.day, weight: promiseWeight(w, num(broken)) });
    ctx.markDirty();
  }
  s.moonshots += Math.max(0, Math.round(num(take(ctx, REQ.moonshot))));
  if (take(ctx, REQ.distilled) !== undefined) flags[DISTILL_CARD] = true;
  for (const key of Object.keys(flags)) {
    if (key.startsWith(REQ.heatFrom)) bump(ctx.state, s, w, 'heat', key.slice(REQ.heatFrom.length), num(take(ctx, key)));
    else if (key.startsWith(REQ.hypeFrom)) bump(ctx.state, s, w, 'hype', key.slice(REQ.hypeFrom.length), num(take(ctx, key)));
    else if (key.startsWith(REQ.outcome)) {
      take(ctx, key);
      const def = w.outcomes.find((o) => o.id === key.slice(REQ.outcome.length));
      if (def) startOutcome(ctx, w, def);
    }
  }
}

/** Starts an outcome now, or queues it for its delay. */
export function startOutcome(ctx: Ctx, w: WorldDef, def: WorldOutcomeDef): void {
  if (def.delayDays && def.delayDays > 0) ctx.slice.pending.push({ id: def.id, day: ctx.state.time.day + def.delayDays });
  else applyOutcome(ctx, w, def);
}

/** Applies queued outcomes whose day has come. */
export function duePending(ctx: Ctx, w: WorldDef): void {
  const s = ctx.slice;
  const day = ctx.state.time.day;
  const due = s.pending.filter((p) => p.day <= day);
  if (due.length === 0) return;
  s.pending = s.pending.filter((p) => p.day > day);
  for (const p of due) {
    const def = w.outcomes.find((o) => o.id === p.id);
    if (def) applyOutcome(ctx, w, def);
  }
}

/** Rolls the chance and applies an outcome (or its `otherwise`). */
export function applyOutcome(ctx: Ctx, w: WorldDef, def: WorldOutcomeDef, depth = 0): void {
  const p = def.chanceStat ? safe(ctx.stat, def.chanceStat) / (def.chanceDiv ?? 1) : (def.chance ?? 1);
  // Always draw, so the stream doesn't depend on which outcomes are certain.
  if (!ctx.rng.chance(Math.min(1, Math.max(0, p)))) {
    const alt = def.otherwise && depth < 4 ? w.outcomes.find((o) => o.id === def.otherwise) : undefined;
    if (alt) applyOutcome(ctx, w, alt, depth + 1);
    return;
  }
  const s = ctx.slice;
  if (def.ousterOnly && !canOust(ctx.state, w, s, ctx.stat)) {
    ctx.log('The board backs down. You keep your job.'); // [NEON]
    return;
  }
  if (def.heat) bump(ctx.state, s, w, 'heat', def.id, def.heat);
  if (def.hype) bump(ctx.state, s, w, 'hype', def.id, def.hype);
  if (def.board) moveBoard(s, def.board);
  if (def.ifSeat && s.seats.includes(def.ifSeat.seat)) moveBoard(s, def.ifSeat.board);
  if (def.morale) sendFlag(ctx, REQ.morale, def.morale);
  if (def.cash) {
    const c = def.cash;
    const amount = (c.fixed ?? 0) + (c.mult ?? 0) * (c.base ? cashBase(c.base, ctx.state, s.flows, ctx.stat) : 0);
    if (Number.isFinite(amount)) ctx.state.resources[w.cash] = (ctx.state.resources[w.cash] ?? 0) + amount;
  }
  if (def.spend) {
    const have = ctx.state.resources[def.spend.res] ?? 0;
    ctx.state.resources[def.spend.res] = Math.max(0, have * (1 - def.spend.share));
  }
  for (const m of def.mods ?? []) {
    const value = m.value * (m.base ? cashBase(m.base, ctx.state, s.flows, ctx.stat) : 1);
    if (Number.isFinite(value)) s.timed.push({ stat: m.stat, op: m.op, value, untilDay: ctx.state.time.day + m.days, label: m.label });
  }
  for (const [key, value] of Object.entries(def.send ?? {})) sendFlag(ctx, key, value);
  if (def.ending) ctx.state.flags[END_REQUEST] = def.ending;
  if (def.log) ctx.log(def.log);
  ctx.markDirty();
}

/** Drops timed modifiers past their day. */
export function expireTimed(ctx: Ctx): void {
  const s = ctx.slice;
  const day = ctx.state.time.day;
  const before = s.timed.length;
  s.timed = s.timed.filter((m) => m.untilDay > day);
  if (s.timed.length !== before) ctx.markDirty();
}

function applySeverity(ctx: Ctx, w: WorldDef, sev: SeverityDef): void {
  const s = ctx.slice;
  const day = ctx.state.time.day;
  bump(ctx.state, s, w, 'heat', sev.id, sev.heat);
  bump(ctx.state, s, w, 'hype', sev.id, sev.hype);
  if (sev.board) moveBoard(s, sev.board);
  if (sev.morale) sendFlag(ctx, REQ.morale, sev.morale);
  if (sev.fineShare) ctx.state.resources[w.cash] = (ctx.state.resources[w.cash] ?? 0) - sev.fineShare * s.flows.revenue;
  if (sev.productHit) ctx.state.flags[REQ.scandal] = true;
  if (sev.card) ctx.state.flags[sev.card] = true;
  // Stays set: conditions ask "has a scandal ever happened?" (the safety row, notebook, feed).
  ctx.state.flags[`world.seen.${sev.id}`] = true;
  s.incidents.push({ day, severity: sev.id });
  if (s.incidents.length > w.incidents.keep) s.incidents.splice(0, s.incidents.length - w.incidents.keep);
  ctx.log(`Incident: ${sev.name}.`); // [NEON]
  ctx.markDirty();
}

/** Rolls incidents at this step's rate (a hazard per in-game year, D16). */
export function rollIncidents(ctx: Ctx, w: WorldDef): void {
  const rate = ctx.slice.flows.incidentRate;
  if (!(rate > 0) || !(ctx.dtYears > 0)) return;
  if (!ctx.rng.chance(1 - Math.exp(-rate * ctx.dtYears))) return;
  const sevs = w.incidents.severities;
  const i = ctx.rng.weighted(severityWeights(w, safe(ctx.stat, w.incidents.capabilityStat)));
  const sev = sevs[i];
  if (sev) applySeverity(ctx, w, sev);
}

/** Forces an incident of one severity (dev panel and tests). */
export function forceIncident(ctx: Ctx, w: WorldDef, severity: Id): boolean {
  const sev = w.incidents.severities.find((x) => x.id === severity);
  if (sev) applySeverity(ctx, w, sev);
  return sev !== undefined;
}

/** Weight-leak hazard through engineer access (GDD §2.8): raises the leak card. */
export function rollLeak(ctx: Ctx, w: WorldDef): void {
  const rate = safe(ctx.stat, w.leak.stat);
  if (rate > 0 && ctx.dtYears > 0 && ctx.rng.chance(1 - Math.exp(-rate * ctx.dtYears))) ctx.state.flags[w.leak.card] = true;
}
