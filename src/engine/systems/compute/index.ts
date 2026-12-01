/**
 * Compute: the Split (GDD §2.4, §3.4). Capacity (`compute.flops`, from fleet)
 * is divided into slices, and a slice only earns when it has work: each
 * slice's demand stat caps how much of its allocation is used. Idle capacity
 * still pays upkeep (fleet's `cost.hardware`, whatever the utilization).
 *
 * Before the `split` unlock there are no shares: a running training job takes
 * all compute, otherwise it all runs experiments. Slices appear one at a time
 * (`tuning.compute.sliceUnlocks`); hidden slices get no share.
 *
 * Stats read:    `compute.flops` (fleet), each slice's demand stat
 *                (`train.demand`, `serve.demand`: models; `research.demand`,
 *                `safety.demand`: staff/research). Demand is what the slice could
 *                use if given everything, not capped by its allocation.
 * Stats written: `split.alloc.<slice>`, `split.used.<slice>` (FLOP/s),
 *                `split.idle` (FLOP/s), `split.idleShare` (0–1),
 *                `split.idleDays` (in-game days in a row with idleShare ≥ the streak share).
 */
import type { Content } from '#engine/core/content.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import { SPLIT_SLICES, type Id, type Modifier, type SplitSlice } from '#engine/core/types.ts';
import { computeSplit, emptyComputeFlows, splitChanged, visibleSlices, zeroShares, type ComputeFlows, type Shares } from './split.ts';

export { CAPACITY_STAT, effectiveShares, splitLive, visibleSlices } from './split.ts';
export type { ComputeFlows, Shares } from './split.ts';

export interface ComputeState {
  /** Share of capacity per slice, as the player set it (renormalised over visible slices when applied). */
  split: Record<SplitSlice, number>;
  /** Preset id the shares came from, '' once dragged by hand. */
  preset: Id;
  /** In-game days in a row with idle compute at or above the streak share. */
  idleDays: number;
  flows: ComputeFlows;
}

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<ComputeState>;

export interface SliceUse {
  slice: SplitSlice;
  /** FLOP/s assigned to the slice. */
  allocated: number;
  /** FLOP/s of useful work available (from the slice's demand stat). */
  demand: number;
  /** min(allocated, demand). */
  used: number;
  /** used / allocated in 0..1; 0 when nothing is allocated. */
  utilization: number;
}

const read = (stat: (id: string) => number, id: string): number => {
  const v = stat(id);
  return Number.isFinite(v) ? Math.max(0, v) : 0;
};

/** Used vs. allocated compute per slice, from the published stats: misallocation is visible at a glance (§2b). */
export function utilization(_slice: Readonly<ComputeState>, content: Content, stat: (id: string) => number): SliceUse[] {
  return content.split.map((def) => {
    const allocated = read(stat, `split.alloc.${def.id}`);
    const used = read(stat, `split.used.${def.id}`);
    return { slice: def.id, allocated, demand: read(stat, def.demandStat), used, utilization: allocated > 0 ? used / allocated : 0 };
  });
}

const EVEN: Shares = { train: 0.25, serve: 0.25, research: 0.25, safety: 0.25 };

function initCompute(content: Content): ComputeState {
  const rules = content.tuning.compute;
  const preset = rules?.presets.find((p) => p.id === rules.defaultPreset);
  return { split: { ...(preset?.shares ?? EVEN) }, preset: preset?.id ?? '', idleDays: 0, flows: emptyComputeFlows() };
}

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const src = (label: string) => ({ kind: 'system', id: 'compute', label }) as const;

export const compute = defineSystem({
  id: 'compute',
  order: 30,
  init: initCompute,

  tick(ctx) {
    const s = ctx.slice;
    const next = computeSplit(ctx.state, ctx.content, s.split, ctx.stat);
    if (splitChanged(s.flows, next)) ctx.markDirty();
    s.flows = next;
    const streak = ctx.content.tuning.compute?.idleStreakShare ?? 1;
    const before = Math.floor(s.idleDays);
    s.idleDays = next.idleShare >= streak && next.idle > 0 ? s.idleDays + ctx.dtDays : 0;
    if (Math.floor(s.idleDays) !== before) ctx.markDirty();
  },

  modifiers(_state, s, content) {
    const out: Modifier[] = [];
    const add = (stat: string, value: number, label: string): void => {
      if (value !== 0 && content.byId.stats.has(stat)) out.push({ stat, op: 'flat', value, source: src(label) });
    };
    const names = new Map(content.split.map((d) => [d.id, d.name]));
    for (const sl of SPLIT_SLICES) {
      const name = names.get(sl) ?? sl;
      add(`split.alloc.${sl}`, s.flows.alloc[sl], `${name} share of capacity`);
      add(`split.used.${sl}`, s.flows.used[sl], `${name} work done`);
    }
    add('split.idle', s.flows.idle, 'Allocated without work');
    add('split.idleShare', s.flows.idleShare, 'Idle ÷ capacity');
    add('split.idleDays', Math.floor(s.idleDays), 'Days in a row mostly idle');
    return out;
  },

  commands: {
    /** Sets the Split. Shares are normalised; slices left out get 0. */
    setSplit(ctx: Ctx, p: { shares: Partial<Record<SplitSlice, number>> }): CommandResult {
      let total = 0;
      for (const s of SPLIT_SLICES) {
        const v = p.shares[s] ?? 0;
        if (!(v >= 0) || !Number.isFinite(v)) return fail('Shares must be finite and ≥ 0');
        total += v;
      }
      if (total <= 0) return fail('Allocate some compute');
      const visible = new Set(visibleSlices(ctx.state, ctx.content));
      if (SPLIT_SLICES.some((s) => (p.shares[s] ?? 0) > 0 && !visible.has(s))) return fail('That slice is not open yet');
      const next = zeroShares();
      for (const s of SPLIT_SLICES) next[s] = (p.shares[s] ?? 0) / total;
      ctx.slice.split = next;
      ctx.slice.preset = '';
      return { ok: true };
    },

    /** Applies a preset (renormalised over the visible slices when it takes effect). */
    setPreset(ctx: Ctx, p: { id: Id }): CommandResult {
      const preset = ctx.content.tuning.compute?.presets.find((x) => x.id === p.id);
      if (!preset) return fail('Unknown preset');
      ctx.slice.split = { ...preset.shares };
      ctx.slice.preset = preset.id;
      return { ok: true };
    },
  },
});
