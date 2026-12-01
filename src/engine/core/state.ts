/**
 * Core state: the slices every system can read. System-owned slices are added
 * by the generated registry (`engine/registry.gen.ts`). Everything here is a
 * plain JSON tree; derived values (stats) are never stored.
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
  text: string;
}

export const LOG_LIMIT = 50;

export interface CoreState {
  meta: {
    saveVersion: number;
    /** Wall-clock ms when the run started (injected; the engine never reads clocks). */
    createdAt: number;
    seed: number;
    /** Set once the dev panel changed anything, so bug reports can tell. */
    debugTouched: boolean;
    labName: string;
  };
  time: {
    /** Total simulated seconds (online + offline). */
    simSec: number;
    /** Seconds simulated while the player was present. */
    playSec: number;
    offlineSec: number;
  };
  rng: Record<string, RngState>;
  resources: Record<Id, number>;
  /** Total earned per resource this run; spending never lowers it. */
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

export const SAVE_VERSION = 1;

export interface NewRunOptions {
  seed: number;
  nowMs: number;
}

export function createCoreState(content: Content, opts: NewRunOptions): CoreState {
  const resources: Record<Id, number> = {};
  const lifetime: Record<Id, number> = {};
  for (const r of content.resources) {
    resources[r.id] = r.start ?? 0;
    lifetime[r.id] = r.start ?? 0;
  }
  const owned: Record<Id, number> = {};
  for (const b of content.buyables) owned[b.id] = 0;
  return {
    meta: { saveVersion: SAVE_VERSION, createdAt: opts.nowMs, seed: opts.seed >>> 0, debugTouched: false, labName: 'Garage Labs' },
    time: { simSec: 0, playSec: 0, offlineSec: 0 },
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
  state.log.push({ t: state.time.simSec, text });
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}
