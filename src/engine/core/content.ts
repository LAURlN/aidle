/**
 * Content definitions. Packs under `src/content/<pack>/` export a `ContentPack`;
 * `mergePacks` combines them and builds id indexes. Content is data only:
 * no functions, so it can be validated, diffed and balanced headlessly.
 */
import type { UnitKind } from '#shared/format/index.ts';
import type { CalendarDef } from './calendar.ts';
import type { AreaId, Cond, CostSpec, Effect, HubId, Id, ModSpec, SizeTier, SplitSlice, StaffRole } from './types.ts';

import type { BenchmarkDef, BoardSeatDef, CurveDef, DataSourceDef, EndingDef, ExperimentDef, FacilityDef, HardwareDef, LaunchOptionDef, NotebookDef, RemarkDef, ResearchNodeDef, ResearchTrackDef, RivalDef, SegmentDef, Tuning, WorldStandardDef } from './content-m1.ts';

export type { CalendarDef, CalendarSegment } from './calendar.ts';
export type * from './content-m1.ts';

/**
 * Every rate below is **per in-game year** (decisions D16): the economy
 * integrates `rate × dtYears`, so retuning the calendar rescales everything.
 */
export interface ResourceDef {
  id: Id;
  name: string;
  unit: UnitKind;
  /** Stat holding the gross income per in-game year. Integrated every tick. */
  rateStat?: Id;
  /** More gross income lines per in-game year (cash: market, licensing, rental). Counted like `rateStat`. */
  incomeStats?: Id[];
  /**
   * Stats holding recurring costs per in-game year (salaries, upkeep, power). Paid
   * every tick, idle or not. Net rate = income − Σ upkeep (see economy selectors).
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

/** What an unlock reveals. The UI shows hubs and panels; systems read `{ unlocked }`. */
export type UnlockTarget = { hub: HubId } | { panel: Id } | { system: Id };

/**
 * One row of the unlock schedule (direction.md §5c: one new system at a time).
 * Entries fire strictly in `order`; each waits for its predecessor unless
 * `immediate` is set (reserved for player-purchased paper unlocks).
 */
export interface UnlockDef {
  id: Id;
  order: number;
  name: string;
  when: Cond;
  target: UnlockTarget;
  /** Fires as soon as `when` holds without waiting for earlier schedule entries. */
  immediate?: boolean;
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
  trigger: {
    when: Cond;
    ratePerHour: number;
    once?: boolean;
    /** The rate × `mult` while `when` also holds (a YOLO run makes loss spikes 4× likelier). */
    boost?: { when: Cond; mult: number };
  };
  cooldownSec?: number;
  choices: ChoiceDef[];
  /** Important decisions auto-pause the game under the "important" setting (§2d). */
  important?: boolean;
  /** Picked when the card auto-resolves (tray full and timed out). */
  defaultChoice: Id;
  timeoutSec: number;
  /**
   * Urgent cards (the cash crisis) skip the spacing governor and may open over a
   * full tray, and they never auto-resolve: the player must choose.
   */
  urgent?: boolean;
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
  /** Unlock-schedule entry that opens training in this area. Omit for open from the start. */
  unlock?: Id;
  /** Pre-training in this area eats Data tokens (text, image); vision uses public sets. */
  data?: boolean;
}

export interface SizeTierDef {
  id: SizeTier;
  name: string;
  /** Added to the run's C to get the model's capability (log10 space). */
  capabilityOffset: number;
  /** Relative cost to serve one request (N × in GDD §2.7). */
  serveCost: number;
  /** Data need × for a pre-training run of this size (GDD §5.5). */
  dataMult: number;
  /** Distilled student base = teacher real capability + this (GDD §2.5). Omit: can't be a student. */
  distillGap?: number;
}

export interface FocusDef {
  id: Id;
  name: string;
}

/** A staff role on the roster (GDD §5.3). Heads arrive `hireDays` in-game days after hiring. */
export interface StaffRoleDef {
  id: StaffRole;
  name: string;
  /** Salary per head per in-game year in the start year; the talent index scales it (GDD §2.1). */
  salary: number;
  payrollStat: Id;
  /** Stat that holds the headcount, so other systems can read it. */
  countStat: Id;
  hireDays: number;
  /** Unlock-schedule entry that opens hiring for the role. Omit for always open. */
  unlock?: Id;
  /** Per-head modifiers (scaled by headcount), e.g. research demand for compute. */
  mods?: ModSpec[];
}

/** A slice of the Split. Its `demandStat` (FLOP/s of useful work) caps what it can use. */
export interface SplitSliceDef {
  id: SplitSlice;
  name: string;
  demandStat: Id;
}

export interface ContentPack {
  id: Id;
  tuning?: Tuning;
  resources?: ResourceDef[];
  stats?: StatDef[];
  buyables?: BuyableDef[];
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
  curves?: CurveDef[];
  endings?: EndingDef[];
  hardware?: HardwareDef[];
  facilities?: FacilityDef[];
  research?: ResearchNodeDef[];
  researchTracks?: ResearchTrackDef[];
  experiments?: ExperimentDef[];
  segments?: SegmentDef[];
  benchmarks?: BenchmarkDef[];
  rivals?: RivalDef[];
  dataSources?: DataSourceDef[];
  boardSeats?: BoardSeatDef[];
  remarks?: RemarkDef[];
  notebook?: NotebookDef[];
  launchOptions?: LaunchOptionDef[];
  worldStandard?: WorldStandardDef[];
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
  /** Minimum gap between two new-system unlocks by play time: [fromSec, gapSec] steps (GDD §6). */
  systemGapSec: [number, number][];
  /** Decisions-per-hour ceiling by era (index = era − 1), checked by the bot. */
  decisionsPerHourByEra: number[];
  /** In-game calendar: start date and per-era speed (§2d, GDD §1). */
  calendar: CalendarDef;
  /** The bot flags runs where more decisions than this open per hour (§2b: calm pace). */
  decisionsPerHourMax: number;
  milestones: MilestoneDef[];
}

type ListKey = Exclude<keyof ContentPack, 'id' | 'tuning'>;
type Item<K extends ListKey> = NonNullable<ContentPack[K]>[number];

/** Merged, indexed content. Lists keep pack order; maps give O(1) lookup by id. */
export type Content = { [K in ListKey]: Item<K>[] } & {
  byId: { [K in ListKey]: ReadonlyMap<string, Item<K>> };
  pacing: PacingDef;
  tuning: Tuning;
};

const LIST_KEYS: ListKey[] = [
  ...['resources', 'stats', 'buyables', 'unlocks', 'panels', 'events', 'feed', 'news', 'areas', 'sizes', 'focus', 'staff', 'split'] as const,
  ...['curves', 'endings', 'hardware', 'facilities', 'research', 'researchTracks', 'experiments', 'segments', 'benchmarks', 'rivals', 'dataSources', 'boardSeats', 'remarks', 'notebook', 'launchOptions', 'worldStandard'] as const,
];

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
  const tuning = Object.assign({}, ...packs.map((p) => p.tuning ?? {})) as Tuning;
  return { ...(lists as unknown as Omit<Content, 'byId' | 'pacing' | 'tuning'>), byId: byId as unknown as Content['byId'], pacing, tuning };
}
