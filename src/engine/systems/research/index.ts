/**
 * Research (GDD §3.5): insight from researchers and (before the Split)
 * picked + spare-compute experiments, papers bought with insight, and engineer
 * access. Tuning lives in `content.tuning.research`, papers in
 * `content.research`, Era 1 experiments in `content.experiments`.
 *
 * Stats read:    `staff.research`, `staff.total`, `staff.morale`, `research.demand`
 *                (staff), `split.alloc.research`, `split.used.research`,
 *                `compute.flops` (compute/fleet), `train.jobs` (models),
 *                `experiment.yield`, `research.mult` (own papers plus access),
 *                `lab.bestReal.text`, `lab.c` (models), `serve.eff`, `security`
 *                (own papers).
 * Stats written: `insight.rate` (researchers + spare-compute experiments),
 *                `insight.team` (its factors, one line each), `research.papers`,
 *                `research.access`, and through paper modifiers `algo.eff.<area>`,
 *                `compute.mfu` (flat bonus lines), `compute.flops`, `cluster.cap`,
 *                `ceiling.headroom`, `rl.hackMult`, `incident.mult`, `serve.eff`,
 *                `security`, `research.mult`; engineer access writes
 *                `research.mult`, `serve.internal`, `research.leakRate`.
 * Flags written: `research.<node id>` = true once a paper is read.
 */
import type { Content } from '#engine/core/content.ts';
import { addResource } from '#engine/core/effects.ts';
import { resolveMod } from '#engine/core/stats.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import type { Id, Modifier } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { splitLive } from '#engine/systems/compute/split.ts';
import { drawOffer, emptyActive, experimentPayout, initialOffer, type ActiveExperiment } from './experiments.ts';
import { computeFlows, emptyResearchFlows, experimentInsight, flowsChanged, nodeCost, nodeStatus, READS, safeStat, yearOf, type ResearchFlows } from './formula.ts';
import { adjustTrackAlloc, normalizeTrackShares, openTracks, trackLevel } from './tracks.ts';

export { experimentGpuFree, experimentPayout, OFFER_SIZE, type ActiveExperiment } from './experiments.ts';
export type { NodeStatus, ResearchFlows } from './formula.ts';
export { adjustTrackAlloc, normalizeTrackShares, openTracks, trackCumulativeXp, trackLevel, trackProgress, trackStepXp, type TrackProgress } from './tracks.ts';

export interface ResearchState {
  /** Papers read: node id → in-game day. */
  done: Record<Id, number>;
  /** Engineer access dial, 0–1 (counts once its unlock fires). */
  access: number;
  /** Currently offered Era 1 experiment ids (up to 3). */
  offered: Id[];
  /** Currently running picked experiment (`id: ''` when idle). */
  active: ActiveExperiment;
  /** Picked experiments completed this playthrough. */
  completed: number;
  /** Infinite research track allocation weights (0..1, normalized over open tracks). */
  trackAlloc: Record<Id, number>;
  /** Cumulative XP earned per infinite research track (level is derived purely from XP). */
  trackXp: Record<Id, number>;
  flows: ResearchFlows;
}

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<ResearchState>;

export const flagOf = (id: Id): string => `research.${id}`;

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const src = (label: string) => ({ kind: 'system', id: 'research', label }) as const;
const pct = (x: number): string => `${Math.round(x * 100)} %`;
const fmtGain = (x: number): string => (Math.abs(x - Math.round(x)) < 1e-6 ? String(Math.round(x)) : x.toFixed(1));

function creditTracks(ctx: Ctx, hubUnlock: Id, xpTotal: number): void {
  if (!(xpTotal > 0) || !isUnlocked(ctx.state, hubUnlock)) return;
  const open = openTracks(ctx.content, ctx.state);
  if (open.length === 0) return;
  const shares = normalizeTrackShares(ctx.slice.trackAlloc, open.map((t) => t.id));
  for (const t of open) {
    const share = shares[t.id] ?? 0;
    if (!(share > 0)) continue;
    const prevXp = ctx.slice.trackXp[t.id] ?? 0;
    const nextXp = prevXp + xpTotal * share;
    const prevLvl = trackLevel(prevXp, t);
    const nextLvl = trackLevel(nextXp, t);
    ctx.slice.trackXp[t.id] = nextXp;
    if (nextLvl > prevLvl) {
      ctx.log(`${t.name} reached level ${nextLvl}.`);
      ctx.outbox.push({ type: 'toast', text: `${t.name} Lv ${nextLvl}`, key: `track:${t.id}` });
      ctx.markDirty();
    }
  }
}

export const research = defineSystem({
  id: 'research',
  // After compute (30): reads the research slice's use.
  order: 35,
  init: (content: Content): ResearchState => ({
    done: {},
    access: 0,
    offered: initialOffer(content),
    active: emptyActive(),
    completed: 0,
    trackAlloc: {},
    trackXp: {},
    flows: emptyResearchFlows(),
  }),
  shapes: { done: { map: 0 }, offered: { list: '' }, trackAlloc: { map: 0 }, trackXp: { map: 0 } },

  tick(ctx) {
    const rules = ctx.content.tuning.research;
    if (!rules) return;
    const s = ctx.slice;
    const live = splitLive(ctx.state, ctx.content);
    if (live) {
      if (s.active.id) {
        s.active = emptyActive();
        ctx.markDirty();
      }
    } else {
      if (s.offered.length === 0 && ctx.content.experiments.length > 0) s.offered = drawOffer(ctx.content, ctx.check, ctx.rng);
      const alloc = safeStat(ctx.stat, READS.alloc);
      if (s.active.id && ctx.dtDays > 0 && alloc > 0 && safeStat(ctx.stat, READS.trainJobs) <= 0) {
        s.active.progress += ctx.dtDays;
        if (s.active.progress >= s.active.days - 1e-9) {
          const overflow = Math.max(0, s.active.progress - s.active.days);
          const lastId = s.active.id;
          const def = ctx.content.byId.experiments.get(lastId);
          s.active = emptyActive();
          if (def) {
            const payout = experimentPayout(def, safeStat(ctx.stat, READS.expYield, 1));
            if (payout > 0) {
              addResource(ctx.state, rules.insight, payout);
              creditTracks(ctx, rules.hubUnlock, payout);
            }
            s.completed += 1;
            const gain = fmtGain(payout);
            ctx.log(def.result ? `${def.result} (+${gain} ✦)` : `${def.name} finished (+${gain} ✦).`); // [NEON]
            ctx.outbox.push({ type: 'toast', text: `${def.name}: +${gain} ✦`, key: `exp:${def.id}` }); // [NEON]
          }
          // Credit spare-compute passive insight for the leftover days of this step so large steps match small ones.
          if (overflow > 0) {
            const passive = experimentInsight(rules, alloc) * (overflow / 365);
            if (passive > 0) {
              addResource(ctx.state, rules.insight, passive);
              creditTracks(ctx, rules.hubUnlock, passive);
            }
          }
          s.offered = drawOffer(ctx.content, ctx.check, ctx.rng, lastId);
          ctx.markDirty();
        }
      }
    }
    const next = computeFlows(ctx.state, ctx.content, rules, s.access, s.active.id !== '', ctx.stat);
    if (ctx.dtYears > 0) creditTracks(ctx, rules.hubUnlock, (next.insight + next.experiments) * ctx.dtYears);
    if (flowsChanged(s.flows, next)) ctx.markDirty();
    s.flows = next;
  },

  repair(slice, content) {
    for (const id of Object.keys(slice.done)) if (!content.byId.research.has(id)) delete slice.done[id];
    slice.offered = slice.offered.filter((id) => content.byId.experiments.has(id));
    if (slice.active.id && !content.byId.experiments.has(slice.active.id)) slice.active = emptyActive();
    for (const id of Object.keys(slice.trackAlloc)) if (!content.byId.researchTracks.has(id)) delete slice.trackAlloc[id];
    for (const id of Object.keys(slice.trackXp)) if (!content.byId.researchTracks.has(id)) delete slice.trackXp[id];
  },

  modifiers(_state, s, content) {
    const out: Modifier[] = [];
    const add = (stat: string, value: number, label: string, op: Modifier['op'] = 'flat'): void => {
      if (content.byId.stats.has(stat) && (op === 'mul' ? value !== 1 : value !== 0)) out.push({ stat, op, value, source: src(label) });
    };
    let papers = 0;
    for (const node of content.research) {
      if (s.done[node.id] === undefined) continue;
      papers++;
      for (const spec of node.mods ?? []) if (content.byId.stats.has(spec.stat)) out.push(resolveMod({ ...spec, perLevel: false }, src(node.name)));
    }
    for (const track of content.researchTracks) {
      const lvl = trackLevel(s.trackXp[track.id] ?? 0, track);
      if (lvl <= 0) continue;
      for (const spec of track.mods) if (content.byId.stats.has(spec.stat)) out.push(resolveMod({ ...spec, perLevel: true }, src(`${track.name} Lv ${lvl}`), lvl));
    }
    add('research.papers', papers, 'Papers read');
    const rules = content.tuning.research;
    if (!rules) return out;
    const f = s.flows;
    add('insight.rate', f.insight, 'Researchers');
    add('insight.rate', f.experiments, 'Experiments on spare compute'); // [NEON]
    if (f.heads > 0) {
      add('insight.team', f.field, `Field maturity in ${Math.floor(f.year)}`); // [NEON]
      add('insight.team', f.heads ** rules.headExp, `${f.heads} researchers (n^${rules.headExp})`, 'mul');
      add('insight.team', f.team, 'Team size bonus', 'mul');
      add('insight.team', rules.utilFloor + (1 - rules.utilFloor) * f.u, `Compute need ${pct(f.u)} met`, 'mul');
      add('insight.team', rules.moraleBase + (rules.moraleSlope * f.morale) / 100, `Morale ${Math.round(f.morale)}`, 'mul');
      add('insight.team', f.mult, 'Research speed', 'mul');
    }
    add('research.access', f.access, 'Access dial');
    add('research.mult', f.speedup, `Engineer access ${pct(f.access)}`, 'mul');
    add('serve.internal', f.internal, `Engineer access ${pct(f.access)}`);
    add('research.leakRate', f.leak, `Engineer access ${pct(f.access)}`);
    return out;
  },

  commands: {
    /** Reads a paper: pays insight (more when ahead of history), applies its effects for good. */
    buy(ctx: Ctx, p: { node: Id }): CommandResult {
      const rules = ctx.content.tuning.research;
      if (!rules) return fail('No research rules');
      const node = ctx.content.byId.research.get(p.node);
      if (!node) return fail(`Unknown paper ${p.node}`);
      if (!isUnlocked(ctx.state, rules.hubUnlock)) return fail('Not unlocked yet');
      const status = nodeStatus(node, ctx.slice.done);
      if (status === 'done') return fail('Already read');
      if (status === 'locked') return fail('Read the papers it builds on first'); // [NEON]
      const cost = nodeCost(node, rules, yearOf(ctx.state, ctx.content));
      const have = ctx.state.resources[rules.insight] ?? 0;
      if (have < cost - 1e-9) return fail(`Not enough ${ctx.content.byId.resources.get(rules.insight)?.name ?? 'insight'}`);
      ctx.state.resources[rules.insight] = have - cost;
      ctx.slice.done[node.id] = ctx.state.time.day;
      ctx.state.flags[flagOf(node.id)] = true;
      ctx.log(`Read "${node.name}".`); // [NEON]
      ctx.markDirty();
      return { ok: true };
    },

    /** Sets the engineer access dial (0–1). */
    setAccess(ctx: Ctx, p: { a: number }): CommandResult {
      const rules = ctx.content.tuning.research;
      if (!rules) return fail('No research rules');
      if (!isUnlocked(ctx.state, rules.access.unlock)) return fail('Not unlocked yet');
      if (!Number.isFinite(p.a)) return fail('Access must be a number');
      ctx.slice.access = Math.min(1, Math.max(0, p.a));
      // Refresh the flows now so the dial's effects show even while paused.
      ctx.slice.flows = computeFlows(ctx.state, ctx.content, rules, ctx.slice.access, ctx.slice.active.id !== '', ctx.stat);
      ctx.markDirty();
      return { ok: true };
    },

    /** Starts one of the currently offered Era 1 experiments on the lab's GPU. */
    startExperiment(ctx: Ctx, p: { id: Id }): CommandResult {
      const rules = ctx.content.tuning.research;
      if (!rules) return fail('No research rules');
      if (splitLive(ctx.state, ctx.content)) return fail('Experiments run on the Research slice now'); // [NEON]
      if (ctx.slice.active.id) return fail('An experiment is already running'); // [NEON]
      const def = ctx.content.byId.experiments.get(p.id);
      if (!def) return fail(`Unknown experiment ${p.id}`);
      if (!ctx.slice.offered.includes(p.id)) return fail('That experiment is not on offer'); // [NEON]
      ctx.slice.active = { id: def.id, days: def.days, progress: 0 };
      ctx.slice.flows = computeFlows(ctx.state, ctx.content, rules, ctx.slice.access, true, ctx.stat);
      ctx.markDirty();
      return { ok: true };
    },

    /** Cancels the currently running picked experiment (loses its progress). */
    cancelExperiment(ctx: Ctx, _p: Record<string, never>): CommandResult {
      const rules = ctx.content.tuning.research;
      if (!rules) return fail('No research rules');
      if (!ctx.slice.active.id) return fail('No experiment running'); // [NEON]
      ctx.slice.active = emptyActive();
      ctx.slice.flows = computeFlows(ctx.state, ctx.content, rules, ctx.slice.access, false, ctx.stat);
      ctx.markDirty();
      return { ok: true };
    },

    /** Sets researcher % allocation across infinite tracks (single slider or full preset). */
    setTrackAlloc(ctx: Ctx, p: { track?: Id; share?: number; alloc?: Record<Id, number> }): CommandResult {
      const rules = ctx.content.tuning.research;
      if (!rules) return fail('No research rules');
      if (!isUnlocked(ctx.state, rules.hubUnlock)) return fail('Not unlocked yet');
      const open = openTracks(ctx.content, ctx.state).map((t) => t.id);
      if (open.length === 0) return fail('No research tracks open');
      if (p.alloc !== undefined) {
        const next: Record<Id, number> = {};
        for (const [id, v] of Object.entries(p.alloc)) {
          if (!open.includes(id)) continue;
          if (Number.isFinite(v) && v >= 0) next[id] = v;
        }
        ctx.slice.trackAlloc = normalizeTrackShares(next, open);
        ctx.markDirty();
        return { ok: true };
      }
      if (!p.track || !open.includes(p.track)) return fail('Unknown or locked research track');
      if (typeof p.share !== 'number' || !Number.isFinite(p.share)) return fail('Share must be a number');
      ctx.slice.trackAlloc = adjustTrackAlloc(ctx.slice.trackAlloc, open, p.track, p.share);
      ctx.markDirty();
      return { ok: true };
    },
  },
});
