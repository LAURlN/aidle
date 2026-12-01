/**
 * Lab › Training (GDD §3.7, mockup C): the live loss curve against the dashed
 * forecast with the model sample, the newest report, run planning and the
 * queue, and the experiment tap. The tap retires when the Split arrives
 * (GDD §2.8, §3.10): from then on experiments run on the Research slice and
 * only their line stays. [NEON] copy is placeholder.
 */
import { isUnlocked } from '#engine/core/unlocks.ts';
import { game, useView } from '#ui/bridge/session.ts';
import { ActionButton } from '#ui/kit/ActionButton.tsx';
import k from '#ui/kit/kit.module.css';
import { StatTile } from '#ui/kit/StatTile.tsx';
import { UnreadReport } from '../lab-models/reports.tsx';
import type { PanelComponents } from '../types.ts';
import { LossChart } from './LossChart.tsx';
import { Queue } from './Queue.tsx';
import { RunConfig } from './RunConfig.tsx';
import css from './training.module.css';

function Experiments() {
  const g = game();
  const split = g.content.tuning.compute?.splitUnlock;
  const retired = useView((gm) => (split ? isUnlocked(gm.state, split) : false), [split]).value;
  if (!g.content.byId.actions.has('run_experiment')) return null;
  return (
    <section class={`${k['card']} ${css['experiments']}`} aria-label="Experiments">
      {!retired && <ActionButton id="run_experiment" />}
      <div class={css['tiles']}>
        <StatTile stat="insight.rate" label="Insight" rate />
        <StatTile stat="experiment.yield" />
      </div>
    </section>
  );
}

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
