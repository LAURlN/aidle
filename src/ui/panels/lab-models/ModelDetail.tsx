/**
 * Model details (inspector column or bottom sheet): the card, post-training
 * (RL) and distillation with a preview of what the run would do, retire, and
 * the model's reports. [NEON] copy is placeholder.
 */
import { useState } from 'preact/hooks';
import type { RlMethod } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { distillBase, rlOutcome, SEC_PER_DAY, smallerThan } from '#engine/systems/models/formula.ts';
import { MAX_MODEL_NAME } from '#engine/systems/models/index.ts';
import { ratePerJob, trainCompute } from '#engine/systems/models/training.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { ModelCard } from './ModelCard.tsx';
import css from './models.module.css';
import { ReportById } from './reports.tsx';

/** In-game days a job of `flop` FLOP takes at today's train compute ('—' with none). */
function daysFor(g: Game, flop: number): string {
  const t = g.content.tuning.models;
  if (!t) return '—';
  const rate = ratePerJob(trainCompute({ stat: (s) => g.stat(s), state: g.state, content: g.content }, t), 1);
  const d = Math.max(1, Math.round(flop / (rate * SEC_PER_DAY)));
  return rate > 0 ? `${d} ${d === 1 ? 'day' : 'days'}` : 'no compute';
}

/** [gain, hack share, days, method ceiling, '1' when the base is already at that ceiling] for an RL run on model `id`. */
function rlPreview(g: Game, id: string, method: string, intensity: string): string[] {
  const t = g.content.tuning.models;
  const m = g.state.models.list.find((x) => x.id === id);
  const def = t?.rlMethods.find((x) => x.id === method);
  const share = t?.intensities.find((x) => x.id === intensity)?.share ?? 0;
  if (!t || !m || !def) return [];
  const F = share * 10 ** m.base.runC;
  const r = rlOutcome(m, def, F, g.stat('safety.coverage') || 0, g.stat('rl.hackMult') || 1);
  return [fmt.cDelta(r.gain), fmt.pct(r.gain > 0 ? r.hack / r.gain : 0), daysFor(g, F), fmt.c(r.methodCeiling), r.gain < 0.005 ? '1' : ''];
}

function RlBox({ id }: { id: string }) {
  const t = game().content.tuning.models;
  const open: string[] = useView((g) => (t?.rlMethods ?? []).filter((m) => isUnlocked(g.state, m.unlock)).map((m) => m.id), [], shallowEq).value;
  const [method, setMethod] = useState('');
  const [intensity, setIntensity] = useState('standard');
  const pick = open.includes(method) ? method : (open[0] ?? '');
  const [gain, hack, days, ceiling, capped] = useView((g) => rlPreview(g, id, pick, intensity), [id, pick, intensity], shallowEq).value;
  if (!t || open.length === 0) return null;
  return (
    <section class={css['box']} aria-label="Post-training">
      <h4>Post-training</h4>
      <fieldset class={k['seg']} aria-label="Method">
        {open.map((m) => (
          <button key={m} type="button" aria-pressed={m === pick} onClick={() => setMethod(m)}>
            {t.rlMethods.find((x) => x.id === m)?.name}
          </button>
        ))}
      </fieldset>
      <fieldset class={k['seg']} aria-label="Intensity">
        {t.intensities.map((i) => (
          <button key={i.id} type="button" aria-pressed={i.id === intensity} onClick={() => setIntensity(i.id)}>
            {i.name}
          </button>
        ))}
      </fieldset>
      {gain !== undefined && !capped && (
        <p class={css['preview']}>
          Expected <b class={k['num']}>{gain}</b> on benchmarks, {hack} of it reward hacking, about {days}.
        </p>
      )}
      {capped && (
        <p class={css['preview']} data-tone="bad">
          <span aria-hidden="true">▼ </span>Already at this method's ceiling ({ceiling}). Try another method or a new base.
        </p>
      )}
      <button type="button" class={`${k['btn']} ${k['primary']}`} onClick={() => command('models/queueRun', { kind: 'rl', model: id, method: pick as RlMethod, intensity })}>
        Queue RL run
      </button>
    </section>
  );
}

function DistillBox({ id }: { id: string }) {
  const g0 = game();
  const t = g0.content.tuning.models;
  const v = useView(
    (g) => {
      const m = g.state.models.list.find((x) => x.id === id);
      if (!t || !m || !isUnlocked(g.state, t.gates.distill)) return [];
      return g.content.sizes.filter((s) => s.distillGap !== undefined && smallerThan(s.id, m.size)).flatMap((s) => [s.id, s.name, fmt.c(distillBase(m, s.id, g.content.byId.sizes) ?? 0)]);
    },
    [id],
    shallowEq,
  ).value;
  const [size, setSize] = useState('');
  const options: [string, string, string][] = [];
  for (let i = 0; i + 2 < v.length; i += 3) options.push([v[i]!, v[i + 1]!, v[i + 2]!]);
  const days = useView((g) => {
    const m = g.state.models.list.find((x) => x.id === id);
    return m && t ? daysFor(g, t.distill.costShare * 10 ** m.base.runC) : '';
  }, [id]).value;
  if (options.length === 0) return null;
  const pick = options.find((o) => o[0] === size) ?? options[0]!;
  return (
    <section class={css['box']} aria-label="Distillation">
      <h4>Distil a smaller model</h4>
      <fieldset class={k['seg']} aria-label="Student size">
        {options.map(([sid, name]) => (
          <button key={sid} type="button" aria-pressed={sid === pick[0]} onClick={() => setSize(sid)}>
            {name}
          </button>
        ))}
      </fieldset>
      <p class={css['preview']}>
        Student capability <b class={k['num']}>{pick[2]}</b>, about {days}. It won't raise Lab C.
      </p>
      <button type="button" class={k['btn']} onClick={() => command('models/queueRun', { kind: 'distill', teacher: id, size: pick[0] as 'mini' })}>
        Queue distillation
      </button>
    </section>
  );
}

/** Rename the model. The field starts empty, with the current name as its placeholder. */
function RenameBox({ id }: { id: string }) {
  const current = useView((g) => g.state.models.list.find((x) => x.id === id)?.name ?? '', [id]).value;
  const [draft, setDraft] = useState('');
  const next = draft.trim();
  const save = (e: Event): void => {
    e.preventDefault();
    if (next && next !== current && command('models/rename', { id, name: next }).ok) setDraft('');
  };
  return (
    <form class={`${css['box']} ${css['rename']}`} aria-label="Rename" onSubmit={save}>
      <label class={css['renameField']}>
        <span>Name</span>
        <input class={k['input']} value={draft} maxLength={MAX_MODEL_NAME} placeholder={current} autocomplete="off" spellcheck={false} onInput={(e) => setDraft(e.currentTarget.value)} data-testid="model-rename" />
      </label>
      <button type="submit" class={k['btn']} disabled={!next || next === current}>
        Rename
      </button>
    </form>
  );
}

export function ModelDetail({ id }: { id: string }) {
  const retired = useView((g) => g.state.models.list.find((x) => x.id === id)?.retired ?? true, [id]).value;
  const reports = useView((g) => g.state.models.reports.filter((r) => r.model === id).map((r) => r.id).toReversed(), [id], shallowEq).value;
  return (
    <div class={css['detail']} data-testid="model-detail">
      <ModelCard id={id} interactive={false} />
      <RenameBox id={id} />
      {!retired && <RlBox id={id} />}
      {!retired && <DistillBox id={id} />}
      {reports.map((r) => (
        <ReportById key={r} id={r} />
      ))}
      {!retired && (
        <button type="button" class={`${k['btn']} ${k['small']}`} onClick={() => command('models/retire', { id })}>
          Retire this model
        </button>
      )}
    </div>
  );
}
