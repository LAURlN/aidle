/**
 * Staff: a salaried roster by role (direction.md §2b). Hiring takes time,
 * salaries are paid continuously through each role's payroll stat, and
 * headcount is published as a stat so other systems (the Split's research and
 * safety slices) can read it without touching this slice.
 *
 * Flags read: `hiring.paused` (set by standing orders) holds pending hires.
 * M0 ships the roster mechanics; the talent market and morale come in M1.
 */
import { resolveMod } from '#engine/core/stats.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import { STAFF_ROLES, type Modifier, type StaffRole } from '#engine/core/types.ts';

export interface PendingHire {
  role: StaffRole;
  count: number;
  readyAt: number;
}

export interface StaffState {
  roster: Record<StaffRole, number>;
  pending: PendingHire[];
}

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<StaffState>;

export const HIRING_PAUSED_FLAG = 'hiring.paused';

const fail = (reason: string): CommandResult => ({ ok: false, reason });

export const staff = defineSystem({
  id: 'staff',
  order: 20,
  init: (): StaffState => ({ roster: Object.fromEntries(STAFF_ROLES.map((r) => [r, 0])) as Record<StaffRole, number>, pending: [] }),
  shapes: { pending: { list: { role: 'research', count: 0, readyAt: 0 } } },

  tick(ctx) {
    if (ctx.state.flags[HIRING_PAUSED_FLAG] === true) return;
    const now = ctx.state.time.simSec;
    const arrived = ctx.slice.pending.filter((p) => p.readyAt <= now);
    if (arrived.length === 0) return;
    ctx.slice.pending = ctx.slice.pending.filter((p) => p.readyAt > now);
    for (const p of arrived) ctx.slice.roster[p.role] += p.count;
    ctx.markDirty();
  },

  modifiers(_state, slice, content) {
    const mods: Modifier[] = [];
    for (const role of content.staff) {
      const heads = slice.roster[role.id] ?? 0;
      if (heads <= 0) continue;
      const source = { kind: 'staff', id: role.id } as const;
      mods.push({ stat: role.payrollStat, op: 'flat', value: role.salary * heads, source, level: heads });
      mods.push({ stat: role.countStat, op: 'flat', value: heads, source, level: heads });
      for (const spec of role.mods ?? []) mods.push(resolveMod({ ...spec, perLevel: spec.perLevel ?? true }, source, heads));
    }
    return mods;
  },

  commands: {
    /** Starts hiring; the heads join the roster after the role's hiring time. */
    hire(ctx: Ctx, p: { role: StaffRole; count: number }): CommandResult {
      const role = ctx.content.byId.staff.get(p.role);
      if (!role) return fail(`Unknown role ${p.role}`);
      const count = Math.floor(p.count);
      if (!(count > 0)) return fail('Hire at least one person');
      ctx.slice.pending.push({ role: role.id, count, readyAt: ctx.state.time.simSec + role.hireSec });
      return { ok: true, count };
    },

    /** Layoffs take effect immediately (morale and Heat costs arrive in M1). */
    layoff(ctx: Ctx, p: { role: StaffRole; count: number }): CommandResult {
      const have = ctx.slice.roster[p.role];
      if (have === undefined) return fail(`Unknown role ${p.role}`);
      const count = Math.min(have, Math.floor(p.count));
      if (!(count > 0)) return fail('Nobody to let go');
      ctx.slice.roster[p.role] = have - count;
      ctx.markDirty();
      return { ok: true, count };
    },
  },
});
