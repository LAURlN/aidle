/**
 * Decision scheduling with the pacing governor (decisions.md D4):
 * - at most `decisionTrayMax` open cards, new ones at least `decisionSpacingSec` apart;
 * - with the tray full, the oldest unpinned card resolves to its default once timed out;
 * - offline, nothing opens: the first decision that comes up is queued for the return.
 * Triggers use hazard rates, so the odds are the same for any dt.
 */
import type { EventDef } from '#engine/core/content.ts';
import { hazard } from '#engine/core/rng.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import type { EventsState, OpenCard } from './state.ts';

type Ctx = SystemCtx<EventsState>;

export function isEligible(ctx: Ctx, def: EventDef): boolean {
  const s = ctx.slice;
  if (s.tray.some((c) => c.event === def.id) || s.queued === def.id) return false;
  const past = s.history[def.id];
  if (past && def.trigger.once) return false;
  if (past && def.cooldownSec && ctx.state.time.simSec - past.last < def.cooldownSec) return false;
  return ctx.check(def.trigger.when);
}

export function openCard(ctx: Ctx, eventId: string): OpenCard {
  const s = ctx.slice;
  s.seq += 1;
  const card: OpenCard = { cardId: `${eventId}#${s.seq}`, event: eventId, openedAt: ctx.state.time.simSec, pinned: false };
  s.tray.push(card);
  s.lastOpenedAt = card.openedAt;
  ctx.outbox.push({ type: 'decision', cardId: card.cardId });
  return card;
}

function spacingOk(ctx: Ctx): boolean {
  const last = ctx.slice.lastOpenedAt;
  return last === null || ctx.state.time.simSec - last >= ctx.content.pacing.decisionSpacingSec;
}

/** Rolls every eligible event once for this step; returns the first that fires. */
function roll(ctx: Ctx, dt: number): EventDef | undefined {
  let hit: EventDef | undefined;
  for (const def of ctx.content.events) {
    if (!isEligible(ctx, def)) continue;
    // Always draw, so the stream position doesn't depend on earlier hits this step.
    const fires = ctx.rng.chance(hazard(def.trigger.ratePerHour, dt));
    if (fires && !hit) hit = def;
  }
  return hit;
}

export function scheduleDecisions(ctx: Ctx, dt: number, resolveDefault: (card: OpenCard) => void): void {
  const s = ctx.slice;
  const { decisionTrayMax } = ctx.content.pacing;
  if (ctx.offline) {
    if (s.queued !== null) return;
    const hit = roll(ctx, dt);
    if (hit) s.queued = hit.id;
    return;
  }
  if (s.tray.length >= decisionTrayMax) {
    const oldest = s.tray.find((c) => !c.pinned);
    const def = oldest && ctx.content.byId.events.get(oldest.event);
    if (oldest && def && ctx.state.time.simSec - oldest.openedAt >= def.timeoutSec) resolveDefault(oldest);
    return;
  }
  if (!spacingOk(ctx)) return;
  const hit = roll(ctx, dt);
  if (hit) openCard(ctx, hit.id);
}

/** On return from offline: open the queued decision if the tray has room. */
export function openQueued(ctx: Ctx): void {
  const s = ctx.slice;
  if (s.queued === null || s.tray.length >= ctx.content.pacing.decisionTrayMax) return;
  const id = s.queued;
  s.queued = null;
  openCard(ctx, id);
}

/** Posts every feed item whose condition now holds. Posts are permanent once made. */
export function postFeed(ctx: Ctx): void {
  for (const post of ctx.content.feed) {
    if (ctx.slice.feed[post.id] === undefined && ctx.check(post.when)) ctx.slice.feed[post.id] = ctx.state.time.simSec;
  }
}
