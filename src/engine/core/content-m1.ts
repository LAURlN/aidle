/**
 * Content definitions added for M1 (GDD §7.1.5): curves, endings, tuning and
 * the lists each M1 slice fills. Re-exported from `content.ts`, which content
 * packs import.
 */
import type { AreaId, Cond, Id } from './types.ts';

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

/** An accelerator generation (S2, GDD §5.1). */
export interface HardwareDef {
  id: Id;
  name: string;
}
/** A facility lease tier (S2, GDD §5.2). */
export interface FacilityDef {
  id: Id;
  name: string;
}
/** A research node (S3, GDD §5.4). */
export interface ResearchNodeDef {
  id: Id;
  name: string;
}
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
/** A data source (S5, GDD §5.8). */
export interface DataSourceDef {
  id: Id;
  name: string;
}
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

/** Singleton tuning blocks. Later packs override earlier ones key by key. */
export interface Tuning {
  finance?: FinanceDef;
}
