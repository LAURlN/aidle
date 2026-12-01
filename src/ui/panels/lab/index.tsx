/**
 * Lab hub panels (demo content). Frontier, Training and Models moved to
 * `lab-frontier`, `lab-training` and `lab-models` (S4); Evals stays a
 * placeholder until a later milestone.
 */
import k from '#ui/kit/kit.module.css';
import type { PanelComponents } from '../types.ts';

function Evals() {
  return <p class={`${k['card']} ${k['empty']}`}>Placeholder: model cards and evals arrive in a later milestone.</p>;
}

export const panels: PanelComponents = {
  lab_evals: Evals,
};
