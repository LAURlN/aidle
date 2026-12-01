import type { Id } from '#engine/core/types.ts';

/** An open card in the Decision Tray. */
export interface OpenCard {
  /** Unique per opening, e.g. "conference_invite#3". */
  cardId: string;
  event: Id;
  openedAt: number;
  /** Pinned cards never auto-resolve. */
  pinned: boolean;
}

export interface EventHistory {
  count: number;
  /** Sim second of the last resolution. */
  last: number;
  choice: Id;
}

export interface EventsState {
  tray: OpenCard[];
  history: Record<Id, EventHistory>;
  /** Sim second the last card opened; null before the first. Drives the spacing governor. */
  lastOpenedAt: number | null;
  /** Sim second the tray last became full; the auto-resolve countdown starts here. */
  fullSince: number | null;
  /** Decision that came up while the player was away; opened on return (decisions.md D4). */
  queued: Id | null;
  /** Feed post id → sim second it was posted. */
  feed: Record<Id, number>;
  seq: number;
}

export const initEvents = (): EventsState => ({ tray: [], history: {}, lastOpenedAt: null, fullSince: null, queued: null, feed: {}, seq: 0 });
