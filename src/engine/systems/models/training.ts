/**
 * Training jobs (GDD §2.4–2.5, §3.7 Training): the queue, compute per job, the
 * dt-exact job loop and what a finished job makes.
 *
 * - Pre-training is time-boxed: it ends on `endDay` with the FLOP it gathered,
 *   so more compute mid-run means a better run, not a shorter one.
 * - RL and distillation end when they have their FLOP; `endDay` is the ETA.
 * - Each step is cut at every job end, so one long step equals many short ones.
 */
import type { Content, ModelsDef, RlMethodDef } from '#engine/core/content.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import type { AreaId } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { clampFinite } from '#shared/num.ts';
import { modelAiIndex } from './bench.ts';
import { ablationKeep, baseCapability, benchCap, closedShare, dataHave, dataNeed, dataPenalty, defaultHeadroomMult, distillBase, rlOutcome, runC, SEC_PER_DAY } from './formula.ts';
import { sizeProfile } from './params.ts';
import { distillReport, pushReport, rlReport, runReport } from './reports.ts';
import { barOf, leaderboard, YOU } from './rivals.ts';
import type { Job, ModelEntry, ModelsState } from './state.ts';

type Ctx = SystemCtx<ModelsState>;

/** Stats this file reads (writers: fleet, compute, research, data, world; stubs until they land). */
export const READS = {
  flops: 'compute.flops',
  splitTrain: 'split.alloc.train',
  accelerators: 'compute.accelerators',
  clusterCap: 'cluster.cap',
  algo: (area: string) => `algo.eff.${area}`,
  quality: 'data.quality',
  headroom: 'ceiling.headroom',
  hackMult: 'rl.hackMult',
  safety: 'safety.coverage',
  internal: 'serve.internal',
} as const;

/** Request flags from events (D18): roll back a loss spike, or push on through it. */
export const REQ = { rollback: 'req.models.rollback', pushOn: 'req.models.pushOn' } as const;

const NEVER = 1e9;

/** Synthetic tokens handed to the data system (D18; data consumes it). */
const REQ_SYNTH = 'req.data.synth';

const read = (ctx: Pick<Ctx, 'stat'>, id: string, fallback: number): number => clampFinite(ctx.stat(id), fallback);

/**
 * FLOP/s the train slice offers (`alloc`), all compute (`total`) and the most
 * one job can use (`capPerJob`, the cluster cap × achieved FLOP/s per card).
 */
export function trainCompute(ctx: Pick<Ctx, 'stat' | 'state' | 'content'>, t: ModelsDef): { alloc: number; total: number; capPerJob: number } {
  const total = Math.max(0, read(ctx, READS.flops, 0));
  // Before the Split a running job takes all compute (GDD §2.4; compute applies the same rule).
  const alloc = isUnlocked(ctx.state, t.gates.split) ? Math.max(0, read(ctx, READS.splitTrain, 0)) : total;
  const cards = read(ctx, READS.accelerators, 0);
  const cap = read(ctx, READS.clusterCap, Infinity);
  return { alloc, total, capPerJob: cards > 0 ? (total / cards) * Math.max(1, cap) : Infinity };
}

/** What `n` running jobs could use if given everything: the train slice's demand (not capped by its allocation). */
export const trainDemand = (c: { total: number; capPerJob: number }, n: number): number => (n > 0 ? Math.min(c.total, n * c.capPerJob) : 0);

/** FLOP/s each of `n` running jobs gets. */
export const ratePerJob = (c: { alloc: number; capPerJob: number }, n: number): number => (n > 0 ? Math.min(c.alloc / n, c.capPerJob) : 0);

export const concurrency = (ctx: Pick<Ctx, 'state'>, t: ModelsDef): number => (ctx.state.flags[t.gates.concurrencyFlag] ? 2 : 1);

export const running = (s: Readonly<ModelsState>): Job[] => s.queue.filter((j) => j.startDay >= 0);

const methodOf = (t: ModelsDef, id: string): RlMethodDef | undefined => t.rlMethods.find((m) => m.id === id);

/** Starts waiting jobs, oldest first, while there is a free slot. */
export function startJobs(ctx: Ctx, t: ModelsDef, day: number): void {
  const s = ctx.slice;
  const max = concurrency(ctx, t);
  const c = trainCompute(ctx, t);
  for (let n = running(s).length; n < max; n++) {
    const j = s.queue.find((x) => x.startDay < 0);
    if (!j) return;
    const rate = ratePerJob(c, n + 1);
    j.startDay = day;
    j.rate0 = rate;
    j.F = 0;
    j.offered = 0;
    if (j.kind === 'pretrain') startPretrain(ctx, t, j, rate);
    else if (j.kind !== 'synth') {
      const m = s.list.find((x) => x.id === j.model);
      const share = j.kind === 'rl' ? (t.intensities.find((i) => i.id === j.intensity)?.share ?? 0) : t.distill.costShare;
      j.target = share * 10 ** (m?.base.runC ?? 0);
    }
    j.endDay = j.kind === 'pretrain' ? day + j.days : eta(j, day, rate);
  }
}

const eta = (j: Job, day: number, rate: number): number => (rate > 0 ? day + Math.max(0, j.target - j.F) / (rate * SEC_PER_DAY) : day + NEVER);

/** Freezes algo, data quality and the data bill, and consumes fresh tokens (GDD §2.5). */
function startPretrain(ctx: Ctx, t: ModelsDef, j: Job, rate: number): void {
  const area = ctx.content.byId.areas.get(j.area);
  j.algo = Math.max(0, read(ctx, READS.algo(j.area), 1));
  j.quality = area?.data ? Math.max(0, read(ctx, READS.quality, 1)) : 1;
  j.target = rate * j.days * SEC_PER_DAY;
  j.need = area?.data ? dataNeed(t, j.target, sizeProfile(j.size, j.paramsB, ctx.content.byId.sizes).dataMult) : 0;
  const res = ctx.state.resources;
  const fresh = Math.max(0, res[t.freshData] ?? 0);
  const reused = Math.max(0, res[t.reusedData] ?? 0);
  j.penalty = dataPenalty(t, j.need, dataHave(t, fresh, reused));
  j.fresh = Math.min(fresh, j.need);
  j.reused = Math.min(reused, Math.max(0, j.need - j.fresh) / t.reusedWeight);
  if (j.fresh > 0 && t.freshData in res) {
    res[t.freshData] = fresh - j.fresh;
    // Consumed tokens become reused ones (GDD owner answer #5).
    if (t.reusedData in res) res[t.reusedData] = reused + j.fresh;
  }
}

/** C the job would reach with `F` FLOP. */
export const jobC = (t: ModelsDef, j: Job, F: number): number => runC(F, ablationKeep(t, j.yolo), j.algo, j.quality, j.penalty + j.spike);

/** Gathers FLOP for `days` at `rate` FLOP/s per job; samples the loss curve at checkpoints. */
function feed(t: ModelsDef, j: Job, from: number, days: number, rate: number, offered: number): void {
  const dF = rate * days * SEC_PER_DAY;
  if (j.kind === 'pretrain' && j.days > 0) {
    const p0 = (from - j.startDay) / j.days;
    const p1 = (from + days - j.startDay) / j.days;
    for (let k = j.pts.length + 1; k <= t.checkpoints && k / t.checkpoints <= p1 + 1e-9; k++) {
      const f = p1 > p0 ? (k / t.checkpoints - p0) / (p1 - p0) : 1;
      // Blend the run's seeded noise in linearly over the run; the dashed forecast stays at expected value.
      j.pts.push(jobC(t, j, j.F + dF * Math.min(1, Math.max(0, f))) + j.noise * (k / t.checkpoints));
    }
  }
  j.F += dF;
  j.offered += offered * days * SEC_PER_DAY;
}

const done = (j: Job, day: number): boolean => (j.kind === 'pretrain' ? day >= j.endDay - 1e-9 : j.F >= j.target * (1 - 1e-12));

/** Advances every running job by this step's in-game days, cutting the step at each job end. */
export function advanceJobs(ctx: Ctx, t: ModelsDef): void {
  const s = ctx.slice;
  const c = trainCompute(ctx, t);
  let day = ctx.state.time.day;
  let left = ctx.dtDays;
  startJobs(ctx, t, day);
  for (let guard = 0; guard < 32 && left > 1e-12; guard++) {
    const active = running(s);
    if (active.length === 0) break;
    const rate = ratePerJob(c, active.length);
    let step = left;
    for (const j of active) step = Math.min(step, j.kind === 'pretrain' ? j.endDay - day : rate > 0 ? (j.target - j.F) / (rate * SEC_PER_DAY) : left);
    step = Math.max(0, step);
    for (const j of active) feed(t, j, day, step, rate, c.alloc / active.length);
    day += step;
    left -= step;
    for (const j of active) {
      if (done(j, day)) finishJob(ctx, t, j, day);
      else if (j.kind !== 'pretrain') j.endDay = eta(j, day, rate);
    }
    startJobs(ctx, t, day);
  }
}

/** Event request flags (D18) for a running pre-train's loss spike. */
export function consumeRequests(ctx: Ctx): void {
  const flags = ctx.state.flags;
  const pre = running(ctx.slice).filter((j) => j.kind === 'pretrain');
  if (flags[REQ.rollback] !== undefined) {
    delete flags[REQ.rollback];
    // Lose 15 % of the progress: the FLOP and the days.
    for (const j of pre) {
      j.F *= 0.85;
      j.endDay += 0.15 * Math.max(0, Math.min(j.days, ctx.state.time.day - j.startDay));
    }
  }
  if (flags[REQ.pushOn] !== undefined) {
    delete flags[REQ.pushOn];
    for (const j of pre) if (ctx.rng.next() < 0.5) j.spike += 0.2;
  }
}

/** The bar for an area at a day: max(world standard, best rival) (rivals.ts). 0 without world-standard content or rivals. */
export const barAt = (ctx: Pick<Ctx, 'content' | 'slice'>, area: AreaId, day: number): number => barOf(ctx.content, ctx.slice, area, day);

type NewModel = Pick<ModelEntry, 'name' | 'area' | 'size' | 'focus' | 'teacher' | 'base' | 'day'> & { internal?: boolean; paramsB?: number };

export function addModel(ctx: Pick<Ctx, 'slice' | 'state'>, m: NewModel): ModelEntry {
  const s = ctx.slice;
  s.seq += 1;
  const entry: ModelEntry = {
    ...m,
    paramsB: m.paramsB ?? 0,
    id: `m${s.seq}`,
    post: [],
    createdAt: ctx.state.time.simSec,
    traits: { risk: 1, syco: 0 },
    internal: m.internal ?? false,
    internalReminded: 0,
    releasePriceClass: '',
    releasePrice: 0,
    retired: false,
  };
  s.list.push(entry);
  return entry;
}

function finishJob(ctx: Ctx, t: ModelsDef, j: Job, day: number): void {
  const s = ctx.slice;
  s.queue.splice(s.queue.indexOf(j), 1);
  const sizes = ctx.content.byId.sizes;
  const baseH = Math.max(0, read(ctx, READS.headroom, 0.8));
  let pauseImportant = false;
  if (j.kind === 'pretrain') {
    const c = jobC(t, j, j.F) + j.noise;
    const sp = sizeProfile(j.size, j.paramsB, sizes);
    const cap = baseCapability(c, j.size, sizes, j.paramsB);
    const mult = j.headroomMult > 0 ? j.headroomMult : defaultHeadroomMult(`m${s.seq + 1}`, t);
    const H = baseH * mult;
    const m = addModel(ctx, { name: j.name, area: j.area, size: j.size, paramsB: j.paramsB, focus: { ...j.focus }, teacher: null, base: { runC: c, ceiling: cap + H, dataTokens: j.fresh + j.reused, cap, headroom: H, headroomMult: mult, noise: j.noise }, day, internal: true });
    s.pendingReview = m.id;
    pauseImportant = true;
    const bar = barAt(ctx, j.area, day);
    const rank = 1 + leaderboard(s, j.area).filter((r) => r.lab !== YOU && r.bench > cap).length;
    pushReport(s, runReport(t, j, m, bar, rank, sp.capabilityOffset, day));
    const ai = modelAiIndex(ctx.content, s.bench, m);
    ctx.log(`${m.name} finished training (unreleased): AI Index ${ai.toFixed(1)}. Release, keep internal, or retire.`); // [NEON]
  } else if (j.kind === 'rl') {
    const m = s.list.find((x) => x.id === j.model);
    const method = methodOf(t, j.method);
    if (!m || !method) return;
    const safety = read(ctx, READS.safety, 0);
    const hackMult = read(ctx, READS.hackMult, 1);
    const before = closedShare(m);
    const prevRun = m.post.findLast((p) => p.method === method.id);
    const prevGain = prevRun ? prevRun.gain : -1;
    const expected = rlOutcome(m, method, j.F, safety, hackMult);
    const noiseMult = j.noise > 0 ? j.noise : 1;
    const gap = Math.max(0, expected.methodCeiling - benchCap(m));
    const gain = Math.min(gap, expected.gain * noiseMult);
    const hackRatio = expected.gain > 0 ? expected.hack / expected.gain : 0;
    const hack = Math.min(gain, gain * hackRatio);
    const r = { gain, hack, methodCeiling: expected.methodCeiling };
    const first = !prevRun;
    m.post.push({ method: method.id, compute: j.F, environments: 0, gain, rewardHack: hack, noise: noiseMult, at: ctx.state.time.simSec, day });
    if (first) m.traits.risk *= method.firstLayerRisk;
    m.traits.syco += method.sycoPerLayer;
    const next = rlOutcome(m, method, j.target, safety, hackMult).gain;
    pushReport(s, rlReport(j, m, r, before, next, prevGain, day));
    const ai = modelAiIndex(ctx.content, s.bench, m);
    ctx.log(`${m.name}: ${method.name} finished (AI Index ${ai.toFixed(1)}).`); // [NEON]
  } else if (j.kind === 'synth') {
    const tokens = j.F * (ctx.content.tuning.data?.synthetic.tokensPerFlop ?? 0);
    const prev = ctx.state.flags[REQ_SYNTH];
    ctx.state.flags[REQ_SYNTH] = (typeof prev === 'number' ? prev : 0) + tokens;
    ctx.log(`${j.name}: done.`); // [NEON]
  } else {
    const teacher = s.list.find((x) => x.id === j.model);
    const rawCap = teacher ? distillBase(teacher, j.size, sizes) : null;
    if (!teacher || rawCap === null) return;
    const cap = rawCap + j.noise;
    const gap = sizes.get(j.size)?.distillGap ?? 0;
    const head = teacher.base.headroom * t.distill.ceilingShare;
    const mult = teacher.base.headroomMult * t.distill.ceilingShare;
    // The student's own C: the teacher's run shifted by the gap (+ noise). It never raises lab C (teacher ≠ null).
    const m = addModel(ctx, { name: j.name, area: teacher.area, size: j.size, focus: { ...teacher.focus }, teacher: teacher.id, base: { runC: teacher.base.runC + gap + j.noise, ceiling: cap + head, dataTokens: 0, cap, headroom: head, headroomMult: mult, noise: j.noise }, day, internal: true });
    s.pendingReview = m.id;
    pauseImportant = true;
    pushReport(s, distillReport(j, m, teacher, day));
    const ai = modelAiIndex(ctx.content, s.bench, m);
    ctx.log(`${m.name} distilled from ${teacher.name} (unreleased): AI Index ${ai.toFixed(1)}.`); // [NEON]
  }
  ctx.markDirty();
  ctx.outbox.push({ type: 'toast', text: `${j.name}: training finished`, key: `run:${j.id}` }); // [NEON]
  ctx.requestPause(`${j.name} finished`, pauseImportant);
}

/** Backfills deterministic headroom multipliers on models loaded from saves predating random ceilings. */
export function repairModels(slice: ModelsState, content: Content): void {
  const t = content.tuning.models;
  const baseH = content.byId.stats.get(READS.headroom)?.base ?? 0.8;
  for (const m of slice.list) {
    if (m.base.headroomMult > 0) continue;
    const mult = t ? defaultHeadroomMult(m.id, t) : 1;
    m.base.headroomMult = mult;
    if (!(m.base.headroom > 0)) {
      m.base.headroom = baseH * mult;
      if (m.base.cap > 0 || m.base.runC > 0) m.base.ceiling = (m.base.cap || m.base.runC) + m.base.headroom;
    }
  }
}
