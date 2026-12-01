/**
 * Funding rounds, Hype Debt promises and the request flags finance sends and
 * receives (GDD §2.3, decisions D18).
 *
 * Sends (consumed by their owners once they exist):
 *   req.world.boardDelta, req.world.hypeDelta, req.staff.moraleDelta  (numbers, accumulated)
 *   req.world.seat  (board-seat archetype id of a new lead)
 *   req.world.promiseBroken  (log₂ k of a missed promise), req.world.moonshot  (Moonshot rounds closed)
 * Consumes:
 *   req.finance.emergencyRaise, req.finance.extendPromise, req.finance.graceDays,
 *   req.finance.dilute  (share of the founder's stake sold outside a round: the angel event)
 */
import type { FinanceDef } from '#engine/core/content.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import type { Id } from '#engine/core/types.ts';
import { promiseBar, valuation } from './formula.ts';
import { ROUND_TEMPLATE, type FinanceState, type Round, type RoundKind } from './state.ts';

type Ctx = SystemCtx<FinanceState>;

export const REQ = {
  boardDelta: 'req.world.boardDelta',
  hypeDelta: 'req.world.hypeDelta',
  moraleDelta: 'req.staff.moraleDelta',
  seat: 'req.world.seat',
  promiseBroken: 'req.world.promiseBroken',
  moonshot: 'req.world.moonshot',
  emergencyRaise: 'req.finance.emergencyRaise',
  extendPromise: 'req.finance.extendPromise',
  graceDays: 'req.finance.graceDays',
  dilute: 'req.finance.dilute',
} as const;

/** Adds to a numeric request flag (several deltas in one step add up). */
export function addReq(ctx: Ctx, key: string, delta: number): void {
  if (delta === 0) return;
  const prev = ctx.state.flags[key];
  ctx.state.flags[key] = (typeof prev === 'number' ? prev : 0) + delta;
}

/** Reads and deletes a request flag. */
export function takeReq(ctx: Ctx, key: string): string | number | boolean | undefined {
  const v = ctx.state.flags[key];
  if (v !== undefined) delete ctx.state.flags[key];
  return v;
}

export interface RoundTerms {
  kind: RoundKind;
  k: number;
  dilution: number;
  lead: Id;
  /** Post-money = postShare × k × V_fair (0.5 for an emergency raise). */
  postShare?: number;
}

/** Closes a round: cash in, ownership down, down-round and seat requests, promise if k > 1. */
export function closeRound(ctx: Ctx, fin: FinanceDef, t: RoundTerms): Round {
  const s = ctx.slice;
  const day = ctx.state.time.day;
  const vFair = valuation(s.flows);
  const post = (t.postShare ?? 1) * t.k * vFair;
  const raised = t.dilution * post;
  const f = s.flows;
  const round: Round = {
    ...ROUND_TEMPLATE,
    kind: t.kind,
    day,
    raised,
    post,
    k: t.k,
    dilution: t.dilution,
    lead: t.lead,
    vFair,
    partRevenue: f.vRevenue * f.vPenalty,
    partPremium: f.vPremium * f.vPenalty,
    partFleet: f.vFleet * f.vPenalty,
  };
  if (t.k > 1) Object.assign(round, { bar: promiseBar(ctx.content, fin, day, t.k, ctx.stat), dueDay: day + fin.promise.days, status: 'open' });
  // Funding changes cash directly: it is not income, so lifetime earnings don't count it.
  ctx.state.resources[fin.cash] = (ctx.state.resources[fin.cash] ?? 0) + raised;
  if (s.lastPost > 0 && post < s.lastPost) {
    addReq(ctx, REQ.moraleDelta, fin.rounds.downRound.morale);
    addReq(ctx, REQ.boardDelta, fin.rounds.downRound.board);
  }
  if (t.lead) ctx.state.flags[REQ.seat] = t.lead;
  // The board's academic seat counts Moonshot rounds (the highest multiple on offer).
  const top = fin.rounds.multiples.reduce((m, x) => Math.max(m, x.k), 0);
  if (t.kind === 'hype' && top > 1 && t.k >= top) addReq(ctx, REQ.moonshot, 1);
  s.ownership *= 1 - t.dilution;
  s.lastPost = post;
  s.rounds.push(round);
  s.offeredLeads = [];
  ctx.markDirty();
  return round;
}

/** Seats taken by round leads so far. */
export const seatedLeads = (s: Readonly<FinanceState>): Id[] => s.rounds.flatMap((r) => (r.lead ? [r.lead] : []));

/** Whether the next round needs a lead, and so offers two (GDD §2.3: from Series A on, max 3 seats). */
export function nextRoundNeedsLead(ctx: Pick<Ctx, 'slice' | 'content'>, fin: FinanceDef): boolean {
  const s = ctx.slice;
  return s.rounds.length >= fin.rounds.leadFromRound && seatedLeads(s).length < fin.rounds.maxSeats && ctx.content.boardSeats.some((b) => !b.emergencyOnly);
}

/** Draws two leads from the unseated archetypes, by weight, when a round with a lead is ready. */
export function offerLeads(ctx: Ctx, fin: FinanceDef): void {
  const s = ctx.slice;
  if (s.offeredLeads.length > 0 || s.flows.roundReady !== 1 || !nextRoundNeedsLead(ctx, fin)) return;
  const seated = new Set(seatedLeads(s));
  const pool = ctx.content.boardSeats.filter((b) => !b.emergencyOnly && !seated.has(b.id));
  const picks: Id[] = [];
  while (picks.length < 2 && pool.length > 0) {
    const i = ctx.rng.weighted(pool.map((b) => b.weight ?? 1));
    picks.push(pool.splice(i, 1)[0]?.id ?? '');
  }
  s.offeredLeads = picks.filter(Boolean);
}

/** Settles open promises: kept when the text bench reaches the bar, missed at the due day. */
export function settlePromises(ctx: Ctx, fin: FinanceDef, benchText: number): void {
  const day = ctx.state.time.day;
  const p = fin.promise;
  for (const r of ctx.slice.rounds) {
    if (r.status !== 'open') continue;
    if (benchText >= r.bar) {
      r.status = 'kept';
      addReq(ctx, REQ.boardDelta, p.kept.board);
      addReq(ctx, REQ.hypeDelta, p.kept.hype);
      ctx.log('Promise kept: the model beat the bar we sold.'); // [NEON]
    } else if (day >= r.dueDay) {
      r.status = 'missed';
      addReq(ctx, REQ.boardDelta, -(p.missedBoardPerLog2K * Math.log2(r.k) + p.missedBoardBase));
      addReq(ctx, REQ.hypeDelta, -p.missedHype);
      addReq(ctx, REQ.promiseBroken, Math.max(1e-9, Math.log2(r.k)));
      ctx.slice.penaltyUntilDay = Math.max(ctx.slice.penaltyUntilDay, day + p.penaltyDays);
      ctx.log('Promise missed: investors mark us down.'); // [NEON]
    } else continue;
    ctx.markDirty();
  }
}

/** Pushes the nearest open promise back (the extension choice of `ev_promise_due`). */
export function extendPromise(ctx: Ctx, fin: FinanceDef): boolean {
  const open = ctx.slice.rounds.filter((r) => r.status === 'open').toSorted((a, b) => a.dueDay - b.dueDay)[0];
  if (!open) return false;
  open.dueDay += fin.promise.extensionDays;
  addReq(ctx, REQ.boardDelta, -fin.promise.extensionBoard);
  ctx.markDirty();
  return true;
}
