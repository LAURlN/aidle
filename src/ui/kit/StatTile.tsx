/**
 * A labelled stat value whose tooltip explains it (every number has a "why").
 * `per` appends a rate unit for per-second stats.
 */
import { fmt } from '#ui/bridge/fmt.ts';
import { game, useView } from '#ui/bridge/session.ts';
import { StatBreakdown } from './StatBreakdown.tsx';
import css from './StatTile.module.css';
import { Tip } from './Tip.tsx';

export function StatTile({ stat, label, rate = false }: { stat: string; label?: string; rate?: boolean }) {
  const def = game().content.byId.stats.get(stat);
  const text = useView((g) => {
    const v = g.stat(stat);
    const unit = def?.unit ?? 'count';
    return rate ? fmt.rate(unit, v) : fmt.unit(unit, v);
  }, [stat]).value;
  return (
    <div class={css['tile']} data-testid={`stat-${stat}`}>
      <span class={css['label']}>{label ?? def?.name ?? stat}</span>
      <Tip label={`Why: ${def?.name ?? stat}`} content={() => <StatBreakdown stat={stat} />}>
        <span class={css['value']}>{text}</span>
      </Tip>
    </div>
  );
}

/** A plain labelled value (no stat behind it). */
export function ValueTile({ label, value }: { label: string; value: string }) {
  return (
    <div class={css['tile']}>
      <span class={css['label']}>{label}</span>
      <span class={css['value']}>{value}</span>
    </div>
  );
}
