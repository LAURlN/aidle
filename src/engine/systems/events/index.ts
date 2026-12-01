/**
 * Events: decision cards in the tray (with the pacing governor) and the Feed.
 * Recorded choices are exposed as flags: `event.<id>.choice = <choiceId>`.
 */
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import { resolveCard } from './resolve.ts';
import { openCard, postFeed, scheduleDecisions } from './scheduler.ts';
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

  // Content can drop an event between versions; its open cards could then never resolve.
  repair(slice, content) {
    slice.tray = slice.tray.filter((c) => content.byId.events.has(c.event));
  },

  commands: {
    choose(ctx: Ctx, p: { cardId: string; choiceId: string }): CommandResult {
      const card = ctx.slice.tray.find((c) => c.cardId === p.cardId);
      return card ? resolveCard(ctx, card, p.choiceId) : { ok: false, reason: 'That decision is closed' };
    },

    /** Dev panel: opens a decision now, ignoring triggers and the governor (but never twice). */
    fire(ctx: Ctx, p: { id: string }): CommandResult {
      const def = ctx.content.byId.events.get(p.id);
      if (!def) return { ok: false, reason: 'Unknown event' };
      // One card per event, as the scheduler guarantees for natural triggers.
      if (ctx.slice.tray.some((c) => c.event === def.id)) return { ok: false, reason: 'That decision is already open' };
      ctx.state.info.debugTouched = true;
      openCard(ctx, def);
      return { ok: true };
    },

    pin(ctx: Ctx, p: { cardId: string; pinned: boolean }): CommandResult {
      const card = ctx.slice.tray.find((c) => c.cardId === p.cardId);
      if (!card) return { ok: false, reason: 'That decision is closed' };
      card.pinned = p.pinned;
      return { ok: true };
    },
  },
});
