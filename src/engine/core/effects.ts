/**
 * Effect application and resource bookkeeping shared by commands and systems.
 */
import { pushLog, type CoreState } from './state.ts';
import type { Effect, Id, ModSource } from './types.ts';

/**
 * Adds (or with a negative amount, removes) a resource. Gains also count toward
 * lifetime. Floors at zero unless the resource may go negative (cash).
 */
export function addResource(state: CoreState, id: Id, amount: number, allowNegative = false): void {
  const next = (state.resources[id] ?? 0) + amount;
  state.resources[id] = allowNegative ? next : Math.max(0, next);
  if (amount > 0) state.lifetime[id] = (state.lifetime[id] ?? 0) + amount;
}

export interface EffectTarget {
  state: CoreState;
  markDirty(): void;
}

export function applyEffects(target: EffectTarget, effects: readonly Effect[], source: ModSource): void {
  const { state } = target;
  for (const e of effects) {
    if ('mod' in e) {
      const { stat, op, value, durationSec } = e.mod;
      state.mods.push({ stat, op, value, source, expiresAt: durationSec ? state.time.simSec + durationSec : null });
      target.markDirty();
    } else if ('grant' in e) {
      addResource(state, e.grant, e.amount);
    } else if ('setFlag' in e) {
      state.flags[e.setFlag] = e.value ?? true;
    } else {
      pushLog(state, e.log);
    }
  }
}

/** Drops expired timed modifiers. Returns true if any expired (stats need a rebuild). */
export function expireMods(state: CoreState): boolean {
  const now = state.time.simSec;
  const before = state.mods.length;
  state.mods = state.mods.filter((m) => m.expiresAt === null || m.expiresAt > now);
  return state.mods.length !== before;
}
