/**
 * Models slice (GDD §3.7, decisions D13/D19): the portfolio, the training
 * queue, reports and rivals. Entries stay flat (no optional objects) so save
 * hydration needs only the templates at the bottom.
 */
import { AREAS, type AreaId, type Id, type RlMethod, type SizeTier } from '#engine/core/types.ts';
import type { RivalLabState } from './rival-sim.ts';

export type { RivalLabState, RivalLabStatus, RivalPlaystyle } from './rival-sim.ts';

/** The pre-training run behind a model (direction.md §5d). Fixed once trained. */
export interface BaseRun {
  /** C of the run: log10 of effective training FLOP (plus seeded noise). The lab's headline C comes from here. */
  runC: number;
  /** Capability the post-training stack can approach but never pass (cap + H). Hidden in the UI. */
  ceiling: number;
  /** Data (tokens) the run consumed. */
  dataTokens: number;
  /** Base capability: runC + size offset (a student: teacher real capability + gap + noise). */
  cap: number;
  /** Post-training headroom H = ceiling.headroom × headroomMult, frozen when the base was made. */
  headroom: number;
  /** Per-model drawn headroom multiplier (input). 0 in legacy saves → repaired deterministically from model id. */
  headroomMult: number;
  /** Drawn run-to-run C noise applied to this model (input). */
  noise: number;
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
  /** Multiplicative gain noise drawn for this RL run (input, mean 1). */
  noise: number;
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
  /** Kept internal (unreleased preview) until the player explicitly releases or launches it. */
  internal: boolean;
  /** In-game day a stale-unreleased reminder fired (0 = not yet reminded). */
  internalReminded: number;
  /** Chosen public price class on release ('' = auto from size/efficiency). */
  releasePriceClass: string;
  /** Chosen public price per M tokens on release (0 = auto/estimated). */
  releasePrice: number;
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

/** Compact record of one rival release for the Frontier chart (capped at RIVAL_HISTORY_LIMIT). */
export interface RivalHistoryEntry {
  lab: string;
  area: AreaId;
  day: number;
  cap: number;
  bench: number;
  name: string;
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
  /** Seeded outcome noise drawn at queue time (pretrain/distill: additive C; RL: multiplicative gain). */
  noise: number;
  /** Seeded per-model headroom multiplier drawn at queue time (pretrain). */
  headroomMult: number;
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
  /** The market (market.ts `marketFlows`). */
  market: MarketFlows;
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

// ── market (S6) ─────────────────────────────────────────────────────────────

/** A product on the market (GDD §3.7 Market). */
export interface Product {
  id: string;
  name: string;
  /** Model id; '' for a licence, which always uses the best live model in its area. */
  model: string;
  area: AreaId;
  /** Launch option ids. `personality` is '' for forms without one. */
  form: string;
  price: string;
  personality: string;
  announce: string;
  /** In-game day of the launch. */
  day: number;
  /** Launch review score (1–10, price band included). */
  score: number;
  /** Launch bonus to product hype at day 0 (halves every `launch.halfLifeDays`). */
  bonus: number;
  /** The launch report was written. */
  reported: boolean;
  /** Utility penalty (scandal) and the day it ends. */
  penalty: number;
  penaltyUntil: number;
}

/** A product's live numbers (flow cache, decisions D17). Rates are per in-game year. */
export interface ProductFlow {
  id: string;
  /** Model actually sold (a licence's current best), '' when none. */
  model: string;
  /** Demand and served tokens per year. */
  tokens: number;
  served: number;
  revenue: number;
  /** Serving FLOP/s the full demand needs. */
  flops: number;
  /** $ per million tokens (licences: the fee scale). */
  price: number;
  /** Gross margin, 1 − cost per token ÷ price. */
  margin: number;
  incident: number;
  hype: number;
  quality: number;
  /** Logit share and revenue share in the product's first segment. */
  pick: number;
  share: number;
}

/** A segment's live numbers. */
export interface SegFlow {
  id: string;
  /** S at the market year, $ per year. */
  size: number;
  adoption: number;
  /** Best real capability sold here (0 with no seller). */
  best: number;
  /** Reference price after rival price cuts. */
  pref: number;
  /** Your served revenue and everyone's (rivals fully served), $ per year. */
  mine: number;
  all: number;
  /** Rival labs selling here. */
  rivals: number;
  /** Dynamic market size multiplier from benchmark breakthroughs & Pareto price-efficiency (≥ 1). */
  expansion?: number;
  /** Short summary of what is expanding this segment ('' when at base size). */
  driver?: string;
}

export interface MarketFlows {
  products: ProductFlow[];
  segs: SegFlow[];
  /** $ per year. */
  licensing: number;
  market: number;
  /** Served tokens per year (licences serve none). */
  users: number;
  incident: number;
  /** Your revenue share in `MarketDef.shareArea`. */
  share: number;
  /** Serving FLOP/s the products' demand needs (engineer access not included). */
  flops: number;
  /** Served fraction of all serving demand. */
  fill: number;
  /** Share of product serving demand from forms that raise Heat when unserved. */
  heatShare: number;
  /** Hype from the newest launch (display only), and the day it was set. */
  launchDelta: number;
  launchDay: number;
}

export interface ModelsState {
  list: ModelEntry[];
  rivals: Record<AreaId, RivalModel[]>;
  /** All rival releases, oldest first, capped at RIVAL_HISTORY_LIMIT. */
  rivalHistory: RivalHistoryEntry[];
  /** Simulated competitor lab states keyed by rival id. */
  rivalLabs: Record<string, RivalLabState>;
  /** Model id counter (m1, m2, …). */
  seq: number;
  /** Job and report id counter (j1, r2, …). */
  idSeq: number;
  queue: Job[];
  /** Newest last, at most REPORT_LIMIT. */
  reports: Report[];
  /** The newest report the player has not dismissed ('' for none). */
  unread: string;
  /** Newly finished pre-train or distilled model waiting for Release / Keep internal / Retire review ('' = none). */
  pendingReview: string;
  lastCfg: RunCfg;
  /** Has `lastCfg` been set by a real run. */
  hasLast: boolean;
  autopilot: { repeat: boolean; rlToClosed: number };
  /** Automatically retire live models strictly outclassed by another of your models (skips live products). */
  autoRetireOutclassed: boolean;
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
  /** Live products (S6), oldest first. Licences included. */
  products: Product[];
  /** Day each launch form was first launched by the player (rivals follow, market.ts `rivalSells`). */
  firstLaunch: Record<string, number>;
  /** Lab hype the newest launch added or cost, and its day (−1 before any). */
  launch: { delta: number; day: number };
}

export const REPORT_LIMIT = 20;
/** Max rival release history entries kept in save state (oldest trimmed first). */
export const RIVAL_HISTORY_LIMIT = 400;

export const emptyMarket = (): MarketFlows => ({ products: [], segs: [], licensing: 0, market: 0, users: 0, incident: 0, share: 0, flops: 0, fill: 1, heatShare: 0, launchDelta: 0, launchDay: -1 });

export const emptyFlows = (): ModelsFlows => ({ trainDemand: 0, jobs: 0, yolo: 0, bar: {}, dataNeed: 0, internal: 0, pub: {}, fieldSig: -1, market: emptyMarket() });

export function initModels(): ModelsState {
  const rivals = {} as Record<AreaId, RivalModel[]>;
  for (const a of AREAS) rivals[a] = [];
  return {
    list: [],
    rivals,
    rivalHistory: [],
    rivalLabs: {},
    seq: 0,
    idSeq: 0,
    queue: [],
    reports: [],
    unread: '',
    pendingReview: '',
    lastCfg: { name: '', area: 'vision', size: 'pro', focus: {}, days: 7, yolo: false },
    hasLast: false,
    autopilot: { repeat: false, rlToClosed: 0 },
    autoRetireOutclassed: false,
    flows: emptyFlows(),
    rivalNext: {},
    rivalBoost: 0,
    crown: {},
    crownDay: {},
    bench: { on: {}, off: {}, version: 0 },
    fieldEra: 0,
    products: [],
    firstLaunch: {},
    launch: { delta: 0, day: -1 },
  };
}

// ── hydration templates ─────────────────────────────────────────────────────

export const RIVAL: RivalModel = { id: '', lab: '', name: '', capability: 0, bench: 0, price: 0, day: 0, gen: 0, straw: '' };
export const RIVAL_HISTORY: RivalHistoryEntry = { lab: '', area: 'vision', day: 0, cap: 0, bench: 0, name: '' };
export const RL_RUN: RlRun = { method: 'rlhf', compute: 0, environments: 0, gain: 0, rewardHack: 0, noise: 1, at: 0, day: 0 };
export const MODEL: ModelEntry = { id: '', name: '', area: 'text', size: 'mini', focus: {}, teacher: null, base: { runC: 0, ceiling: 0, dataTokens: 0, cap: 0, headroom: 0, headroomMult: 0, noise: 0 }, post: [], createdAt: 0, day: 0, traits: { risk: 1, syco: 0 }, internal: false, internalReminded: 0, releasePriceClass: '', releasePrice: 0, retired: false };
export const JOB: Job = { id: '', kind: 'pretrain', name: '', area: 'vision', size: 'pro', focus: {}, days: 0, yolo: false, model: '', method: '', intensity: '', startDay: -1, endDay: 0, F: 0, offered: 0, target: 0, rate0: 0, algo: 1, quality: 1, need: 0, fresh: 0, reused: 0, penalty: 0, spike: 0, noise: 0, headroomMult: 1, pts: [] };
export const PRODUCT: Product = { id: '', name: '', model: '', area: 'text', form: '', price: '', personality: '', announce: '', day: 0, score: 0, bonus: 0, reported: false, penalty: 0, penaltyUntil: 0 };
export const PRODUCT_FLOW: ProductFlow = { id: '', model: '', tokens: 0, served: 0, revenue: 0, flops: 0, price: 0, margin: 1, incident: 0, hype: 0, quality: 0, pick: 0, share: 0 };
export const SEG_FLOW: SegFlow = { id: '', size: 0, adoption: 0, best: 0, pref: 0, mine: 0, all: 0, rivals: 0 };
export const REPORT: Report = { id: '', kind: 'run', day: 0, model: '', tag: '', nums: {} };
