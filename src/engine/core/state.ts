/**
 * State shapes. A save holds two roots (direction.md §2d, §4):
 *   meta   persists across playthroughs (settings, Lab Notebook, endings seen)
 *   game   the current playthrough: core slices below plus one slice per system
 *          (added by the generated registry, `engine/registry.gen.ts`).
 * Everything is a plain JSON tree; derived values (stats) are never stored.
 */
import type { Content } from './content.ts';
import type { RngState } from './rng.ts';
import type { Id, Modifier, Primitive } from './types.ts';

/** A modifier applied by an effect (events, debug). `expiresAt` is sim time, null for permanent. */
export interface StoredMod extends Omit<Modifier, 'level'> {
  expiresAt: number | null;
}

export interface LogEntry {
  /** Sim time in seconds. */
  t: number;
  /** In-game day (`time.day`), for the date shown next to the entry. */
  day: number;
  text: string;
}

export const LOG_LIMIT = 50;

/** Game speed multipliers (Game Dev Tycoon style). Pausing is separate, so resuming restores the speed. */
export const SPEEDS = [1, 2, 3, 5, 10] as const;
export type Speed = (typeof SPEEDS)[number];

/** How eagerly the game pauses itself when a decision comes up. */
export type AutoPause = 'all' | 'important' | 'never';

/** Playthrough difficulty: biases random individual buffs/debuffs rolled for competitor AI labs. */
export const DIFFICULTIES = ['chill', 'standard', 'hard', 'brutal'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_LABEL: Readonly<Record<Difficulty, string>> = {
  chill: 'Chill',
  standard: 'Standard',
  hard: 'Hard',
  brutal: 'Brutal',
};

export interface CoreState {
  info: {
    /** Wall-clock ms when the game started (injected; the engine never reads clocks). */
    createdAt: number;
    seed: number;
    /** Set once the dev panel changed anything, so bug reports can tell. */
    debugTouched: boolean;
    labName: string;
    difficulty: Difficulty;
  };
  time: {
    /**
     * Simulated seconds this playthrough. Only advances while the game is open,
     * visible and unpaused: there is no offline progress (§2d). The calendar
     * date derives from `day` below, not from this.
     */
    simSec: number;
    /**
     * In-game days since the start (fractional). Advanced every step at the
     * current era's speed (`calendar.ts`); the date derives from it.
     */
    day: number;
    /** Era in force (1-based), as last announced by the clock. */
    era: number;
  };
  /** Time controls. The engine never steps itself; the loop reads these. */
  clock: {
    speed: Speed;
    paused: boolean;
    /** Why the game paused itself (e.g. a decision title); null when the player paused. */
    pauseReason: string | null;
  };
  rng: Record<string, RngState>;
  resources: Record<Id, number>;
  /** Total earned per resource this playthrough; spending never lowers it. */
  lifetime: Record<Id, number>;
  owned: Record<Id, number>;
  flags: Record<string, Primitive>;
  mods: StoredMod[];
  /** Unlock-schedule id → sim second it fired. */
  unlocks: Record<Id, number>;
  /** UI "new" dots: panel id → sim second it was last visited. */
  seen: Record<Id, number>;
  /** Ring buffer, newest last, at most LOG_LIMIT entries. */
  log: LogEntry[];
}

/** Persists across playthroughs: settings, knowledge and legacy (§4: no power creep). */
export interface MetaState {
  /** Playthroughs finished (any ending). */
  playthroughs: number;
  settings: {
    autoPause: AutoPause;
  };
  /** Lab Notebook entries seen: entry id → playthroughs count when first seen. */
  notebook: Record<Id, number>;
  /** Endings reached: ending id → times reached. */
  endings: Record<Id, number>;
}

export const SAVE_VERSION = 2;

export interface NewGameOptions {
  seed: number;
  nowMs: number;
  labName?: string;
  difficulty?: Difficulty;
}

export function createMeta(): MetaState {
  return { playthroughs: 0, settings: { autoPause: 'important' }, notebook: {}, endings: {} };
}

export function createCoreState(content: Content, opts: NewGameOptions): CoreState {
  const resources: Record<Id, number> = {};
  const lifetime: Record<Id, number> = {};
  for (const r of content.resources) {
    resources[r.id] = r.start ?? 0;
    // Lifetime counts what was earned, not the starting stake (GDD §4 triggers like "lifetime cash ≥ 15k").
    lifetime[r.id] = 0;
  }
  const owned: Record<Id, number> = {};
  for (const b of content.buyables) owned[b.id] = 0;
  const labName = opts.labName?.trim().slice(0, 40) || 'Garage Labs';
  const difficulty: Difficulty = opts.difficulty && DIFFICULTIES.includes(opts.difficulty) ? opts.difficulty : 'standard';
  return {
    info: { createdAt: opts.nowMs, seed: opts.seed >>> 0, debugTouched: false, labName, difficulty },
    time: { simSec: 0, day: 0, era: 1 },
    clock: { speed: 1, paused: false, pauseReason: null },
    rng: {},
    resources,
    lifetime,
    owned,
    flags: {},
    mods: [],
    unlocks: {},
    seen: {},
    log: [],
  };
}

export function pushLog(state: CoreState, text: string): void {
  state.log.push({ t: state.time.simSec, day: state.time.day, text });
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}
