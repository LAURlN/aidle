/**
 * Lab › Frontier (GDD §3.7 Portfolio, mockup C): the all-time C curve. Your
 * lab's best run as a step line over the calendar, each run as a dot
 * (distilled students hollow), the world standard per open area dashed, the
 * running pre-train's projected C ahead, and open funding promises as bars.
 * The side list ranks your best model against each rival lab's best (S7). [NEON] copy is placeholder.
 */
import { yearAtDay } from '#engine/core/calendar.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { benchCap, worldAt } from '#engine/systems/models/formula.ts';
import type { RivalModel } from '#engine/systems/models/index.ts';
import { jobC } from '#engine/systems/models/training.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatBreakdown } from '#ui/kit/StatBreakdown.tsx';
import { Tip } from '#ui/kit/Tip.tsx';
import type { PanelComponents } from '../types.ts';
import css from './frontier.module.css';

const W = 400;
const H = 200;
const r2 = (x: number): number => Math.round(x * 100) / 100;

interface FrontierData {
  now: number;
  runs: { year: number; c: number; distilled: boolean; name: string }[];
  world: { area: string; name: string; pts: [number, number][] }[];
  ahead: { year: number; c: number; name: string } | null;
  promises: { bar: number; due: number }[];
  board: { name: string; who: string; c: number; you: boolean }[];
  labC: number;
}

function frontierData(g: Game): FrontierData {
  const cal = g.content.pacing.calendar;
  const now = r2(yearAtDay(g.state.time.day, cal));
  const list = g.state.models.list;
  const runs = list.map((m) => ({ year: r2(yearAtDay(m.day, cal)), c: r2(m.base.runC), distilled: m.teacher !== null, name: m.name }));
  const world = g.content.areas
    .filter((a) => isUnlocked(g.state, a.unlock) && g.content.byId.worldStandard.has(a.id))
    .map((a) => ({ area: a.id, name: a.name, pts: g.content.byId.worldStandard.get(a.id)?.points ?? [] }));
  const t = g.content.tuning.models;
  const job = g.state.models.queue.find((j) => j.kind === 'pretrain' && j.startDay >= 0);
  const ahead = t && job && job.rate0 > 0 ? { year: r2(yearAtDay(job.endDay, cal)), c: r2(jobC(t, job, job.target)), name: job.name } : null;
  // Funding promises are a benchmark bar (comparable with C) due by a day (finance, S1).
  const promises = g.state.finance.rounds.filter((r) => r.status === 'open').map((r) => ({ bar: r2(r.bar), due: r2(yearAtDay(r.dueDay, cal)) }));
  const lab = g.state.info.labName;
  const live = list.filter((m) => !m.retired);
  const best = live.reduce<(typeof live)[number] | undefined>((b, m) => (!b || benchCap(m) > benchCap(b) ? m : b), undefined);
  // Each rival lab's best release in any area, on the same benchmark scale as yours.
  const top = new Map<string, RivalModel>();
  for (const r of Object.values(g.state.models.rivals).flat()) if (!(r.bench <= (top.get(r.lab)?.bench ?? -Infinity))) top.set(r.lab, r);
  const board = [
    ...(best ? [{ name: lab, who: best.name, c: r2(benchCap(best)), you: true }] : []),
    ...[...top.values()].map((r) => ({ name: g.content.byId.rivals.get(r.lab)?.name ?? r.lab, who: r.name, c: r2(r.bench), you: false })),
  ].toSorted((a, b) => b.c - a.c);
  return { now, runs, world, ahead, promises, board, labC: g.stat('lab.c') };
}

function Chart({ d }: { d: FrontierData }) {
  const start = d.runs.length > 0 ? Math.min(Math.floor(d.runs[0]!.year), Math.floor(d.now)) : Math.floor(d.now);
  // At least two calendar years wide, so an early lab's runs don't pile up at one edge.
  const end = Math.max(start + 2, d.now + 0.5, d.ahead?.year ?? 0, ...d.promises.map((p) => p.due)) + 0.1;
  const worldAtNow = d.world.flatMap((w) => [worldAt(w.pts, start), worldAt(w.pts, d.now), worldAt(w.pts, end)]);
  const cs = [...d.runs.map((r) => r.c), d.ahead?.c ?? Number.NaN, ...d.promises.map((p) => p.bar), ...worldAtNow].filter(Number.isFinite);
  const lo = cs.length > 0 ? Math.floor(Math.min(...cs) - 0.3) : 15;
  const hi = cs.length > 0 ? Math.ceil(Math.max(...cs) + 0.3) : 20;
  const x = (yr: number): number => ((yr - start) / (end - start)) * W;
  const y = (c: number): number => H - ((c - lo) / (hi - lo || 1)) * H;
  // Your frontier: the running best non-distilled run, held flat until today.
  let best = -Infinity;
  const steps: string[] = [];
  for (const r of d.runs.filter((q) => !q.distilled).toSorted((a, b) => a.year - b.year)) {
    if (r.c <= best) continue;
    steps.push(steps.length === 0 ? `M${x(r.year).toFixed(1)},${y(r.c).toFixed(1)}` : `H${x(r.year).toFixed(1)} V${y(r.c).toFixed(1)}`);
    best = r.c;
  }
  if (steps.length > 0) steps.push(`H${x(d.now).toFixed(1)}`);
  const years = Array.from({ length: Math.floor(end) - Math.ceil(start) + 1 }, (_, i) => Math.ceil(start) + i);
  const ticksC = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const summary = `Lab C over time: best ${Number.isFinite(best) ? fmt.c(best) : 'none yet'}, ${d.runs.length} runs.`;
  const pct = (v: number, of: number): string => `${(v / of) * 100}%`;
  return (
    <figure class={css['chart']}>
      <div class={css['plot']}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary}>
          {ticksC.map((c) => (
            <line key={c} class={css['grid']} x1="0" x2={W} y1={y(c)} y2={y(c)} />
          ))}
          <rect class={css['aheadBand']} x={x(d.now)} y="0" width={Math.max(0, W - x(d.now))} height={H} />
          <line class={css['nowLine']} x1={x(d.now)} x2={x(d.now)} y1="0" y2={H} />
          {d.world.map((w) => (
            <path key={w.area} class={css['world']} d={Array.from({ length: 41 }, (_, i) => start + ((end - start) * i) / 40).map((yr, i) => `${i === 0 ? 'M' : 'L'}${x(yr).toFixed(1)},${y(worldAt(w.pts, yr)).toFixed(1)}`).join(' ')} />
          ))}
          {d.promises.map((p, i) => (
            <line key={i} class={css['promise']} x1={x(d.now)} x2={x(p.due)} y1={y(p.bar)} y2={y(p.bar)} />
          ))}
          {steps.length > 0 && <path class={css['you']} d={steps.join(' ')} />}
          {d.ahead && Number.isFinite(best) && <path class={css['ahead']} d={`M${x(d.now)},${y(best)} L${x(d.ahead.year)},${y(d.ahead.c)}`} />}
        </svg>
        {d.runs.map((r, i) => (
          <i key={i} class={css['dot']} data-distilled={r.distilled || undefined} style={{ left: pct(x(r.year), W), top: pct(y(r.c), H) }} title={`${r.name}: C ${fmt.c(r.c)}`} aria-hidden="true" />
        ))}
        {d.ahead && (
          <span class={css['aheadLabel']} style={{ left: pct(x(d.ahead.year), W), top: pct(y(d.ahead.c), H) }}>
            {d.ahead.name} → {fmt.c(d.ahead.c)}
          </span>
        )}
        {ticksC.map((c) => (
          <span key={c} class={css['yTick']} style={{ top: pct(y(c), H) }}>
            C {c}
          </span>
        ))}
        {years.map((yr) => (
          <span key={yr} class={css['xTick']} style={{ left: pct(x(yr), W) }}>
            {yr}
          </span>
        ))}
        <span class={css['nowTick']} style={{ left: pct(x(d.now), W) }}>
          now
        </span>
      </div>
      <figcaption class={css['legend']}>
        <span>
          <i class={css['keyYou']} aria-hidden="true" /> your best run
        </span>
        <span>
          <i class={css['keyDot']} aria-hidden="true" /> a run
        </span>
        <span>
          <i class={css['keyDistilled']} aria-hidden="true" /> distilled
        </span>
        {d.world.length > 0 && (
          <span>
            <i class={css['keyWorld']} aria-hidden="true" /> world standard ({d.world.map((w) => w.name).join(', ')})
          </span>
        )}
        {d.ahead && (
          <span>
            <i class={css['keyAhead']} aria-hidden="true" /> run in progress
          </span>
        )}
        {d.promises.length > 0 && (
          <span>
            <i class={css['keyPromise']} aria-hidden="true" /> promise to investors
          </span>
        )}
      </figcaption>
    </figure>
  );
}

function Frontier() {
  const json = useView((g) => JSON.stringify(frontierData(g)), []).value;
  const d = JSON.parse(json) as FrontierData;
  return (
    <section class={`${k['card']} ${css['card']}`} aria-label="Frontier">
      <header class={css['head']}>
        <div>
          <h2>Frontier</h2>
          <p class={k['muted']}>Best run per lab, effective training compute on a log scale.</p>
        </div>
        <p class={css['labC']} data-testid="stat-lab.c">
          <span>Lab C</span>
          <Tip label="Why: Lab C" content={() => <StatBreakdown stat="lab.c" />}>
            <b class={k['num']}>{d.labC > 0 ? fmt.c(d.labC) : '—'}</b>
          </Tip>
        </p>
      </header>
      <div class={css['body']}>
        <Chart d={d} />
        <aside class={css['board']} aria-label="Best shipped">
          <h3>Best shipped</h3>
          {d.board.length === 0 ? (
            <p class={k['muted']}>Nothing shipped yet.</p>
          ) : (
            <ol>
              {d.board.map((r, i) => (
                <li key={`${r.name}-${r.who}`} data-you={r.you || undefined}>
                  <span class={k['num']}>{i + 1}</span>
                  <span class={css['who']}>
                    <b>
                      {r.name}
                      {i === 0 && <span aria-label="first"> ♛</span>}
                    </b>
                    <small>{r.who}</small>
                  </span>
                  <b class={k['num']}>{fmt.c(r.c)}</b>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </section>
  );
}

export const panels: PanelComponents = { lab_frontier: Frontier };
