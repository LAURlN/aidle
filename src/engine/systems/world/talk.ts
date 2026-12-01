/**
 * Staff remarks and the Lab Notebook (GDD §3.10, §5.11).
 * - A remark is one log line, "Speaker: text", when its condition has held for
 *   `forDays`; then it waits out its cooldown. Never blocks; the player can mute them.
 * - A notebook entry unlocks for good (in `meta.notebook`, across playthroughs)
 *   the first time its concept appears.
 */
import type { WorldDef } from '#engine/core/content.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import type { WorldState } from './state.ts';

type Ctx = SystemCtx<WorldState>;

/** Remark lines start with this, so the log can show them as remarks. */
export const REMARK_MARK = '› ';

export function remarks(ctx: Ctx, w: WorldDef): void {
  const s = ctx.slice;
  const day = ctx.state.time.day;
  for (const r of ctx.content.remarks) {
    if (!ctx.check(r.when)) {
      delete s.remarkSince[r.id];
      continue;
    }
    const since = (s.remarkSince[r.id] ??= day);
    const last = s.remarkLast[r.id];
    if (day - since < (r.forDays ?? 0)) continue;
    if (last !== undefined && day - last < (r.cooldownDays ?? w.remarkCooldownDays)) continue;
    s.remarkLast[r.id] = day;
    if (!s.muted) ctx.log(`${REMARK_MARK}${r.speaker}: ${r.text}`);
  }
}

export function notebook(ctx: Ctx): void {
  const seen = ctx.meta.notebook;
  for (const n of ctx.content.notebook) {
    if (seen[n.id] !== undefined) continue;
    if (!n.when || ctx.check(n.when)) seen[n.id] = ctx.meta.playthroughs;
  }
}
