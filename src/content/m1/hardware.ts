/**
 * Infra (GDD §2.4, §3.3–3.4, §5.1–5.2): accelerator generations, facility
 * leases, power, the Split and rent-out. Every rate is per in-game year.
 *
 * [NEON] every name, label and text in this file is a placeholder.
 */
import type { ComputeDef, CurveDef, FacilityDef, FleetDef, HardwareDef, PanelDef, SplitSliceDef, StatDef, UnlockDef } from '#engine/core/content.ts';

export const hardware: HardwareDef[] = [
  { id: 'gpu_g1', name: 'Gaming card I', short: 'G1', fromYear: 2012.0, peak: 1.5e12, price: 500, kw: 0.3, leadDays: 3 },
  { id: 'gpu_g2', name: 'Gaming card II', short: 'G2', fromYear: 2013.4, peak: 4.5e12, price: 1_000, kw: 0.3, leadDays: 7 },
  { id: 'gpu_g3', name: 'Gaming card III', short: 'G3', fromYear: 2015.2, peak: 7e12, price: 1_100, kw: 0.3, leadDays: 7 },
  { id: 'gpu_p', name: 'Datacenter P', short: 'P', fromYear: 2016.4, peak: 2.1e13, price: 6_000, kw: 0.45, leadDays: 30, quota: 256 },
  { id: 'gpu_v', name: 'Datacenter V', short: 'V', fromYear: 2017.6, peak: 1.25e14, price: 10_000, kw: 0.65, leadDays: 45, quota: 1_024 },
  { id: 'gpu_a', name: 'Datacenter A', short: 'A', fromYear: 2020.5, peak: 3.12e14, price: 15_000, kw: 0.9, leadDays: 60, quota: 4_096 },
  { id: 'gpu_h', name: 'Datacenter H', short: 'H', fromYear: 2022.9, peak: 9.9e14, price: 30_000, kw: 1.4, leadDays: 180, leadCurve: 'lead_gpu_h', quota: 4_096 },
  { id: 'gpu_h2', name: 'Datacenter H+', short: 'H+', fromYear: 2024.2, peak: 1.2e15, price: 32_000, kw: 1.4, leadDays: 90, quota: 16_384 },
  { id: 'gpu_b', name: 'Datacenter B', short: 'B', fromYear: 2025.0, peak: 2.25e15, price: 45_000, kw: 2.3, leadDays: 120, quota: 16_384 },
];

export const facilities: FacilityDef[] = [
  { id: 'garage', name: 'Garage', fromYear: 2012, kwCap: 3, lease: 0, setup: 0, leadDays: 0, pue: 1.0, elecCurve: 'elec_garage', start: true },
  { id: 'office', name: 'Office', fromYear: 2013, kwCap: 40, lease: 60_000, setup: 20_000, leadDays: 30, pue: 1.3, elecCurve: 'elec_facility' },
  { id: 'colo_cage', name: 'Colo cage', fromYear: 2015, kwCap: 500, lease: 900_000, setup: 200_000, leadDays: 60, pue: 1.4, elecCurve: 'elec_facility' },
  { id: 'colo_suite', name: 'Colo suite', fromYear: 2017, kwCap: 5_000, lease: 9e6, setup: 2e6, leadDays: 90, pue: 1.3, elecCurve: 'elec_facility' },
  { id: 'dc_hall', name: 'Datacenter hall', fromYear: 2020, kwCap: 40_000, lease: 6e7, setup: 2e7, leadDays: 180, pue: 1.2, elecCurve: 'elec_facility' },
  { id: 'dc_campus', name: 'Datacenter campus', fromYear: 2023, kwCap: 300_000, lease: 4e8, setup: 1.5e8, leadDays: 365, pue: 1.15, elecCurve: 'elec_facility' },
];

export const hardwareCurves: CurveDef[] = [
  // $ per kWh (GDD §2.1): $0.12 in the garage; $0.08 in facilities, rising to $0.09 by 2025.
  { id: 'elec_garage', interp: 'step', points: [[2012, 0.12]] },
  { id: 'elec_facility', interp: 'linear', points: [[2013, 0.08], [2025, 0.09]] },
  // GPUs one infra engineer covers (GDD §2.4).
  { id: 'gpus_per_infra', interp: 'log', points: [[2012, 50], [2017, 200], [2020, 500], [2025, 1_000]] },
  // Spot price, $ per achieved PFLOP/s-hour (GDD §2.4).
  { id: 'spot_price', interp: 'log', points: [[2016, 150], [2018, 60], [2020, 30], [2022, 20], [2023, 25], [2024, 10], [2025, 6]] },
  // Datacenter H lead time falls from 180 to 90 days by mid-2024 (GDD §5.1).
  { id: 'lead_gpu_h', interp: 'linear', points: [[2022.9, 180], [2024.5, 90]] },
];

export const fleetTuning: FleetDef = {
  cash: 'cash',
  startCards: [{ gen: 'gpu_g1', count: 1 }],
  coverageMfu: 0.15,
  downtime: 0.06,
  gpusPerInfraCurve: 'gpus_per_infra',
  maintenance: 0.04,
  resaleYearly: 0.7,
  resaleNewer: 0.6,
  quotaPremium: 1.15,
  quotaWindowYears: 1,
  leaseGrowth: 1.15,
  fireSaleShare: 0.6,
  rentalShare: 0.5,
  spotCurve: 'spot_price',
  facilitiesUnlock: 'facilities',
  exchangeUnlock: 'exchange',
  autopilotUnlock: 'fleet_autopilot',
};

export const computeTuning: ComputeDef = {
  splitUnlock: 'split',
  sliceUnlocks: { train: 'split', research: 'split', serve: 'launch_table', safety: 'safety' },
  presets: [
    { id: 'train_push', name: 'Train push', shares: { train: 0.7, serve: 0.2, research: 0.1, safety: 0 } },
    { id: 'balanced', name: 'Balanced', shares: { train: 0.4, serve: 0.3, research: 0.25, safety: 0.05 } },
    { id: 'cash', name: 'Cash', shares: { train: 0.15, serve: 0.7, research: 0.1, safety: 0.05 } },
  ],
  defaultPreset: 'balanced',
  idleStreakShare: 0.2,
};

export const split: SplitSliceDef[] = [
  { id: 'train', name: 'Train', demandStat: 'train.demand' },
  { id: 'serve', name: 'Serve', demandStat: 'serve.demand' },
  { id: 'research', name: 'Research', demandStat: 'research.demand' },
  { id: 'safety', name: 'Safety', demandStat: 'safety.demand' },
];

const flops = (id: string, name: string, description?: string): StatDef => ({ id, name, base: 0, unit: 'flopsRate', min: 0, ...(description ? { description } : {}) });

export const hardwareStats: StatDef[] = [
  flops('compute.peak', 'Peak compute', 'What the cards could do on paper.'),
  flops('compute.flops', 'Compute', 'Peak × utilisation × uptime. The Split divides this.'),
  { id: 'compute.mfu', name: 'Utilisation (MFU)', base: 0.25, unit: 'pct', min: 0, max: 0.55, description: 'Share of peak a real job achieves. Infra engineers and papers raise it.' },
  { id: 'compute.downtime', name: 'Downtime', base: 0, unit: 'pct', min: 0, max: 1, description: 'Share of time the cards are broken or waiting. Infra engineers cut it.' },
  { id: 'compute.accelerators', name: 'Accelerators', base: 0, unit: 'count', min: 0 },
  { id: 'fleet.coverage', name: 'Infra coverage', base: 0, unit: 'pct', min: 0, description: 'Infra engineers × cards each can look after ÷ cards. Full at 100 %.' },
  { id: 'fleet.kw', name: 'Power used', base: 0, unit: 'kw', min: 0 },
  { id: 'fleet.kwShare', name: 'Power used share', base: 0, unit: 'pct', min: 0 },
  { id: 'fleet.pending', name: 'Cards on order', base: 0, unit: 'count', min: 0 },
  { id: 'fleet.priceMult', name: 'Card price multiplier', base: 1, unit: 'mult', min: 0, description: 'Shortages and booms move card prices.' },
  { id: 'facility.kwCap', name: 'Power capacity', base: 0, unit: 'kw', min: 0 },
  { id: 'fleet.resale', name: 'Fleet resale value', base: 0, unit: 'money', min: 0, description: 'What the cards would sell for today. Counts toward credit and valuation.' },
  { id: 'fleet.depreciation', name: 'Depreciation', base: 0, unit: 'money', min: 0, description: 'Resale value lost per year. Not paid in cash.' },
  { id: 'fleet.spot', name: 'Spot price', base: 0, unit: 'money', min: 0, description: '$ per PFLOP/s-hour of rented compute.' },
  ...(['train', 'serve', 'research', 'safety'] as const).flatMap((s) => [flops(`split.alloc.${s}`, `${s[0]?.toUpperCase()}${s.slice(1)} allocation`), flops(`split.used.${s}`, `${s[0]?.toUpperCase()}${s.slice(1)} in use`)]),
  flops('split.idle', 'Idle compute', 'Allocated but without work. It still costs power.'),
  { id: 'split.idleShare', name: 'Idle share', base: 0, unit: 'pct', min: 0, max: 1 },
  { id: 'split.idleDays', name: 'Days mostly idle', base: 0, unit: 'count', min: 0 },
];

/** Placeholder rows until S8 owns the whole schedule (GDD §4); orders follow the GDD minute × 10. */
export const hardwareUnlocks: UnlockDef[] = [
  // Order 35 sits between the demo rows so it can fire before S8 rewrites the schedule.
  { id: 'facilities', order: 35, name: 'Facilities', when: { stat: 'fleet.kwShare', gte: 0.9 }, target: { panel: 'infra_facilities' }, blurb: 'The breaker tripped. Lease an office.' },
  { id: 'split', order: 950, name: 'The Split', when: { all: [{ stat: 'time.year', gte: 2017.1 }, { stat: 'staff.research', gte: 3 }] }, target: { panel: 'infra_compute' }, blurb: 'Decide what the cluster works on.' },
  { id: 'fleet_autopilot', order: 2050, name: 'Fleet autopilot', when: { stat: 'time.year', gte: 2020.3 }, target: { system: 'fleet_autopilot' }, blurb: 'Set a target and a budget; infra orders the cards.' },
  { id: 'exchange', order: 3850, name: 'Exchange', when: { stat: 'split.idleDays', gte: 60 }, target: { panel: 'infra_exchange' }, blurb: 'Rent idle compute to others.' },
];

export const hardwarePanels: PanelDef[] = [
  { id: 'infra_fleet', hub: 'infra', order: 10, title: 'Fleet' },
  { id: 'infra_compute', hub: 'infra', order: 20, title: 'Compute', unlock: 'split' },
  { id: 'infra_facilities', hub: 'infra', order: 30, title: 'Facilities', unlock: 'facilities' },
  { id: 'infra_exchange', hub: 'infra', order: 40, title: 'Exchange', unlock: 'exchange' },
];
