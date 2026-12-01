/**
 * The Training hero (GDD §3.7, mockup C): the live loss curve of the running
 * pre-train, the dashed scaling-law forecast once `scaling_laws` is
 * researched, checkpoint pips, and a sample bubble whose tier follows the C
 * reached. The loss is display only: loss(C) = floor + scale × 10^(−slope(C − pivot)).
 */
import { simSecForDays } from '#engine/core/calendar.ts';
import type { Game } from '#engine/game.ts';
import { capToAiIndex, modelAiIndex } from '#engine/systems/models/bench.ts';
import { baseCapability, lossAt, runC, SEC_PER_DAY } from '#engine/systems/models/formula.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import css from './training.module.css';

const W = 320;
const H = 130;

/**
 * [name, area, progress, days left, forecast on, keep, algo, quality, penalty, rate0, days, real sec left, lab C, display AI Index, ...live C per checkpoint].
 * Empty name means nothing is pre-training.
 */
function chartView(g: Game): (string | number)[] {
  const t = g.content.tuning.models;
  const labC = g.stat('lab.c');
  const job = g.state.models.queue.find((j) => j.kind === 'pretrain' && j.startDay >= 0);
  const idleArea = g.state.models.list.at(-1)?.area ?? 'vision';
  if (!t || !job) {
    const liveModels = g.state.models.list.filter((m) => !m.retired);
    const bestAi = liveModels.reduce((best, m) => Math.max(best, modelAiIndex(g.content, g.state.models.bench, m)), -1);
    return ['', idleArea, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, labC, bestAi >= 0 ? Math.round(bestAi * 10) / 10 : -1];
  }
  const day = g.state.time.day;
  const left = Math.max(0, job.endDay - day);
  const p = job.days > 0 ? Math.min(1, (day - job.startDay) / job.days) : 0;
  const sec = simSecForDays(left, g.state.time.era, g.content.pacing.calendar) / g.state.clock.speed;
  const keep = job.yolo ? 1 : 1 - t.ablationShare;
  const forecast = g.state.flags[t.gates.forecastFlag] ? 1 : 0;
  const lastC = job.pts.at(-1);
  const liveAi = lastC !== undefined ? Math.round(capToAiIndex(g.content, g.state.models.bench, job.area, baseCapability(lastC, job.size, g.content.byId.sizes, job.paramsB), job.focus) * 10) / 10 : -1;
  // Round so the view only changes when the picture does.
  return [job.name, job.area, Math.round(p * 1000) / 1000, left, forecast, keep, job.algo, job.quality, job.penalty + job.spike, job.rate0, job.days, Math.ceil(sec), labC, liveAi, ...job.pts];
}

/** The sample for an area and C: the highest tier in that area at or below C. */
function sampleFor(g: Game, area: string, c: number): { prompt: string; text: string } | undefined {
  const all = g.content.tuning.models?.samples ?? [];
  const inArea = all.filter((s) => s.area === undefined || s.area === area);
  const list = inArea.length > 0 ? inArea : all;
  return list.filter((s) => s.minC <= c).at(-1) ?? list[0];
}

export function LossChart({ game: g }: { game: Game }) {
  const v = useView(chartView, [], shallowEq).value;
  const t = g.content.tuning.models;
  const [name, area, p, , forecastOn, keep, algo, quality, penalty, rate0, days, secLeft, labC, aiDisplay, ...pts] = v as [
    string,
    string,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    ...number[],
  ];
  if (!t) return null;
  const n = t.checkpoints;
  const live = pts.map((c, i) => ({ x: (i + 1) / n, c }));
  const forecastC = (x: number): number => runC(rate0 * x * days * SEC_PER_DAY, keep, algo, quality, penalty);
  const forecast = forecastOn && name ? Array.from({ length: n }, (_, i) => ({ x: (i + 1) / n, c: forecastC((i + 1) / n) })) : [];
  const nowC = live.at(-1)?.c ?? (labC > 0 ? labC : 0);
  const losses = [...live, ...forecast].map((q) => lossAt(t, q.c));
  const top = losses.length > 0 ? Math.max(...losses) : lossAt(t, 15);
  const bottom = losses.length > 0 ? Math.min(...losses) : lossAt(t, 18);
  const span = top - bottom || 1;
  const x = (f: number): number => f * W;
  const y = (loss: number): number => 6 + ((top - loss) / span) * (H - 12);
  const path = (list: { x: number; c: number }[]): string => list.map((q, i) => `${i === 0 ? 'M' : 'L'}${x(q.x).toFixed(1)},${y(lossAt(t, q.c)).toFixed(1)}`).join(' ');
  const last = live.at(-1);
  const gap = last && forecastOn ? (lossAt(t, last.c) - lossAt(t, forecastC(last.x))) / lossAt(t, forecastC(last.x)) : 0;
  const sample = sampleFor(g, area, nowC);
  const summary = name ? `${name}: ${fmt.pct(p)} done, loss ${lossAt(t, nowC).toFixed(2)}.` : 'No pre-training run is going.';

  return (
    <div class={css['hero']}>
      <header class={css['heroHead']}>
        <div>
          <h2>{name || 'No run going'}</h2>
          <p class={k['muted']}>
            {!name && (aiDisplay >= 0 ? `Best AI Index ${fmt.ai(aiDisplay)}. Queue a run below.` : 'Queue a run below to start the loss curve.')}
            {name && forecastOn !== 1 && (aiDisplay >= 0 ? `AI Index ${fmt.ai(aiDisplay)} so far` : 'Starting run…')}
            {name && forecastOn === 1 && !last && 'Starting run…'}
            {name && forecastOn === 1 && last && (
              <>
                Loss running <b data-tone={gap <= 0 ? 'good' : 'bad'}>{fmt.pct(Math.abs(gap))} {gap <= 0 ? 'under' : 'over'}</b> the scaling-law forecast
              </>
            )}
          </p>
        </div>
        <p class={css['progress']} aria-hidden={!name || undefined}>
          <b class={k['num']}>{name ? fmt.pct(p) : '—'}</b>
          <span class={k['muted']}>{name ? `${fmt.duration(secLeft)} left` : 'idle'}</span>
        </p>
      </header>
      <figure class={css['chart']}>
        {sample && (
          <div class={css['sample']}>
            <span class={css['sHead']}>
              Sample at loss <b class={k['num']}>{lossAt(t, nowC).toFixed(2)}</b>
            </span>
            <span class={css['sPrompt']}>{sample.prompt}</span>
            <span class={css['sText']}>{sample.text}</span>
          </div>
        )}
        <div class={css['plot']}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary}>
            {forecast.length > 0 && <path class={css['forecast']} d={path(forecast)} />}
            {live.length > 0 && <path class={css['live']} d={path(live)} />}
          </svg>
          {live.map((q, i) =>
            i % 5 === 4 || i === live.length - 1 ? <i key={i} class={css['pip']} style={{ left: `${q.x * 100}%`, top: `${(y(lossAt(t, q.c)) / H) * 100}%` }} aria-hidden="true" /> : null,
          )}
          <span class={css['yTop']}>{top.toFixed(2)}</span>
          <span class={css['yBottom']}>{bottom.toFixed(2)}</span>
        </div>
        <figcaption class={css['legend']}>
          <span>
            <i class={css['keyLive']} aria-hidden="true" /> loss
          </span>
          {forecastOn === 1 && (
            <span>
              <i class={css['keyForecast']} aria-hidden="true" /> scaling-law forecast
            </span>
          )}
          <span>day 0 → {days || 7}</span>
        </figcaption>
      </figure>
    </div>
  );
}
