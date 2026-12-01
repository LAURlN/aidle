/**
 * Lab › Training (GDD §3.7, mockup C): the live loss curve against the dashed
 * forecast with the model sample, the newest report, run planning and the
 * queue. The experiment tap and the demo Lab buyables stay here until S3
 * moves them. [NEON] copy is placeholder.
 */
import { isUnlocked } from '#engine/core/unlocks.ts';
import { game, useView } from '#ui/bridge/session.ts';
import { ActionButton } from '#ui/kit/ActionButton.tsx';
import { BuyList } from '#ui/kit/BuyList.tsx';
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
  if (!g.content.byId.actions.has('run_experiment')) return null;
  return (
    <section class={`${k['card']} ${css['experiments']}`} aria-label="Experiments">
      <ActionButton id="run_experiment" />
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
      {g.content.byId.panels.has('lab_training') && <BuyList panel="lab_training" title="Lab" />}
    </>
  );
}

export const panels: PanelComponents = { lab_training: Training };
