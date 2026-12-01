/**
 * Debug: dev-panel commands (`?debug=1`). Every command marks the game as
 * touched (`info.debugTouched`), so bug reports and balance data can tell.
 */
import { addResource } from '#engine/core/effects.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import { nextUnlock } from '#engine/core/unlocks.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<undefined>;

const touched = (ctx: Ctx): void => {
  ctx.state.info.debugTouched = true;
};

export const debug = defineSystem({
  id: 'debug',
  order: 100,

  commands: {
    /** For dev tools that act outside commands (skipping time with `game.advance`). */
    touch(ctx: Ctx, _p: Record<string, never>): CommandResult {
      touched(ctx);
      return { ok: true };
    },

    grant(ctx: Ctx, p: { res: string; amount: number }): CommandResult {
      const def = ctx.content.byId.resources.get(p.res);
      if (!def || !Number.isFinite(p.amount)) return { ok: false, reason: 'Unknown resource or bad amount' };
      touched(ctx);
      addResource(ctx.state, p.res, p.amount, def.allowNegative);
      return { ok: true };
    },

    /** Fires every remaining unlock-schedule entry now, in order. */
    unlockAll(ctx: Ctx, _p: Record<string, never>): CommandResult {
      touched(ctx);
      let n = 0;
      for (let next = nextUnlock(ctx.state, ctx.content); next; next = nextUnlock(ctx.state, ctx.content), n++) {
        ctx.state.unlocks[next.id] = ctx.state.time.simSec;
        ctx.outbox.push({ type: 'unlock', id: next.id });
      }
      ctx.markDirty();
      return { ok: true, count: n };
    },
  },
});
