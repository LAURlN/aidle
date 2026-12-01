/**
 * Details on demand: the same component is the desktop inspector column and
 * the bottom sheet on smaller screens (ui-ux.md §14). With nothing selected it
 * shows the next goal from the unlock schedule (the goal chip is the tutorial).
 */
import { simSecForDays } from '#engine/core/calendar.ts';
import { nextUnlock } from '#engine/core/unlocks.ts';
import { splitLive } from '#engine/systems/compute/split.ts';
import { experimentGpuFree, experimentPayout } from '#engine/systems/research/experiments.ts';
import { buyView, modText, sameBuyView } from '#ui/bridge/buyables.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import { buyNow } from '#ui/kit/BuyRow.tsx';
import k from '#ui/kit/kit.module.css';
import { Meter } from '#ui/kit/Meter.tsx';
import { QtyToggle } from '#ui/kit/QtyToggle.tsx';
import { ModelDetail } from '#ui/panels/lab-models/ModelDetail.tsx';
import { StatBreakdown } from '#ui/kit/StatBreakdown.tsx';
import css from './Inspector.module.css';
import { qty, selection } from './ui-state.ts';

function NextGoal() {
  const [name, hint, progress, blurb] = useView(
    (g) => {
      const next = nextUnlock(g.state, g.content);
      return next ? [next.name, g.describe(next.when), g.progress(next.when).toFixed(2), next.blurb ?? ''] : [];
    },
    [],
    shallowEq,
  ).value;
  if (name === undefined) return <p class={css['hint']}>Everything in this build is unlocked.</p>;
  return (
    <div class={css['goal']} data-testid="next-goal">
      <span class={css['kicker']}>Next</span>
      <b>{name}</b>
      <span class={css['hint']}>Requires: {hint}</span>
      <Meter value={Number(progress)} label={`Progress to ${name}`} />
      {blurb && <span class={css['hint']}>{blurb}</span>}
    </div>
  );
}

function BuyableDetail({ id }: { id: string }) {
  const g = game();
  const def = g.content.byId.buyables.get(id);
  const v = useView((gm) => buyView(gm, id, qty.value), [id], sameBuyView).value;
  if (!def) return null;
  const stats = [...new Set(def.mods.map((m) => m.stat))];
  return (
    <div class={css['detail']}>
      <h3>{def.name}</h3>
      {def.flavor && <p class={css['flavor']}>{def.flavor}</p>}
      <dl class={css['facts']}>
        <dt>Owned</dt>
        <dd>
          {v.owned}
          {def.maxLevel !== undefined && ` / ${def.maxLevel}`}
        </dd>
        <dt>Effect</dt>
        <dd>
          {def.mods.map((m) => modText(m, g.content)).join(' · ')}
          {def.maxLevel !== 1 && ' per level'}
        </dd>
        {v.status !== 'maxed' && (
          <>
            <dt>Cost ×{v.n}</dt>
            <dd class={k['num']}>{v.price}</dd>
          </>
        )}
        {v.eta && (
          <>
            <dt>Affordable</dt>
            <dd class={k['num']}>{v.eta}</dd>
          </>
        )}
      </dl>
      {v.status !== 'maxed' && (
        <div class={css['buy']}>
          <QtyToggle />
          <button type="button" class={`${k['btn']} ${k['primary']}`} disabled={v.status !== 'ready'} onClick={() => buyNow(id)}>
            Buy ×{v.n}
          </button>
        </div>
      )}
      {stats.map((s) => (
        <div key={s} class={css['why']}>
          <StatBreakdown stat={s} />
        </div>
      ))}
    </div>
  );
}

function ExperimentDetail({ id }: { id: string }) {
  const g = game();
  const def = g.content.byId.experiments.get(id);
  const [retiredFlag = '0', activeId = '', offeredFlag = '0', gpuFreeFlag = '1', eraStr = '1', speedStr = '1', yieldStr = '1'] = useView(
    (gm) => [
      splitLive(gm.state, gm.content) ? '1' : '0',
      gm.state.research.active.id,
      gm.state.research.offered.includes(id) ? '1' : '0',
      experimentGpuFree(gm.state, gm.content, (s) => gm.stat(s)) ? '1' : '0',
      String(gm.state.time.era),
      String(gm.state.clock.speed),
      String(gm.stat('experiment.yield')),
    ],
    [id],
    shallowEq,
  ).value;
  if (!def) return null;
  const retired = retiredFlag === '1';
  const isActive = activeId === id;
  const offered = offeredFlag === '1';
  const gpuFree = gpuFreeFlag === '1';
  const payout = experimentPayout(def, Number(yieldStr));
  const sec = Math.ceil(simSecForDays(def.days, Number(eraStr), g.content.pacing.calendar) / Math.max(1, Number(speedStr)));
  const status = retired ? 'Retired (Research slice)' : isActive ? (gpuFree ? '▸ Running' : '⏸ Waiting for GPU') : offered ? 'On offer' : 'Not currently offered';
  return (
    <div class={css['detail']}>
      <h3>{def.name}</h3>
      {def.summary && <p class={css['flavor']}>{def.summary}</p>}
      <dl class={css['facts']}>
        <dt>Duration</dt>
        <dd class={k['num']}>
          {fmt.num(def.days)} d ({fmt.duration(sec)})
        </dd>
        <dt>Payout</dt>
        <dd class={k['num']}>+✦ {fmt.num(payout)}</dd>
        <dt>Status</dt>
        <dd>{status}</dd>
      </dl>
      {!retired && isActive && (
        <div class={css['buy']}>
          <button type="button" class={k['btn']} onClick={() => command('research/cancelExperiment', {})}>
            Cancel
          </button>
        </div>
      )}
      {!retired && !isActive && offered && (
        <div class={css['buy']}>
          <button type="button" class={`${k['btn']} ${k['primary']}`} disabled={Boolean(activeId)} onClick={() => command('research/startExperiment', { id })}>
            Run experiment
          </button>
        </div>
      )}
      <div class={css['why']}>
        <StatBreakdown stat="experiment.yield" />
      </div>
    </div>
  );
}

export function Inspector() {
  const sel = selection.value;
  let body;
  if (!sel) body = <NextGoal />;
  else if (sel.kind === 'buyable') body = <BuyableDetail id={sel.id} />;
  else if (sel.kind === 'model') body = <ModelDetail id={sel.id} />;
  else if (sel.kind === 'experiment') body = <ExperimentDetail id={sel.id} />;
  else
    body = (
      <div class={css['why']}>
        <StatBreakdown stat={sel.id} />
      </div>
    );

  return (
    <section class={css['inspector']} aria-label="Inspector" data-testid="inspector">
      {sel && (
        <button type="button" class={css['clear']} onClick={() => (selection.value = null)}>
          ← Next goal
        </button>
      )}
      {body}
    </section>
  );
}
