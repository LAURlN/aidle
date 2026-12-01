/**
 * Fleet slice (GDD §3.3). Lots, orders and leases are flat records (no nested
 * objects) so hydration stays simple. Days are absolute in-game days.
 */
import type { Content } from '#engine/core/content.ts';
import type { Id } from '#engine/core/types.ts';

/** Installed cards of one generation, bought on one day. */
export interface Lot {
  gen: Id;
  count: number;
  boughtDay: number;
}

/** Cards on order. Once `arriveDay` passes they install as soon as there is free power. */
export interface Order {
  gen: Id;
  count: number;
  boughtDay: number;
  arriveDay: number;
  /** Arrived but waiting for power (logged once). */
  waiting: boolean;
}

/** One lease of a facility tier. Rent starts once it is ready. */
export interface Lease {
  tier: Id;
  readyDay: number;
  ready: boolean;
}

export interface Autopilot {
  on: boolean;
  /** Buy when overall utilization is at or above this (0–1). */
  targetUtil: number;
  budgetPerMo: number;
  /** Retire cards this many generations behind the newest on sale; 0 never retires. */
  retireAfterGens: number;
  /** In-game month index of the last autopilot pass, −1 before the first. */
  month: number;
}

/**
 * Flow cache (decisions D17): values that depend on stats or the date,
 * computed in `tick` and published through `modifiers()`.
 */
export interface FleetFlows {
  /** Achieved MFU (the `compute.mfu` stat as read this tick). */
  mfu: number;
  /** Infra coverage c, uncapped. */
  coverage: number;
  /** MFU added by coverage, and downtime share. */
  mfuAdd: number;
  downtime: number;
  /** Power cost per facility tier, $/yr. */
  power: Record<Id, number>;
  maintenance: number;
  /** Resale per generation, $. */
  resale: Record<Id, number>;
  depreciation: number;
  rental: number;
  spot: number;
}

export interface FleetState {
  lots: Lot[];
  pending: Order[];
  facilities: Lease[];
  /** Cards bought this quarter per generation (the allocation premium). */
  quota: Record<Id, number>;
  /** Calendar quarter index (year × 4 + q) `quota` counts for. */
  quotaQuarter: number;
  rentOut: boolean;
  autopilot: Autopilot;
  flows: FleetFlows;
}

export const LOT_TEMPLATE: Lot = { gen: '', count: 0, boughtDay: 0 };
export const ORDER_TEMPLATE: Order = { gen: '', count: 0, boughtDay: 0, arriveDay: 0, waiting: false };
export const LEASE_TEMPLATE: Lease = { tier: '', readyDay: 0, ready: false };

export const emptyFlows = (): FleetFlows => ({
  mfu: 0,
  coverage: 0,
  mfuAdd: 0,
  downtime: 0,
  power: {},
  maintenance: 0,
  resale: {},
  depreciation: 0,
  rental: 0,
  spot: 0,
});

export function initFleet(content: Content): FleetState {
  const start = content.tuning.fleet?.startCards ?? [];
  return {
    lots: start.filter((c) => content.byId.hardware.has(c.gen) && c.count > 0).map((c) => ({ gen: c.gen, count: c.count, boughtDay: 0 })),
    pending: [],
    facilities: content.facilities.filter((f) => f.start).map((f) => ({ tier: f.id, readyDay: 0, ready: true })),
    quota: {},
    quotaQuarter: -1,
    rentOut: false,
    autopilot: { on: false, targetUtil: 0.85, budgetPerMo: 0, retireAfterGens: 0, month: -1 },
    flows: emptyFlows(),
  };
}
