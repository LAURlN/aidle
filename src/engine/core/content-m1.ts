/**
 * Content definitions added for M1 (GDD §7.1.5): curves, endings, tuning and
 * the lists each M1 slice fills. Re-exported from `content.ts`, which content
 * packs import.
 */
import type { DataDef } from './content-data.ts';
import type { ComputeDef, FleetDef } from './content-infra.ts';
import type { ResearchDef, StaffDef } from './content-people.ts';
import type { AreaId, Cond, Id, RlMethod } from './types.ts';

export type * from './content-data.ts';
export type * from './content-infra.ts';
export type * from './content-people.ts';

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
/** A market segment (S6, GDD §5.5). */
export interface SegmentDef {
  id: Id;
  name: string;
  area: AreaId;
}
/** A benchmark (S7, GDD §5.6). */
export interface BenchmarkDef {
  id: Id;
  name: string;
  area: AreaId;
}
/** A rival lab (S7, GDD §5.7). */
export interface RivalDef {
  id: Id;
  name: string;
}
// DataSourceDef (S5) lives in content-data.ts.
/** A board-seat archetype (S8, GDD §5.10). Finance offers two as round leads and records the pick. */
export interface BoardSeatDef {
  id: Id;
  name: string;
  /** Draw weight when finance offers leads (default 1). */
  weight?: number;
  /** Only ever comes from an emergency (down) round, never offered as a lead. */
  emergencyOnly?: boolean;
}
/** A staff remark: one log line when its condition holds (S8, GDD §5.11). */
export interface RemarkDef {
  id: Id;
  text: string;
  when: Cond;
}
/** A Lab Notebook entry (S8, GDD §5.11). */
export interface NotebookDef {
  id: Id;
  title: string;
  text: string;
}
/** A Launch Table option (S6, GDD §5.5). */
export interface LaunchOptionDef {
  id: Id;
  name: string;
}
/** World standard W_area(t) for one area (S7, GDD §5.6): [year, W] anchors, linear. */
export interface WorldStandardDef {
  id: AreaId;
  points: [number, number][];
}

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
  /** Display loss: floor + scale × 10^(−slope × (C − pivot)). */
  loss: { floor: number; scale: number; slope: number; pivot: number };
  /** Live loss samples kept per pre-training run (checkpoint pips). */
  checkpoints: number;
  /** Sample bubbles on the Training hero, by the C the run has reached. [NEON] */
  samples: { minC: number; prompt: string; text: string }[];
  /** Unlocks and flags that gate parts of training. Unknown ids simply stay locked. */
  gates: {
    /** Training runs open (the run config appears). */
    runs: Id;
    /** Before this fires, a running job takes all compute (no Split yet, GDD §2.4). */
    split: Id;
    /** Size and focus choices; before it, runs are Pro with an even focus. */
    sizesFocus: Id;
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
}
