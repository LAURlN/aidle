/**
 * Events: decision cards in the tray (with the pacing governor) and the Feed.
 * Recorded choices are exposed as flags: `event.<id>.choice = <choiceId>`.
 */
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import { resolveCard } from './resolve.ts';
import { onReturn, postFeed, scheduleDecisions } from './scheduler.ts';
import { initEvents, type EventsState } from './state.ts';

export type { EventsState, OpenCard } from './state.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<EventsState>;

export const events = defineSystem({
  id: 'events',
  order: 90,
  init: (): EventsState => initEvents(),
  shapes: {
    tray: { list: { cardId: '', event: '', openedAt: 0, pinned: false } },
    history: { map: { count: 0, last: 0, choice: '' } },
    feed: { map: 0 },
  },

  tick(ctx, dt) {
    postFeed(ctx);
    scheduleDecisions(ctx, dt, (card) => {
      const def = ctx.content.byId.events.get(card.event);
      if (def) resolveCard(ctx, card, def.defaultChoice, true);
    });
  },

  onReturn,

  // Content can drop an event between versions; its open cards could then never resolve.
  repair(slice, content) {
    slice.tray = slice.tray.filter((c) => content.byId.events.has(c.event));
    if (slice.queued !== null && !content.byId.events.has(slice.queued)) slice.queued = null;
  },

  commands: {
    choose(ctx: Ctx, p: { cardId: string; choiceId: string }): CommandResult {
      const card = ctx.slice.tray.find((c) => c.cardId === p.cardId);
      return card ? resolveCard(ctx, card, p.choiceId) : { ok: false, reason: 'That decision is closed' };
    },

    pin(ctx: Ctx, p: { cardId: string; pinned: boolean }): CommandResult {
      const card = ctx.slice.tray.find((c) => c.cardId === p.cardId);
      if (!card) return { ok: false, reason: 'That decision is closed' };
      card.pinned = p.pinned;
      return { ok: true };
    },
  },
});
