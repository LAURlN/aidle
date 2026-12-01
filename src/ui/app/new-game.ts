/**
 * Starts a new playthrough: backs up the current one, keeps `meta` (settings,
 * Lab Notebook, endings found) and resets the game. Settings and the ending
 * screen share it.
 */
import type { Difficulty } from '#engine/core/state.ts';
import { createState } from '#engine/state.ts';
import { activeProfile, resetSaves, switchProfile } from '#platform/persistence.ts';
import { game, refresh } from '#ui/bridge/session.ts';
import { toast } from '#ui/bridge/toasts.ts';
import { needsSetup, papersScrollLeft, selection } from './ui-state.ts';

export function loadProfileSlot(slot: number): boolean {
  if (!switchProfile(slot, game().content)) return false;
  needsSetup.value = false;
  selection.value = null;
  papersScrollLeft.value = null;
  refresh();
  toast(`Loaded Slot ${slot + 1}.`, { tone: 'good' });
  return true;
}

export interface StartNewOpts {
  labName?: string;
  difficulty?: Difficulty;
  profile?: number;
}

export function startNewGame(opts: StartNewOpts = {}): void {
  const g = game();
  const profile = opts.profile ?? activeProfile.value;
  resetSaves(
    {
      meta: g.meta,
      game: createState(g.content, {
        seed: Math.floor(Math.random() * 2 ** 32),
        nowMs: Date.now(),
        ...(opts.labName ? { labName: opts.labName } : {}),
        ...(opts.difficulty ? { difficulty: opts.difficulty } : {}),
      }),
    },
    profile,
  );
  needsSetup.value = false;
  selection.value = null;
  papersScrollLeft.value = null;
  refresh();
  toast(`Started ${opts.labName?.trim() || 'new game'} in Slot ${profile + 1}.`, { tone: 'good' });
}
