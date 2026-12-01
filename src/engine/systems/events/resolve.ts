import type { ChoiceDef } from '#engine/core/content.ts';
import { addResource } from '#engine/core/effects.ts';
import type { CommandResult, SystemCtx } from '#engine/core/system.ts';
import type { EventsState, OpenCard } from './state.ts';

type Ctx = SystemCtx<EventsState>;

/** Why a choice can't be taken right now, or null if it can. */
export function choiceBlocker(ctx: Pick<Ctx, 'state' | 'content' | 'check'>, choice: ChoiceDef): string | null {
  if (choice.requires && !ctx.check(choice.requires)) return 'Requirements not met';
  for (const c of choice.cost ?? []) {
    if ((ctx.state.resources[c.res] ?? 0) < c.amount) return `Not enough ${ctx.content.byId.resources.get(c.res)?.name ?? c.res}`;
  }
  return null;
}

/** Applies a choice and closes the card. `auto` marks a governor-made default choice. */
export function resolveCard(ctx: Ctx, card: OpenCard, choiceId: string, auto = false): CommandResult {
  const def = ctx.content.byId.events.get(card.event);
  const choice = def?.choices.find((c) => c.id === choiceId);
  if (!def || !choice) return { ok: false, reason: 'Unknown choice' };
  const blocker = choiceBlocker(ctx, choice);
  if (blocker) return { ok: false, reason: blocker };

  for (const c of choice.cost ?? []) addResource(ctx.state, c.res, -c.amount);
  ctx.applyEffects(choice.effects, { kind: 'event', id: def.id });
  const s = ctx.slice;
  s.tray = s.tray.filter((c) => c.cardId !== card.cardId);
  const past = s.history[def.id];
  s.history[def.id] = { count: (past?.count ?? 0) + 1, last: ctx.state.time.simSec, choice: choice.id };
  ctx.state.flags[`event.${def.id}.choice`] = choice.id;
  ctx.log(`${def.title}: ${auto ? `${choice.label} (default, timed out)` : choice.label}${choice.result ? `. ${choice.result}` : ''}`);
  if (!auto) {
    const clock = ctx.state.clock;
    if (s.tray.length > 0) {
      const nextDef = ctx.content.byId.events.get(s.tray[0]!.event);
      if (clock.paused && clock.pauseReason !== null && nextDef) clock.pauseReason = nextDef.title;
    } else if (clock.paused && clock.pauseReason !== null) {
      clock.paused = false;
      clock.pauseReason = null;
    }
  }
  return { ok: true };
}
