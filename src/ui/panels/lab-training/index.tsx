/**
 * Lab › Training (GDD §3.7, mockup C): the live loss curve against the dashed
 * forecast with the model sample, the newest report, run planning and the
 * queue, and picked Era 1 experiments. The picker retires when the Split
 * arrives (GDD §2.8, §3.10): from then on experiments run on the Research
 * slice and only their insight line stays. [NEON] copy is placeholder.
 */
import { isUnlocked } from '#engine/core/unlocks.ts';
import { game, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { UnreadReport } from '../lab-models/reports.tsx';
import type { PanelComponents } from '../types.ts';
import { Experiments } from './Experiments.tsx';
import { LossChart } from './LossChart.tsx';
import { Queue } from './Queue.tsx';
import { RunConfig } from './RunConfig.tsx';
import css from './training.module.css';

function Training() {
  const g = game();
  const gate = g.content.tuning.models?.gates.runs;
  const runs = useView((gm) => (gate ? isUnlocked(gm.state, gate) : false), [gate]).value;
  return (
    <>
      {runs && (
        <section class={`${k['card']} ${css['heroCard']}`} aria-label="Training run">
          <LossChart game={g} />
        </section>
      )}
      <UnreadReport />
      {runs && <RunConfig />}
      <Queue />
      <Experiments />
    </>
  );
}

export const panels: PanelComponents = { lab_training: Training };
