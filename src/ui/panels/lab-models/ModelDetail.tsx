/**
 * Model details (inspector column or bottom sheet): the card, post-training
 * (RL) and distillation shortcuts reusing the shared planner forms, retire, and
 * the model's reports. [NEON] copy is placeholder.
 */
import { useState } from 'preact/hooks';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { smallerThan } from '#engine/systems/models/formula.ts';
import { MAX_MODEL_NAME } from '#engine/systems/models/index.ts';
import { command } from '#ui/bridge/command.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { DistillRunForm, RlRunForm } from '../lab-training/PostTrainForm.tsx';
import { ModelCard } from './ModelCard.tsx';
import css from './models.module.css';
import { ReleaseBox } from './ReleaseBox.tsx';
import { ReportById } from './reports.tsx';

function RlBox({ id }: { id: string }) {
  const t = game().content.tuning.models;
  const open = useView((g) => (t?.rlMethods ?? []).some((m) => isUnlocked(g.state, m.unlock)), []).value;
  if (!t || !open) return null;
  return (
    <section class={css['box']} aria-label="Post-training">
      <h4>Post-training</h4>
      <RlRunForm modelId={id} />
    </section>
  );
}

function DistillBox({ id }: { id: string }) {
  const t = game().content.tuning.models;
  const canDistill = useView(
    (g) => {
      const m = g.state.models.list.find((x) => x.id === id);
      return Boolean(t && m && isUnlocked(g.state, t.gates.distill) && g.content.sizes.some((s) => s.distillGap !== undefined && smallerThan(s.id, m.size)));
    },
    [id],
  ).value;
  if (!canDistill) return null;
  return (
    <section class={css['box']} aria-label="Distillation">
      <h4>Distil a smaller model</h4>
      <DistillRunForm teacherId={id} />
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
      {!retired && <ReleaseBox key={id} id={id} />}
      <RenameBox key={id} id={id} />
      {!retired && <RlBox key={id} id={id} />}
      {!retired && <DistillBox key={id} id={id} />}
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
