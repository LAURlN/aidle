/**
 * The system contract. A system is a vertical slice of the sim: an optional
 * state slice, a dt-robust tick, commands, and modifier providers. Systems are
 * discovered by `tools/gen-registry.ts` from `src/engine/systems/<id>/index.ts`.
 *
 * Systems couple to each other only through stats, flags, conditions and core
 * slices, never by reading another system's slice.
 */
import type { Content } from './content.ts';
import type { Outbox } from './outbox.ts';
import type { Rng } from './rng.ts';
import type { CoreState, MetaState } from './state.ts';
import type { Cond, Effect, Modifier, ModSource } from './types.ts';

/** Everything a tick or command may use. Time enters only through `dt`. */
export interface EngineCtx {
  readonly state: CoreState;
  readonly content: Content;
  readonly outbox: Outbox;
  /** This system's own RNG stream. */
  readonly rng: Rng;
  /** Cross-playthrough state (settings, notebook). Read-mostly for systems. */
  readonly meta: MetaState;
  /**
   * In-game time this step covers (decisions D16): every rate is per in-game
   * year, so a tick integrates `rate × dtYears`; gauges drift by `dtDays`.
   * Exact across era edges. Zero inside commands.
   */
  readonly dtYears: number;
  readonly dtDays: number;
  // Function properties (not methods) so they can be passed around unbound.
  stat: (id: string) => number;
  check: (cond: Cond) => boolean;
  /** Call after changing anything a modifier provider reads (owned levels, mods). */
  markDirty: () => void;
  applyEffects: (effects: readonly Effect[], source: ModSource) => void;
  log: (text: string) => void;
  /**
   * Asks the game to pause because something needs the player (§2d). Honoured
   * per the player's auto-pause setting: "all", "important" only, or "never".
   */
  requestPause: (reason: string, important: boolean) => void;
}

export interface SystemCtx<S> extends EngineCtx {
  readonly slice: S;
}

export type CommandResult = { ok: true; count?: number } | { ok: false; reason: string };

export type CommandHandler<S, P> = (ctx: SystemCtx<S>, payload: P) => CommandResult;

/** How `hydrate` treats dynamic collections inside a slice (paths relative to the slice). */
export type Shape = { list: unknown } | { map: unknown };

export interface SystemDef<Id extends string, S, C> {
  id: Id;
  /** Tick order (lower first). Leave gaps of 10 so new systems can slot in. */
  order: number;
  /** Largest dt the tick handles correctly. Headless fast-forward never exceeds it. Default 60. */
  maxDt?: number;
  init?: (content: Content) => S;
  /** Dynamic collections in the slice, for save hydration. */
  shapes?: Record<string, Shape>;
  tick?: (ctx: SystemCtx<S>, dt: number) => void;
  /** Fixes references to content that no longer exists, after a save is loaded. */
  repair?: (slice: S, content: Content) => void;
  /** Modifiers this system contributes to stats. Called only when stats are dirty. */
  modifiers?: (state: Readonly<CoreState>, slice: Readonly<S>, content: Content) => Modifier[];
  commands?: C;
}

/** Identity helper that keeps the literal id and infers the slice and command types. */
export function defineSystem<const Id extends string, S = undefined, C extends Record<string, CommandHandler<S, never>> = Record<never, never>>(
  def: SystemDef<Id, S, C>,
): SystemDef<Id, S, C> {
  return def;
}

/** Erased system type for engine internals that iterate the registry. */
export type AnySystem = SystemDef<string, unknown, Record<string, CommandHandler<unknown, never>>>;

type PayloadOf<H> = H extends (ctx: never, payload: infer P) => CommandResult ? P : never;

/** `{ 'economy/buy': BuyPayload, … }` for one system. */
export type CommandsOf<T> = T extends { id: infer I extends string; commands?: infer C }
  ? { [K in keyof NonNullable<C> & string as `${I}/${K}`]: PayloadOf<NonNullable<C>[K]> }
  : never;

export type SliceOf<T> = T extends { init?: (content: Content) => infer S } ? S : never;

/** `{ [id]: slice }` for a system with state, `{}` for a stateless one. */
export type SliceEntry<T> = T extends { id: infer I extends string } ? (SliceOf<T> extends undefined ? Record<never, never> : { [K in I]: SliceOf<T> }) : never;
