/** Staff slice shape (GDD §3.6), templates for save hydration and the empty state. */
import type { Content } from '#engine/core/content.ts';
import { STAFF_ROLES, type StaffRole } from '#engine/core/types.ts';

export interface PendingHire {
  role: StaffRole;
  count: number;
  /** In-game day the heads join. */
  readyDay: number;
}

/** One month of the Talent chart: heads by role and morale. */
export interface HeadSample {
  research: number;
  infra: number;
  product: number;
  safety: number;
  morale: number;
}

/** A layoff's morale hit: `amount` on `day`, fading linearly to 0 over the tuning's `layoffDays`. */
export interface LayoffShock {
  amount: number;
  day: number;
}

/** Values that depend on other stats, cached for `modifiers()` (decisions D17). One step behind. */
export interface StaffFlows {
  /** Talent index T(t): salaries × this. */
  talent: number;
  /** Rival poaching pressure (0–0.5), read from `talent.pressure`. */
  pressure: number;
  /** Compute one researcher can use, FLOP/s (c_need). */
  need: number;
  /** Morale-target conditions, 0 or 1. */
  lead: number;
  broke: number;
  hot: number;
  /** Morale before the shock (the slice value when the flows were taken). */
  morale: number;
  /** The layoff shock now (≤ 0). */
  shock: number;
  /** Leaving hazard per head per year. */
  hazard: number;
}

export interface StaffState {
  roster: Record<StaffRole, number>;
  pending: PendingHire[];
  /** Morale before the layoff shock, 0–100. Drifts toward the target. */
  morale: number;
  layoffShock: LayoffShock;
  /** Recruiting fees paid this playthrough. */
  feesPaid: number;
  /** Expected leavers not yet gone, per role (attrition carries remainders). */
  leaving: Record<StaffRole, number>;
  /** Heads and morale at the start of each in-game month, newest last. */
  history: HeadSample[];
  /** In-game month index of the newest sample, −1 before the first. */
  historyMonth: number;
  flows: StaffFlows;
}

export const DAYS_PER_MONTH = 365 / 12;
/** Twenty years of monthly samples: more than a whole M1 playthrough. */
export const HISTORY_MONTHS = 240;

export const PENDING_TEMPLATE: PendingHire = { role: 'research', count: 0, readyDay: 0 };
export const SAMPLE_TEMPLATE: HeadSample = { research: 0, infra: 0, product: 0, safety: 0, morale: 0 };

const perRole = (): Record<StaffRole, number> => Object.fromEntries(STAFF_ROLES.map((r) => [r, 0])) as Record<StaffRole, number>;

export const emptyStaffFlows = (): StaffFlows => ({ talent: 1, pressure: 0, need: 0, lead: 0, broke: 0, hot: 0, morale: 0, shock: 0, hazard: 0 });

export function initStaff(content: Content): StaffState {
  const morale = content.tuning.staff?.morale.start ?? 70;
  return {
    roster: perRole(),
    pending: [],
    morale,
    layoffShock: { amount: 0, day: 0 },
    feesPaid: 0,
    leaving: perRole(),
    history: [],
    historyMonth: -1,
    flows: { ...emptyStaffFlows(), morale },
  };
}
