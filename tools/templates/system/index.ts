/**
 * __Name__: <one line on what this system simulates and which decision it creates>.
 *
 * Stats read: <ids>. Stats written (via modifiers): <ids>. Flags: <ids>.
 * Couple to other systems only through stats, flags and conditions; never read
 * another system's slice (CLAUDE.md, "Engine rules").
 */
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';

export interface __Name__State {
  /** Replace with this system's saved state. Plain JSON only; no derived values. */
  progress: number;
}

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<__Name__State>;

export const __camel__ = defineSystem({
  id: '__id__',
  // Tick order: lower runs first. Leave gaps of 10 (see engine/registry.gen.ts for the others).
  order: 60,
  init: (): __Name__State => ({ progress: 0 }),

  /**
   * dt-robust: integrate linearly, carry remainders, use hazard rates. Never count ticks.
   * Game rates are per in-game year: integrate `rate * ctx.dtYears` (decisions D16).
   */
  tick(ctx, dt) {
    ctx.slice.progress += dt;
  },

  commands: {
    reset(ctx: Ctx, _p: Record<string, never>): CommandResult {
      ctx.slice.progress = 0;
      return { ok: true };
    },
  },
});
