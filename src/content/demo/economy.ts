/**
 * PLACEHOLDER business model (direction.md §2b): running costs, a salaried
 * roster and the Split's per-slice demand. Numbers are
 * arbitrary; the M1 GDD replaces them.
 */
import type { SplitSliceDef, StaffRoleDef, StatDef } from '#engine/core/content.ts';

export const economyStats: StatDef[] = [
  { id: 'compute.flops', name: 'Compute capacity', base: 0, unit: 'flopsRate', min: 0 },
  { id: 'compute.upkeep', name: 'Hardware upkeep', base: 0, unit: 'money', min: 0, description: 'Power, maintenance and depreciation. Paid whether the hardware is busy or idle.' },
  { id: 'payroll.total', name: 'Payroll', base: 0, unit: 'money', min: 0 },
  { id: 'train.demand', name: 'Training work', base: 0, unit: 'flopsRate', min: 0 },
  { id: 'serve.demand', name: 'Customer demand', base: 0, unit: 'flopsRate', min: 0 },
  { id: 'research.demand', name: 'Research work', base: 0, unit: 'flopsRate', min: 0 },
  { id: 'safety.demand', name: 'Safety work', base: 0, unit: 'flopsRate', min: 0 },
  { id: 'staff.research', name: 'Researchers', base: 0, unit: 'count', min: 0 },
  { id: 'staff.infra', name: 'Infra engineers', base: 0, unit: 'count', min: 0 },
  { id: 'staff.product', name: 'Product staff', base: 0, unit: 'count', min: 0 },
  { id: 'staff.safety', name: 'Safety staff', base: 0, unit: 'count', min: 0 },
];

export const staff: StaffRoleDef[] = [
  {
    id: 'research',
    name: 'Researcher',
    salary: 0.5,
    payrollStat: 'payroll.total',
    countStat: 'staff.research',
    hireSec: 60,
    mods: [
      { stat: 'research.demand', op: 'flat', value: 5e11 },
      { stat: 'insight.rate', op: 'flat', value: 1 },
    ],
  },
  { id: 'infra', name: 'Infra engineer', salary: 0.5, payrollStat: 'payroll.total', countStat: 'staff.infra', hireSec: 60 },
  { id: 'product', name: 'Product manager', salary: 0.4, payrollStat: 'payroll.total', countStat: 'staff.product', hireSec: 60, mods: [{ stat: 'serve.demand', op: 'flat', value: 2e11 }] },
  { id: 'safety', name: 'Safety researcher', salary: 0.5, payrollStat: 'payroll.total', countStat: 'staff.safety', hireSec: 90, mods: [{ stat: 'safety.demand', op: 'flat', value: 3e11 }] },
];

export const split: SplitSliceDef[] = [
  { id: 'train', name: 'Train', demandStat: 'train.demand' },
  { id: 'serve', name: 'Serve', demandStat: 'serve.demand' },
  { id: 'research', name: 'Research', demandStat: 'research.demand' },
  { id: 'safety', name: 'Safety', demandStat: 'safety.demand' },
];

