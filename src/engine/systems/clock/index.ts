/**
 * Clock: the player's time controls (direction.md §2d): pause, 1×/2×/3× and
 * the auto-pause level. The state lives in the core `clock` slice and in
 * `meta.settings` (a preference that carries across playthroughs); this system only
 * owns the commands. The browser loop reads the clock to decide how much sim
 * time to step; the engine never steps itself.
 */
import { SPEEDS, type AutoPause, type Speed } from '#engine/core/state.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<undefined>;

const AUTO_PAUSE: readonly AutoPause[] = ['all', 'important', 'never'];

export const clock = defineSystem({
  id: 'clock',
  order: 0,

  commands: {
    setSpeed(ctx: Ctx, p: { speed: Speed }): CommandResult {
      if (!(SPEEDS as readonly number[]).includes(p.speed)) return { ok: false, reason: 'Speed must be 1, 2 or 3' };
      ctx.state.clock.speed = p.speed;
      return { ok: true };
    },

    /** Pause or resume. Resuming clears the auto-pause reason. */
    setPaused(ctx: Ctx, p: { paused: boolean }): CommandResult {
      ctx.state.clock.paused = p.paused;
      ctx.state.clock.pauseReason = null;
      return { ok: true };
    },

    setAutoPause(ctx: Ctx, p: { level: AutoPause }): CommandResult {
      if (!AUTO_PAUSE.includes(p.level)) return { ok: false, reason: 'Unknown auto-pause level' };
      ctx.meta.settings.autoPause = p.level;
      return { ok: true };
    },
  },
});
