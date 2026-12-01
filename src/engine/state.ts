/**
 * Game state = core slices + one slice per registered system. A save holds
 * `{ meta, game }` (see `SaveRoot`).
 */
import type { Content } from './core/content.ts';
import { createCoreState, createMeta, type MetaState, type NewGameOptions } from './core/state.ts';
import type { AnySystem, Shape } from './core/system.ts';
import { systems, type GameState } from './registry.gen.ts';

export type { GameState } from './registry.gen.ts';

/** Systems sorted by tick order, erased for iteration. */
export const orderedSystems: readonly AnySystem[] = (systems as readonly AnySystem[]).toSorted((a, b) => a.order - b.order);

export function createState(content: Content, opts: NewGameOptions): GameState {
  const state: Record<string, unknown> = { ...createCoreState(content, opts) };
  for (const sys of orderedSystems) if (sys.init) state[sys.id] = sys.init(content);
  return state as unknown as GameState;
}

/** Dynamic collections in core slices. Paths are dotted; `*` matches any key or index. */
const CORE_SHAPES: Record<string, Shape> = {
  rng: { map: [0, 0, 0, 0] },
  // A null template accepts any primitive (flags are string | number | boolean).
  flags: { map: null },
  mods: { list: { stat: '', op: 'flat', value: 0, source: { kind: 'event', id: '' }, expiresAt: null } },
  unlocks: { map: 0 },
  seen: { map: 0 },
  log: { list: { t: 0, day: 0, text: '' } },
};

/** What a save stores: cross-playthrough meta plus the current playthrough. */
export interface SaveRoot {
  meta: MetaState;
  game: GameState;
}

export const createRoot = (content: Content, opts: NewGameOptions): SaveRoot => ({ meta: createMeta(), game: createState(content, opts) });

/** Every collection shape in a save root, keyed by absolute path. */
export function rootShapes(): Record<string, Shape> {
  const out: Record<string, Shape> = { 'meta.notebook': { map: 0 }, 'meta.endings': { map: 0 } };
  for (const [path, shape] of Object.entries(CORE_SHAPES)) out[`game.${path}`] = shape;
  for (const sys of orderedSystems) for (const [path, shape] of Object.entries(sys.shapes ?? {})) out[`game.${sys.id}.${path}`] = shape;
  return out;
}
