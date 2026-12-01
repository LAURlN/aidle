/**
 * The cash crisis (GDD §2.2). Cash below zero is the credit line; once the
 * credit unlock fires (after a first grace), going past the credit limit opens
 * the urgent crisis card. If nothing on the card is possible, the playthrough
 * ends in bankruptcy (owner answer #3). Runway warnings auto-pause at 60 and
 * 30 days.
 */
import type { FinanceDef } from '#engine/core/content.ts';
import { END_REQUEST } from '#engine/core/ending.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import { creditActive, READS, runwayDays } from './formula.ts';
import { closeRound, REQ, takeReq } from './rounds.ts';
import type { FinanceState } from './state.ts';

type Ctx = SystemCtx<FinanceState>;

export const BANKRUPT: string = 'bankrupt';

/** Starts the first grace period the step the credit unlock is seen. */
export function startCredit(ctx: Ctx, fin: FinanceDef): void {
  const s = ctx.slice;
  if (s.creditFromDay >= 0 || !creditActive(ctx.state, fin)) return;
  s.creditFromDay = ctx.state.time.day;
  s.graceUntilDay = ctx.state.time.day + fin.crisis.firstGraceDays;
}

const stat0 = (ctx: Ctx, id: string): number => {
  const v = ctx.stat(id);
  return Number.isFinite(v) ? v : 0;
};

/** Anything on the crisis card the lab can actually do. */
export function crisisOptions(ctx: Ctx): boolean {
  const f = ctx.slice.flows;
  return f.canRaise === 1 || f.canSell === 1 || stat0(ctx, READS.accelerators) >= 1 || stat0(ctx, READS.staff) >= 3;
}

/** Opens the crisis, ends the game when nothing is possible, and closes it once the player chose. */
export function runCrisis(ctx: Ctx, fin: FinanceDef): void {
  const s = ctx.slice;
  const day = ctx.state.time.day;
  const chosenFlag = `event.${fin.crisis.event}.choice`;

  if (s.crisisOpen && ctx.state.flags[chosenFlag] !== undefined) {
    s.crisisOpen = false;
    const grace = takeReq(ctx, REQ.graceDays);
    s.graceUntilDay = day + (typeof grace === 'number' ? grace : fin.crisis.graceDays);
    ctx.markDirty();
  }
  if (takeReq(ctx, REQ.emergencyRaise) !== undefined && s.flows.canRaise === 1) {
    const c = fin.crisis;
    closeRound(ctx, fin, { kind: 'emergency', k: 1, postShare: c.emergencyShare, dilution: c.emergencyDilution, lead: c.emergencyLead });
    ctx.log('Emergency round closed at a steep discount.'); // [NEON]
  }

  if (s.crisisOpen || !creditActive(ctx.state, fin) || s.flows.overLimit !== 1 || day < s.graceUntilDay) return;
  if (!crisisOptions(ctx)) {
    ctx.state.flags[END_REQUEST] = BANKRUPT;
    return;
  }
  s.crisisOpen = true;
  delete ctx.state.flags[chosenFlag];
  ctx.markDirty();
}

/** Auto-pauses (important) as runway crosses each warning threshold; re-arms once runway recovers. */
export function warnRunway(ctx: Ctx, fin: FinanceDef): void {
  const s = ctx.slice;
  const thresholds = fin.crisis.warnDays.toSorted((a, b) => b - a);
  const days = runwayDays(s.flows.runwayMo);
  const top = thresholds[0] ?? 0;
  if (!creditActive(ctx.state, fin) || days > top * 1.25) {
    s.warned = 0;
    return;
  }
  // Past the limit the crisis card speaks for itself.
  if (s.flows.overLimit === 1) return;
  // One pause even when a big step crosses several thresholds at once.
  const crossed = thresholds.filter((t) => days <= t).length;
  if (crossed <= s.warned) return;
  s.warned = crossed;
  const text = `Runway: ${Math.max(0, Math.floor(days))} days`; // [NEON]
  ctx.log(text);
  ctx.requestPause(text, true);
}
