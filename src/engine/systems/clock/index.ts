/**
 * Clock: the player's time controls (direction.md §2d) and the era in force
 * (GDD §3.1). The state lives in the core `clock` and `time` slices and in
 * `meta.settings` (a preference that carries across playthroughs). The browser
 * loop reads the clock to decide how much sim time to step; the engine never
 * steps itself. The Game advances `time.day` (see `core/calendar.ts`).
 *
 * Stats read:  `field.era` (S7; until then the calendar year sets the era).
 * Stats written: `time.year` (fractional year, refreshed once per in-game day),
 *                `time.era` (1-based era in force).
 */
import { effectiveEra, FIELD_ERA_STAT, yearAtDay } from '#engine/core/calendar.ts';
import { endingOf } from '#engine/core/ending.ts';
import { SPEEDS, type AutoPause, type Speed } from '#engine/core/state.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import type { Modifier } from '#engine/core/types.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<undefined>;

const AUTO_PAUSE: readonly AutoPause[] = ['all', 'important', 'never'];
const SOURCE = { kind: 'system', id: 'clock' } as const;

export const clock = defineSystem({
  id: 'clock',
  order: 0,

  tick(ctx) {
    const { time } = ctx.state;
    const cal = ctx.content.pacing.calendar;
    // `time.year` is published from the day; refresh stats once per in-game day (conditions lag ≤ 1 day).
    if (Math.floor(time.day + ctx.dtDays) !== Math.floor(time.day)) ctx.markDirty();
    const era = effectiveEra(yearAtDay(time.day, cal), ctx.stat(FIELD_ERA_STAT), cal);
    if (era === time.era) return;
    const forward = era > time.era;
    time.era = era;
    ctx.markDirty();
    const name = cal.segments[era - 1]?.name ?? `Era ${era}`;
    // [NEON] placeholder line.
    const text = forward ? `A new era: ${name}` : `Back to ${name}`;
    ctx.log(text);
    ctx.outbox.push({ type: 'toast', text, key: 'era' });
  },

  modifiers(state, _slice, content) {
    const mods: Modifier[] = [];
    if (content.byId.stats.has('time.year')) mods.push({ stat: 'time.year', op: 'flat', value: yearAtDay(state.time.day, content.pacing.calendar), source: SOURCE });
    if (content.byId.stats.has('time.era')) mods.push({ stat: 'time.era', op: 'flat', value: state.time.era, source: SOURCE });
    return mods;
  },

  commands: {
    setSpeed(ctx: Ctx, p: { speed: Speed }): CommandResult {
      if (!(SPEEDS as readonly number[]).includes(p.speed)) return { ok: false, reason: `Speed must be one of ${SPEEDS.join(', ')}` };
      ctx.state.clock.speed = p.speed;
      return { ok: true };
    },

    /** Pause or resume. Resuming clears the auto-pause reason. An ended playthrough stays paused. */
    setPaused(ctx: Ctx, p: { paused: boolean }): CommandResult {
      if (!p.paused && endingOf(ctx.state) !== null) return { ok: false, reason: 'This playthrough has ended' };
      ctx.state.clock.paused = p.paused;
      ctx.state.clock.pauseReason = null;
      return { ok: true };
    },

    setAutoPause(ctx: Ctx, p: { level: AutoPause }): CommandResult {
      if (!AUTO_PAUSE.includes(p.level)) return { ok: false, reason: 'Unknown auto-pause level' };
      ctx.meta.settings.autoPause = p.level;
      return { ok: true };
    },

    renameLab(ctx: Ctx, p: { name: string }): CommandResult {
      const next = (p.name ?? '').trim();
      if (next.length === 0 || next.length > 40) return { ok: false, reason: 'Lab name must be 1–40 characters' };
      ctx.state.info.labName = next;
      return { ok: true };
    },
  },
});
