/**
 * The Finance hero (GDD §3.2): cash by month, solid for the past and dashed
 * for the next 12 months at today's net rate, with the credit line drawn as a
 * band below zero. Labels are HTML so they stay crisp; the legend pairs each
 * line style with words, never colour alone.
 */
import { netRate } from '#engine/systems/economy/selectors.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import css from './finance.module.css';

const W = 320;
const H = 120;
const AHEAD = 12;

export function CashChart() {
  // [cash now, credit limit, net per year, ...history]
  const v = useView(
    (g) => [g.state.resources['cash'] ?? 0, g.stat('finance.creditLimit'), netRate(g.content, 'cash', (s) => g.stat(s)), ...g.state.finance.history],
    [],
    shallowEq,
  ).value;
  const [cash = 0, limitRaw = 0, net = 0, ...history] = v;
  const limit = Number.isFinite(limitRaw) ? limitRaw : 0;
  const past = [...history, cash];
  const future = Array.from({ length: AHEAD + 1 }, (_, m) => cash + (net / 12) * m);
  const all = [...past, ...future, 0, -limit];
  const top = Math.max(...all);
  const bottom = Math.min(...all);
  const span = top - bottom || 1;
  const n = past.length + AHEAD - 1;
  const x = (i: number): number => (n <= 0 ? 0 : (i / n) * W);
  const y = (val: number): number => H - ((val - bottom) / span) * H;
  const line = (pts: number[], from: number): string => pts.map((val, i) => `${i === 0 ? 'M' : 'L'}${x(from + i).toFixed(1)},${y(val).toFixed(1)}`).join(' ');
  const end = future.at(-1) ?? cash;
  const summary = `Cash ${fmt.unit('money', cash)} now, ${fmt.unit('money', end)} in 12 months at today's rate; credit line ${fmt.unit('money', limit)}.`;

  return (
    <figure class={css['chart']}>
      <div class={css['plot']}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary}>
          {limit > 0 && <rect class={css['band']} x="0" y={y(0)} width={W} height={Math.max(0, y(-limit) - y(0))} />}
          <line class={css['zero']} x1="0" x2={W} y1={y(0)} y2={y(0)} />
          <path class={css['past']} d={line(past, 0)} />
          <path class={css['future']} d={line(future, past.length - 1)} />
        </svg>
        <span class={css['yTop']}>{fmt.moneyShort(top)}</span>
        <span class={css['yBottom']}>{fmt.moneyShort(bottom)}</span>
      </div>
      <figcaption class={css['legend']}>
        <span>
          <i class={css['keyPast']} aria-hidden="true" /> past {history.length} mo
        </span>
        <span>
          <i class={css['keyFuture']} aria-hidden="true" /> next 12 mo: {fmt.unit('money', end)}
        </span>
        {limit > 0 && (
          <span>
            <i class={css['keyBand']} aria-hidden="true" /> credit line {fmt.unit('money', limit)}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
