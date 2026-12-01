/**
 * World › Board (GDD §5.10): the confidence meter with where it is heading
 * (B*, with its breakdown), the founder's stake against the ouster line, and
 * three seat cards: who sits there, what they bring, what they want, and how
 * they move the target right now. [NEON] copy is placeholder.
 */
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatBreakdown } from '#ui/kit/StatBreakdown.tsx';
import { StatTile } from '#ui/kit/StatTile.tsx';
import { Term } from '#ui/kit/Term.tsx';
import { Tip } from '#ui/kit/Tip.tsx';
import type { PanelComponents } from '../types.ts';
import css from './board.module.css';

function Confidence() {
  const [conf = 0, target = 0, ouster = 0, stake = 1, below = 15, need = 0.5] = useView(
    (g) => {
      const o = g.content.tuning.world?.board.ouster;
      return [g.state.world.confidence, g.stat('board.target'), g.stat('board.ouster'), g.stat('finance.ownership'), o?.below ?? 15, o?.ownership ?? 0.5];
    },
    [],
    shallowEq,
  ).value;
  const c = Math.round(conf);
  const t = Math.round(Math.max(0, Math.min(100, target)));
  const dir = t > c ? 'up' : t < c ? 'down' : 'flat';
  const control = stake >= need;
  return (
    <section class={`${k['card']} ${css['hero']}`} aria-label="Board confidence">
      <div class={css['reading']}>
        <span class={css['label']}>
          <Term id="board">Board</Term> confidence
        </span>
        <span class={css['value']} data-testid="board-confidence">
          {c}
        </span>
        <Tip label="Why: where the board is heading" content={() => <StatBreakdown stat="board.target" />}>
          <span class={css['target']} data-dir={dir}>
            <span aria-hidden="true">{dir === 'up' ? '▲' : dir === 'down' ? '▼' : '■'}</span> heading to {t}
          </span>
        </Tip>
      </div>
      <meter class="sr-only" min={0} max={100} value={c} aria-label={`Board confidence ${c} of 100, heading to ${t}`} />
      <div class={css['track']} aria-hidden="true">
        <div class={css['fill']} style={{ transform: `scaleX(${c / 100})` }} />
        <span class={css['line']} style={{ left: `${below}%` }} aria-hidden="true" />
        <span class={css['arrow']} style={{ left: `${t}%` }} aria-hidden="true" />
      </div>
      <p class={css['legend']} aria-hidden="true">
        <span>▼ where it is heading</span>
        <span>
          <i class={css['tick']} /> {below}: below this, the board can vote you out
        </span>
      </p>
      <p class={css['note']}>
        {ouster >= 1 ? (
          <strong class={css['warn']}>
            <span aria-hidden="true">⚠ </span>The board has the votes to replace you.
          </strong>
        ) : control ? (
          `You own ${fmt.pct(stake)}. While you hold ${fmt.pct(need)}, the board can't replace you.`
        ) : (
          `You own ${fmt.pct(stake)}. Below ${below} confidence, with two investor seats, the board can replace you.`
        )}
      </p>
    </section>
  );
}

function Seat({ index }: { index: number }) {
  const g = game();
  const [id, term] = useView((gm) => [gm.state.world.seats[index] ?? '', gm.state.world.flows.bSeats[index] ?? 0] as const, [index], shallowEq).value;
  const def = g.content.byId.boardSeats.get(id);
  if (!def) {
    return (
      <li class={css['seat']} data-empty="true">
        <span class={css['seatName']}>Empty seat</span>
        <span class={k['muted']}>A lead investor takes it with a funding round.</span>
      </li>
    );
  }
  const r = Math.round(term * 10) / 10;
  return (
    <li class={css['seat']} data-testid={`seat-${def.id}`}>
      <span class={css['seatName']}>{def.name}</span>
      <dl class={css['facts']}>
        <div>
          <dt>Brings</dt>
          <dd>{def.upside ?? '—'}</dd>
        </div>
        <div>
          <dt>Wants</dt>
          <dd>{def.wants ?? '—'}</dd>
        </div>
        <div>
          <dt>Effect on target</dt>
          <dd class={k['num']}>{r === 0 ? '0' : fmt.signed(r)}</dd>
        </div>
      </dl>
    </li>
  );
}

function BoardPanel() {
  const seats = useView((g) => g.state.world.seats.length).value;
  return (
    <div class={css['panel']}>
      <Confidence />
      <section class={k['card']} aria-label="Seats">
        <div class={k['cardHead']}>
          <h3>Seats</h3>
        </div>
        <ul class={css['seats']}>
          {Array.from({ length: seats }, (_, i) => (
            <Seat key={i} index={i} />
          ))}
        </ul>
      </section>
      <div class={css['tiles']}>
        <StatTile stat="finance.ownership" label="Your stake" />
        <StatTile stat="board.seats" />
      </div>
    </div>
  );
}

export const panels: PanelComponents = { world_board: BoardPanel };
