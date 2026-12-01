/**
 * Why a resource's net rate is what it is: every income line (+) and upkeep
 * line (−) per month, zero lines hidden. The HUD and the Finance panel use it.
 */
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import css from './StatBreakdown.module.css';

/** [label, value] pairs for a resource's income and upkeep lines, flattened. */
export function netLines(res: string): string[] {
  const g = game();
  const def = g.content.byId.resources.get(res);
  if (!def) return [];
  const out: string[] = [];
  const unit = def.unit;
  const add = (id: string, sign: 1 | -1): void => {
    const v = g.stat(id);
    if (!Number.isFinite(v) || v === 0) return;
    out.push(g.content.byId.stats.get(id)?.name ?? id, fmt.rate(unit, sign * v, true));
  };
  for (const id of [...(def.rateStat ? [def.rateStat] : []), ...(def.incomeStats ?? [])]) add(id, 1);
  for (const id of def.upkeepStats ?? []) add(id, -1);
  return out;
}

export function NetBreakdown({ res, net }: { res: string; net: string }) {
  const lines = useView(() => netLines(res), [res], shallowEq).value;
  const pairs: [string, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([lines[i] ?? '', lines[i + 1] ?? '']);
  return (
    <div class={css['box']}>
      <div class={css['head']}>
        <span>Net</span>
        <b>{net}</b>
      </div>
      <dl class={css['lines']}>
        {pairs.map(([k, v]) => (
          <div key={k} class={css['line']}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {pairs.length === 0 && <p class={css['empty']}>No income or costs yet.</p>}
    </div>
  );
}
