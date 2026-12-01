/**
 * People (GDD §2.1, §2.9, §3.6, §5.3): roles, salaries on the talent index,
 * recruiting fees, morale and attrition. Every rate is per in-game year.
 *
 * [NEON] every name, label and text in this file is a placeholder.
 */
import type { CurveDef, PanelDef, StaffDef, StaffRoleDef, StatDef, UnlockDef } from '#engine/core/content.ts';

export const staffRoles: StaffRoleDef[] = [
  { id: 'research', name: 'Researcher', salary: 90_000, payrollStat: 'cost.payroll', countStat: 'staff.research', hireDays: 30, unlock: 'talent' },
  { id: 'infra', name: 'Infra engineer', salary: 100_000, payrollStat: 'cost.payroll', countStat: 'staff.infra', hireDays: 21, unlock: 'split' },
  { id: 'product', name: 'Product lead', salary: 85_000, payrollStat: 'cost.payroll', countStat: 'staff.product', hireDays: 21, unlock: 'launch_table' },
  { id: 'safety', name: 'Safety researcher', salary: 90_000, payrollStat: 'cost.payroll', countStat: 'staff.safety', hireDays: 30, unlock: 'safety' },
];

export const staffTuning: StaffDef = {
  cash: 'cash',
  talentGrowth: 1.18,
  talentFromYear: 2012,
  feeShare: 0.25,
  feeGrowth: 1.07,
  feeStep: 25,
  batchByEra: [[1], [1, 5], [1, 5, 10]],
  needCurve: 'c_need',
  safetyNeedShare: 0.5,
  morale: { start: 70, heatRes: 'heat', halfLifeDays: 90, lead: 5, broke: -10, heat: -5, heatOver: 60, layoff: -15, layoffStepShare: 0.2, layoffDays: 180 },
  attrition: { base: 0.05, low: 3, below: 50, pressure: 0.1 },
};

export const staffCurves: CurveDef[] = [
  // Compute one researcher can keep busy, FLOP/s (GDD §2.4 c_need).
  { id: 'c_need', interp: 'log', points: [[2017, 2e13], [2020, 1e14], [2023, 1e15], [2025, 3e15]] },
];

const count = (id: string, name: string, description?: string): StatDef => ({ id, name, base: 0, unit: 'count', min: 0, ...(description ? { description } : {}) });
const flops = (id: string, name: string, description: string): StatDef => ({ id, name, base: 0, unit: 'flopsRate', min: 0, description });

export const staffStats: StatDef[] = [
  count('staff.research', 'Researchers'),
  count('staff.infra', 'Infra engineers'),
  count('staff.product', 'Product staff'),
  count('staff.safety', 'Safety staff'),
  count('staff.total', 'Staff'),
  count('staff.pending', 'Hires on the way'),
  { id: 'staff.morale', name: 'Morale', base: 0, unit: 'count', min: 0, max: 100, description: 'Drifts toward its target over a few months. Low morale slows research and makes people leave.' },
  { id: 'staff.moraleTarget', name: 'Morale target', base: 70, unit: 'count', min: 0, max: 100, description: 'Where morale is heading.' },
  { id: 'staff.attrition', name: 'Leaving per year', base: 0, unit: 'pct', min: 0, description: 'Share of staff expected to quit in a year.' },
  { id: 'staff.talentIndex', name: 'Talent market', base: 1, unit: 'mult', min: 0, description: 'Salaries × this. It rises every year and when rivals poach.' },
  flops('research.demand', 'Research work', 'Compute the researchers can keep busy.'),
  flops('safety.demand', 'Safety work', 'Compute the safety staff can keep busy.'),
];

/**
 * Placeholder row until S8 owns the whole schedule (GDD §4.1). It sits before the
 * demo's `evals_tab` (order 70, never reached in play) so it can fire: right
 * after the Market hub, as in the GDD, and at least 40 s later.
 */
export const staffUnlocks: UnlockDef[] = [
  { id: 'talent', order: 55, name: 'Talent', when: { all: [{ lifetime: 'cash', gte: 15_000 }, { since: 'market_hub', sec: 40 }] }, target: { panel: 'research_talent' }, blurb: 'A grad student asked for a job. Hire your first researcher.' },
];

export const staffPanels: PanelDef[] = [{ id: 'research_talent', hub: 'research', order: 20, title: 'Talent', unlock: 'talent' }];
