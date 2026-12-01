/**
 * Lab › Training › Experiments (GDD §2.8, §3.5, §4.1): pick one of 2–3 Era 1
 * experiments to run on the lab's GPU. Pauses automatically while a training
 * job uses the GPU, and retires to the Research slice when the Split arrives.
 * Tapping a row opens its details; the button starts or cancels it.
 *
 * [NEON] every label and status string in this file is a placeholder.
 */
import { simSecForDays } from '#engine/core/calendar.ts';
import { splitLive } from '#engine/systems/compute/split.ts';
import { experimentGpuFree, experimentPayout } from '#engine/systems/research/experiments.ts';
import { select } from '#ui/app/ui-state.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { Meter } from '#ui/kit/Meter.tsx';
import { StatTile } from '#ui/kit/StatTile.tsx';
import css from './experiments.module.css';

export function Experiments() {
  const g = game();
  const [retiredFlag = '0', activeId = '', activeDaysStr = '0', activeProgStr = '0', gpuFreeFlag = '1', eraStr = '1', speedStr = '1', yieldStr = '1', ...offeredIds] = useView(
    (gm) => {
      const retired = splitLive(gm.state, gm.content);
      const a = gm.state.research.active;
      const free = experimentGpuFree(gm.state, gm.content, (id) => gm.stat(id));
      const y = gm.stat('experiment.yield');
      return [
        retired ? '1' : '0',
        a.id,
        a.days.toFixed(2),
        a.progress.toFixed(2),
        free ? '1' : '0',
        String(gm.state.time.era),
        String(gm.state.clock.speed),
        Number.isFinite(y) ? y.toFixed(4) : '1',
        ...gm.state.research.offered,
      ];
    },
    [],
    shallowEq,
  ).value;

  if (g.content.experiments.length === 0) return null;

  const retired = retiredFlag === '1';
  const era = Number(eraStr);
  const speed = Math.max(1, Number(speedStr));
  const yieldMult = Number(yieldStr);
  const gpuFree = gpuFreeFlag === '1';
  const cal = g.content.pacing.calendar;

  if (retired) {
    return (
      <section class={k['card']} aria-label="Experiments" data-testid="experiments">
        <div class={k['cardHead']}>
          <h3>Experiments</h3>
          <span class={k['muted']}>Research slice</span>
        </div>
        <div class={css['retiredBody']}>
          <p class={k['muted']}>Experiments now run on the Research slice.</p>
          <div class={css['tiles']}>
            <StatTile stat="insight.rate" label="Insight" rate />
          </div>
        </div>
      </section>
    );
  }

  const activeDef = activeId ? g.content.byId.experiments.get(activeId) : undefined;
  const activeDays = Number(activeDaysStr);
  const activeProg = Number(activeProgStr);
  const activeLeft = Math.max(0, activeDays - activeProg);
  const activePct = activeDays > 0 ? Math.min(1, activeProg / activeDays) : 0;
  const activePctLabel = Math.round(activePct * 100) / 100;
  const activePayout = activeDef ? experimentPayout(activeDef, yieldMult) : 0;
  const activeSecLeft = Math.ceil(simSecForDays(activeLeft, era, cal) / speed);

  const offered = offeredIds.flatMap((id) => {
    const def = g.content.byId.experiments.get(id);
    return def ? [def] : [];
  });

  return (
    <section class={k['card']} aria-label="Experiments" data-testid="experiments">
      <div class={k['cardHead']}>
        <h3>Experiments</h3>
        <span class={k['muted']}>Pick one · runs on free GPU</span>
      </div>

      {activeDef && (
        <div class={css['active']} data-state={gpuFree ? 'running' : 'waiting'} data-testid="experiment-active">
          <div class={css['activeTop']}>
            <button
              type="button"
              class={css['activeInfo']}
              onClick={() => select({ kind: 'experiment', id: activeDef.id })}
              aria-label={`${activeDef.name} details`}
            >
              <b>{activeDef.name}</b>
              <span class={css['badge']} data-state={gpuFree ? 'running' : 'waiting'}>
                {gpuFree ? '▸ Running' : '⏸ Waiting for GPU'}
              </span>
            </button>
            <button
              type="button"
              class={`${k['btn']} ${k['small']} ${css['cancelBtn']}`}
              data-testid="experiment-cancel"
              onClick={() => command('research/cancelExperiment', {})}
              aria-label={`Cancel ${activeDef.name}`}
            >
              Cancel
            </button>
          </div>
          <Meter value={activePct} label={`${activeDef.name} progress`} />
          <div class={`${css['activeMeta']} ${k['num']}`}>
            <span>
              {fmt.pct(activePctLabel)} ·{' '}
              {gpuFree
                ? `${fmt.num(activeLeft)} d left (${fmt.duration(activeSecLeft)})`
                : `${fmt.num(activeLeft)} d left · paused for training`}
            </span>
            <span class={css['payout']}>+✦ {fmt.num(activePayout)}</span>
          </div>
        </div>
      )}

      <ul class={css['list']} aria-label="Offered experiments">
        {offered.map((def) => {
          const payout = experimentPayout(def, yieldMult);
          const sec = Math.ceil(simSecForDays(def.days, era, cal) / speed);
          const isRunning = activeId === def.id;
          return (
            <li key={def.id} class={css['row']} data-testid={`experiment-${def.id}`} data-active={isRunning ? 'true' : undefined}>
              <button
                type="button"
                class={css['info']}
                onClick={() => select({ kind: 'experiment', id: def.id })}
                aria-label={`${def.name}: ${fmt.num(def.days)} days, +${fmt.num(payout)} insight. Details`}
              >
                <span class={css['name']}>{def.name}</span>
                {def.summary && <span class={css['summary']}>{def.summary}</span>}
                <span class={`${css['meta']} ${k['num']}`}>
                  {fmt.num(def.days)} d ({fmt.duration(sec)}) · +✦ {fmt.num(payout)}
                </span>
              </button>
              <div class={css['act']}>
                {isRunning ? (
                  <span class={css['runningTag']} data-state={gpuFree ? 'running' : 'waiting'}>
                    {gpuFree ? '▸ Active' : '⏸ Queued'}
                  </span>
                ) : (
                  <button
                    type="button"
                    class={`${k['btn']} ${k['primary']} ${css['runBtn']}`}
                    data-testid={`experiment-start-${def.id}`}
                    disabled={Boolean(activeId)}
                    onClick={() => command('research/startExperiment', { id: def.id })}
                    aria-label={`Run ${def.name} for +${fmt.num(payout)} insight`}
                  >
                    Run
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div class={css['footer']}>
        <StatTile stat="insight.rate" label="Insight" rate />
        <StatTile stat="experiment.yield" label="Experiment yield" />
      </div>
    </section>
  );
}
