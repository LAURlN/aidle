/**
 * Save migrations: `MIGRATIONS[v]` turns raw v JSON into raw v+1 JSON.
 *
 * Only structural changes (renames, moves, type changes) need one; additive
 * changes are handled by hydration defaults. When adding one:
 *   1. bump SAVE_VERSION in `engine/core/state.ts`;
 *   2. add `MIGRATIONS[old] = (raw) => …` in a file `v<old>.ts` next to this one;
 *   3. commit a frozen fixture `tests/fixtures/saves/v<new>.json` (never regenerate old ones).
 * The fixture test loads every fixture through the whole chain.
 */
import { SAVE_VERSION } from '../../core/state.ts';
import { v1 } from './v1.ts';

/** Raw JSON in, raw JSON out. Migrations must not assume hydration has run. */
export type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

/** v → v+1. */
export const MIGRATIONS: Readonly<Record<number, Migration>> = { 1: v1 };

export function migrate(raw: unknown, from: number, to = SAVE_VERSION, chain: Readonly<Record<number, Migration>> = MIGRATIONS): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error('save data is not an object');
  let data = raw as Record<string, unknown>;
  for (let v = from; v < to; v++) {
    const step = chain[v];
    if (!step) throw new Error(`no migration from v${v}`);
    data = step(data);
  }
  return data;
}
