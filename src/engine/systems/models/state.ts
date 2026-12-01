import { AREAS, type AreaId, type Id, type RlMethod, type SizeTier } from '#engine/core/types.ts';

/** The pre-training run behind a model (direction.md §5d). Fixed once trained. */
export interface BaseRun {
  /** C of the run: log10 of effective training FLOP. The lab's headline C comes from here. */
  runC: number;
  /** Capability the post-training stack can approach but never pass. */
  ceiling: number;
  /** Data (tokens) the run consumed. */
  dataTokens: number;
}

/** One RL run in a model's post-training stack. */
export interface RlRun {
  method: RlMethod;
  /** Compute spent, in FLOP. */
  compute: number;
  /** Environments consumed (agentic and world-model RL). */
  environments: number;
  /** Capability added by this run (log10 space). */
  gain: number;
  /** How much of `gain` is the model gaming the metric. Feeds Drift later. */
  rewardHack: number;
  at: number;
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
}

/**
 * A rival lab's model in one area. Kept here so per-area leaderboards, the
 * Intelligence Index and the Pareto chart (M1) can read rivals and the
 * player's models from one place.
 */
export interface RivalModel {
  id: string;
  lab: string;
  name: string;
  capability: number;
  /** Price per million tokens (or the area's equivalent unit). */
  price: number;
}

export interface ModelsState {
  list: ModelEntry[];
  rivals: Record<AreaId, RivalModel[]>;
  seq: number;
}

export function initModels(): ModelsState {
  const rivals = {} as Record<AreaId, RivalModel[]>;
  for (const a of AREAS) rivals[a] = [];
  return { list: [], rivals, seq: 0 };
}
