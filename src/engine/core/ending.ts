/**
 * Endings (GDD owner answer #3): in M1, bankruptcy, acquisition and ousting end
 * the playthrough with an ending report and "New game". Any system or event
 * asks for one with the request flag `req.game.end = <ending id>` (decisions
 * D18); the Game settles it at the end of the step: it records the ending in
 * `meta`, pauses, tells the UI, and stops time for good.
 */
import type { CoreState } from './state.ts';
import type { Id } from './types.ts';

/** Request flag: set to an ending id to end the playthrough. */
export const END_REQUEST = 'req.game.end';
/** Set once the playthrough has ended; holds the ending id. */
export const ENDED_FLAG = 'game.ended';

/** The ending id if this playthrough has ended, else null. */
export function endingOf(state: Readonly<CoreState>): Id | null {
  const v = state.flags[ENDED_FLAG];
  return typeof v === 'string' ? v : null;
}
