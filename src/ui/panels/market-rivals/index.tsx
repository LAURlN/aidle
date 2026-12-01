/**
 * Market › Rivals (GDD §3 Rivals and bench, direction §5b, mockup C's rival
 * column): the Intelligence Index, one arena leaderboard per open area (rows
 * slide on `transform` when the order changes, a crown marks #1), and the
 * price-and-smarts chart once it unlocks. Tapping your row opens the model;
 * a rival row opens who sets the bar. [NEON] copy is placeholder.
 */
import { useState } from 'preact/hooks';
import { select } from '#ui/app/ui-state.ts';
import { useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatTile } from '#ui/kit/StatTile.tsx';
import type { PanelComponents } from '../types.ts';
import { Benchmarks } from './Benchmarks.tsx';
import { specBenchmarksOf, type SpecAreaView } from './benchmarks-data.ts';
import { rivalsView, type BoardView, type RivalsView } from './data.ts';
import { Pareto } from './Pareto.tsx';
import { RivalLabs } from './RivalLabs.tsx';
import css from './rivals.module.css';

function Board({ b }: { b: BoardView }) {
  return (
    <div class={css['boardBody']}>
      <p class={css['boardNote']}>
        {b.rank === 0 ? 'You have no model here yet.' : b.rank === 1 ? `You are #1. ${b.days} days on top.` : `You are #${b.rank}.`}
      </p>
      <ol class={css['board']} style={{ height: `calc(${b.rows.length} * var(--row))` }} aria-label={`${b.name} leaderboard`}>
        {b.rows.map((r, i) => (
          <li key={r.lab} style={{ transform: `translateY(calc(${i} * var(--row)))` }} data-you={r.you || undefined}>
            <button type="button" onClick={() => select(r.you ? { kind: 'model', id: r.modelId } : { kind: 'stat', id: `bar.${b.area}` })} aria-label={`#${i + 1} ${r.labName}, ${r.model}, arena ${r.arena}: details`} data-testid={`rank-${b.area}-${r.lab}`}>
              <span class={`${k['num']} ${css['n']}`}>{i + 1}</span>
              <span class={css['who']}>
                <b>
                  {r.labName}
                  {i === 0 && (
                    <span class={css['crown']} aria-label="first">
                      {' '}
                      ♛
                    </span>
                  )}
                  {r.you && <span class={css['youTag']}>you</span>}
                </b>
                <small>{r.model}</small>
              </span>
              <b class={`${k['num']} ${css['arena']}`}>{r.arena}</b>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Boards({ boards }: { boards: BoardView[] }) {
  const [pick, setPick] = useState<string | null>(null);
  const b = boards.find((x) => x.area === pick) ?? boards[0];
  if (!b) return <p class={`${k['card']} ${k['empty']}`}>No leaderboard yet. Ship a model or wait for a rival.</p>;
  return (
    <section class={k['card']} aria-label="Leaderboards">
      <div class={css['boardHead']}>
        <div>
          <h3>Leaderboards</h3>
          <p class={k['muted']}>Arena score: each lab's best model.</p>
        </div>
        {boards.length > 1 && (
          <fieldset class={k['seg']} aria-label="Area">
            {boards.map((x) => (
              <button key={x.area} type="button" aria-pressed={x.area === b.area} onClick={() => setPick(x.area)}>
                {x.name}
                {x.rank === 1 && ' ♛'}
              </button>
            ))}
          </fieldset>
        )}
      </div>
      <Board key={b.area} b={b} />
    </section>
  );
}

function Rivals() {
  const json = useView((g) => JSON.stringify(rivalsView(g)), []).value;
  const d = JSON.parse(json) as RivalsView;
  const specJson = useView((g) => JSON.stringify(specBenchmarksOf(g)), []).value;
  const specs = JSON.parse(specJson) as SpecAreaView[];
  return (
    <div class={css['stack']}>
      <section class={`${k['card']} ${css['hero']}`} aria-label="The field">
        <div class={css['tiles']}>
          <StatTile stat="lab.ii" label={d.version > 0 ? `Intelligence Index v${d.version}` : 'Intelligence Index'} />
          <StatTile stat="lab.leadAreas" label="Boards you top" />
          <StatTile stat="talent.pressure" label="Poaching" />
        </div>
      </section>
      <Boards boards={d.boards} />
      {specs.length > 0 && <Benchmarks areas={specs} />}
      {d.paretoAreas && <Pareto areas={d.paretoAreas} version={d.version} />}
      <RivalLabs />
    </div>
  );
}

export const panels: PanelComponents = { market_rivals: Rivals };
