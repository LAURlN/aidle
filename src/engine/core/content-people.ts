/**
 * Content definitions for S3 Research and people (GDD §2.8–2.9, §3.5–3.6,
 * §5.3–5.4): research nodes (papers), the insight formula and the staff,
 * morale and attrition tuning. Re-exported through `content-m1.ts` and
 * `content.ts`, which content packs import.
 */
import type { Cond, Id, ModSpec } from './types.ts';

/**
 * A picked Era 1 research experiment (GDD §2.8, §3.5). Runs on the lab's GPU
 * when no training job is running; grants `insight × experiment.yield` on completion.
 */
export interface ExperimentDef {
  id: Id;
  name: string;
  /** Duration in in-game days of GPU time. */
  days: number;
  /** Base insight (✦) granted on completion, scaled by `experiment.yield`. */
  insight: number;
  /** Condition for this card to enter the offer pool. Omit for open from the start. */
  when?: Cond;
  /** One-line description shown on the card and in the inspector. [NEON] */
  summary?: string;
  /** One-line log entry written on completion. [NEON] */
  result?: string;
}

/**
 * A research node, shown to the player as a paper (GDD §5.4). Buying it costs
 * insight, ×`earlyCostGrowth` per year it is read ahead of `hist`; it applies
 * `mods` for good and sets the flag `research.<id>` that unlocks and other
 * systems read.
 */
export interface ResearchNodeDef {
  id: Id;
  name: string;
  /** Historical year the idea appeared. Reading it earlier costs more. */
  hist: number;
  /** Insight cost at or after `hist`. */
  cost: number;
  /** Nodes that must be read first. */
  prereqs?: Id[];
  /** Permanent modifiers once read. */
  mods?: ModSpec[];
  /** Effects that are not modifiers ("opens text"), shown on the row. [NEON] */
  note?: string;
}

/**
 * An infinite repeatable research specialization track (owner, 2026-12-01).
 * Researchers split 100% of their ongoing focus across unlocked tracks; XP
 * accumulates continuously and levels compound per-level modifiers.
 */
export interface ResearchTrackDef {
  id: Id;
  name: string;
  /** Unlock-schedule entry that opens this track. Omit for open with Research hub. */
  unlock?: Id;
  /** XP required for level 1. */
  baseCost: number;
  /** Geometric XP multiplier per level (> 1). */
  costGrowth: number;
  /** Per-level modifiers (resolved with `perLevel: true` at the derived level). */
  mods: ModSpec[];
  /** One-line description of what specializing in this track achieves. */
  summary: string;
}

/** Research tuning (GDD §2.8, §3.5). Year tables are curves. */
export interface ResearchDef {
  /** The resource papers cost and insight fills. */
  insight: Id;
  /** Unlock that opens the Research hub (buying papers needs it). */
  hubUnlock: Id;
  /** Paper cost × this per year read ahead of its historical year. */
  earlyCostGrowth: number;
  /** Field maturity Y(t) = `fieldBase` × `fieldGrowth`^(year − `fieldFromYear`), ✦ per year. */
  fieldBase: number;
  fieldGrowth: number;
  fieldFromYear: number;
  /** Researchers count as n^`headExp`. */
  headExp: number;
  /** +`teamStep` at each of these headcounts (M_team). */
  teamSteps: number[];
  teamStep: number;
  /** Research slice factor = `utilFloor` + (1 − `utilFloor`) × utilization. */
  utilFloor: number;
  /** Morale factor = `moraleBase` + `moraleSlope` × morale / 100. */
  moraleBase: number;
  moraleSlope: number;
  /** Before the Split, compute not on a run does experiments: `scale` × (FLOP/s ÷ `ref`)^`exp` ✦ per year. */
  experiments: { scale: number; ref: number; exp: number };
  /** Engineer access (GDD §2.8). */
  access: {
    unlock: Id;
    /** research.mult × (1 + a × `slope` × clamp(0, `max`, (best real text − `from`) ÷ `width`)). */
    slope: number;
    max: number;
    from: number;
    width: number;
    /** Internal tokens per head per in-game year at full access. */
    tokensPerHead: number;
    /** FLOP/token = `flopCoef` × sqrt(10^C ÷ `flopDiv`) × serve.eff (a Pro model, no speed focus). */
    flopCoef: number;
    flopDiv: number;
    /** Weight-leak hazard per year = `leakRate` × a × (1 − security). */
    leakRate: number;
  };
}

/** Staff tuning (GDD §2.1, §2.9, §3.6). */
export interface StaffDef {
  /** The cash resource recruiting fees come from. */
  cash: Id;
  /** Talent index T(t) = `talentGrowth`^(year − `talentFromYear`) × (1 + talent.pressure). */
  talentGrowth: number;
  talentFromYear: number;
  /** Recruiting fee per head = `feeShare` × salary × `feeGrowth`^(heads of the role ÷ `feeStep`). */
  feeShare: number;
  feeGrowth: number;
  feeStep: number;
  /** Hire batch sizes on offer, by era (index = era − 1; the last entry holds after). */
  batchByEra: number[][];
  /** Curve: compute one researcher can use, FLOP/s (`c_need`). Safety staff use `safetyNeedShare` of it. */
  needCurve: Id;
  safetyNeedShare: number;
  morale: {
    start: number;
    /** The Heat resource (morale drops while it runs hot). */
    heatRes: Id;
    /** Morale drifts toward its target with this half-life, in in-game days. */
    halfLifeDays: number;
    /** Target = the `staff.moraleTarget` base + lead × [#1 in any area] + broke × [cash < 0] + heat × [Heat > heatOver] + event mods. */
    lead: number;
    broke: number;
    heat: number;
    heatOver: number;
    /** Laying off `layoffStepShare` of the staff drops morale by `layoff` (pro rata), fading out over `layoffDays`. */
    layoff: number;
    layoffStepShare: number;
    layoffDays: number;
  };
  /** Leaving hazard per head per year = `base` × (1 + `low` × max(0, `below` − m) ÷ `below`) + `pressure` × talent.pressure. */
  attrition: { base: number; low: number; below: number; pressure: number };
}
