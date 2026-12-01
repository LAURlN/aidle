/**
 * Starts a new playthrough: backs up the current one, keeps `meta` (settings,
 * Lab Notebook, endings found) and resets the game. Settings and the ending
 * screen share it.
 */
import { createState } from '#engine/state.ts';
import { resetSaves } from '#platform/persistence.ts';
import { game, refresh } from '#ui/bridge/session.ts';
import { toast } from '#ui/bridge/toasts.ts';
import { papersScrollLeft, selection } from './ui-state.ts';

export function startNewGame(): void {
  const g = game();
  resetSaves({ meta: g.meta, game: createState(g.content, { seed: Math.floor(Math.random() * 2 ** 32), nowMs: Date.now() }) });
  selection.value = null;
  papersScrollLeft.value = null;
  refresh();
  toast('New game started.');
}
