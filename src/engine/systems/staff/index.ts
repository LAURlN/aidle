/**
 * Staff (GDD §3.6): the roster by role, hiring with recruiting fees, salaries
 * on the talent index, morale and attrition (direction.md §2b). Tuning lives
 * in `content.tuning.staff`; without it hires arrive and are paid at the
 * role's base salary, with no morale or attrition.
 *
 * Stats read:    `talent.pressure` (models), `lab.leadAreas` (models: areas
 *                where the lab is #1), `staff.moraleTarget` (own lines plus
 *                event mods), `finance.creditLimit` (how far fees may take cash
 *                below zero). Resources: cash, heat.
 * Stats written: `staff.<role>`, `staff.total`, `staff.pending`, `staff.morale`,
 *                `staff.moraleTarget` (conditions), `staff.attrition`,
 *                `staff.talentIndex`, `cost.payroll`, `research.demand`,
 *                `safety.demand` (heads × c_need(t)).
 * Request flags: consumes `req.staff.layoff` (share of staff, cash crisis) and
 *                `req.staff.moraleDelta` (number, accumulated; e.g. a down round).
 */
import type { StaffDef } from '#engine/core/content.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import { STAFF_ROLES, type Modifier, type StaffRole } from '#engine/core/types.ts';
import { computeFlows, drift, flowsChanged, hazardAt, hireQuote, layoffHit, layoffPlan, leaversIn, moraleNow, pendingHeads, READS, safeStat, salaryAt, shockAt, totalHeads } from './formula.ts';
import { DAYS_PER_MONTH, HISTORY_MONTHS, initStaff, PENDING_TEMPLATE, SAMPLE_TEMPLATE, type StaffState } from './state.ts';

export type { HeadSample, LayoffShock, PendingHire, StaffFlows, StaffState } from './state.ts';
export type { HireQuote, HireView } from './formula.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<StaffState>;

export const LAYOFF_REQ = 'req.staff.layoff';
export const MORALE_REQ = 'req.staff.moraleDelta';
/** Researchers who leave for a rival (events): a head count, or a share of the researchers. No layoff shock. */
export const QUIT_REQ = 'req.staff.quit';
export const QUIT_SHARE_REQ = 'req.staff.quitShare';

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const src = (label: string) => ({ kind: 'system', id: 'staff', label }) as const;

const take = (ctx: Ctx, key: string): unknown => {
  const v = ctx.state.flags[key];
  if (v !== undefined) delete ctx.state.flags[key];
  return v;
};

/** Removes heads now and applies the morale hit for the share of staff that left. */
function cut(ctx: Ctx, rules: StaffDef | undefined, plan: Partial<Record<StaffRole, number>>): number {
  const s = ctx.slice;
  const before = totalHeads(s);
  let n = 0;
  for (const r of STAFF_ROLES) {
    const k = Math.min(s.roster[r], Math.max(0, Math.floor(plan[r] ?? 0)));
    s.roster[r] -= k;
    n += k;
    if (s.roster[r] === 0) s.leaving[r] = 0;
  }
  if (n > 0 && rules && before > 0) {
    const day = ctx.state.time.day;
    const now = shockAt(s.layoffShock, day, rules.morale.layoffDays);
    s.layoffShock = { amount: Math.max(-100, now + layoffHit(rules, n / before)), day };
    // Refresh the flows now so the hit shows even while paused.
    s.flows = computeFlows(ctx.state, s, ctx.content, rules, ctx.stat);
  }
  if (n > 0) ctx.markDirty();
  return n;
}

/** Monthly heads-and-morale sample for the Talent chart (any dt records the month it lands in). */
function sample(ctx: Ctx): void {
  const s = ctx.slice;
  const month = Math.floor(ctx.state.time.day / DAYS_PER_MONTH);
  if (month <= s.historyMonth) return;
  s.historyMonth = month;
  s.history.push({ ...s.roster, morale: Math.max(0, Math.min(100, s.morale + s.flows.shock)) });
  if (s.history.length > HISTORY_MONTHS) s.history.splice(0, s.history.length - HISTORY_MONTHS);
}

export const staff = defineSystem({
  id: 'staff',
  // Before fleet (25) and compute (30): they read headcount and research demand.
  order: 20,
  init: initStaff,
  shapes: { pending: { list: PENDING_TEMPLATE }, history: { list: SAMPLE_TEMPLATE } },

  tick(ctx) {
    const s = ctx.slice;
    const rules = ctx.content.tuning.staff;
    const dayEnd = ctx.state.time.day + ctx.dtDays;
    const arrived = s.pending.filter((p) => p.readyDay <= dayEnd);
    if (arrived.length > 0) {
      s.pending = s.pending.filter((p) => p.readyDay > dayEnd);
      for (const p of arrived) {
        s.roster[p.role] += p.count;
        const name = ctx.content.byId.staff.get(p.role)?.name ?? p.role;
        ctx.log(`${p.count} × ${name} joined the lab.`); // [NEON]
      }
      ctx.markDirty();
    }
    const delta = take(ctx, MORALE_REQ);
    if (typeof delta === 'number' && Number.isFinite(delta)) s.morale = Math.max(0, Math.min(100, s.morale + delta));
    const quit = take(ctx, QUIT_REQ);
    const quitShare = take(ctx, QUIT_SHARE_REQ);
    let leave = typeof quit === 'number' && quit > 0 ? Math.floor(quit) : 0;
    if (typeof quitShare === 'number' && quitShare > 0) leave += Math.round(Math.min(1, quitShare) * s.roster.research);
    leave = Math.min(leave, s.roster.research);
    if (leave > 0) {
      s.roster.research -= leave;
      ctx.log(leave === 1 ? 'A researcher left for a rival lab.' : `${leave} researchers left for rival labs.`); // [NEON]
      ctx.markDirty();
    }
    const share = take(ctx, LAYOFF_REQ);
    if (typeof share === 'number' && share > 0) {
      const n = cut(ctx, rules, layoffPlan(s.roster, share));
      if (n > 0) ctx.log(`Let ${n} people go.`); // [NEON]
    }
    if (rules) {
      // Attrition at this step's morale: each role is a population shrinking at the hazard rate; whole heads leave as the expectation crosses 1.
      const shock = shockAt(s.layoffShock, ctx.state.time.day, rules.morale.layoffDays);
      const hazard = hazardAt(rules, moraleNow(s, shock), safeStat(ctx.stat, READS.pressure));
      let left = 0;
      for (const r of STAFF_ROLES) {
        if (s.roster[r] <= 0) continue;
        s.leaving[r] += leaversIn(s.roster[r], s.leaving[r], hazard, ctx.dtYears);
        while (s.leaving[r] >= 1 && s.roster[r] > 0) {
          s.leaving[r] -= 1;
          s.roster[r] -= 1;
          left++;
        }
        if (s.roster[r] === 0) s.leaving[r] = 0;
      }
      if (left > 0) {
        ctx.log(left === 1 ? 'Someone quit for a rival lab.' : `${left} people quit for rival labs.`); // [NEON]
        ctx.markDirty();
      }
      const target = Math.max(0, Math.min(100, safeStat(ctx.stat, READS.moraleTarget, s.morale)));
      s.morale = drift(s.morale, target, ctx.dtDays, rules.morale.halfLifeDays);
      const next = computeFlows(ctx.state, s, ctx.content, rules, ctx.stat);
      if (flowsChanged(s.flows, next)) ctx.markDirty();
      s.flows = next;
    }
    sample(ctx);
  },

  repair(slice, content) {
    slice.pending = slice.pending.filter((p) => content.byId.staff.has(p.role));
  },

  modifiers(_state, s, content) {
    const rules = content.tuning.staff;
    const f = s.flows;
    const out: Modifier[] = [];
    const add = (stat: string, value: number, label: string, op: Modifier['op'] = 'flat'): void => {
      if (content.byId.stats.has(stat) && (op === 'mul' ? value !== 1 : value !== 0)) out.push({ stat, op, value, source: src(label) });
    };
    const talent = rules ? f.talent : 1;
    for (const role of content.staff) {
      const heads = s.roster[role.id] ?? 0;
      if (heads <= 0) continue;
      const source = { kind: 'staff', id: role.id } as const;
      out.push({ stat: role.payrollStat, op: 'flat', value: salaryAt(role, talent) * heads, source, level: heads });
      out.push({ stat: role.countStat, op: 'flat', value: heads, source, level: heads });
      if (content.byId.stats.has('staff.total')) out.push({ stat: 'staff.total', op: 'flat', value: heads, source, level: heads });
    }
    add('staff.pending', pendingHeads(s), 'Hired, not started yet');
    if (!rules) return out;
    add('research.demand', s.roster.research * f.need, `${s.roster.research} researchers × compute each`);
    add('safety.demand', s.roster.safety * f.need * rules.safetyNeedShare, `${s.roster.safety} safety staff × compute each`);
    add('staff.morale', f.morale, 'Mood of the team');
    add('staff.morale', f.shock, 'Layoffs, fading');
    add('staff.moraleTarget', rules.morale.lead * f.lead, '#1 in an area');
    add('staff.moraleTarget', rules.morale.broke * f.broke, 'Cash below zero');
    add('staff.moraleTarget', rules.morale.heat * f.hot, `Heat above ${rules.morale.heatOver}`);
    add('staff.attrition', f.hazard, 'Leaving at this morale');
    add('staff.talentIndex', talent / (1 + f.pressure), `Salaries up ${Math.round((rules.talentGrowth - 1) * 100)} % a year`, 'mul');
    add('staff.talentIndex', 1 + f.pressure, 'Rivals poaching', 'mul');
    return out;
  },

  commands: {
    /** Starts hiring: pays the recruiting fee now; the heads join after the role's hiring time. */
    hire(ctx: Ctx, p: { role: StaffRole; count: number }): CommandResult {
      const role = ctx.content.byId.staff.get(p.role);
      if (!role) return fail(`Unknown role ${p.role}`);
      const count = Math.floor(p.count);
      const q = hireQuote(ctx, role.id, count);
      if (q.reason) return fail(q.reason);
      const rules = ctx.content.tuning.staff;
      if (rules) {
        ctx.state.resources[rules.cash] = (ctx.state.resources[rules.cash] ?? 0) - q.fee;
        ctx.slice.feesPaid += q.fee;
      }
      ctx.slice.pending.push({ role: role.id, count, readyDay: ctx.state.time.day + role.hireDays });
      ctx.markDirty();
      return { ok: true, count };
    },

    /** Lets people go at once. Morale takes a hit that fades over months. */
    layoff(ctx: Ctx, p: { role: StaffRole; count: number }): CommandResult {
      const have = ctx.slice.roster[p.role];
      if (have === undefined || !ctx.content.byId.staff.has(p.role)) return fail(`Unknown role ${p.role}`);
      const count = Math.min(have, Math.floor(p.count));
      if (!(count > 0)) return fail('Nobody to let go');
      cut(ctx, ctx.content.tuning.staff, { [p.role]: count });
      return { ok: true, count };
    },
  },
});
