/**
 * Models (GDD §3.7, decisions D19): the lab's portfolio, training (pre-training,
 * RL post-training, distillation), reports and rivals, one system in several
 * files. S4 ships training and the portfolio; S6 adds market/products files,
 * S7 rivals/bench files, each exporting handlers spread into `commands`.
 * Tuning lives in `content.tuning.models`; without it training is off.
 *
 * Stats read:    `compute.flops`, `compute.accelerators` (fleet), `split.alloc.train`
 *                (compute, after the Split; before it a job takes all compute), `cluster.cap`, `algo.eff.<area>`,
 *                `ceiling.headroom`, `rl.hackMult` (research), `data.quality` (data),
 *                `safety.coverage` (world). Resources: fresh and reused Data tokens.
 * Stats written: `lab.c`, `models.count`, `models.distilled`, `lab.bench.<area>`, `lab.bestReal.<area>`,
 *                `lab.benchGap.<area>`, `bar.<area>` (max of the world standard and the best rival),
 *                `train.demand` (what the jobs could use given all compute, capped
 *                only by the cluster cap), `train.jobs`, `train.yolo`, `safety.need` (train part),
 *                `train.dataNeed` (the next waiting text or image run's tokens, read by data).
 *                Rivals and benchmarks (rivals.ts, bench.ts): `rival.best.<area>`, `lab.rank.<area>`,
 *                `lab.no1Days.<area>`, `lab.leadAreas`, `lab.ii`, `bench.version`, `talent.pressure`, `field.era`.
 * Flags read:    `tuning.models.gates.*` (unlocks and research flags).
 * Request flags: `req.models.rollback`, `req.models.pushOn` (loss-spike event), `req.models.rivalBoost`,
 *                `req.models.playerLaunch` (rivals.ts); sets `req.data.synth` (tokens) when a synthetic-data job ends.
 * Market (market.ts, products.ts, S6): reads `split.alloc.serve`, `serve.eff`, `cost.hardware`, `cost.facilities`,
 *                `staff.product`, `incident.mult`, `finance.valuation`, `finance.creditLimit`, resource `hype`;
 *                writes `income.market`, `income.licensing`, `users.tokens`, `risk.incidentRate`, `market.share.text`,
 *                `market.*`, `hype.launchDelta`, product serving in `serve.demand` and `safety.need`; sets
 *                `req.world.{hypeDelta,heatDelta,boardDelta}` and `req.models.playerLaunch`; consumes `req.models.scandal`.
 */
import type { Content, ModelsDef } from '#engine/core/content.ts';
import type { CoreState } from '#engine/core/state.ts';
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import { AREAS, SIZE_TIERS, type AreaId, type Id, type Modifier, type RlMethod, type SizeTier } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { baseCapability, benchCap, dataNeed as needOf, distillBase, labC, normaliseFocus, realCap, sampleDistillNoise, sampleHeadroomMult, samplePretrainNoise, sampleRlMult, SEC_PER_DAY, smallerThan } from './formula.ts';
import { marketChanged, marketMods, marketTick, productCommands } from './products.ts';
import { addModel, advanceJobs, barAt, consumeRequests, ratePerJob, READS, repairModels, running, trainCompute, trainDemand } from './training.ts';
import { barLabel, fieldDue, playerSig, rivalPub, rivalsTick, seedRivalHistory } from './rivals.ts';
import { emptyFlows, initModels, JOB, MODEL, PRODUCT, PRODUCT_FLOW, REPORT, RIVAL, RIVAL_HISTORY, RL_RUN, SEG_FLOW, type Job, type ModelsFlows, type ModelsState } from './state.ts';

export type { BaseRun, Job, ModelEntry, ModelsState, Product, Report, RivalHistoryEntry, RivalModel, RlRun } from './state.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<ModelsState>;

export type QueueRun =
  | { kind: 'pretrain'; area: AreaId; days: number; size?: SizeTier; focus?: Record<Id, number>; yolo?: boolean; name?: string }
  | { kind: 'rl'; model: string; method: RlMethod; intensity: Id }
  | { kind: 'distill'; teacher: string; size: SizeTier; name?: string }
  | { kind: 'synth'; teacher: string; tokens: number };

/** Longest model name the player can give (queueRun and rename). */
export const MAX_MODEL_NAME = 40;

/** The name a pre-training run gets when the player leaves the field empty: area plus its nth model. [NEON] */
export const defaultModelName = (areaName: string, n: number): string => `${areaName} ${n}`;

/** The number in the default name of the next pre-training run in `area` (its models plus queued pre-training jobs, plus one). */
export function nextModelNumber(s: { list: readonly { area: string }[]; queue: readonly { area: string; kind: string }[] }, area: string): number {
  return s.list.filter((m) => m.area === area).length + s.queue.filter((j) => j.area === area && j.kind === 'pretrain').length + 1;
}

/** Dev and test path: put a model straight into the portfolio. */
export interface RegisterModel {
  name: string;
  area: AreaId;
  size: SizeTier;
  focus: Record<Id, number>;
  /** Distil from this model instead of pre-training from scratch. */
  teacher?: string;
  /** C of the pre-training run. Ignored for distilled models. */
  runC?: number;
  dataTokens?: number;
}

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const ok: CommandResult = { ok: true };
const oneOf = <T extends string>(list: readonly T[], x: string): x is T => (list as readonly string[]).includes(x);
const src = (label: string) => ({ kind: 'system', id: 'models', label }) as const;

/** Even focus over every axis: the default before sizes and focus unlock. */
const evenFocus = (c: Content): Record<Id, number> => Object.fromEntries(c.focus.map((f) => [f.id, 1 / c.focus.length]));

/** Area ids open for training now. */
export const openAreas = (ctx: Pick<Ctx, 'state' | 'content'>): AreaId[] => ctx.content.areas.filter((a) => isUnlocked(ctx.state, a.unlock)).map((a) => a.id);

/** Pre-training lengths open now. */
export const openLengths = (ctx: Pick<Ctx, 'state'>, t: ModelsDef): number[] => t.lengths.filter((l) => isUnlocked(ctx.state, l.unlock)).map((l) => l.days);

const newJob = (ctx: Ctx, fields: Partial<Job> & Pick<Job, 'kind' | 'name' | 'area' | 'size'>): Job => {
  ctx.slice.idSeq += 1;
  return { ...JOB, focus: {}, pts: [], ...fields, id: `j${ctx.slice.idSeq}` };
};

/** A synthetic-data job (GDD §5.8): FLOP = tokens ÷ tokensPerFlop; the teacher must be near the bar. */
function synthJob(ctx: Ctx, p: { teacher: string; tokens: number }): Job | string {
  const dd = ctx.content.tuning.data;
  const source = dd ? ctx.content.byId.dataSources.get(dd.synthetic.source) : undefined;
  if (!dd || !source || (source.when && !ctx.check(source.when))) return 'Synthetic data is not available'; // [NEON]
  if (!(Number.isFinite(p.tokens) && p.tokens > 0)) return 'Ask for some tokens'; // [NEON]
  const m = ctx.slice.list.find((x) => x.id === p.teacher && !x.retired);
  if (!m || !ctx.content.byId.areas.get(m.area)?.data) return 'Pick a text or image model'; // [NEON]
  if (benchCap(m) < (ctx.stat(`bar.${m.area}`) || 0) - dd.synthetic.teacherBarGap) return 'The teacher is too far below the bar'; // [NEON]
  return newJob(ctx, { kind: 'synth', name: `${m.name} · synthetic data`, area: m.area, size: m.size, model: m.id, need: p.tokens, target: p.tokens / dd.synthetic.tokensPerFlop }); // [NEON]
}

/** Validates a queue request and builds the job, or says why not. */
function buildJob(ctx: Ctx, t: ModelsDef, p: QueueRun): Job | string {
  const s = ctx.slice;
  if (!isUnlocked(ctx.state, t.gates.runs)) return 'Training runs are not open yet';
  if (s.queue.length >= t.maxQueue) return 'The queue is full';
  if (!(trainCompute(ctx, t).alloc > 0)) return 'No compute for training';
  if (p.kind === 'pretrain') {
    const area = ctx.content.byId.areas.get(p.area);
    if (!area || !openAreas(ctx).includes(p.area)) return 'That area is not open yet';
    if (!openLengths(ctx, t).includes(p.days)) return 'That run length is not available';
    const sizesOpen = isUnlocked(ctx.state, t.gates.sizesFocus);
    const focusOpen = isUnlocked(ctx.state, t.gates.focus ?? t.gates.sizesFocus);
    const size = sizesOpen ? (p.size ?? 'pro') : 'pro';
    if (!oneOf(SIZE_TIERS, size) || !ctx.content.byId.sizes.has(size)) return `Unknown size ${size}`;
    if (p.focus && Object.keys(p.focus).some((f) => !ctx.content.byId.focus.has(f))) return 'Unknown focus axis';
    const focus = focusOpen && p.focus ? normaliseFocus(p.focus) : evenFocus(ctx.content);
    if (!focus) return 'Allocate some focus';
    const n = nextModelNumber(s, p.area);
    if ((p.name?.trim().length ?? 0) > MAX_MODEL_NAME) return `Names are 1–${MAX_MODEL_NAME} characters`;
    const name = p.name?.trim() || defaultModelName(area.name, n);
    const yolo = p.yolo === true;
    return newJob(ctx, { kind: 'pretrain', name, area: p.area, size, focus, days: p.days, yolo, noise: samplePretrainNoise(ctx.rng, t, yolo), headroomMult: sampleHeadroomMult(ctx.rng, t) });
  }
  if (p.kind === 'rl') {
    const method = t.rlMethods.find((x) => x.id === p.method);
    if (!method || !isUnlocked(ctx.state, method.unlock)) return 'That method is not available';
    if (!t.intensities.some((i) => i.id === p.intensity)) return 'Unknown intensity';
    const m = s.list.find((x) => x.id === p.model && !x.retired);
    if (!m) return 'Unknown model';
    return newJob(ctx, { kind: 'rl', name: `${m.name} · ${method.name}`, area: m.area, size: m.size, model: m.id, method: method.id, intensity: p.intensity, noise: sampleRlMult(ctx.rng, t) });
  }
  if (p.kind === 'synth') return synthJob(ctx, p);
  if (!isUnlocked(ctx.state, t.gates.distill)) return 'Distillation is not available';
  const teacher = s.list.find((x) => x.id === p.teacher && !x.retired);
  if (!teacher) return 'Unknown teacher model';
  const size = ctx.content.byId.sizes.get(p.size);
  if (!size || size.distillGap === undefined || !smallerThan(p.size, teacher.size)) return 'The student must be a smaller size';
  if ((p.name?.trim().length ?? 0) > MAX_MODEL_NAME) return `Names are 1–${MAX_MODEL_NAME} characters`;
  return newJob(ctx, { kind: 'distill', name: p.name?.trim() || `${teacher.name} ${size.name}`, area: teacher.area, size: p.size, model: teacher.id, noise: sampleDistillNoise(ctx.rng, t) });
}

function queueRun(ctx: Ctx, p: QueueRun): CommandResult {
  const t = ctx.content.tuning.models;
  if (!t) return fail('No training rules');
  const job = buildJob(ctx, t, p);
  if (typeof job === 'string') return fail(job);
  ctx.slice.queue.push(job);
  if (job.kind === 'pretrain') {
    ctx.slice.lastCfg = { name: '', area: job.area, size: job.size, focus: { ...job.focus }, days: job.days, yolo: job.yolo };
    ctx.slice.hasLast = true;
  }
  ctx.markDirty();
  return ok;
}

/** Run autopilot (GDD §3.10): repeat the last run, or RL the newest base until enough headroom is closed. */
function autopilot(ctx: Ctx, t: ModelsDef): void {
  const s = ctx.slice;
  if (s.queue.length > 0 || !isUnlocked(ctx.state, t.gates.autopilot)) return;
  const method = t.rlMethods.findLast((m) => isUnlocked(ctx.state, m.unlock));
  const base = s.list.findLast((m) => !m.retired && m.teacher === null && m.area === s.lastCfg.area);
  if (s.autopilot.rlToClosed > 0 && method && base && benchCap(base) - base.base.cap < s.autopilot.rlToClosed * base.base.headroom * method.methodShare) {
    const mid = t.intensities[Math.floor(t.intensities.length / 2)];
    if (mid && queueRun(ctx, { kind: 'rl', model: base.id, method: method.id, intensity: mid.id }).ok) return;
  }
  if (s.autopilot.repeat && s.hasLast) queueRun(ctx, { kind: 'pretrain', ...s.lastCfg, name: '' });
}

function computeFlows(ctx: Ctx, t: ModelsDef, due: boolean): ModelsFlows {
  const c = trainCompute(ctx, t);
  const active = running(ctx.slice);
  const bar: Record<string, number> = {};
  for (const a of ctx.content.areas) bar[a.id] = barAt(ctx, a.id, ctx.state.time.day);
  const next = ctx.slice.queue.find((j) => j.startDay < 0 && j.kind === 'pretrain' && ctx.content.byId.areas.get(j.area)?.data);
  const dataNeed = next ? needOf(t, next.days * SEC_PER_DAY * ratePerJob(c, 1), ctx.content.byId.sizes.get(next.size)?.dataMult ?? 1) : 0;
  const raw = ctx.content.byId.stats.has(READS.internal) ? ctx.stat(READS.internal) : 0;
  const internal = Number.isFinite(raw) ? Math.max(0, raw) : 0;
  const r = ctx.content.tuning.rivals;
  const old = ctx.slice.flows;
  const pub = !r ? {} : due ? rivalPub(ctx.content, r, ctx.slice, ctx.state.time.day) : old.pub;
  const fieldSig = due ? playerSig(ctx.slice) : old.fieldSig;
  return { trainDemand: trainDemand(c, active.length), jobs: active.length, yolo: active.some((j) => j.yolo) ? 1 : 0, bar, dataNeed, internal, pub, fieldSig, market: old.market };
}

/** Rebuild stats only when a flow moves by more than 0.5 % (C-like values: 0.005). */
function flowsChanged(a: ModelsFlows, b: ModelsFlows): boolean {
  if (a.jobs !== b.jobs || a.yolo !== b.yolo) return true;
  if (Math.abs(a.dataNeed - b.dataNeed) > 0.005 * Math.max(a.dataNeed, b.dataNeed)) return true;
  if (Math.abs(a.internal - b.internal) > 0.005 * Math.max(a.internal, b.internal)) return true;
  if (Math.abs(a.trainDemand - b.trainDemand) > 0.005 * Math.max(Math.abs(a.trainDemand), Math.abs(b.trainDemand))) return true;
  if (Object.keys(b.pub).some((k) => a.pub[k] !== b.pub[k])) return true;
  return Object.keys(b.bar).some((k) => Math.abs((a.bar[k] ?? 0) - (b.bar[k] ?? 0)) > 0.005);
}

/** Breakdown labels for the stats rivals.ts publishes, by stat-id prefix. [NEON] */
const PUB_LABEL: [string, string][] = [
  ['rival.best.', 'Best rival release'],
  ['lab.rank.', 'Leaderboard rank'],
  ['lab.no1Days.', 'Days on top'],
  ['lab.leadAreas', 'Leaderboards you top'],
  ['lab.ii', 'Your best text model'],
  ['bench.version', 'Benchmark set changes'],
  ['talent.pressure', 'Rival releases poaching staff'],
];

function rivalMods(s: Readonly<ModelsState>): Modifier[] {
  const out: Modifier[] = Object.entries(s.flows.pub ?? {}).map(([stat, value]) => ({ stat, op: 'flat', value, source: src(PUB_LABEL.find(([p]) => stat.startsWith(p))?.[1] ?? 'Rivals') }));
  if (s.fieldEra > 0) out.push({ stat: 'field.era', op: 'flat', value: s.fieldEra, source: src('Where the field has got to') }); // [NEON]
  return out;
}

function portfolioMods(state: Readonly<CoreState>, s: Readonly<ModelsState>, content: Content): Modifier[] {
  const out: Modifier[] = [];
  const live = s.list.filter((m) => !m.retired);
  const best = s.list.filter((m) => m.teacher === null).reduce<(typeof s.list)[number] | undefined>((b, m) => (!b || m.base.runC > b.base.runC ? m : b), undefined);
  out.push({ stat: 'lab.c', op: 'flat', value: labC(s.list), source: src(best ? `Best run: ${best.name}` : 'No runs yet') }); // [NEON]
  out.push({ stat: 'models.count', op: 'flat', value: live.length, source: src('Models in the portfolio') }); // [NEON]
  const students = live.filter((m) => m.teacher !== null).length;
  if (students > 0 && content.byId.stats.has('models.distilled')) out.push({ stat: 'models.distilled', op: 'flat', value: students, source: src('Distilled models') }); // [NEON]
  for (const a of content.areas) {
    const inArea = live.filter((m) => m.area === a.id);
    const bar = s.flows.bar[a.id] ?? 0;
    if (bar > 0) out.push({ stat: `bar.${a.id}`, op: 'flat', value: bar, source: src(barLabel(content, s, a.id, state.time.day)) }); // [NEON]
    if (inArea.length === 0) continue;
    const top = inArea.reduce((b, m) => (benchCap(m) > benchCap(b) ? m : b));
    const real = Math.max(...inArea.map(realCap));
    out.push({ stat: `lab.bench.${a.id}`, op: 'flat', value: benchCap(top), source: src(top.name) });
    out.push({ stat: `lab.bestReal.${a.id}`, op: 'flat', value: real, source: src('Best real capability') }); // [NEON]
    if (bar > 0) {
      out.push({ stat: `lab.benchGap.${a.id}`, op: 'flat', value: benchCap(top), source: src(top.name) });
      out.push({ stat: `lab.benchGap.${a.id}`, op: 'flat', value: -bar, source: src('Minus the bar') }); // [NEON]
    }
  }
  return out;
}

export const models = defineSystem({
  id: 'models',
  order: 50,
  init: (): ModelsState => initModels(),
  shapes: {
    list: { list: MODEL },
    'list.*.focus': { map: 0 },
    'list.*.post': { list: RL_RUN },
    ...Object.fromEntries(AREAS.map((a) => [`rivals.${a}`, { list: RIVAL }])),
    rivalHistory: { list: RIVAL_HISTORY },
    queue: { list: JOB },
    'queue.*.focus': { map: 0 },
    'queue.*.pts': { list: 0 },
    reports: { list: REPORT },
    'reports.*.nums': { map: 0 },
    'lastCfg.focus': { map: 0 },
    'flows.bar': { map: 0 },
    'flows.pub': { map: 0 },
    rivalNext: { map: 0 },
    crown: { map: '' },
    crownDay: { map: 0 },
    'bench.on': { map: 0 },
    'bench.off': { map: 0 },
    products: { list: PRODUCT },
    firstLaunch: { map: 0 },
    'flows.market.products': { list: PRODUCT_FLOW },
    'flows.market.segs': { list: SEG_FLOW },
  },

  repair(slice, content) {
    seedRivalHistory(slice);
    repairModels(slice, content);
  },

  tick(ctx) {
    const t = ctx.content.tuning.models;
    const r = ctx.content.tuning.rivals;
    const due = r !== undefined && fieldDue(ctx);
    if (r && due && rivalsTick(ctx, r)) ctx.markDirty();
    if (!t) return;
    consumeRequests(ctx);
    advanceJobs(ctx, t);
    autopilot(ctx, t);
    const next = computeFlows(ctx, t, due);
    if (flowsChanged(ctx.slice.flows, next)) ctx.markDirty();
    ctx.slice.flows = next;
    // The market reads this tick's bar and engineers' demand, so it runs after them.
    const market = marketTick(ctx);
    if (marketChanged(next.market, market)) ctx.markDirty();
    ctx.slice.flows.market = market;
  },

  modifiers(state, s, content) {
    const f = s.flows ?? emptyFlows();
    const all: Modifier[] = [
      ...portfolioMods(state, s, content),
      ...rivalMods(s),
      ...marketMods(s, content),
      { stat: 'train.demand', op: 'flat', value: f.trainDemand, source: src(f.jobs > 1 ? `${f.jobs} jobs running` : 'Training job running') }, // [NEON]
      { stat: 'train.jobs', op: 'flat', value: f.jobs, source: src('Jobs running') }, // [NEON]
      { stat: 'train.yolo', op: 'flat', value: f.yolo, source: src('A YOLO run is going') }, // [NEON]
      { stat: 'safety.need', op: 'flat', value: 0.02 * f.trainDemand, source: src('2 % of training work') }, // [NEON]
      { stat: 'train.dataNeed', op: 'flat', value: f.dataNeed, source: src('Next queued run at today’s compute') }, // [NEON]
      // Engineer access (GDD §2.4): staff using the best model is serving work. S6 adds products' demand.
      { stat: 'serve.demand', op: 'flat', value: f.internal ?? 0, source: src('Engineers using the model') }, // [NEON]
    ];
    return all.filter((m) => content.byId.stats.has(m.stat) && m.value !== 0);
  },

  commands: {
    ...productCommands,
    queueRun,

    cancel(ctx: Ctx, p: { id: string }): CommandResult {
      const i = ctx.slice.queue.findIndex((j) => j.id === p.id);
      if (i < 0) return fail('No such job');
      const [j] = ctx.slice.queue.splice(i, 1);
      if (j && j.startDay >= 0) ctx.log(`Cancelled ${j.name}.`); // [NEON]
      ctx.markDirty();
      return ok;
    },

    /** Moves a job to a new place in the queue (running jobs keep running). */
    reorder(ctx: Ctx, p: { id: string; to: number }): CommandResult {
      const q = ctx.slice.queue;
      const i = q.findIndex((j) => j.id === p.id);
      if (i < 0 || !Number.isInteger(p.to)) return fail('No such job');
      const [j] = q.splice(i, 1);
      if (j) q.splice(Math.max(0, Math.min(q.length, p.to)), 0, j);
      return ok;
    },

    repeatLast(ctx: Ctx, _p: Record<string, never>): CommandResult {
      if (!ctx.slice.hasLast) return fail('No run to repeat yet');
      return queueRun(ctx, { kind: 'pretrain', ...ctx.slice.lastCfg, name: '' });
    },

    setAutopilot(ctx: Ctx, p: { repeat?: boolean; rlToClosed?: number }): CommandResult {
      const t = ctx.content.tuning.models;
      if (!t || !isUnlocked(ctx.state, t.gates.autopilot)) return fail('Not unlocked yet');
      if (p.rlToClosed !== undefined && !(p.rlToClosed >= 0 && p.rlToClosed <= 1)) return fail('Pick a share from 0 to 1');
      if (p.repeat !== undefined) ctx.slice.autopilot.repeat = p.repeat;
      if (p.rlToClosed !== undefined) ctx.slice.autopilot.rlToClosed = p.rlToClosed;
      return ok;
    },

    rename(ctx: Ctx, p: { id: string; name: string }): CommandResult {
      const m = ctx.slice.list.find((x) => x.id === p.id);
      const name = (p.name ?? '').trim();
      if (!m) return fail('Unknown model');
      if (name.length === 0 || name.length > MAX_MODEL_NAME) return fail(`Names are 1–${MAX_MODEL_NAME} characters`);
      m.name = name;
      return ok;
    },

    retire(ctx: Ctx, p: { id: string }): CommandResult {
      const m = ctx.slice.list.find((x) => x.id === p.id);
      if (!m || m.retired) return fail('Unknown model');
      m.retired = true;
      ctx.markDirty();
      return ok;
    },

    dismissReport(ctx: Ctx, _p: Record<string, never>): CommandResult {
      ctx.slice.unread = '';
      return ok;
    },

    register(ctx: Ctx, p: RegisterModel): CommandResult {
      if (!oneOf(AREAS, p.area)) return fail(`Unknown area ${String(p.area)}`);
      if (!oneOf(SIZE_TIERS, p.size)) return fail(`Unknown size ${String(p.size)}`);
      if (Object.keys(p.focus).some((f) => !ctx.content.byId.focus.has(f))) return fail('Unknown focus axis');
      const focus = normaliseFocus(p.focus);
      if (!focus) return fail('Allocate some focus');
      const sizes = ctx.content.byId.sizes;
      const tm = ctx.content.tuning.models;
      const baseH = tm ? Math.max(0, ctx.stat('ceiling.headroom') || 0.8) : 0.8;
      const day = ctx.state.time.day;
      if (p.teacher !== undefined) {
        const t = ctx.slice.list.find((m) => m.id === p.teacher);
        if (!t) return fail('Unknown teacher model');
        const cap = distillBase(t, p.size, sizes) ?? realCap(t);
        const share = tm?.distill.ceilingShare ?? 0.5;
        const head = t.base.headroom * share;
        const mult = t.base.headroomMult * share;
        addModel(ctx, { name: p.name, area: p.area, size: p.size, focus, teacher: t.id, base: { runC: t.base.runC + (cap - realCap(t)), ceiling: cap + head, dataTokens: 0, cap, headroom: head, headroomMult: mult, noise: 0 }, day });
      } else {
        const runC = p.runC ?? 0;
        if (!Number.isFinite(runC) || runC < 0) return fail('Invalid run C');
        const cap = baseCapability(runC, p.size, sizes);
        const mult = tm ? sampleHeadroomMult(ctx.rng, tm) : 1;
        const H = baseH * mult;
        addModel(ctx, { name: p.name, area: p.area, size: p.size, focus, teacher: null, base: { runC, ceiling: cap + H, dataTokens: p.dataTokens ?? 0, cap, headroom: H, headroomMult: mult, noise: 0 }, day });
      }
      ctx.markDirty();
      return ok;
    },
  },
});
