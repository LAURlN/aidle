/**
 * Content definitions. Packs under `src/content/<pack>/` export a `ContentPack`;
 * `mergePacks` combines them and builds id indexes. Content is data only:
 * no functions, so it can be validated, diffed and balanced headlessly.
 */
import type { UnitKind } from '#shared/format/index.ts';
import type { AreaId, Cond, CostSpec, Effect, HubId, Id, ModSpec, SizeTier, SplitSlice, StaffRole } from './types.ts';

export interface ResourceDef {
  id: Id;
  name: string;
  unit: UnitKind;
  /** Stat holding the gross per-second income. Integrated every tick. */
  rateStat?: Id;
  /**
   * Stats holding recurring costs per second (salaries, upkeep, power). Paid every
   * tick, idle or not. Net rate = rate − Σ upkeep (see finance selectors).
   */
  upkeepStats?: Id[];
  /** Cash can go negative (direction.md §2b); most resources floor at zero. */
  allowNegative?: boolean;
  /** Amount at the start of a run. */
  start?: number;
  /** HUD position (lower first). Omit to keep it out of the HUD. */
  hud?: number;
  /** The HUD shows the resource only once this holds. */
  reveal?: Cond;
}

export interface StatDef {
  id: Id;
  name: string;
  base: number;
  unit: UnitKind;
  min?: number;
  max?: number;
  description?: string;
}

/** Anything bought with resources: generators (many levels) and upgrades (maxLevel 1). */
export interface BuyableDef {
  id: Id;
  name: string;
  flavor?: string;
  panel: Id;
  cost: CostSpec[];
  maxLevel?: number;
  /** Modifiers granted while owned. Scaled by the owned level unless `perLevel: false`. */
  mods: ModSpec[];
  /** Unlock-schedule entry that reveals this buyable. Omit for always available. */
  unlock?: Id;
}

/** A tap action (the opening verb). Yields `amountStat` of `res` per use. */
export interface ActionDef {
  id: Id;
  name: string;
  panel: Id;
  grants: { res: Id; amountStat: Id }[];
}

/** What an unlock reveals. The UI shows hubs and panels; systems read `{ unlocked }`. */
export type UnlockTarget = { hub: HubId } | { panel: Id } | { system: Id };

/**
 * One row of the unlock schedule (direction.md §5c: one new system at a time).
 * Entries fire strictly in `order`; each waits for its predecessor.
 */
export interface UnlockDef {
  id: Id;
  order: number;
  name: string;
  when: Cond;
  target: UnlockTarget;
  /** One-line intro shown when it unlocks (the "one obvious first action"). */
  blurb?: string;
}

export interface PanelDef {
  id: Id;
  hub: HubId;
  order: number;
  title: string;
  /** Unlock-schedule entry gating the panel. Omit for always visible in its hub. */
  unlock?: Id;
}

export interface ChoiceDef {
  id: Id;
  label: string;
  detail?: string;
  requires?: Cond;
  cost?: { res: Id; amount: number }[];
  effects: Effect[];
  /** Logged after the choice resolves. */
  result?: string;
}

/** A decision event (decisions.md D4). Text supports `{var}` templating. */
export interface EventDef {
  id: Id;
  title: string;
  text: string;
  /** Fires with hazard rate `ratePerHour` while `when` holds. */
  trigger: { when: Cond; ratePerHour: number; once?: boolean };
  cooldownSec?: number;
  choices: ChoiceDef[];
  /** Picked when the card auto-resolves (tray full and timed out). */
  defaultChoice: Id;
  timeoutSec: number;
}

export interface FeedPostDef {
  id: Id;
  author: { name: string; handle: string };
  text: string;
  when: Cond;
  reactions?: { replies: number; reposts: number; likes: number };
}

export interface NewsDef {
  id: Id;
  text: string;
  when?: Cond;
}

export interface AreaDef {
  id: AreaId;
  name: string;
}

export interface SizeTierDef {
  id: SizeTier;
  name: string;
  /** Added to the run's C to get the model's capability (log10 space). */
  capabilityOffset: number;
  /** Relative cost to serve one request. */
  serveCost: number;
}

export interface FocusDef {
  id: Id;
  name: string;
}

/** A staff role on the roster. Heads arrive `hireSec` after hiring. */
export interface StaffRoleDef {
  id: StaffRole;
  name: string;
  /** Salary per head per second, added to `payrollStat`. */
  salary: number;
  payrollStat: Id;
  /** Stat that holds the headcount, so other systems can read it. */
  countStat: Id;
  hireSec: number;
  /** Per-head modifiers (scaled by headcount), e.g. research demand for compute. */
  mods?: ModSpec[];
}

/** A slice of the Split. Its `demandStat` (FLOP/s of useful work) caps what it can use. */
export interface SplitSliceDef {
  id: SplitSlice;
  name: string;
  demandStat: Id;
}

/**
 * A standing order: while the player is away and `res` runway drops below
 * `runwaySec`, its modifiers and flag apply, cutting spending before the
 * money runs out (§2b). Lifted when the player returns.
 */
export interface StandingOrderDef {
  id: Id;
  name: string;
  res: Id;
  runwaySec: number;
  mods: ModSpec[];
  /** Flag set while active (e.g. "hiring.paused"), read by other systems. */
  flag?: string;
  /** On by default for new runs. */
  defaultOn?: boolean;
}

export interface ContentPack {
  id: Id;
  resources?: ResourceDef[];
  stats?: StatDef[];
  buyables?: BuyableDef[];
  actions?: ActionDef[];
  unlocks?: UnlockDef[];
  panels?: PanelDef[];
  events?: EventDef[];
  feed?: FeedPostDef[];
  news?: NewsDef[];
  areas?: AreaDef[];
  sizes?: SizeTierDef[];
  focus?: FocusDef[];
  staff?: StaffRoleDef[];
  split?: SplitSliceDef[];
  orders?: StandingOrderDef[];
}

export interface MilestoneDef {
  id: Id;
  label: string;
  when: Cond;
  /** Target window in minutes of play, [earliest, latest]. */
  targetMin: [number, number];
}

/** Pacing knobs and targets (`src/content/pacing.ts`). */
export interface PacingDef {
  /** Minimum sim-seconds between two new decision cards. */
  decisionSpacingSec: number;
  /** Maximum open cards in the Decision Tray. */
  decisionTrayMax: number;
  /** No two unlock-schedule entries may fire closer than this (checked by the bot). */
  unlockMinGapSec: number;
  /** The bot flags runs where more decisions than this open per hour (§2b: calm pace). */
  decisionsPerHourMax: number;
  milestones: MilestoneDef[];
}

type ListKey = Exclude<keyof ContentPack, 'id'>;
type Item<K extends ListKey> = NonNullable<ContentPack[K]>[number];

/** Merged, indexed content. Lists keep pack order; maps give O(1) lookup by id. */
export type Content = { [K in ListKey]: Item<K>[] } & {
  byId: { [K in ListKey]: ReadonlyMap<string, Item<K>> };
  pacing: PacingDef;
};

const LIST_KEYS: ListKey[] = ['resources', 'stats', 'buyables', 'actions', 'unlocks', 'panels', 'events', 'feed', 'news', 'areas', 'sizes', 'focus', 'staff', 'split', 'orders'];

export function mergePacks(packs: readonly ContentPack[], pacing: PacingDef): Content {
  const lists = {} as Record<ListKey, { id: string }[]>;
  const byId = {} as Record<ListKey, Map<string, { id: string }>>;
  for (const key of LIST_KEYS) {
    lists[key] = packs.flatMap((p) => (p[key] ?? []) as { id: string }[]);
    // Duplicate ids are reported by validateContent(); the first one wins here.
    byId[key] = new Map();
    for (const item of lists[key]) if (!byId[key].has(item.id)) byId[key].set(item.id, item);
  }
  lists.unlocks = (lists.unlocks as UnlockDef[]).toSorted((a, b) => a.order - b.order);
  return { ...(lists as unknown as Omit<Content, 'byId' | 'pacing'>), byId: byId as unknown as Content['byId'], pacing };
}
