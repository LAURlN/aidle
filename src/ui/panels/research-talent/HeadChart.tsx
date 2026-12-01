/**
 * The Talent hero (GDD §3.6): headcount stacked by role, month by month, with
 * morale as a dashed line on its own 0–100 scale. Labels are HTML so they stay
 * crisp; the legend names each band and gives its count (never colour alone).
 */
import { STAFF_ROLES } from '#engine/core/types.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import css from './talent.module.css';

const W = 320;
const H = 120;
/** Values per sample: one per role, then morale. */
const PER = STAFF_ROLES.length + 1;

export function HeadChart() {
  const g = game();
  // [...samples flattened, then the current month], PER values each.
  const flat = useView(
    (gm) => {
      const s = gm.state.staff;
      const now = [...STAFF_ROLES.map((r) => s.roster[r]), gm.stat('staff.morale')];
      return [...s.history.flatMap((h) => [h.research, h.infra, h.product, h.safety, h.morale]), ...now];
    },
    [],
    shallowEq,
  ).value;
  const months: number[][] = [];
  for (let i = 0; i + PER <= flat.length; i += PER) months.push(flat.slice(i, i + PER).map((v) => (Number.isFinite(v) ? v : 0)));
  const totals = months.map((m) => m.slice(0, STAFF_ROLES.length).reduce((a, b) => a + b, 0));
  const top = Math.max(1, ...totals);
  const n = months.length;
  const x = (i: number): number => (n <= 1 ? W : (i / (n - 1)) * W);
  const y = (v: number): number => H - (v / top) * H;
  // Band k fills between the running sums below and including role k.
  const bands = STAFF_ROLES.map((role, k) => {
    const lower = months.map((m) => m.slice(0, k).reduce((a, b) => a + b, 0));
    const upper = months.map((m, i) => (lower[i] ?? 0) + (m[k] ?? 0));
    const pts = n <= 1 ? [0, W] : months.map((_, i) => x(i));
    const up = (n <= 1 ? [upper[0] ?? 0, upper[0] ?? 0] : upper).map((v, i) => `${pts[i]?.toFixed(1)},${y(v).toFixed(1)}`);
    const down = (n <= 1 ? [lower[0] ?? 0, lower[0] ?? 0] : lower).map((v, i) => `${pts[i]?.toFixed(1)},${y(v).toFixed(1)}`).toReversed();
    return { role, d: `M${[...up, ...down].join(' L')} Z` };
  });
  const moraleY = (m: number): number => H - (Math.max(0, Math.min(100, m)) / 100) * H;
  const moralePts = n <= 1 ? [`0,${moraleY(months[0]?.[PER - 1] ?? 0)}`, `${W},${moraleY(months[0]?.[PER - 1] ?? 0)}`] : months.map((m, i) => `${x(i).toFixed(1)},${moraleY(m[PER - 1] ?? 0).toFixed(1)}`);
  const current = months.at(-1) ?? [];
  const total = totals.at(-1) ?? 0;
  const morale = current[PER - 1] ?? 0;
  const summary = `${fmt.num(total)} staff now, morale ${Math.round(morale)} of 100, over ${Math.max(0, n - 1)} months.`;

  return (
    <figure class={css['chart']}>
      <div class={css['plot']}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary}>
          {total > 0 || totals.some((t) => t > 0) ? bands.map((b) => <path key={b.role} d={b.d} class={css[`band_${b.role}`]} />) : null}
          <polyline points={moralePts.join(' ')} class={css['morale']} vector-effect="non-scaling-stroke" />
        </svg>
        <span class={css['yTop']}>{fmt.num(top)}</span>
        <span class={css['yRight']}>morale 100</span>
      </div>
      <figcaption class={css['legend']}>
        {STAFF_ROLES.map((role, k) =>
          months.some((m) => (m[k] ?? 0) > 0) ? (
            <span key={role}>
              <i class={`${css['swatch']} ${css[`band_${role}`]}`} aria-hidden="true" /> {g.content.byId.staff.get(role)?.name ?? role} {fmt.num(current[k] ?? 0)}
            </span>
          ) : null,
        )}
        {total === 0 && totals.every((t) => t === 0) && <span>No staff yet</span>}
        <span>
          <i class={css['keyMorale']} aria-hidden="true" /> morale {Math.round(morale)}
        </span>
      </figcaption>
    </figure>
  );
}
