/**
 * Models: the lab's portfolio (areas, size tiers, focus, self-distillation,
 * base + RL post-training stack). M0 ships the schema, validation and stub
 * formulas; real pre-training and RL runs arrive in M1. Until then these
 * commands are the only way in (dev panel, tests).
 */
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import { AREAS, RL_METHODS, SIZE_TIERS, type AreaId, type Id, type RlMethod, type SizeTier } from '#engine/core/types.ts';
import { capability, ceilingFor, distilledRunC, normaliseFocus, rlOutcome } from './formula.ts';
import { initModels, type ModelsState } from './state.ts';

export type { BaseRun, ModelEntry, ModelsState, RivalModel, RlRun } from './state.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<ModelsState>;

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

export interface PostTrain {
  modelId: string;
  method: RlMethod;
  /** RL compute in FLOP. */
  compute: number;
  environments?: number;
}

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const oneOf = <T extends string>(list: readonly T[], x: string): x is T => (list as readonly string[]).includes(x);

const RIVAL = { id: '', lab: '', name: '', capability: 0, price: 0 };
const MODEL = {
  id: '',
  name: '',
  area: 'text',
  size: 'mini',
  focus: {},
  teacher: null,
  base: { runC: 0, ceiling: 0, dataTokens: 0 },
  post: [],
  createdAt: 0,
};
const RL_RUN = { method: 'rlhf', compute: 0, environments: 0, gain: 0, rewardHack: 0, at: 0 };

export const models = defineSystem({
  id: 'models',
  order: 50,
  init: (): ModelsState => initModels(),
  shapes: {
    list: { list: MODEL },
    'list.*.focus': { map: 0 },
    'list.*.post': { list: RL_RUN },
    ...Object.fromEntries(AREAS.map((a) => [`rivals.${a}`, { list: RIVAL }])),
  },

  commands: {
    register(ctx: Ctx, p: RegisterModel): CommandResult {
      if (!oneOf(AREAS, p.area)) return fail(`Unknown area ${String(p.area)}`);
      if (!oneOf(SIZE_TIERS, p.size)) return fail(`Unknown size ${String(p.size)}`);
      if (Object.keys(p.focus).some((f) => !ctx.content.byId.focus.has(f))) return fail('Unknown focus axis');
      const focus = normaliseFocus(p.focus);
      if (!focus) return fail('Allocate some focus');

      const sizes = ctx.content.byId.sizes;
      let runC = p.runC ?? 0;
      let teacher: string | null = null;
      if (p.teacher !== undefined) {
        const t = ctx.slice.list.find((m) => m.id === p.teacher);
        if (!t) return fail('Unknown teacher model');
        teacher = t.id;
        runC = distilledRunC(capability(t, sizes));
      }
      if (!Number.isFinite(runC) || runC < 0) return fail('Invalid run C');

      ctx.slice.seq += 1;
      ctx.slice.list.push({
        id: `m${ctx.slice.seq}`,
        name: p.name,
        area: p.area,
        size: p.size,
        focus,
        teacher,
        base: { runC, ceiling: ceilingFor(runC, p.size, sizes), dataTokens: p.dataTokens ?? 0 },
        post: [],
        createdAt: ctx.state.time.simSec,
      });
      return { ok: true };
    },

    /** Appends one RL run to a model's post-training stack. */
    postTrain(ctx: Ctx, p: PostTrain): CommandResult {
      const m = ctx.slice.list.find((x) => x.id === p.modelId);
      if (!m) return fail('Unknown model');
      if (!oneOf(RL_METHODS, p.method)) return fail(`Unknown RL method ${String(p.method)}`);
      if (!(p.compute > 0) || !Number.isFinite(p.compute)) return fail('RL needs compute');
      const { gain, rewardHack } = rlOutcome(capability(m, ctx.content.byId.sizes), m.base.ceiling, m.base.runC, p.method, p.compute);
      m.post.push({ method: p.method, compute: p.compute, environments: p.environments ?? 0, gain, rewardHack, at: ctx.state.time.simSec });
      return { ok: true };
    },
  },
});
