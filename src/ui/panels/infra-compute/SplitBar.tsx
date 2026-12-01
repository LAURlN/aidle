/**
 * The Split bar (GDD §3.4, mockup C): one horizontal bar, a segment per open
 * slice. Each segment is solid where its compute has work and hatched where it
 * sits idle, with a % utilization label and glyph (never colour alone).
 * Handles between segments drag with a pointer or move with the arrow keys
 * (Shift for 5 %).
 */
import { useRef } from 'preact/hooks';
import { effectiveShares, visibleSlices } from '#engine/systems/compute/index.ts';
import type { SplitSlice } from '#engine/core/types.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import css from './compute.module.css';

export const utilGlyph = (u: number): string => (u >= 0.9 ? '●' : u >= 0.5 ? '◐' : u > 0 ? '◔' : '○');

/** [slice, share, utilization] per open slice. */
function useSegments(): { slice: SplitSlice; share: number; util: number }[] {
  const flat = useView(
    (g) => {
      const eff = effectiveShares(g.state, g.content, g.state.compute.split);
      if (!eff) return [];
      return visibleSlices(g.state, g.content).flatMap((s) => {
        const a = g.stat(`split.alloc.${s}`);
        const u = g.stat(`split.used.${s}`);
        return [s, eff[s].toFixed(4), (a > 0 ? u / a : 0).toFixed(3)];
      });
    },
    [],
    shallowEq,
  ).value;
  const out: { slice: SplitSlice; share: number; util: number }[] = [];
  for (let i = 0; i + 2 < flat.length; i += 3) out.push({ slice: flat[i] as SplitSlice, share: Number(flat[i + 1]), util: Number(flat[i + 2]) });
  return out;
}

/** Moves the boundary after segment `i` to `pct` (0–100), keeping the pair's total. */
function moveBoundary(segs: { slice: SplitSlice; share: number }[], i: number, pct: number): void {
  const a = segs[i];
  const b = segs[i + 1];
  if (!a || !b) return;
  const left = segs.slice(0, i).reduce((x, s) => x + s.share, 0);
  const pair = a.share + b.share;
  const next = Math.min(pair, Math.max(0, Math.round(pct) / 100 - left));
  const shares: Partial<Record<SplitSlice, number>> = {};
  for (const s of segs) shares[s.slice] = s.share;
  shares[a.slice] = next;
  shares[b.slice] = pair - next;
  command('compute/setSplit', { shares }, { quiet: true });
}

export function SplitBar() {
  const segs = useSegments();
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const names = new Map(game().content.split.map((d) => [d.id, d.name]));

  const pctAt = (clientX: number): number => {
    const r = bar.current?.getBoundingClientRect();
    return r && r.width > 0 ? ((clientX - r.left) / r.width) * 100 : 0;
  };

  const ends = segs.map((_, i) => segs.slice(0, i + 1).reduce((a, s) => a + s.share, 0));
  const handles = segs.slice(0, -1).map((s, i) => {
    const acc = ends[i] ?? 0;
    const at = Math.round(acc * 100);
    const next = segs[i + 1];
    return (
      <div
        key={s.slice}
        class={css['handle']}
        style={{ left: `${acc * 100}%` }}
        // A multi-thumb bar: each handle is an ARIA slider (a native range input can't share one track).
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="slider"
        tabIndex={0}
        aria-label={`Boundary between ${names.get(s.slice)} and ${next ? names.get(next.slice) : ''}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={at}
        aria-valuetext={`${names.get(s.slice)} ${fmt.pct(s.share)}`}
        onPointerDown={(e) => {
          drag.current = i;
          e.currentTarget.setPointerCapture(e.pointerId);
          e.preventDefault();
        }}
        onPointerMove={(e) => {
          if (drag.current === i) moveBoundary(segs, i, pctAt(e.clientX));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0;
          if (!d) return;
          e.preventDefault();
          moveBoundary(segs, i, at + d * (e.shiftKey ? 5 : 1));
        }}
      >
        <i />
      </div>
    );
  });

  return (
    <div class={css['wrap']}>
      <div class={css['bar']} ref={bar} data-testid="split-bar">
        {segs.map((s) => (
          <div key={s.slice} class={`${css['seg']} ${css[s.slice]}`} style={{ width: `${s.share * 100}%` }} title={`${names.get(s.slice)} ${fmt.pct(s.share)}`}>
            <span class={css['used']} style={{ transform: `scaleX(${s.util})` }} />
            {s.share >= 0.12 && (
              <span class={css['label']}>
                <span class={css['labelName']}>{names.get(s.slice)} </span>
                <em>{fmt.pct(s.share)}</em>
              </span>
            )}
          </div>
        ))}
        {handles}
      </div>
      <ul class={css['utils']}>
        {segs.map((s) => (
          <li key={s.slice}>
            <i class={`${css['swatch']} ${css[s.slice]}`} aria-hidden="true" />
            {names.get(s.slice)}
            <b class={css['num']}>
              <span aria-hidden="true">{utilGlyph(s.util)}</span> {fmt.pct(s.util)} used
            </b>
          </li>
        ))}
      </ul>
    </div>
  );
}
