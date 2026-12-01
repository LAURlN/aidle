/**
 * Market › Finance (GDD §3.2): the cash chart, the P&L by line (each with its
 * breakdown), valuation and credit, and funding. [NEON] copy is placeholder.
 */
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatBreakdown } from '#ui/kit/StatBreakdown.tsx';
import { StatTile, ValueTile } from '#ui/kit/StatTile.tsx';
import { Tip } from '#ui/kit/Tip.tsx';
import type { PanelComponents } from '../types.ts';
import { CashChart } from './CashChart.tsx';
import css from './finance.module.css';
import { Rounds } from './Rounds.tsx';

function runwayText(months: number): string {
  if (!(months < 999)) return 'not burning';
  return months >= 2 ? `${Math.floor(months)} months` : `${Math.max(0, Math.floor(months * 30.4))} days`;
}

/** One P&L row per non-zero line: [stat id, signed per-month value] flattened. */
function PnL() {
  const flat = useView(
    (g) => {
      const def = g.content.byId.resources.get('cash');
      if (!def) return [];
      const out: string[] = [];
      for (const [ids, sign] of [
        [def.incomeStats ?? [], 1],
        [def.upkeepStats ?? [], -1],
      ] as const) {
        for (const id of ids) {
          const v = g.stat(id);
          if (Number.isFinite(v) && v !== 0) out.push(id, fmt.rate('money', sign * v, true));
        }
      }
      return out;
    },
    [],
    shallowEq,
  ).value;
  const stats = game().content.byId.stats;
  const rows: [string, string][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) rows.push([flat[i] ?? '', flat[i + 1] ?? '']);
  return (
    <section class={k['card']} aria-label="Profit and loss">
      <div class={k['cardHead']}>
        <h3>Profit and loss</h3>
        <span class={k['muted']}>per month</span>
      </div>
      {rows.length === 0 ? (
        <p class={css['body']}>No income or costs yet.</p>
      ) : (
        <dl class={css['pnl']}>
          {rows.map(([id, value]) => (
            <div key={id}>
              <dt>{stats.get(id)?.name ?? id}</dt>
              <dd>
                <Tip label={`Why: ${stats.get(id)?.name ?? id}`} content={() => <StatBreakdown stat={id} />}>
                  <span class={k['num']}>{value}</span>
                </Tip>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function Finance() {
  const runway = useView((g) => runwayText(g.stat('finance.runwayMo')), []).value;
  return (
    <>
      <section class={`${k['card']} ${css['hero']}`} aria-label="Cash">
        <CashChart />
        <div class={css['tiles']}>
          <StatTile stat="finance.valuation" label="Fair value" />
          <StatTile stat="finance.creditLimit" label="Credit line" />
          <ValueTile label="Runway" value={runway} />
        </div>
      </section>
      <PnL />
      <Rounds />
    </>
  );
}

export const panels: PanelComponents = { market_finance: Finance };
