/**
 * Lab › Models (GDD §3.7 Portfolio): one card per model, newest first. Tapping
 * a card opens its details (inspector or sheet) with post-training,
 * distillation and its reports. [NEON] copy is placeholder.
 */
import { isUnlocked } from '#engine/core/unlocks.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import type { PanelComponents } from '../types.ts';
import { ModelCard } from './ModelCard.tsx';
import css from './models.module.css';

function Models() {
  const ids = useView((g) => g.state.models.list.map((m) => m.id).toReversed(), [], shallowEq).value;
  const rlOpen = useView((g) => (g.content.tuning.models?.rlMethods ?? []).some((m) => isUnlocked(g.state, m.unlock)), []).value;
  if (ids.length === 0) return <p class={`${k['card']} ${k['empty']}`}>No models yet. Finish a training run first.</p>;
  return (
    <section aria-label="Portfolio" class={css['list']}>
      {rlOpen && (
        <p class={css['legend']}>
          <span>
            <i class={css['keyBase']} aria-hidden="true" /> base
          </span>
          <span>
            <i class={css['keyLayer']} aria-hidden="true" /> RL layer
          </span>
          <span>
            <i class={css['keyHack']} aria-hidden="true" /> reward hacking
          </span>
        </p>
      )}
      {ids.map((id) => (
        <ModelCard key={id} id={id} />
      ))}
    </section>
  );
}

export const panels: PanelComponents = { lab_models: Models };
