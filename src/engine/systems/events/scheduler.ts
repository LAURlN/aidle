/**
 * Decision scheduling with the pacing governor (decisions.md D4, direction.md §2b/§2d):
 * - at most `decisionTrayMax` open cards, new ones at least `decisionSpacingSec` apart;
 * - with the tray full, the oldest unpinned card resolves to its default once its
 *   timeout has run (counted from when the tray filled up, so the player sees a countdown);
 * - opening a card asks the game to auto-pause (honoured per the player's setting).
 * - urgent cards (the cash crisis) skip spacing, may open over a full tray and
 *   never auto-resolve;
 * Triggers use hazard rates, so the odds are the same for any dt.
 */
import type { Content, EventDef } from '#engine/core/content.ts';
import { hazard } from '#engine/core/rng.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import type { EventsState, OpenCard } from './state.ts';

type Ctx = SystemCtx<EventsState>;

export function isEligible(ctx: Ctx, def: EventDef): boolean {
  const s = ctx.slice;
  if (s.tray.some((c) => c.event === def.id)) return false;
  const past = s.history[def.id];
  if (past && def.trigger.once) return false;
  if (past && def.cooldownSec && ctx.state.time.simSec - past.last < def.cooldownSec) return false;
  return ctx.check(def.trigger.when);
}

export function openCard(ctx: Ctx, def: EventDef): OpenCard {
  const s = ctx.slice;
  s.seq += 1;
  const card: OpenCard = { cardId: `${def.id}#${s.seq}`, event: def.id, openedAt: ctx.state.time.simSec, pinned: false };
  s.tray.push(card);
  s.lastOpenedAt = card.openedAt;
  ctx.outbox.push({ type: 'decision', cardId: card.cardId });
  // Every decision event pauses the game until the player makes a choice (preserving manual pause if already paused).
  const clock = ctx.state.clock;
  if (!clock.paused) {
    clock.paused = true;
    clock.pauseReason = def.title;
    ctx.outbox.push({ type: 'paused', reason: def.title });
  }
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
    if (def.urgent || !isEligible(ctx, def)) continue;
    // Always draw, so the stream position doesn't depend on earlier hits this step.
    const boost = def.trigger.boost && ctx.check(def.trigger.boost.when) ? def.trigger.boost.mult : 1;
    const fires = ctx.rng.chance(hazard(def.trigger.ratePerHour * boost, dt));
    if (fires && !hit) hit = def;
  }
  return hit;
}

export function scheduleDecisions(ctx: Ctx, dt: number, resolveDefault: (card: OpenCard) => void): void {
  const s = ctx.slice;
  for (const def of ctx.content.events) if (def.urgent && isEligible(ctx, def) && ctx.rng.chance(hazard(def.trigger.ratePerHour, dt))) openCard(ctx, def);
  if (s.tray.length >= ctx.content.pacing.decisionTrayMax) {
    s.fullSince ??= ctx.state.time.simSec;
    const due = autoResolveDue(s, ctx.content);
    if (due && ctx.state.time.simSec >= due.at) resolveDefault(due.card);
    return;
  }
  s.fullSince = null;
  if (!spacingOk(ctx)) return;
  const hit = roll(ctx, dt);
  if (hit) openCard(ctx, hit);
}

/** The card the governor will auto-resolve next and when (sim seconds), if the tray is full. */
export function autoResolveDue(s: Readonly<EventsState>, content: Content): { card: OpenCard; at: number } | null {
  if (s.fullSince === null || s.tray.length < content.pacing.decisionTrayMax) return null;
  const card = s.tray.find((c) => !c.pinned && !content.byId.events.get(c.event)?.urgent);
  const def = card && content.byId.events.get(card.event);
  return card && def ? { card, at: Math.max(card.openedAt, s.fullSince) + def.timeoutSec } : null;
}

/** Posts every feed item whose condition now holds. Posts are permanent once made. */
export function postFeed(ctx: Ctx): void {
  for (const post of ctx.content.feed) {
    if (ctx.slice.feed[post.id] === undefined && ctx.check(post.when)) ctx.slice.feed[post.id] = ctx.state.time.day;
  }
}
