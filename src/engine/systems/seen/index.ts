/**
 * Seen: records which panels the player has visited, for the UI's "new" dots.
 * Kept in the save (core `seen` slice) so dots don't reappear after a reload.
 */
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<undefined>;

export const seen = defineSystem({
  id: 'seen',
  order: 110,

  commands: {
    mark(ctx: Ctx, p: { panel: string }): CommandResult {
      if (!ctx.content.byId.panels.has(p.panel)) return { ok: false, reason: 'Unknown panel' };
      ctx.state.seen[p.panel] = ctx.state.time.simSec;
      return { ok: true };
    },
  },
});
