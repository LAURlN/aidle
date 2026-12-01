/**
 * Staff formulas (GDD §2.1, §2.9), pure: the talent index, salaries,
 * recruiting fees, morale drift, the layoff shock and attrition.
 */
import { yearAtDay } from '#engine/core/calendar.ts';
import type { Content, StaffDef, StaffRoleDef } from '#engine/core/content.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { money } from '#shared/format/index.ts';
import { curveAt } from '#engine/core/curve.ts';
import type { CoreState } from '#engine/core/state.ts';
import { STAFF_ROLES, type StaffRole } from '#engine/core/types.ts';
import type { LayoffShock, StaffFlows, StaffState } from './state.ts';

type StatFn = (id: string) => number;

/** Stats staff reads (writers per GDD §7.1; the stat's base is the stub until they exist). */
export const READS = {
  pressure: 'talent.pressure',
  leadAreas: 'lab.leadAreas',
  moraleTarget: 'staff.moraleTarget',
  creditLimit: 'finance.creditLimit',
} as const;

/** A stat that may be missing from content reads `fallback` instead of NaN. */
export const safeStat = (stat: StatFn, id: string, fallback = 0): number => {
  const v = stat(id);
  return Number.isFinite(v) ? v : fallback;
};

const clamp = (lo: number, hi: number, x: number): number => Math.min(hi, Math.max(lo, x));

export const yearOf = (state: Readonly<CoreState>, content: Content): number => yearAtDay(state.time.day, content.pacing.calendar);

/** Talent index T(t) = growth^(year − from) × (1 + pressure) (GDD §2.1). */
export const talentIndex = (rules: StaffDef, year: number, pressure: number): number => rules.talentGrowth ** Math.max(0, year - rules.talentFromYear) * (1 + Math.max(0, pressure));

/** Salary per head per year at the market rate now. */
export const salaryAt = (role: StaffRoleDef, talent: number): number => role.salary * talent;

/** Recruiting fees for `count` more heads when the role already has `heads` (hired or on the way). */
export function hireFee(rules: StaffDef, salary: number, heads: number, count: number): number {
  let fee = 0;
  for (let i = 0; i < count; i++) fee += rules.feeShare * salary * rules.feeGrowth ** ((heads + i) / rules.feeStep);
  return fee;
}

/** Batch sizes the player may hire in this era. */
export const batchesFor = (rules: StaffDef, era: number): number[] => rules.batchByEra[Math.max(0, Math.min(rules.batchByEra.length - 1, era - 1))] ?? [1];

/** Exact exponential drift toward `target` with a half-life in days (D16 gauges): any dt gives the same path. */
export const drift = (x: number, target: number, dtDays: number, halfLifeDays: number): number => x + (target - x) * (1 - 2 ** (-dtDays / halfLifeDays));

/** The layoff shock on `day`: linear fade from `amount` to 0 over `days`. */
export const shockAt = (shock: Readonly<LayoffShock>, day: number, days: number): number => (shock.amount === 0 ? 0 : shock.amount * clamp(0, 1, 1 - (day - shock.day) / days));

/**
 * Morale hit for laying off `share` of the staff: `layoff` per `layoffStepShare`
 * (GDD: 20 % → −15, 40 % → −30). Proportional, so ten single layoffs cost the
 * same as one of ten people.
 */
export const layoffHit = (rules: StaffDef, share: number): number => (rules.morale.layoff * share) / rules.morale.layoffStepShare;

/** Leaving hazard per head per year at morale `m` (GDD §2.9). */
export function hazardAt(rules: StaffDef, m: number, pressure: number): number {
  const a = rules.attrition;
  return a.base * (1 + (a.low * Math.max(0, a.below - m)) / a.below) + a.pressure * Math.max(0, pressure);
}

/** Effective morale: the drifting value plus the layoff shock, in 0–100. */
export const moraleNow = (s: Readonly<StaffState>, shock: number): number => clamp(0, 100, s.morale + shock);

/** Expected leavers in a step of `dtYears` for a role with `heads`, `carry` already counted (exact for any dt). */
export const leaversIn = (heads: number, carry: number, hazard: number, dtYears: number): number => Math.max(0, heads - carry) * (1 - Math.exp(-hazard * dtYears));

export const totalHeads = (s: Readonly<StaffState>): number => STAFF_ROLES.reduce((n, r) => n + (s.roster[r] ?? 0), 0);

export const pendingHeads = (s: Readonly<StaffState>, role?: StaffRole): number => s.pending.reduce((n, p) => n + (role === undefined || p.role === role ? p.count : 0), 0);

/**
 * Splits a layoff of `share` of all staff across roles: floor per role, then
 * the largest remainders, so the total is round(total × share) (at least one).
 */
export function layoffPlan(roster: Readonly<Record<StaffRole, number>>, share: number): Record<StaffRole, number> {
  const plan = Object.fromEntries(STAFF_ROLES.map((r) => [r, 0])) as Record<StaffRole, number>;
  const total = STAFF_ROLES.reduce((n, r) => n + (roster[r] ?? 0), 0);
  if (total <= 0 || !(share > 0)) return plan;
  const want = Math.min(total, Math.max(1, Math.round(total * Math.min(1, share))));
  const rest: [StaffRole, number][] = [];
  let cut = 0;
  for (const r of STAFF_ROLES) {
    const exact = (roster[r] ?? 0) * Math.min(1, share);
    plan[r] = Math.floor(exact);
    cut += plan[r];
    rest.push([r, exact - plan[r]]);
  }
  rest.sort((a, b) => b[1] - a[1]);
  for (const [r] of rest) {
    if (cut >= want) break;
    if (plan[r] < (roster[r] ?? 0)) {
      plan[r]++;
      cut++;
    }
  }
  return plan;
}

/** What a hire quote reads. A system ctx fits; so does the UI's game. */
export interface HireView {
  readonly state: Readonly<CoreState>;
  readonly slice: Readonly<StaffState>;
  readonly content: Content;
  stat: StatFn;
}

export interface HireQuote {
  /** Recruiting fee for the batch (0 without staff rules). */
  fee: number;
  /** Salary per head per year at the market rate now. */
  salary: number;
  /** Why the hire can't happen now, or '' when it can. [NEON] */
  reason: string;
}

/** The one hiring rule, shared by the `hire` command and the UI's buttons. */
export function hireQuote(v: HireView, roleId: StaffRole, count: number): HireQuote {
  const role = v.content.byId.staff.get(roleId);
  if (!role) return { fee: 0, salary: 0, reason: `Unknown role ${roleId}` };
  const rules = v.content.tuning.staff;
  const salary = rules ? salaryAt(role, talentIndex(rules, yearOf(v.state, v.content), safeStat(v.stat, READS.pressure))) : role.salary;
  const fee = rules ? hireFee(rules, salary, (v.slice.roster[roleId] ?? 0) + pendingHeads(v.slice, roleId), count) : 0;
  const quote = (reason: string): HireQuote => ({ fee, salary, reason });
  if (!isUnlocked(v.state, role.unlock)) return quote(`${role.name}s are not open yet`);
  if (!(count > 0) || !Number.isInteger(count)) return quote('Hire at least one person');
  if (!rules) return quote('');
  const most = Math.max(...batchesFor(rules, v.state.time.era));
  if (count > most) return quote(`At most ${most} at a time for now`);
  const cash = v.state.resources[rules.cash] ?? 0;
  if (cash - fee < -safeStat(v.stat, READS.creditLimit) - 1e-6) return quote(`Not enough cash for the fee (${money(fee)})`);
  return quote('');
}

/** Flows for the next `modifiers()` call (D17). */
export function computeFlows(state: Readonly<CoreState>, s: Readonly<StaffState>, content: Content, rules: StaffDef, stat: StatFn): StaffFlows {
  const year = yearOf(state, content);
  const pressure = safeStat(stat, READS.pressure);
  const curve = content.byId.curves.get(rules.needCurve);
  const shock = shockAt(s.layoffShock, state.time.day, rules.morale.layoffDays);
  return {
    talent: talentIndex(rules, year, pressure),
    pressure,
    need: curve ? curveAt(curve, year) : 0,
    lead: safeStat(stat, READS.leadAreas) >= 1 ? 1 : 0,
    broke: (state.resources[rules.cash] ?? 0) < 0 ? 1 : 0,
    hot: (state.resources[rules.morale.heatRes] ?? 0) > rules.morale.heatOver ? 1 : 0,
    morale: s.morale,
    shock,
    hazard: hazardAt(rules, moraleNow(s, shock), pressure),
  };
}

const moved = (x: number, y: number): boolean => x !== y && Math.abs(x - y) > 0.005 * Math.max(Math.abs(x), Math.abs(y));

/** True when a flow moved enough to rebuild stats (> 0.5 %, or a 0/1 flag flipped). */
export function flowsChanged(a: StaffFlows, b: StaffFlows): boolean {
  return (Object.keys(a) as (keyof StaffFlows)[]).some((k) => moved(a[k], b[k]));
}
