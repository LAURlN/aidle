import { AREAS, type AreaId, type Id, type SizeTier } from '#engine/core/types.ts';

/** One trained model in the lab's portfolio (direction.md §5b). */
export interface ModelEntry {
  id: string;
  name: string;
  area: AreaId;
  size: SizeTier;
  /** Spec focus allocation, focus id → share. Shares are normalised to sum to 1. */
  focus: Record<Id, number>;
  /** Teacher model id for a self-distillation run, else null. */
  teacher: string | null;
  /** C of the training run that produced it (log10 effective FLOP). */
  runC: number;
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
