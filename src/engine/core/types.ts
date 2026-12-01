/**
 * Shared engine vocabulary: ids, the condition DSL, modifiers and effects.
 * Content is plain data typed by these shapes (see `content.ts` for the defs).
 */

/** All ids are permanent snake_case strings (saves reference them). */
export type Id = string;
export type Primitive = string | number | boolean;

/** The five fixed navigation hubs (decisions.md D2). Order is the nav order. */
export const HUBS = ['lab', 'research', 'market', 'infra', 'world'] as const;
export type HubId = (typeof HUBS)[number];

/**
 * Condition DSL. Every kind can be evaluated, described ("Requires: …") and
 * turned into a 0..1 progress value for teaser bars (see `cond.ts`).
 */
export type Cond =
  | { all: Cond[] }
  | { any: Cond[] }
  | { not: Cond }
  | { always: true }
  /** Current amount of a resource. */
  | { res: Id; gte: number }
  /** Total ever earned this run (never decreases on spend). */
  | { lifetime: Id; gte: number }
  /** Owned level of a buyable. */
  | { owned: Id; gte?: number }
  | { stat: Id; gte: number }
  /** A stat at or below a value (runway, days left). */
  | { stat: Id; lte: number }
  | { flag: string; eq?: Primitive }
  /** An entry of the unlock schedule has fired. */
  | { unlocked: Id }
  /** At least `sec` sim seconds have passed since an unlock fired (spacing, GDD §4). False until it fires. */
  | { since: Id; sec: number }
  /** Simulated seconds since the run started. */
  | { simSec: number };

/** Stacking order: ((base + Σflat) × (1 + Σinc) × Πmul) ^ Πpow, then clamped. */
export type ModOp = 'flat' | 'inc' | 'mul' | 'pow';

export interface ModSpec {
  stat: Id;
  op: ModOp;
  value: number;
  /** Multiply `value` by the owner's level (flat/inc) or raise it to it (mul/pow). */
  perLevel?: boolean;
  /** Timed modifiers expire this many sim-seconds after being applied. */
  durationSec?: number;
}

export type SourceKind = 'buyable' | 'event' | 'unlock' | 'staff' | 'debug' | 'system';

export interface ModSource {
  kind: SourceKind;
  id: Id;
  /** Breakdown label for system-made lines (e.g. "Interest at 9 %"); other kinds name themselves from content. */
  label?: string;
}

/** A modifier after its provider resolved level and source. */
export interface Modifier {
  stat: Id;
  op: ModOp;
  value: number;
  source: ModSource;
  /** Level that produced `value` (shown as "×3" in the explainer). */
  level?: number;
}

export type Effect =
  | { mod: ModSpec }
  | { grant: Id; amount: number }
  | { setFlag: string; value?: Primitive }
  | { log: string };

/** Geometric cost per level: base × growth^level. Growth 1 means a flat price. */
export interface CostSpec {
  res: Id;
  base: number;
  growth?: number;
}

/** Buy quantity: a fixed count or as many as affordable. */
export type Qty = number | 'max';

/**
 * Model portfolio vocabulary (direction.md §5b). Areas follow real history and
 * each becomes its own market; size tiers trade capability for serving cost.
 * Display names live in content; these ids are permanent.
 */
export const AREAS = ['vision', 'text', 'image', 'voice', 'video', 'world', 'robotics'] as const;
export type AreaId = (typeof AREAS)[number];

export const SIZE_TIERS = ['nano', 'mini', 'pro', 'ultra'] as const;
export type SizeTier = (typeof SIZE_TIERS)[number];

/** Post-training (RL) methods (direction.md §5d). They unlock one at a time from Era 3. */
export const RL_METHODS = ['rlhf', 'rlaif', 'rlvr', 'agentic', 'worldmodel'] as const;
export type RlMethod = (typeof RL_METHODS)[number];

/** Staff roles (direction.md §2b). Each is a roster line with a salary paid continuously. */
export const STAFF_ROLES = ['research', 'infra', 'product', 'safety'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** Slices of the Split. Each needs its own kind of work, or its compute sits idle (§2b). */
export const SPLIT_SLICES = ['train', 'serve', 'research', 'safety'] as const;
export type SplitSlice = (typeof SPLIT_SLICES)[number];
