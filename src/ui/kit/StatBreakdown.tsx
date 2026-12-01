/**
 * Why a stat has its value: base, every modifier with its source, the total.
 * Reads `game.explain()`; the stacking order is the engine's
 * ((base + Σflat) × (1 + Σinc) × Πmul) ^ Πpow.
 */
import type { Content } from '#engine/core/content.ts';
import type { Modifier } from '#engine/core/types.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import css from './StatBreakdown.module.css';

function sourceName(m: Modifier, content: Content): string {
  const { kind, id } = m.source;
  const name =
    m.source.label ??
    (kind === 'buyable'
      ? content.byId.buyables.get(id)?.name
      : kind === 'event'
        ? content.byId.events.get(id)?.title
        : kind === 'staff'
          ? content.byId.staff.get(id)?.name
          : kind === 'unlock'
            ? content.byId.unlocks.get(id)?.name
            : kind === 'debug'
              ? 'Dev panel'
              : undefined);
  return `${name ?? id}${m.level !== undefined && m.level > 1 ? ` ×${m.level}` : ''}`;
}

/** Rows as [label, value] pairs, flattened to strings so the view compares cheaply. */
export function StatBreakdown({ stat }: { stat: string }) {
  const rows = useView(
    (g) => {
      const def = g.content.byId.stats.get(stat);
      const unit = def?.unit ?? 'count';
      const ex = g.explain(stat);
      const out = [def?.name ?? stat, fmt.unit(unit, ex.total), 'Base', fmt.unit(unit, ex.base)];
      for (const m of ex.lines) {
        const value = m.op === 'flat' ? `+${fmt.unit(unit, m.value)}` : m.op === 'inc' ? `+${fmt.pct(m.value)}` : m.op === 'mul' ? fmt.mult(m.value) : `^${fmt.num(m.value)}`;
        out.push(sourceName(m, g.content), value);
      }
      if (ex.raw !== ex.total) out.push('Limit', fmt.unit(unit, ex.total));
      return out;
    },
    [stat],
    shallowEq,
  ).value;

  const [title, total, ...lines] = rows;
  const pairs: [string, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([lines[i] ?? '', lines[i + 1] ?? '']);

  return (
    <div class={css['box']}>
      <div class={css['head']}>
        <span>{title}</span>
        <b>{total}</b>
      </div>
      <dl class={css['lines']}>
        {pairs.map(([k, v], i) => (
          <div key={i} class={css['line']}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {pairs.length === 1 && <p class={css['empty']}>No modifiers yet.</p>}
    </div>
  );
}
