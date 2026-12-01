/**
 * Content definitions added for M1 (GDD §7.1.5): curves, endings, tuning and
 * the lists each M1 slice fills. Re-exported from `content.ts`, which content
 * packs import.
 */
import type { DataDef } from './content-data.ts';
import type { ComputeDef, FleetDef } from './content-infra.ts';
import type { MarketDef } from './content-market.ts';
import type { ResearchDef, StaffDef } from './content-people.ts';
import type { RivalsDef } from './content-rivals.ts';
import type { WorldDef } from './content-world.ts';
import type { AreaId, Id, RlMethod } from './types.ts';

export type * from './content-data.ts';
export type * from './content-infra.ts';
export type * from './content-market.ts';
export type * from './content-people.ts';
export type * from './content-rivals.ts';
export type * from './content-world.ts';

/**
 * A piecewise table over a number, usually the calendar year (decisions D20).
 * `log` interpolates geometrically (prices, market sizes); `step` holds each
 * value until the next anchor. Read with `curveAt` (core/curve.ts).
 */
export interface CurveDef {
  id: Id;
  interp: 'linear' | 'log' | 'step';
  /** [x, value] anchors, sorted by x. */
  points: [number, number][];
}

/** How a playthrough ended (M1: bankrupt, acquired, ousted). Ids are recorded in `meta.endings`. */
export interface EndingDef {
  id: Id;
  name: string;
  text: string;
}

// ── M1 lists, declared empty in S1 (GDD §7.1.5). Each owning slice extends its
// own interface; keep the fields here minimal until then. ──────────────────

// HardwareDef and FacilityDef (S2) live in content-infra.ts; ResearchNodeDef (S3) in content-people.ts.
// SegmentDef and LaunchOptionDef (S6) live in content-market.ts.
// BenchmarkDef, RivalDef and WorldStandardDef (S7) live in content-rivals.ts.
// DataSourceDef (S5) lives in content-data.ts.
// BoardSeatDef, RemarkDef and NotebookDef (S8) live in content-world.ts.
/** Finance tuning (GDD §2.1–2.3). Scalars here; year tables are `curves`. */
export interface FinanceDef {
  /** The cash resource. */
  cash: Id;
  /** Unlock that switches on interest, the credit line, the crisis and the fixed-terms offer. */
  creditUnlock: Id;
  /** Unlock that opens the Hype Debt round builder. */
  hypeDebtUnlock: Id;
  /** The hype resource counts once it exists and this unlock fired; before that hype reads `defaultHype`. */
  hypeUnlock: Id;
  hypeResource: Id;
  defaultHype: number;
  /** Curve ids: annual interest rate on negative cash; frontier premium P(t) in $. */
  interestCurve: Id;
  premiumCurve: Id;
  credit: { resaleShare: number; revenueShare: number };
  valuation: {
    revenueMultiple: number;
    resaleShare: number;
    /** rankF = 10^(rankSlope × clamp(rankMin, rankMax, benchGap)). */
    rankSlope: number;
    rankMin: number;
    rankMax: number;
    /** hypeF = hypeBase + hypeSlope × hype / 100. */
    hypeBase: number;
    hypeSlope: number;
    /** P × this until the lab has a text model. */
    noTextShare: number;
  };
  rounds: {
    /** Fixed-terms offer dilution (Era 2). */
    offerDilution: number;
    minGapDays: number;
    /** Valuation multiples k for Hype Debt rounds. */
    multiples: { id: Id; name: string; k: number }[];
    dilutions: number[];
    /** From this round index on (0-based), the lead investor takes a board seat. */
    leadFromRound: number;
    maxSeats: number;
    downRound: { morale: number; board: number };
  };
  promise: {
    days: number;
    /** Bar = W_text(t + 1 yr) + barPerLog2K × log₂(k). */
    barPerLog2K: number;
    kept: { board: number; hype: number };
    /** Board −(missedBoardPerLog2K × log₂ k + missedBoardBase). */
    missedBoardPerLog2K: number;
    missedBoardBase: number;
    missedHype: number;
    /** The next round's V_fair × this for `penaltyDays`. */
    penaltyMult: number;
    penaltyDays: number;
    extensionDays: number;
    extensionBoard: number;
  };
  crisis: {
    /** Grace after the credit unlock fires. */
    firstGraceDays: number;
    /** Grace after any crisis choice (layoffs give `layoffGraceDays`). */
    graceDays: number;
    layoffGraceDays: number;
    /** Auto-pause warnings at these runway lengths, in days. */
    warnDays: number[];
    /** Emergency raise: needs V_fair ≥ cover × debt; post-money = share × V_fair. */
    emergencyCover: number;
    emergencyShare: number;
    emergencyDilution: number;
    /** Board seat taken by the emergency investor. */
    emergencyLead: Id;
    /** The crisis decision card. */
    event: Id;
  };
}

/** A post-training (RL) method (GDD §2.5 table). */
export interface RlMethodDef {
  id: RlMethod;
  name: string;
  /** Unlock-schedule entry that makes the method available. */
  unlock: Id;
  /** How fast a run closes the gap to the method's ceiling. */
  eff: number;
  /** Share of the headroom H this method can reach. */
  methodShare: number;
  hackiness: number;
  /** Model risk × this on the first layer of this method (1 = none). */
  firstLayerRisk: number;
  /** Sycophancy added per layer. */
  sycoPerLayer: number;
  /** Benchmark focus adjustment per axis (S7 reads it), e.g. RLVR +0.3 on reasoning and coding. */
  benchAdj: Record<Id, number>;
}

/** Training tuning (GDD §2.5, S4). Scalars here; sizes, areas and focus axes are content lists. */
export interface ModelsDef {
  /** Share of pre-training FLOP spent on ablations; a YOLO run skips them. */
  ablationShare: number;
  /** D_need = sqrt(dataNeedK × F) × size data multiplier. */
  dataNeedK: number;
  /** Reused (already seen) tokens count at this weight. */
  reusedWeight: number;
  /** dataPenalty = penaltySlope × log10(need / have). */
  penaltySlope: number;
  /** Resource ids: fresh tokens (consumed) and reused tokens. */
  freshData: Id;
  reusedData: Id;
  /** Most jobs in the queue (running and waiting). */
  maxQueue: number;
  /** Pre-training lengths in in-game days; `unlock` gates the longer ones. */
  lengths: { days: number; unlock?: Id }[];
  /** RL intensity: share of the base's 10^runC spent as RL compute. */
  intensities: { id: Id; name: string; share: number }[];
  rlMethods: RlMethodDef[];
  /** Distillation: cost share of the teacher's 10^runC; student ceiling = base + ceilingShare × H. */
  distill: { costShare: number; ceilingShare: number };
  /** Seeded run-to-run randomness (GDD §2.5): pre-training C spread (skewed), YOLO spread ×, RL gain relative spread, distillation C spread. */
  noise: {
    pretrainSigma: number;
    pretrainSkew: number;
    yoloMult: number;
    rlSigma: number;
    distillSigma: number;
  };
  /** Per-model hidden RL headroom multiplier (lognormal, mean multMean, relative spread multSpread). */
  headroom: {
    multMean: number;
    multSpread: number;
  };
  /** Display loss: floor + scale × 10^(−slope × (C − pivot)). */
  loss: { floor: number; scale: number; slope: number; pivot: number };
  /** Live loss samples kept per pre-training run (checkpoint pips). */
  checkpoints: number;
  /** Sample bubbles on the Training hero, by area and the C the run has reached. [NEON] */
  samples: { area?: AreaId; minC: number; prompt: string; text: string }[];
  /** Unlocks and flags that gate parts of training. Unknown ids simply stay locked. */
  gates: {
    /** Training runs open (the run config appears). */
    runs: Id;
    /** Before this fires, a running job takes all compute (no Split yet, GDD §2.4). */
    split: Id;
    /** Size choices; before it, runs are Pro. */
    sizesFocus: Id;
    /** Training focus choices (defaults to `sizesFocus` when omitted). */
    focus?: Id;
    distill: Id;
    autopilot: Id;
    /** Flag that draws the dashed scaling-law forecast. */
    forecastFlag: string;
    /** Flag that allows two concurrent train jobs. */
    concurrencyFlag: string;
  };
}

/** Singleton tuning blocks. Later packs override earlier ones key by key. */
export interface Tuning {
  finance?: FinanceDef;
  fleet?: FleetDef;
  compute?: ComputeDef;
  models?: ModelsDef;
  data?: DataDef;
  research?: ResearchDef;
  staff?: StaffDef;
  rivals?: RivalsDef;
  market?: MarketDef;
  world?: WorldDef;
}
