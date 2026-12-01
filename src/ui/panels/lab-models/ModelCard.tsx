/**
 * A model card (GDD §3.7 Portfolio, direction §5d visual): the base, then each
 * RL layer as a segment under a dashed ceiling line, so the flattening gains are
 * legible without a tooltip. Reward hacking is hatched inside each layer.
 * Chips: benchmark capability, real capability and the gap to the bar.
 */
import type { Game } from '#engine/game.ts';
import { benchCap, closedShare, realCap } from '#engine/systems/models/formula.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import { select } from '#ui/app/ui-state.ts';
import k from '#ui/kit/kit.module.css';
import css from './models.module.css';

/** Share of the bar the base takes; the headroom H fills the rest up to the ceiling. */
const BASE_SHARE = 0.34;

/**
 * [name, kind line, bench, real, bar gap text, gap sign, closed %, layer count, retired, …layers as method name, gain share, hack share].
 * Flat primitives so the view only re-renders when something shown changes.
 */
export function cardView(g: Game, id: string): (string | number)[] {
  const m = g.state.models.list.find((x) => x.id === id);
  if (!m) return [];
  const area = g.content.byId.areas.get(m.area)?.name ?? m.area;
  const size = g.content.byId.sizes.get(m.size)?.name ?? m.size;
  const teacher = m.teacher ? g.state.models.list.find((x) => x.id === m.teacher)?.name : undefined;
  const kind = `${area} · ${size}${teacher ? ` · from ${teacher}` : ` · C ${fmt.c(m.base.runC)}`}`; // [NEON]
  const bench = benchCap(m);
  const bar = g.stat(`bar.${m.area}`);
  const gap = Number.isFinite(bar) && bar > 0 ? bench - bar : Number.NaN;
  const H = m.base.headroom;
  const methods = g.content.tuning.models?.rlMethods ?? [];
  const layers = m.post.flatMap((r) => [methods.find((x) => x.id === r.method)?.name ?? r.method, H > 0 ? r.gain / H : 0, r.gain > 0 ? r.rewardHack / r.gain : 0]);
  return [m.name, kind, fmt.c(bench), fmt.c(realCap(m)), Number.isNaN(gap) ? '' : fmt.cDelta(gap), Math.sign(gap) || 0, fmt.pct(closedShare(m)), m.post.length, m.retired ? 1 : 0, fmt.c(m.base.cap), fmt.c(m.base.ceiling), ...layers];
}

/** The stacked base + RL bar under a dashed ceiling (percent geometry, so it scales with the card). */
export function StackBar({ layers, label }: { layers: { name: string; share: number; hack: number }[]; label: string }) {
  const spans = layers.reduce<{ left: number; w: number; hack: number }[]>((out, l) => {
    const left = out.length > 0 ? out[out.length - 1]!.left + out[out.length - 1]!.w : BASE_SHARE;
    out.push({ left, w: Math.max(0, Math.min(1 - left, l.share * (1 - BASE_SHARE))), hack: l.hack });
    return out;
  }, []);
  const p = (x: number): string => `${(x * 100).toFixed(2)}%`;
  return (
    <span class={css['stackWrap']}>
      <svg class={css['stack']} role="img" aria-label={label}>
        <rect class={css['track']} x="0" y="0" width="100%" height="100%" rx="4" />
        <rect class={css['base']} x="0" y="0" width={p(BASE_SHARE)} height="100%" />
        <text class={css['baseText']} x="6" y="50%" dominant-baseline="central">
          base
        </text>
        {spans.map((s, i) => (
          <g key={i}>
            <rect class={css['layer']} data-alt={i % 2 === 1 || undefined} x={p(s.left)} y="0" width={p(s.w)} height="100%" />
            {s.hack > 0 && <rect class={css['hack']} x={p(s.left + s.w * (1 - s.hack))} y="0" width={p(s.w * s.hack)} height="100%" />}
          </g>
        ))}
      </svg>
      <span class={css['ceiling']} aria-hidden="true" />
    </span>
  );
}

export function ModelCard({ id, interactive = true }: { id: string; interactive?: boolean }) {
  const v = useView((g) => cardView(g, id), [id], shallowEq).value;
  if (v.length === 0) return null;
  const [name, kind, bench, real, gapText, gapSign, closed, count, retired, capText, ceilText, ...rest] = v as [string, string, string, string, string, number, string, number, number, string, string, ...(string | number)[]];
  const layers: { name: string; share: number; hack: number }[] = [];
  for (let i = 0; i + 2 < rest.length; i += 3) layers.push({ name: String(rest[i]), share: Number(rest[i + 1]), hack: Number(rest[i + 2]) });
  const summary = `${name}: base plus ${count} RL layers, ${closed} of the headroom closed.`;
  const body = (
    <>
      <span class={css['title']}>
        <b>{name}</b>
        {retired === 1 && <span class={css['tag']}>retired</span>}
      </span>
      <span class={css['kind']}>{kind}</span>
      <StackBar layers={layers} label={summary} />
      <span class={css['scale']}>
        <span>
          base <b class={k['num']}>{capText}</b>
        </span>
        <span>
          ceiling <b class={k['num']}>{ceilText}</b>
        </span>
      </span>
      <span class={css['chips']}>
        <span class={css['chip']}>
          bench <b class={k['num']}>{bench}</b>
        </span>
        {real !== bench && (
          <span class={css['chip']}>
            real <b class={k['num']}>{real}</b>
          </span>
        )}
        {gapText && (
          <span class={css['chip']} data-tone={gapSign > 0 ? 'good' : gapSign < 0 ? 'bad' : undefined}>
            <span aria-hidden="true">{gapSign > 0 ? '▲' : gapSign < 0 ? '▼' : '='} </span>
            {gapText} vs bar
          </span>
        )}
        <span class={css['chip']}>{count === 0 ? 'no RL yet' : `${closed} closed`}</span>
      </span>
    </>
  );
  return interactive ? (
    <button type="button" class={`${k['card']} ${css['card']}`} onClick={() => select({ kind: 'model', id })} aria-label={`${name}: details`} data-testid={`model-${id}`}>
      {body}
    </button>
  ) : (
    <div class={`${k['card']} ${css['card']}`}>{body}</div>
  );
}
