/**
 * The training queue (GDD §3.7): running and waiting jobs with progress, the
 * time left at today's speed, move-up and cancel. [NEON] copy is placeholder.
 */
import { simSecForDays } from '#engine/core/calendar.ts';
import type { Game } from '#engine/game.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { Meter } from '#ui/kit/Meter.tsx';
import css from './training.module.css';

const KIND: Record<string, string> = { pretrain: 'Pre-training', rl: 'Post-training', distill: 'Distillation' };

/** Per job: [id, name, kind line, progress 0..1 (2 dp), status text]. */
function queueView(g: Game): string[] {
  const day = g.state.time.day;
  const cal = g.content.pacing.calendar;
  return g.state.models.queue.flatMap((j) => {
    const started = j.startDay >= 0;
    const p = !started ? 0 : j.kind === 'pretrain' ? (day - j.startDay) / Math.max(1e-9, j.days) : j.target > 0 ? j.F / j.target : 0;
    const left = Math.max(0, j.endDay - day);
    const status = !started ? 'waiting' : left > 1e6 ? 'no compute' : `${fmt.duration(Math.ceil(simSecForDays(left, g.state.time.era, cal) / g.state.clock.speed))} left`;
    const kind = `${KIND[j.kind] ?? j.kind}${j.kind === 'pretrain' ? ` · ${j.days} d` : ''}${j.yolo ? ' · YOLO' : ''}`;
    return [j.id, j.name, kind, Math.min(1, p).toFixed(2), status];
  });
}

export function Queue() {
  const flat = useView(queueView, [], shallowEq).value;
  const rows: string[][] = [];
  for (let i = 0; i + 4 < flat.length; i += 5) rows.push(flat.slice(i, i + 5));
  if (rows.length === 0) return null;
  return (
    <section class={k['card']} aria-label="Training queue">
      <div class={k['cardHead']}>
        <h3>Queue</h3>
      </div>
      <ul class={css['queue']}>
        {rows.map(([id, name, kind, p, status], i) => (
          <li key={id}>
            <div class={css['qMain']}>
              <b>{name}</b>
              <span class={k['muted']}>{kind}</span>
            </div>
            <div class={css['qProg']}>
              <Meter value={Number(p)} label={`${name} progress`} />
              <span class={k['num']}>
                {fmt.pct(Number(p))} · {status}
              </span>
            </div>
            <div class={css['qActs']}>
              {i > 0 && status === 'waiting' && (
                <button type="button" class={`${k['btn']} ${k['small']}`} onClick={() => command('models/reorder', { id: id!, to: i - 1 })} aria-label={`Move ${name} up`}>
                  ↑
                </button>
              )}
              <button type="button" class={`${k['btn']} ${k['small']}`} onClick={() => command('models/cancel', { id: id! })} aria-label={`Cancel ${name}`}>
                Cancel
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
