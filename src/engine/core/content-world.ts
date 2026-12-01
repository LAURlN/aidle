/**
 * Content definitions for the world (S8, GDD §3.9–3.10, §5.9–5.11): the Hype
 * and Heat gauges, incidents, safety coverage, the board, event outcomes,
 * staff remarks and the Lab Notebook. Re-exported from `content.ts`.
 */
import type { Cond, Id, ModOp, Primitive } from './types.ts';

/** A board-seat archetype (GDD §5.10). Finance offers two as round leads and records the pick. */
export interface BoardSeatDef {
  id: Id;
  name: string;
  /** Draw weight when finance offers leads (default 1). */
  weight?: number;
  /** Only ever comes from an emergency (down) round, never offered as a lead. */
  emergencyOnly?: boolean;
  /** One line each for the seat card: what the seat gives and what it wants. [NEON] */
  upside?: string;
  wants?: string;
  /** Modifiers while the seat is filled (the upside), e.g. `incident.mult` × 0.8. */
  mods?: { stat: Id; op: ModOp; value: number }[];
  /** Heat added when the seat is taken. */
  heatOnSigning?: number;
  /** Its term in the board's target B* (GDD §5.10 table); one kind per seat. */
  term?: SeatTerm;
  /** Broken promises weigh this many times as much while the seat is filled. */
  promiseWeight?: number;
}

/** How a seat moves B*. Each kind is computed by the world system from stats. */
export type SeatTerm =
  | { kind: 'flat'; value: number }
  /** +good if revenue grew by `growth` over the last year, else +bad. */
  | { kind: 'growth'; growth: number; good: number; bad: number }
  /** −slope × max(0, Heat − over). */
  | { kind: 'heat'; over: number; slope: number }
  /** +value per Moonshot round closed (negative: the seat dislikes them). */
  | { kind: 'moonshot'; value: number }
  /** +value while gross margin ≥ min. */
  | { kind: 'margin'; min: number; value: number }
  /** +value while hype ≥ min. */
  | { kind: 'hype'; min: number; value: number }
  /** +value unless net cash flow ≥ 0. */
  | { kind: 'burn'; value: number };

/** A staff remark: one log line when its condition holds (GDD §5.11). Never blocks. */
export interface RemarkDef {
  id: Id;
  /** Who says it (shown before the line). [NEON] */
  speaker: string;
  text: string;
  when: Cond;
  /** The condition must hold this many in-game days in a row first (default 0). */
  forDays?: number;
  /** In-game days before the same remark can come again (default `tuning.world.remarkCooldownDays`). */
  cooldownDays?: number;
}

/** A Lab Notebook entry (GDD §5.11). It unlocks for good when `when` first holds. */
export interface NotebookDef {
  id: Id;
  title: string;
  text: string;
  /** When the concept first appears. Omit: known from the start. */
  when?: Cond;
}

/**
 * Where a cash amount comes from (event outcomes): a fixed sum plus `mult` ×
 * one of the bases the world can compute from stats.
 */
export type CashBase = 'revenue' | 'payroll' | 'salary' | 'scraped' | 'valuation';

/**
 * What an event choice does when it needs more than flags: a chance, a delay,
 * gauge and board moves, money, timed modifiers, requests to other systems, or
 * an ending. A choice asks for one with the flag `req.world.outcome.<id>`; the
 * world system rolls and applies it (decisions D18).
 */
export interface WorldOutcomeDef {
  id: Id;
  /** Names this outcome where it moved Heat or hype ("Stonewalled the press"). [NEON] */
  label: string;
  /** Chance it happens (default 1). With `chanceStat`, chance = stat ÷ `chanceDiv`. */
  chance?: number;
  chanceStat?: Id;
  chanceDiv?: number;
  /** Applies this many in-game days later. */
  delayDays?: number;
  heat?: number;
  hype?: number;
  board?: number;
  /** Board move only while this seat archetype is filled (the open letter upsets a Growth Hawk). */
  ifSeat?: { seat: Id; board: number };
  morale?: number;
  /** Cash in (+) or out (−): fixed + mult × base. Funding-like money; not counted as earnings. */
  cash?: { fixed?: number; mult?: number; base?: CashBase };
  /** Spend a share of a resource (the conference costs 10 % of Insight). */
  spend?: { res: Id; share: number };
  /** Modifiers that last a number of in-game days. `base` scales the value at the time it applies. */
  mods?: { stat: Id; op: ModOp; value: number; days: number; base?: CashBase; label: string }[];
  /** Request flags for other systems: numbers add to what is pending, other values are set. */
  send?: Record<string, Primitive>;
  /** Ends the playthrough. */
  ending?: Id;
  /** Only applies while the board could oust the founder (re-checked here: ownership, confidence, seats). */
  ousterOnly?: boolean;
  /** Log line when it applies. [NEON] */
  log?: string;
  /** Outcome applied instead when the chance roll fails. */
  otherwise?: Id;
}

/** Incident severities (GDD §3.9). One is rolled per incident. */
export interface SeverityDef {
  id: Id;
  name: string;
  /** Base weight; `perCapability` adds this much weight per +1 of `capabilityStat` above `capFrom`. */
  weight: number;
  perCapability?: number;
  heat: number;
  hype: number;
  board?: number;
  morale?: number;
  /** Fine: this share of annual revenue. */
  fineShare?: number;
  /** Ask the market to hit the riskiest live product's utility (`req.models.scandal`; S6 owns size and length). */
  productHit?: boolean;
  /** Flag set to ask for this incident's decision card (the card's choices clear it). */
  card?: string;
}

/** World tuning (GDD §3.9, §5.10). */
export interface WorldDef {
  hype: Id;
  heat: Id;
  /** Gauges drift toward `rest` with this half-life (in-game days); both live in 0–`max`. */
  gauges: { max: number; hypeRest: number; hypeHalfLifeDays: number; heatRest: number; heatHalfLifeDays: number; historyMonths: number };
  /** Once this unlock fires (finance starts reading the gauge), hype is lifted to at least `hypeFloor`, so valuation doesn't jump. */
  hypeUnlock: Id;
  hypeFloor: number;
  /** Safety coverage = min(1, used ÷ need) (GDD §3.9). */
  coverage: { usedStat: Id; needStat: Id };
  incidents: {
    /**
     * Expected incidents per year (S6 writes it per product, already cut by
     * safety coverage and × `incident.mult`). The world applies
     * (1 − `coverageCut` × coverage) × `multStat` on top only when set.
     */
    exposureStat: Id;
    coverageCut: number;
    multStat?: Id;
    capabilityStat: Id;
    capFrom: number;
    severities: SeverityDef[];
    /** Incidents kept in the slice (the Heat sparkline). */
    keep: number;
  };
  /** Weight-leak hazard (GDD §2.8): `leakStat` per year opens `leakCard`. */
  leak: { stat: Id; card: string };
  board: {
    /** Unlock that seats the board (its confidence starts to drift). */
    unlock: Id;
    start: number;
    halfLifeDays: number;
    /** B* = base + gapWeight × clamp(−1, 1, gap ÷ gapScale) + runwayWeight × runwayTerm − heatSlope × max(0, Heat − heatOver) − promises + seats. */
    base: number;
    gapStat: Id;
    gapWeight: number;
    gapScale: number;
    runwayWeight: number;
    heatOver: number;
    heatSlope: number;
    /** A broken promise weighs base + perLog2K × log₂ k (at most max) and fades linearly over `days`. */
    promise: { base: number; perLog2K: number; max: number; days: number };
    /** Ousting needs confidence < below, founder ownership < ownership, and ≥ seats investor seats. */
    ouster: { below: number; ownership: number; seats: number };
    maxSeats: number;
  };
  /** Default in-game days before a remark repeats. */
  remarkCooldownDays: number;
  /** Event-choice outcomes (`req.world.outcome.<id>`). */
  outcomes: WorldOutcomeDef[];
  /** Names for gauge sources that aren't a severity, an outcome or a seat (e.g. `other`, `launch`). [NEON] */
  sourceNames: Record<Id, string>;
  /** Resources and stats the world reads for cash outcomes and conditions. */
  cash: Id;
}
