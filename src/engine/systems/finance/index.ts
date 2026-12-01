/**
 * Finance (GDD §3.2): net rate, runway, the credit line and its interest,
 * valuation, funding rounds, Hype Debt promises and the cash crisis.
 * Tuning lives in `content.tuning.finance`; without it the system is idle.
 *
 * Stats read:  every cash income and upkeep line (`income.*`, `cost.*`),
 *              `fleet.resale`, `compute.accelerators`, `staff.total`,
 *              `lab.bench.text`, `lab.benchGap.text`, `lab.benchGap.vision`,
 *              `bar.text` (until `content.worldStandard` has text); the hype resource.
 * Stats written: `cost.interest`, `finance.creditLimit`, `finance.valuation`,
 *              `finance.overLimit`, `finance.runwayMo`, `finance.ownership`,
 *              `finance.rounds`, `finance.roundReady`, `finance.promiseDueDays`,
 *              `finance.crisis`, `finance.canRaise`, `finance.canSell`.
 * Request flags: see `rounds.ts` (sent and consumed) and `core/ending.ts`.
 */
import type { FinanceDef } from '#engine/core/content.ts';
import { money } from '#shared/format/index.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import type { Id, Modifier } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { runCrisis, startCredit, warnRunway } from './crisis.ts';
import { computeFlows, flowsChanged, READS } from './formula.ts';
import { closeRound, extendPromise, nextRoundNeedsLead, offerLeads, REQ, settlePromises, takeReq } from './rounds.ts';
import { DAYS_PER_MONTH, HISTORY_MONTHS, initFinance, ROUND_TEMPLATE, type FinanceState } from './state.ts';

export type { FinanceFlows, FinanceState, Round } from './state.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<FinanceState>;

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const src = (label: string) => ({ kind: 'system', id: 'finance', label }) as const;

/** Why a round can't close right now, or null. */
function roundCheck(ctx: Ctx, fin: FinanceDef): string | null {
  if (!isUnlocked(ctx.state, fin.creditUnlock)) return 'No investors yet';
  if (ctx.slice.flows.roundReady !== 1) return 'Too soon after the last round';
  return null;
}

function leadCheck(ctx: Ctx, fin: FinanceDef, lead: Id): string | null {
  if (!nextRoundNeedsLead(ctx, fin)) return lead ? 'This round has no lead seat' : null;
  return ctx.slice.offeredLeads.includes(lead) ? null : 'Pick one of the offered leads';
}

export const finance = defineSystem({
  id: 'finance',
  order: 30,
  init: initFinance,
  shapes: {
    rounds: { list: ROUND_TEMPLATE },
    offeredLeads: { list: '' },
    history: { list: 0 },
  },

  tick(ctx) {
    const fin = ctx.content.tuning.finance;
    if (!fin) return;
    const s = ctx.slice;
    startCredit(ctx, fin);
    if (takeReq(ctx, REQ.extendPromise) !== undefined) extendPromise(ctx, fin);
    const dilute = takeReq(ctx, REQ.dilute);
    if (typeof dilute === 'number' && dilute > 0 && dilute < 1) {
      s.ownership *= 1 - dilute;
      ctx.markDirty();
    }
    const bench = ctx.stat(READS.benchText);
    settlePromises(ctx, fin, Number.isFinite(bench) ? bench : 0);
    const next = computeFlows(ctx.state, s, ctx.content, fin, ctx.stat);
    if (flowsChanged(s.flows, next)) ctx.markDirty();
    s.flows = next;
    runCrisis(ctx, fin);
    warnRunway(ctx, fin);
    offerLeads(ctx, fin);
    // One cash sample per in-game month (any dt: a long step records the month it lands in).
    const month = Math.floor(ctx.state.time.day / DAYS_PER_MONTH);
    if (month > s.historyMonth) {
      s.historyMonth = month;
      s.history.push(ctx.state.resources[fin.cash] ?? 0);
      if (s.history.length > HISTORY_MONTHS) s.history.splice(0, s.history.length - HISTORY_MONTHS);
    }
  },

  modifiers(_state, s, content) {
    if (!content.tuning.finance) return [];
    const f = s.flows;
    const pct = (x: number): string => `${Math.round(x * 1000) / 10} %`;
    const all: Modifier[] = [
      { stat: 'cost.interest', op: 'flat', value: f.interest, source: src(`Interest at ${pct(f.interestRate)}`) },
      { stat: 'finance.creditLimit', op: 'flat', value: f.creditResale, source: src('Against the fleet') },
      { stat: 'finance.creditLimit', op: 'flat', value: f.creditRevenue, source: src('Against revenue') },
      { stat: 'finance.valuation', op: 'flat', value: f.vRevenue, source: src('Revenue multiple') },
      { stat: 'finance.valuation', op: 'flat', value: f.vPremium, source: src('Frontier premium × rank × hype') },
      { stat: 'finance.valuation', op: 'flat', value: f.vFleet, source: src('Fleet resale') },
      { stat: 'finance.valuation', op: 'mul', value: f.vPenalty, source: src('Missed promise') },
      { stat: 'finance.runwayMo', op: 'flat', value: f.runwayMo, source: src('Cash plus credit over burn') },
      { stat: 'finance.overLimit', op: 'flat', value: f.overLimit, source: src('Past the credit limit') },
      { stat: 'finance.crisis', op: 'flat', value: s.crisisOpen ? 1 : 0, source: src('Crisis open') },
      { stat: 'finance.canRaise', op: 'flat', value: f.canRaise, source: src('Value covers the debt twice') },
      { stat: 'finance.canSell', op: 'flat', value: f.canSell, source: src('A buyer would take the debt') },
      { stat: 'finance.roundReady', op: 'flat', value: f.roundReady, source: src('Investors are listening') },
      { stat: 'finance.promiseDueDays', op: 'flat', value: f.promiseDueDays, source: src('Nearest promise') },
      { stat: 'finance.ownership', op: 'flat', value: s.ownership, source: src('Founder stake') },
      { stat: 'finance.rounds', op: 'flat', value: s.rounds.length, source: src('Rounds closed') },
    ];
    // Zero flats and unit multipliers only clutter the breakdown.
    return all.filter((m) => content.byId.stats.has(m.stat) && (m.op === 'mul' ? m.value !== 1 : m.value !== 0));
  },

  commands: {
    /** Era 2 fixed terms: valuation = V_fair, the offer's dilution. Replaced by `raise` once Hype Debt opens. */
    acceptOffer(ctx: Ctx, _p: Record<string, never>): CommandResult {
      const fin = ctx.content.tuning.finance;
      if (!fin) return fail('No finance rules');
      if (isUnlocked(ctx.state, fin.hypeDebtUnlock)) return fail('Build the round yourself now');
      const why = roundCheck(ctx, fin);
      if (why) return fail(why);
      const lead = ctx.slice.offeredLeads[0] ?? '';
      const r = closeRound(ctx, fin, { kind: 'offer', k: 1, dilution: fin.rounds.offerDilution, lead });
      ctx.log(`Round closed: raised ${money(r.raised)} at ${money(r.post)} post-money.`); // [NEON]
      return { ok: true };
    },

    /** Hype Debt round: pick a valuation multiple k, a dilution and (from Series A) a lead. */
    raise(ctx: Ctx, p: { k: number; dilution: number; lead: Id }): CommandResult {
      const fin = ctx.content.tuning.finance;
      if (!fin) return fail('No finance rules');
      if (!isUnlocked(ctx.state, fin.hypeDebtUnlock)) return fail('Not unlocked yet');
      const why = roundCheck(ctx, fin);
      if (why) return fail(why);
      if (!fin.rounds.multiples.some((m) => m.k === p.k)) return fail('Unknown valuation multiple');
      if (!fin.rounds.dilutions.includes(p.dilution)) return fail('Unknown dilution');
      const leadWhy = leadCheck(ctx, fin, p.lead);
      if (leadWhy) return fail(leadWhy);
      const r = closeRound(ctx, fin, { kind: 'hype', k: p.k, dilution: p.dilution, lead: p.lead });
      ctx.log(`Round closed: raised ${money(r.raised)} at ${money(r.post)} post-money.`); // [NEON]
      return { ok: true };
    },
  },
});
