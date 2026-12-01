/**
 * The engine→UI bridge (architecture-proposal §1).
 *
 * The engine owns a plain mutable state; the UI never subscribes to it. When
 * the loop advances the sim (or a command runs) it bumps one `frame` signal.
 * Views derive *primitive* values (or id arrays) through computed signals,
 * which only propagate when the value changes, so a number touches the DOM
 * only when its formatted string changes.
 */
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import type { Game } from '#engine/game.ts';

let current: Game | null = null;

/** "The sim advanced": every view depends on it. */
export const frame = signal(0);

export function setGame(g: Game): void {
  current = g;
  frame.value++;
}

export function game(): Game {
  if (!current) throw new Error('The game has not started yet');
  return current;
}

/** Re-runs every view now (after a command, a load or a pref change). */
export function refresh(): void {
  frame.value++;
}

/** Reading the signal is what subscribes a view to "the sim advanced". */
function track(): number {
  return frame.value;
}

export type Eq<T> = (a: T, b: T) => boolean;

/** Equality for id arrays and other flat lists of primitives. */
export function shallowEq<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
}

/** A computed view of the game. Returns the previous value when `eq` says nothing changed. */
export function view<T>(sel: (g: Game) => T, eq: Eq<T> = Object.is): ReadonlySignal<T> {
  let prev: T;
  let has = false;
  return computed(() => {
    track();
    const next = sel(game());
    if (has && eq(prev, next)) return prev;
    has = true;
    prev = next;
    return next;
  });
}

/**
 * Component form of `view`. The selector must return a primitive or use an
 * `eq` that compares structurally (e.g. `shallowEq` for id arrays); returning
 * fresh objects would re-render on every frame.
 */
export function useView<T>(sel: (g: Game) => T, deps: readonly unknown[] = [], eq?: Eq<T>): ReadonlySignal<T> {
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- deps are the caller's contract, as with useMemo.
  return useMemo(() => view(sel, eq), deps);
}
