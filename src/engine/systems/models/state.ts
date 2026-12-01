/**
 * Models slice (GDD §3.7, decisions D13/D19): the portfolio, the training
 * queue, reports and rivals. Entries stay flat (no optional objects) so save
 * hydration needs only the templates at the bottom.
 */
import { AREAS, type AreaId, type Id, type RlMethod, type SizeTier } from '#engine/core/types.ts';

/** The pre-training run behind a model (direction.md §5d). Fixed once trained. */
export interface BaseRun {
  /** C of the run: log10 of effective training FLOP. The lab's headline C comes from here. */
  runC: number;
  /** Capability the post-training stack can approach but never pass (cap + H). */
  ceiling: number;
  /** Data (tokens) the run consumed. */
  dataTokens: number;
  /** Base capability: runC + size offset (a student: teacher real capability + gap). */
  cap: number;
  /** Post-training headroom H, frozen when the base was made. */
  headroom: number;
}

/** One RL run in a model's post-training stack. */
export interface RlRun {
  method: RlMethod;
  /** Compute spent, in FLOP. */
  compute: number;
  /** Environments consumed (agentic and world-model RL, later). */
  environments: number;
  /** Benchmark capability added by this run (log10 space). */
  gain: number;
  /** How much of `gain` is the model gaming the metric. Real capability gets gain − rewardHack. */
  rewardHack: number;
  /** Sim second and in-game day it finished. */
  at: number;
  day: number;
}

/** One model in the lab's portfolio (direction.md §5b): a base plus an RL stack. */
export interface ModelEntry {
  id: string;
  name: string;
  area: AreaId;
  size: SizeTier;
  /** Spec focus allocation, focus id → share. Shares are normalised to sum to 1. */
  focus: Record<Id, number>;
  /** Teacher model id for a self-distillation run, else null. */
  teacher: string | null;
  base: BaseRun;
  /** Post-training runs, oldest first. */
  post: RlRun[];
  createdAt: number;
  /** In-game day the model was made (the Frontier chart's x). */
  day: number;
  /** Hidden traits: incident risk multiplier and sycophancy (RLHF layers). */
  traits: { risk: number; syco: number };
  /** Kept in-house (engineer access, later). */
  internal: boolean;
  /** Retired models stay in the history but leave the leaderboards and products. */
  retired: boolean;
}

/**
 * A rival lab's model in one area. Kept here so per-area leaderboards, the
 * Intelligence Index and the Pareto chart (S7) read rivals and the player's
 * models from one place.
 */
export interface RivalModel {
  id: string;
  /** Rival lab id (content `rivals`). */
  lab: string;
  name: string;
  /** Real capability (what customers see). */
  capability: number;
  /** Benchmark capability: real plus the lab's bench bias (what leaderboards see). */
  bench: number;
  /** Launch price per million tokens; it falls with age (`rivalPrice`). 0 = free or unpriced. */
  price: number;
  /** In-game day of the release. */
  day: number;
  /** Release number of this lab in this area (1, 2, …). */
  gen: number;
  /** The player model it distilled ('' for none): a straw on the Pareto chart. */
  straw: string;
}

/** `synth`: a teacher model writes synthetic tokens for the data system (GDD §5.8). */
export type JobKind = 'pretrain' | 'rl' | 'distill' | 'synth';

/**
 * A training job (GDD §3.7 Training). Pre-training is time-boxed: it ends on
 * `endDay` with whatever FLOP it gathered. RL and distillation end when `F`
 * reaches `target`; their `endDay` is the live ETA.
 */
export interface Job {
  id: string;
  kind: JobKind;
  name: string;
  area: AreaId;
  size: SizeTier;
  focus: Record<Id, number>;
  /** Pre-training length in in-game days (0 for RL and distillation). */
  days: number;
  yolo: boolean;
  /** RL: the model trained. Distillation: the teacher. '' for pre-training. */
  model: string;
  /** RL method id, '' otherwise. */
  method: string;
  /** RL intensity id, '' otherwise. */
  intensity: string;
  /** −1 while waiting in the queue. */
  startDay: number;
  endDay: number;
  /** FLOP gathered so far, and FLOP the train slice offered this job (for average utilization). */
  F: number;
  offered: number;
  /** RL and distillation: FLOP needed. Pre-training: the forecast FLOP at the start rate. */
  target: number;
  /** Train FLOP/s when the job started (the forecast's assumption). */
  rate0: number;
  /** Frozen at start (GDD §2.5): algorithmic multiplier, data quality, the data bill. */
  algo: number;
  quality: number;
  need: number;
  fresh: number;
  reused: number;
  penalty: number;
  /** Extra runC loss from a loss spike pushed through (event request flag). */
  spike: number;
  /** Live C at each checkpoint so far (pre-training only): the loss curve. */
  pts: number[];
}

export type ReportKind = 'run' | 'rl' | 'distill' | 'launch';

/** A report card (GDD §3.7 Reports). Numbers only; the UI words them. */
export interface Report {
  id: string;
  kind: ReportKind;
  day: number;
  model: string;
  /** A content id the report is about (the RL method), '' otherwise. */
  tag: string;
  nums: Record<string, number>;
}

/** Flow cache (decisions D17): values computed in `tick` from other stats. */
export interface ModelsFlows {
  trainDemand: number;
  jobs: number;
  yolo: number;
  /** Bar per area today: max(world standard, best rival). */
  bar: Record<string, number>;
  /** Tokens the next waiting data-area pre-training run needs, at today's train rate. */
  dataNeed: number;
  /** Serving compute staff use through engineer access (`serve.internal`, research), FLOP/s. */
  internal: number;
  /** Rival and benchmark stats by stat id (rivals.ts `rivalPub`). */
  pub: Record<string, number>;
  /** `playerSig` when `pub` was last computed (rivals.ts `fieldDue`). */
  fieldSig: number;
}

/** Benchmarks (bench.ts): activation and retirement days, and the Intelligence Index version. */
export interface BenchState {
  on: Record<string, number>;
  off: Record<string, number>;
  version: number;
}

/** Last pre-training config, for "repeat last run". */
export interface RunCfg {
  name: string;
  area: AreaId;
  size: SizeTier;
  focus: Record<Id, number>;
  days: number;
  yolo: boolean;
}

export interface ModelsState {
  list: ModelEntry[];
  rivals: Record<AreaId, RivalModel[]>;
  /** Model id counter (m1, m2, …). */
  seq: number;
  /** Job and report id counter (j1, r2, …). */
  idSeq: number;
  queue: Job[];
  /** Newest last, at most REPORT_LIMIT. */
  reports: Report[];
  /** The newest report the player has not dismissed ('' for none). */
  unread: string;
  lastCfg: RunCfg;
  /** Has `lastCfg` been set by a real run. */
  hasLast: boolean;
  autopilot: { repeat: boolean; rlToClosed: number };
  flows: ModelsFlows;
  /** Next release day per `lab/area` (rivals.ts). Absent until the lab enters the area. */
  rivalNext: Record<string, number>;
  /** Capability added to the next rival release (poached staff, leaks; request flag). */
  rivalBoost: number;
  /** Lab id at #1 per area ('you' for the player) and the day it got there. */
  crown: Record<string, string>;
  crownDay: Record<string, number>;
  bench: BenchState;
  /** The field-state era (owner answer #1): never goes back. 0 until the first tick. */
  fieldEra: number;
}

export const REPORT_LIMIT = 20;

export const emptyFlows = (): ModelsFlows => ({ trainDemand: 0, jobs: 0, yolo: 0, bar: {}, dataNeed: 0, internal: 0, pub: {}, fieldSig: -1 });

export function initModels(): ModelsState {
  const rivals = {} as Record<AreaId, RivalModel[]>;
  for (const a of AREAS) rivals[a] = [];
  return {
    list: [],
    rivals,
    seq: 0,
    idSeq: 0,
    queue: [],
    reports: [],
    unread: '',
    lastCfg: { name: '', area: 'vision', size: 'pro', focus: {}, days: 7, yolo: false },
    hasLast: false,
    autopilot: { repeat: false, rlToClosed: 0 },
    flows: emptyFlows(),
    rivalNext: {},
    rivalBoost: 0,
    crown: {},
    crownDay: {},
    bench: { on: {}, off: {}, version: 0 },
    fieldEra: 0,
  };
}

// ── hydration templates ─────────────────────────────────────────────────────

export const RIVAL: RivalModel = { id: '', lab: '', name: '', capability: 0, bench: 0, price: 0, day: 0, gen: 0, straw: '' };
export const RL_RUN: RlRun = { method: 'rlhf', compute: 0, environments: 0, gain: 0, rewardHack: 0, at: 0, day: 0 };
export const MODEL: ModelEntry = {
  id: '',
  name: '',
  area: 'text',
  size: 'mini',
  focus: {},
  teacher: null,
  base: { runC: 0, ceiling: 0, dataTokens: 0, cap: 0, headroom: 0 },
  post: [],
  createdAt: 0,
  day: 0,
  traits: { risk: 1, syco: 0 },
  internal: false,
  retired: false,
};
export const JOB: Job = {
  id: '',
  kind: 'pretrain',
  name: '',
  area: 'vision',
  size: 'pro',
  focus: {},
  days: 0,
  yolo: false,
  model: '',
  method: '',
  intensity: '',
  startDay: -1,
  endDay: 0,
  F: 0,
  offered: 0,
  target: 0,
  rate0: 0,
  algo: 1,
  quality: 1,
  need: 0,
  fresh: 0,
  reused: 0,
  penalty: 0,
  spike: 0,
  pts: [],
};
export const REPORT: Report = { id: '', kind: 'run', day: 0, model: '', tag: '', nums: {} };
