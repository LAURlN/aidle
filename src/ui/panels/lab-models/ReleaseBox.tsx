/**
 * Release & public pricing box inside ModelDetail:
 * - Internal (unreleased) models stay private while you inspect where they
 *   would land on benchmarks and the Pareto frontier.
 * - Release them under any custom name and any price class (Economy / Budget /
 *   Standard / Flagship): e.g., release a big Ultra cheaper to crush Pareto, or
 *   release a lucky Nano/Mini as Standard/Flagship for huge margins!
 */
import { useState } from 'preact/hooks';
import { areaRefPrice, effectiveModelPrice, PRICE_CLASSES, PRICE_CLASS_LABEL, priceClassOf, priceForClass, wonClassesLabel, type PriceClass } from '#engine/systems/models/pricing.ts';
import { MAX_MODEL_NAME } from '#engine/systems/models/index.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { frontierPriceData, priceFrontierOf } from '../lab-frontier/price-data.ts';
import css from './models.module.css';

interface ReleasePreview {
  internal: boolean;
  area: string;
  currentName: string;
  sizeName: string;
  defaultClass: PriceClass;
  hasLiveProduct: boolean;
  aiIndex: number;
  rankIfReleased: number;
  totalModels: number;
  onPareto: boolean;
  wonLabel: string;
  pricePerM: number;
}

function releasePreview(id: string, tier: PriceClass | null): ReleasePreview | null {
  const g = game();
  const m = g.state.models.list.find((x) => x.id === id);
  if (!m || m.retired) return null;
  const serveEff = g.stat('serve.eff') || 1;
  const refPrice = areaRefPrice(g.content, m.area);
  const eff = effectiveModelPrice(g.content, m, g.state.models, serveEff);
  const defaultClass = (m.releasePriceClass || priceClassOf(eff.price, refPrice)) as PriceClass;
  const picked = tier ?? defaultClass;
  const pricePerM = priceForClass(g.content, m.area, picked);
  const pd = frontierPriceData(g, m.area);
  const adjusted = pd.points.map((p) => (p.modelId === m.id ? { ...p, price: pricePerM, priceClass: picked, priceClassLabel: PRICE_CLASS_LABEL[picked] } : p));
  const mine = adjusted.find((p) => p.modelId === m.id);
  const priced = adjusted.filter((p) => p.price > 0);
  const { front, bestByClass } = priceFrontierOf(priced, 'price', pd.refPrice);
  const myIdx = priced.findIndex((p) => p.modelId === m.id);
  const sorted = adjusted.toSorted((a, b) => b.aiIndex - a.aiIndex);
  const rankIfReleased = sorted.findIndex((p) => p.modelId === m.id) + 1;
  return {
    internal: m.internal,
    area: m.area,
    currentName: m.name,
    sizeName: g.content.byId.sizes.get(m.size)?.name ?? m.size,
    defaultClass,
    hasLiveProduct: g.state.models.products.some((p) => p.model === m.id),
    aiIndex: mine?.aiIndex ?? 0,
    rankIfReleased: rankIfReleased || 1,
    totalModels: adjusted.length,
    onPareto: myIdx >= 0 && front.includes(myIdx),
    wonLabel: mine ? wonClassesLabel(mine.id, bestByClass) : '',
    pricePerM,
  };
}

export function ReleaseBox({ id }: { id: string }) {
  const [pickClass, setPickClass] = useState<PriceClass | null>(null);
  const [draftName, setDraftName] = useState('');
  const json = useView(() => JSON.stringify(releasePreview(id, pickClass)), [id, pickClass]).value;
  const v = JSON.parse(json) as ReleasePreview | null;
  if (!v) return null;
  const activeClass = pickClass ?? v.defaultClass;
  const g0 = game();

  const submit = (e: Event): void => {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (command('models/release', { id, ...(trimmed ? { name: trimmed } : {}), priceClass: activeClass }).ok) {
      setDraftName('');
    }
  };

  return (
    <form class={`${css['box']} ${css['releaseBox']}`} aria-label="Release model" onSubmit={submit} data-testid="release-box">
      <div class={css['releaseHead']}>
        <h4>{v.internal ? 'Release model' : 'Public release & pricing'}</h4>
        <span class={css['releasePill']} data-internal={v.internal || undefined}>
          {v.internal ? 'Internal preview' : 'Released'}
        </span>
      </div>
      <p class={k['muted']}>
        {v.internal
          ? `Still internal (not on public leaderboards). Pick any name and price class — sell a ${v.sizeName} cheaper to crush Pareto, or price a lucky run higher.`
          : `Publicly released (${v.sizeName}). Change its listed price class or pull it back to internal.`}
      </p>
      {v.internal && (
        <label class={css['renameField']}>
          <span>Release name</span>
          <input
            class={k['input']}
            value={draftName}
            maxLength={MAX_MODEL_NAME}
            placeholder={v.currentName}
            autocomplete="off"
            spellcheck={false}
            onInput={(e) => setDraftName(e.currentTarget.value)}
            data-testid="release-name"
          />
        </label>
      )}
      <div class={css['releaseClasses']}>
        <span>Price class</span>
        <fieldset class={k['seg']} aria-label="Release price class" data-testid="release-class">
          {PRICE_CLASSES.map((pc) => (
            <button key={pc} type="button" aria-pressed={pc === activeClass} onClick={() => setPickClass(pc)}>
              {PRICE_CLASS_LABEL[pc]} ({fmt.unit('money', priceForClass(g0.content, v.area, pc))})
            </button>
          ))}
        </fieldset>
      </div>
      <dl class={css['releaseStats']}>
        <div>
          <dt>Listed price</dt>
          <dd class={k['num']}>{fmt.unit('money', v.pricePerM)}/M</dd>
        </div>
        <div>
          <dt>AI Index</dt>
          <dd class={k['num']}>
            {v.aiIndex.toFixed(1)} (#{v.rankIfReleased}/{v.totalModels})
          </dd>
        </div>
        <div>
          <dt>Pareto preview</dt>
          <dd>{v.wonLabel ? `★ ${v.wonLabel}` : v.onPareto ? 'On Pareto frontier' : 'Off frontier'}</dd>
        </div>
      </dl>
      <div class={css['releaseActions']}>
        <button type="submit" class={`${k['btn']} ${k['primary']}`} data-testid="release-model">
          {v.internal ? 'Release model' : 'Update price class'}
        </button>
        {!v.internal && !v.hasLiveProduct && (
          <button type="button" class={`${k['btn']} ${k['small']}`} onClick={() => command('models/unrelease', { id })} data-testid="unrelease-model">
            Keep internal
          </button>
        )}
      </div>
    </form>
  );
}
