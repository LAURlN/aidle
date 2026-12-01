/**
 * Lab › Models (GDD §3.7 Portfolio): models organised into sections by area
 * (Vision, Text, Image), newest first. Tapping a card opens its details
 * (inspector or sheet) with post-training, distillation and its reports.
 * [NEON] copy is placeholder.
 */
import { useState } from 'preact/hooks';
import type { AreaId } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { modelStandings } from '#engine/systems/models/standing.ts';
import { command } from '#ui/bridge/command.ts';
import { useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import type { PanelComponents } from '../types.ts';
import { ModelCard } from './ModelCard.tsx';
import css from './models.module.css';

interface AreaBucket {
  area: string;
  name: string;
  ids: string[];
  outclassedIdle: number;
}

export interface PortfolioView {
  buckets: AreaBucket[];
  latestArea: string;
  rlOpen: boolean;
  autoRetire: boolean;
  total: number;
}

export function portfolioView(g: Game): PortfolioView {
  const list = g.state.models.list;
  const standings = modelStandings(g.content, g.state, g.state.models, g.stat('serve.eff') || 1);
  const byArea = new Map<string, string[]>();
  const outclassedByArea = new Map<string, number>();
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i]!;
    const arr = byArea.get(m.area);
    if (arr) arr.push(m.id);
    else byArea.set(m.area, [m.id]);
    const st = standings.get(m.id);
    if (!m.retired && st?.tier === 'outclassed' && !st.inUse) {
      outclassedByArea.set(m.area, (outclassedByArea.get(m.area) ?? 0) + 1);
    }
  }
  const buckets: AreaBucket[] = [];
  for (const a of g.content.areas) {
    const ids = byArea.get(a.id) ?? [];
    if (!isUnlocked(g.state, a.unlock) && ids.length === 0) continue;
    buckets.push({ area: a.id, name: a.name, ids, outclassedIdle: outclassedByArea.get(a.id) ?? 0 });
  }
  const latestArea = list.at(-1)?.area ?? buckets[0]?.area ?? 'vision';
  const rlOpen = (g.content.tuning.models?.rlMethods ?? []).some((m) => isUnlocked(g.state, m.unlock));
  return { buckets, latestArea, rlOpen, autoRetire: g.state.models.autoRetireOutclassed, total: list.length };
}

function Models() {
  const json = useView((g) => JSON.stringify(portfolioView(g)), []).value;
  const d = JSON.parse(json) as PortfolioView;
  const [pick, setPick] = useState<string | null>(null);
  if (d.total === 0) return <p class={`${k['card']} ${k['empty']}`}>No models yet. Finish a training run first.</p>;

  const active = d.buckets.find((b) => b.area === pick) ?? d.buckets.find((b) => b.area === d.latestArea) ?? d.buckets[0];
  if (!active) return null;

  return (
    <section aria-label="Portfolio" class={css['list']}>
      <header class={css['bar']}>
        <div class={css['barMeta']}>
          <h3>{active.name} models</h3>
          <span class={k['muted']}>
            {active.ids.length} {active.ids.length === 1 ? 'model' : 'models'}
          </span>
        </div>
        {d.buckets.length > 1 && (
          <fieldset class={k['seg']} aria-label="Model type" data-testid="models-area">
            {d.buckets.map((b) => (
              <button key={b.area} type="button" aria-pressed={b.area === active.area} onClick={() => setPick(b.area)}>
                {b.name} ({b.ids.length})
              </button>
            ))}
          </fieldset>
        )}
      </header>
      <div class={css['manageBar']}>
        <label class={css['autoRetire']}>
          <input
            type="checkbox"
            checked={d.autoRetire}
            onChange={(e) => command('models/setAutoRetire', { on: e.currentTarget.checked })}
            data-testid="auto-retire-toggle"
          />
          <span>Auto-retire outclassed models</span>
        </label>
        {active.outclassedIdle > 0 && (
          <button
            type="button"
            class={`${k['btn']} ${k['small']}`}
            onClick={() => command('models/retireOutclassed', { area: active.area as AreaId })}
            data-testid="retire-outclassed"
          >
            Retire {active.outclassedIdle} outclassed
          </button>
        )}
      </div>
      {d.rlOpen && (
        <p class={css['legend']}>
          <span>
            <i class={css['keyBase']} aria-hidden="true" /> base
          </span>
          <span>
            <i class={css['keyLayer']} aria-hidden="true" /> RL layer
          </span>
          <span>
            <i class={css['keyHack']} aria-hidden="true" /> reward hacking
          </span>
        </p>
      )}
      {active.ids.length === 0 ? (
        <p class={`${k['card']} ${k['empty']}`}>No {active.name.toLowerCase()} models yet. Queue a {active.name.toLowerCase()} run in Lab › Training.</p>
      ) : (
        active.ids.map((id) => <ModelCard key={id} id={id} />)
      )}
    </section>
  );
}

export const panels: PanelComponents = { lab_models: Models };
