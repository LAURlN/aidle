/**
 * Models: the lab's portfolio (areas, size tiers, focus, self-distillation).
 * M0 ships the schema, validation and stub formulas; training runs that create
 * models arrive in M1. Until then `register` is the only way in (dev panel, tests).
 */
import { defineSystem, type CommandResult, type SystemCtx } from '#engine/core/system.ts';
import { AREAS, SIZE_TIERS, type AreaId, type Id, type SizeTier } from '#engine/core/types.ts';
import { capability, distilledRunC, normaliseFocus } from './formula.ts';
import { initModels, type ModelsState } from './state.ts';

/** Commands annotate ctx explicitly: TS cannot infer it while also inferring the payload. */
type Ctx = SystemCtx<ModelsState>;

export type { ModelEntry, ModelsState, RivalModel } from './state.ts';

export interface RegisterModel {
  name: string;
  area: AreaId;
  size: SizeTier;
  focus: Record<Id, number>;
  /** Distil from this model instead of training from scratch. */
  teacher?: string;
  /** Run C for a trained model. Ignored for distilled ones. */
  runC?: number;
}

const fail = (reason: string): CommandResult => ({ ok: false, reason });

const RIVAL = { id: '', lab: '', name: '', capability: 0, price: 0 };

export const models = defineSystem({
  id: 'models',
  order: 50,
  init: (): ModelsState => initModels(),
  shapes: {
    list: { list: { id: '', name: '', area: 'text', size: 'mini', focus: {}, teacher: null, runC: 0, createdAt: 0 } },
    'list.*.focus': { map: 0 },
    ...Object.fromEntries(AREAS.map((a) => [`rivals.${a}`, { list: RIVAL }])),
  },

  commands: {
    register(ctx: Ctx, p: RegisterModel): CommandResult {
      if (!(AREAS as readonly string[]).includes(p.area)) return fail(`Unknown area ${p.area}`);
      if (!(SIZE_TIERS as readonly string[]).includes(p.size)) return fail(`Unknown size ${p.size}`);
      if (Object.keys(p.focus).some((f) => !ctx.content.byId.focus.has(f))) return fail('Unknown focus axis');
      const focus = normaliseFocus(p.focus);
      if (!focus) return fail('Allocate some focus');

      let runC = p.runC ?? 0;
      let teacher: string | null = null;
      if (p.teacher !== undefined) {
        const t = ctx.slice.list.find((m) => m.id === p.teacher);
        if (!t) return fail('Unknown teacher model');
        teacher = t.id;
        runC = distilledRunC(capability(t, ctx.content.byId.sizes));
      }
      if (!Number.isFinite(runC) || runC < 0) return fail('Invalid run C');

      ctx.slice.seq += 1;
      ctx.slice.list.push({ id: `m${ctx.slice.seq}`, name: p.name, area: p.area, size: p.size, focus, teacher, runC, createdAt: ctx.state.time.simSec });
      return { ok: true };
    },
  },
});
