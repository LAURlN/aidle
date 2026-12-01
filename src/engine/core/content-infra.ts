/**
 * Content definitions for S2 Infra (GDD §2.4, §3.3–3.4, §5.1–5.2): accelerator
 * generations, facility leases and the fleet and compute tuning. Re-exported
 * through `content-m1.ts` and `content.ts`, which content packs import.
 */
import type { Id, SplitSlice } from './types.ts';

/** An accelerator generation (GDD §5.1). Prices in $, power all-in per card. */
export interface HardwareDef {
  id: Id;
  name: string;
  /** Short label for the rack hall and dense rows ("G1", "V"). */
  short: string;
  /** Fractional calendar year it goes on sale historically. */
  fromYear: number;
  /** Optional Lab C threshold that pulls this generation onto the market early. */
  unlockC?: number;
  /** Peak FLOP/s per card. */
  peak: number;
  /** List price per card. */
  price: number;
  /** kW per card, all-in (cooling and networking included). */
  kw: number;
  /** In-game days from order to delivery. */
  leadDays: number;
  /** Optional curve of lead days by year, overriding `leadDays` (shortages). */
  leadCurve?: Id;
  /** Cards per allocation block while the generation is new; each full block bought this quarter costs ×`quotaPremium`. */
  quota?: number;
}

/** A facility lease tier (GDD §5.2). The `start` tier is owned from day one and can't be released. */
export interface FacilityDef {
  id: Id;
  name: string;
  fromYear: number;
  /** Power the tier can feed, in kW. */
  kwCap: number;
  /** Lease per in-game year (0 for the garage). */
  lease: number;
  /** One-off fee at signing. */
  setup: number;
  leadDays: number;
  /** Power usage effectiveness: wall power ÷ IT power. */
  pue: number;
  /** Curve of electricity price, $ per kWh by year. */
  elecCurve: Id;
  /** Held at the start of a playthrough. */
  start?: boolean;
}

/** Fleet tuning (GDD §2.1, §2.4, §3.3). Year tables are curves. */
export interface FleetDef {
  /** The cash resource purchases, leases and sales move. */
  cash: Id;
  /** Cards in the garage at the start. */
  startCards: { gen: Id; count: number }[];
  /** MFU: 0.25 base (the `compute.mfu` stat base) + `coverageMfu` × min(1, c). */
  coverageMfu: number;
  /** Downtime = `downtime` × (1 − min(1, c)). */
  downtime: number;
  /** Curve: GPUs one infra engineer covers, by year. Coverage c = infra × this ÷ accelerators. */
  gpusPerInfraCurve: Id;
  /** Yearly maintenance as a share of the list price. */
  maintenance: number;
  /** Resale = price × `resaleYearly`^age × (`resaleNewer` once a newer generation is on sale). */
  resaleYearly: number;
  resaleNewer: number;
  /** Price × this per full quota block bought this quarter while the generation is newer than `quotaWindowYears`. */
  quotaPremium: number;
  quotaWindowYears: number;
  /** Each extra lease of the same tier costs × this (owner answer #4). */
  leaseGrowth: number;
  /** Crisis fire sale: cards sell at this share of resale. */
  fireSaleShare: number;
  /** Rent-out: income = idle FLOP/s ÷ 1e15 × 8,760 × spot × `rentalShare`. */
  rentalShare: number;
  spotCurve: Id;
  /** Unlocks: leasing past the start tier, rent-out, the autopilot policy. */
  facilitiesUnlock: Id;
  exchangeUnlock: Id;
  autopilotUnlock: Id;
}

/** A Split preset: shares over the slices (renormalised over the visible ones). */
export interface SplitPresetDef {
  id: Id;
  name: string;
  shares: Record<SplitSlice, number>;
}

/** Compute tuning (GDD §2.4, §3.4). */
export interface ComputeDef {
  /** The Split unlock. Before it, a running job takes all compute and the rest runs experiments. */
  splitUnlock: Id;
  /** Unlock that shows each slice. A slice whose unlock has not fired gets no share. */
  sliceUnlocks: Record<SplitSlice, Id>;
  presets: SplitPresetDef[];
  /** Preset the Split starts on. */
  defaultPreset: Id;
  /** A slice-wide idle share at or above this counts toward the `split.idleDays` streak. */
  idleStreakShare: number;
}
