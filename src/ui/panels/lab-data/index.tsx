/**
 * Lab › Data (GDD §3.8): the hero is fresh and reused tokens against the next
 * queued run's need (bar plus dashed need line); then the web crawl, the
 * source rows and, once unlocked, the optional Corpus Garden.
 * [NEON] copy is placeholder.
 */
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatTile } from '#ui/kit/StatTile.tsx';
import fl from '../infra-fleet/fleet.module.css';
import type { PanelComponents } from '../types.ts';
import css from './data.module.css';
import { Garden } from './Garden.tsx';
import { Crawl, Sources } from './Sources.tsx';

const tok = (x: number): string => fmt.unit('tokens', x);

/** Fresh (solid) and reused-at-¼ (hatched) tokens against the need (dashed line). */
function TokenBar() {
  const dd = game().content.tuning.data;
  const [fresh = 0, seen = 0, need = 0] = useView(
    (g) => (dd ? [g.state.resources[dd.fresh] ?? 0, g.state.resources[dd.seen] ?? 0, g.stat('train.dataNeed')] : []),
    [],
    shallowEq,
  ).value;
  const weight = dd?.reusedWeight ?? 0.25;
  const reused = seen * weight;
  const have = fresh + reused;
  const scale = Math.max(have, need, 1) * 1.08;
  const w = (x: number): string => `${Math.min(100, (100 * x) / scale)}%`;
  const short = need > have;
  return (
    <figure class={css['bar']}>
      {/* The caption says everything the bar shows. */}
      <div class={css['track']} aria-hidden="true">
        <span class={css['fresh']} style={{ width: w(fresh) }} />
        <span class={css['reused']} style={{ left: w(fresh), width: w(reused) }} />
        {need > 0 && <span class={css['need']} style={{ left: w(need) }} />}
      </div>
      <figcaption class={fl['meta']}>
        <span class={css['caption']}>
          <b class={k['num']}>{tok(fresh)}</b> fresh
        </span>
        <span class={css['caption']}>
          ▨ {tok(seen)} reused, counts as {tok(reused)}
        </span>
        <span class={css['caption']} data-tone={short ? 'bad' : undefined}>
          {need > 0 ? `┆ next run needs ${tok(need)} · ${short ? `⚠ short ${tok(need - have)}` : '✓ enough'}` : '┆ no text run queued'}
        </span>
      </figcaption>
    </figure>
  );
}

function Data() {
  return (
    <>
      <section class={`${k['card']} ${fl['hero']}`} aria-label="Tokens">
        <TokenBar />
        <div class={fl['tiles']}>
          <StatTile stat="data.quality" label="Quality" />
          <StatTile stat="data.rate" label="Incoming" rate />
          <StatTile stat="cost.data" label="Licences" rate />
          <StatTile stat="data.webRemaining" label="Web left" />
        </div>
      </section>
      <Crawl />
      <Sources />
      <Garden />
    </>
  );
}

export const panels: PanelComponents = { lab_data: Data };
