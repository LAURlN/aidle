/**
 * Release & public pricing box inside ModelDetail:
 * - Internal (unreleased) models stay private while you inspect where they
 *   would land on benchmarks and the Pareto frontier.
 * - Release them under any custom name and any price class (Economy / Budget /
 *   Standard / Flagship): e.g., release a big Ultra cheaper to crush Pareto, or
 *   release a lucky Nano/Mini as Standard/Flagship for huge margins!
 */
import { useState } from 'preact/hooks';
import { MAX_MODEL_NAME } from '#engine/systems/models/index.ts';
import { sizeProfile } from '#engine/systems/models/params.ts';
import { areaRefPrice, effectiveModelPrice, PRICE_CLASSES, PRICE_CLASS_LABEL, priceClassOf, priceForClass, wonClassesLabel, type PriceClass } from '#engine/systems/models/pricing.ts';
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
  taskPrice: number;
  tokenEff: number;
}

function releasePreview(id: string, tier: PriceClass | null, customPrice: number): ReleasePreview | null {
  const g = game();
  const m = g.state.models.list.find((x) => x.id === id);
  if (!m || m.retired) return null;
  const serveEff = g.stat('serve.eff') || 1;
  const refPrice = areaRefPrice(g.content, m.area);
  const eff = effectiveModelPrice(g.content, m, g.state.models, serveEff);
  const defaultClass = (m.releasePriceClass || priceClassOf(eff.price, refPrice)) as PriceClass;
  const useCustom = Number.isFinite(customPrice) && customPrice >= 0.01 && customPrice <= 10_000;
  const keepExistingRelease = !useCustom && tier === null && m.releasePrice > 0;
  const picked = useCustom ? priceClassOf(customPrice, refPrice) : (tier ?? defaultClass);
  const pricePerM = useCustom
    ? Math.round(customPrice * 10000) / 10000
    : keepExistingRelease
      ? m.releasePrice
      : priceForClass(g.content, m.area, picked);
  const pd = frontierPriceData(g, m.area);
  const adjusted = pd.points.map((p) => {
    if (p.modelId !== m.id) return p;
    const tp = Math.round((pricePerM / p.tokenEff) * 10000) / 10000;
    const pc = priceClassOf(tp, pd.refPrice);
    return { ...p, price: pricePerM, taskPrice: tp, priceClass: pc, priceClassLabel: PRICE_CLASS_LABEL[pc] };
  });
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
    sizeName: sizeProfile(m.size, m.paramsB ?? 0, g.content.byId.sizes).label,
    defaultClass,
    hasLiveProduct: g.state.models.products.some((p) => p.model === m.id),
    aiIndex: mine?.aiIndex ?? 0,
    rankIfReleased: rankIfReleased || 1,
    totalModels: adjusted.length,
    onPareto: myIdx >= 0 && front.includes(myIdx),
    wonLabel: mine ? wonClassesLabel(mine.id, bestByClass) : '',
    pricePerM,
    taskPrice: mine?.taskPrice ?? pricePerM,
    tokenEff: mine?.tokenEff ?? 1,
  };
}

export function ReleaseBox({ id }: { id: string }) {
  const [pickClass, setPickClass] = useState<PriceClass | null>(null);
  const [customInput, setCustomInput] = useState('');
  const [draftName, setDraftName] = useState('');
  const [lastId, setLastId] = useState(id);
  const switched = id !== lastId;
  if (switched) {
    setLastId(id);
    setPickClass(null);
    setCustomInput('');
    setDraftName('');
  }
  const effPick = switched ? null : pickClass;
  const effInput = switched ? '' : customInput;
  const parsedCustom = effInput.trim() !== '' ? Number(effInput) : 0;
  const validCustom = Number.isFinite(parsedCustom) && parsedCustom >= 0.01 && parsedCustom <= 10_000 ? parsedCustom : 0;
  const json = useView(() => JSON.stringify(releasePreview(id, effPick, validCustom)), [id, effPick, validCustom]).value;
  const v = JSON.parse(json) as ReleasePreview | null;
  if (!v) return null;
  const activeClass = effPick ?? v.defaultClass;
  const g0 = game();

  const submit = (e: Event): void => {
    e.preventDefault();
    const trimmed = draftName.trim();
    const payload =
      validCustom > 0
        ? { customPrice: validCustom }
        : effPick !== null
          ? { priceClass: effPick }
          : !v.internal
            ? { customPrice: v.pricePerM }
            : { priceClass: activeClass };
    if (command('models/release', { id, ...(trimmed ? { name: trimmed } : {}), ...payload }).ok) {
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
          ? `Still internal (not on public leaderboards). Pick any name, price class, or custom $/M price.`
          : `Publicly released (${v.sizeName}). Update its listed price or pull it back to internal.`}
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
        <span>Price presets</span>
        <fieldset class={k['seg']} aria-label="Release price class" data-testid="release-class">
          {PRICE_CLASSES.map((pc) => (
            <button
              key={pc}
              type="button"
              aria-pressed={validCustom === 0 && pc === activeClass}
              onClick={() => {
                setCustomInput('');
                setPickClass(pc);
              }}
            >
              {PRICE_CLASS_LABEL[pc]} ({fmt.unit('money', priceForClass(g0.content, v.area, pc))})
            </button>
          ))}
        </fieldset>
      </div>
      <label class={css['renameField']}>
        <span>Custom price ($/M tokens)</span>
        <input
          class={k['input']}
          type="number"
          min="0.01"
          max="10000"
          step="any"
          value={effInput}
          placeholder={`Current: ${fmt.unit('money', v.pricePerM)}/M (min $0.01)`}
          onInput={(e) => setCustomInput(e.currentTarget.value)}
          data-testid="release-custom-price"
        />
      </label>
      <dl class={css['releaseStats']}>
        <div>
          <dt>Listed / task price</dt>
          <dd class={k['num']}>
            {fmt.unit('money', v.pricePerM)}/M{v.tokenEff !== 1 ? ` · ${fmt.unit('money', v.taskPrice)}/task` : ''}
          </dd>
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
          {v.internal ? 'Release model' : 'Update price'}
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
