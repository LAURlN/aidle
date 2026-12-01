/**
 * Infra › Compute (GDD §3.4): the Split. Hero: the drag bar with used vs idle
 * per slice; preset chips below; then one row per open slice with its
 * allocation, the work available (its demand stat, explained) and use.
 * [NEON] copy is placeholder.
 */
import { visibleSlices } from '#engine/systems/compute/index.ts';
import type { SplitSlice } from '#engine/core/types.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatBreakdown } from '#ui/kit/StatBreakdown.tsx';
import { StatTile } from '#ui/kit/StatTile.tsx';
import { Tip } from '#ui/kit/Tip.tsx';
import fl from '../infra-fleet/fleet.module.css';
import type { PanelComponents } from '../types.ts';
import css from './compute.module.css';
import { SplitBar, utilGlyph } from './SplitBar.tsx';

function Presets() {
  const current = useView((g) => g.state.compute.preset, []).value;
  const presets = game().content.tuning.compute?.presets ?? [];
  return (
    <fieldset class={css['presets']}>
      <legend class="sr-only">Split presets</legend>
      {presets.map((p) => (
        <button key={p.id} type="button" aria-pressed={current === p.id} onClick={() => command('compute/setPreset', { id: p.id })}>
          {p.name}
        </button>
      ))}
    </fieldset>
  );
}

function SliceRows() {
  const flat = useView(
    (g) =>
      visibleSlices(g.state, g.content).flatMap((s) => {
        const a = g.stat(`split.alloc.${s}`);
        const u = g.stat(`split.used.${s}`);
        const util = a > 0 ? u / a : 0;
        return [s, fmt.unit('flopsRate', a), fmt.unit('flopsRate', Math.max(0, g.stat(g.content.split.find((d) => d.id === s)?.demandStat ?? '') || 0)), `${utilGlyph(util)} ${fmt.pct(util)}`];
      }),
    [],
    shallowEq,
  ).value;
  const g = game();
  const defs = new Map(g.content.split.map((d) => [d.id as string, d]));
  const rows: string[][] = [];
  for (let i = 0; i + 3 < flat.length; i += 4) rows.push(flat.slice(i, i + 4));
  return (
    <section class={k['card']} aria-label="Slices">
      <div class={k['cardHead']}>
        <h3>Slices</h3>
        <span class={k['muted']}>idle compute still pays for power</span>
      </div>
      <ul class={`${fl['list']} ${css['slices']}`}>
        <li class={css['head']} aria-hidden="true">
          <span>Slice</span>
          <span>Allocated</span>
          <span>Work there</span>
          <span>Used</span>
        </li>
        {rows.map(([slice = '', alloc, demand, use]) => {
          const def = defs.get(slice);
          return (
            <li key={slice}>
              <span>
                <i class={`${css['swatch']} ${css[slice as SplitSlice]}`} aria-hidden="true" /> {def?.name ?? slice}
              </span>
              <Tip label={`Why: ${def?.name} allocation`} content={() => <StatBreakdown stat={`split.alloc.${slice}`} />}>
                <span class={k['num']}>{alloc}</span>
              </Tip>
              <Tip label={`Why: ${def?.name} work`} content={() => <StatBreakdown stat={def?.demandStat ?? ''} />}>
                <span class={k['num']}>{demand}</span>
              </Tip>
              <span class={k['num']}>{use}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Compute() {
  return (
    <>
      <section class={`${k['card']} ${fl['hero']}`} aria-label="The Split">
        <div class={css['title']}>
          <h3>The Split</h3>
          <span class={k['muted']}>drag to decide what the cluster works on</span>
        </div>
        <SplitBar />
        <Presets />
        <div class={fl['tiles']}>
          <StatTile stat="compute.flops" label="Compute" />
          <StatTile stat="split.idle" label="Idle" />
          <StatTile stat="split.idleShare" label="Idle share" />
        </div>
      </section>
      <SliceRows />
    </>
  );
}

export const panels: PanelComponents = { infra_compute: Compute };
