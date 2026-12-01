/**
 * The ending report (owner answer #3): in M1, bankruptcy, acquisition and
 * ousting end the playthrough. Shows what happened with the numbers, and
 * offers a new game. Closing it leaves the final state to look at; time stays
 * stopped. [NEON] copy is placeholder.
 */
import { useState } from 'preact/hooks';
import { fmt } from '#ui/bridge/fmt.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { Sheet } from '#ui/kit/Sheet.tsx';
import css from './App.module.css';
import { startNewGame } from './new-game.ts';

export function Ending() {
  const [closedFor, setClosedFor] = useState('');
  const v = useView(
    (g) => {
      const id = g.ending();
      if (id === null) return [];
      const def = g.content.byId.endings.get(id);
      return [
        id,
        def?.name ?? id,
        def?.text ?? '',
        fmt.day(g.state.time.day, g.content),
        fmt.duration(g.state.time.simSec),
        fmt.unit('money', g.state.resources['cash'] ?? 0),
        fmt.unit('money', g.stat('finance.valuation')),
        fmt.pct(g.state.finance.ownership),
        String(g.state.finance.rounds.length),
      ];
    },
    [],
    shallowEq,
  ).value;
  const [id, name, text, date, played, cash, value, stake, rounds] = v;
  if (id === undefined) return null;
  return (
    <Sheet open={closedFor !== id} title={`The end: ${name ?? ''}`} onClose={() => setClosedFor(id)} testId="ending">
      <div class={css['problem']}>
        <p>{text}</p>
        <dl class={css['endingFacts']}>
          <div>
            <dt>Date</dt>
            <dd>{date}</dd>
          </div>
          <div>
            <dt>Played</dt>
            <dd>{played}</dd>
          </div>
          <div>
            <dt>Cash</dt>
            <dd>{cash}</dd>
          </div>
          <div>
            <dt>Fair value</dt>
            <dd>{value}</dd>
          </div>
          <div>
            <dt>Your stake</dt>
            <dd>
              {stake} after {rounds} rounds
            </dd>
          </div>
        </dl>
        <p class={k['muted']}>Endings you find are kept in your Lab Notebook across games.</p>
        <div class={css['problemActions']}>
          <button type="button" class={k['btn']} onClick={() => setClosedFor(id)}>
            Look around
          </button>
          <button type="button" class={`${k['btn']} ${k['primary']}`} data-testid="ending-new-game" onClick={() => startNewGame()}>
            New game
          </button>
        </div>
      </div>
    </Sheet>
  );
}
