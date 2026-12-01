/**
 * Content definitions for rivals, benchmarks, the world standard and the
 * field-state era (slice S7, GDD §2.6, §5.6–5.7, owner answer #1).
 * Re-exported from `content-m1.ts`.
 */
import type { RivalProductsDef } from './content-market.ts';
import type { AreaId, Cond, Id } from './types.ts';

/** World standard W_area(t) for one area (GDD §5.6): [year, W] anchors, linear, held at the ends. */
export interface WorldStandardDef {
  id: AreaId;
  points: [number, number][];
}

/** A benchmark (GDD §5.6). Score = 100 × σ((bench + focusAdj − mid) / w). */
export interface BenchmarkDef {
  id: Id;
  name: string;
  area: AreaId;
  /** Focus axis whose share adjusts the score (focusAdj = slope × (share − pivot)). */
  axis: Id;
  mid: number;
  w: number;
  /** Activates in this calendar year, or earlier when a benchmark before it in its area retires. */
  from: number;
}

/** A rival lab (GDD §5.7). Not a full AI: it releases one model per area every `cadence` days. */
export interface RivalDef {
  id: Id;
  name: string;
  /** Short archetype label for the leaderboard ("big tech"). [NEON] */
  kind: string;
  /** Areas it competes in and the calendar year it enters each by default. */
  areas: { area: AreaId; from: number }[];
  /** Capability = reference + offset + N(0, σ). */
  offset: number;
  sigma: number;
  /** Mean days between releases in each area (±jitter, see `RivalsDef.cadenceJitter`). */
  cadence: number;
  /** Price = the area's reference price × this (0 = free). */
  priceMult: number;
  /** How hard it answers a player who leads (0–1). */
  aggr: number;
  /** Added to its benchmark capability only (not its real capability). */
  benchBias?: number;
  /** The lab's newest release adds this to `talent.pressure` for `RivalsDef.poachDays` (one pulse per lab). */
  poach?: number;
  /** Leaves the leaderboards in this calendar year (the academic team). */
  leaveYear?: number;
  /** Focus profile for benchmark adjustments (default: even). */
  focus?: Record<Id, number>;
  /** Releases distil the player's best model when it leads and this holds (GDD §5.7 DeepSeep). */
  distills?: { bonus: number; when: Cond };
  /** Chance to release within `days` of a player launch (request flag `req.models.playerLaunch`). */
  answersLaunch?: { chance: number; days: number };
  /** Product personality id for S6 (Cautious, Balanced, Edgy): a `personality` launch option. */
  personality?: Id;
  /** What it sells (S6 market). A lab without it sells nothing. */
  products?: RivalProductsDef;
}

/** A field-state era threshold: the field reached `cap` in `area`, or `when` holds. */
export interface FieldEraDef {
  era: number;
  area: AreaId;
  cap: number;
  when?: Cond;
}

/** Rival and benchmark tuning (GDD §2.6, §5.7). */
export interface RivalsDef {
  /** Release days vary by ± this share of the cadence. */
  cadenceJitter: number;
  /** A lab's first release in an area comes within this share of a cadence after it enters. */
  firstRelease: [number, number];
  /** Releases kept per lab per area (older ones drop off; the leaderboard shows the best kept). */
  keep: number;
  /** The player "leads" an area when their benchmark capability beats the bar by more than this. */
  leadMargin: number;
  /** While the player leads: cadence × (1 − cadenceCut × aggr), offset + offsetAdd × aggr. */
  cadenceCut: number;
  offsetAdd: number;
  /** Rivals chase a player ahead of W: reference = W + catchUp × aggr × max(0, lead over W − leadMargin). */
  catchUp: number;
  /** A rival enters an area early this many days after the player first ships there. */
  followDays: number;
  /** Reference price per area for rival prices ($ per M tokens). Areas without one have no price. */
  refPrice: Partial<Record<AreaId, number>>;
  /** Rival prices fall by this share per year of model age. */
  priceDecay: number;
  poachDays: number;
  poachCap: number;
  /** focusAdj_b = focusSlope × (share of the benchmark's axis − focusPivot). */
  focusSlope: number;
  focusPivot: number;
  /** A benchmark retires once any model scores at least this. */
  retireAt: number;
  /** Benchmarks the Intelligence Index averages (the newest live ones). */
  indexSize: number;
  /** The area whose benchmarks make the Intelligence Index. */
  indexArea: AreaId;
  /** Pareto speed axis: tokens/s = speedRefFlops ÷ FLOP per token (GDD §2.7), i.e. on one reference accelerator. */
  speedRefFlops: number;
  /** Arena score = round(arenaBase + arenaSlope × (bench − arenaPivot)). */
  arena: { base: number; slope: number; pivot: number };
  /** Field-state eras in order. Era 1 needs no row. */
  eras: FieldEraDef[];
  /** Unlocks that open the leaderboards and the Pareto chart. */
  gates: { board: Id; pareto: Id };
}
