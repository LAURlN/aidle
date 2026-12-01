/**
 * Pop-up shown when a newly pre-trained or distilled model finishes training.
 * Displays its Artificial Intelligence Index, specialization benchmark breakdown,
 * speed/latency, and live Pareto price-class preview so the player can choose:
 * - Release (under any name and price class)
 * - Keep internal (hold privately for now; release later anytime)
 * - Retire (discard immediately)
 */
import { useState } from 'preact/hooks';
import type { Game } from '#engine/game.ts';
import { MAX_MODEL_NAME } from '#engine/systems/models/index.ts';
import { sizeProfile } from '#engine/systems/models/params.ts';
import { areaRefPrice, effectiveModelPrice, PRICE_CLASSES, PRICE_CLASS_LABEL, priceClassOf, priceForClass, wonClassesLabel, type PriceClass } from '#engine/systems/models/pricing.ts';
import { modelStandings } from '#engine/systems/models/standing.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { Sheet } from '#ui/kit/Sheet.tsx';
import { frontierPriceData, priceFrontierOf } from '#ui/panels/lab-frontier/price-data.ts';
import css from './ModelReadyModal.module.css';

interface BenchRow {
  label: string;
  score: number;
  rank: number;
  total: number;
}

export interface ReviewView {
  id: string;
  name: string;
  area: string;
  areaName: string;
  sizeName: string;
  distilled: boolean;
  teacherName: string;
  aiIndex: number;
  rank: number;
  totalModels: number;
  tps: number;
  ttft: number;
  benchmarks: BenchRow[];
  defaultClass: PriceClass;
  pricePerM: number;
  taskPrice: number;
  tokenEff: number;
  onPareto: boolean;
  wonLabel: string;
  standingTier: string;
  standingText: string;
  autoPaused: boolean;
}

export function reviewView(g: Game, tier: PriceClass | null, customPrice = 0): ReviewView | null {
  if (g.state.events.tray.length > 0) return null;
  const id = g.state.models.pendingReview;
  if (!id) return null;
  const m = g.state.models.list.find((x) => x.id === id);
  if (!m || m.retired) return null;
  const serveEff = g.stat('serve.eff') || 1;
  const labTokEff = g.content.byId.stats.has('token.eff') ? g.stat('token.eff') || 1 : 1;
  const refPrice = areaRefPrice(g.content, m.area);
  const eff = effectiveModelPrice(g.content, m, g.state.models, serveEff);
  const defaultClass = (m.releasePriceClass || priceClassOf(eff.price, refPrice)) as PriceClass;
  const useCustom = Number.isFinite(customPrice) && customPrice >= 0.01 && customPrice <= 10_000;
  const picked = useCustom ? priceClassOf(customPrice, refPrice) : (tier ?? defaultClass);
  const pricePerM = useCustom ? Math.round(customPrice * 10000) / 10000 : priceForClass(g.content, m.area, picked);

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
  const sortedTotal = adjusted.toSorted((a, b) => b.aiIndex - a.aiIndex || a.taskPrice - b.taskPrice);
  const rank = sortedTotal.findIndex((p) => p.modelId === m.id) + 1;

  const subDefs = [
    ['general', 'General'],
    ['coding', 'Coding'],
    ['creative', 'Creative'],
    ['fast', 'Fast'],
  ] as const;
  const benchmarks: BenchRow[] = [];
  if (mine) {
    for (const [key, label] of subDefs) {
      const score = mine.sub[key];
      if (score === null) continue;
      const pool = adjusted.filter((p) => p.sub[key] !== null).toSorted((a, b) => (b.sub[key] ?? 0) - (a.sub[key] ?? 0));
      const r = pool.findIndex((p) => p.modelId === m.id) + 1;
      benchmarks.push({ label, score, rank: r || 1, total: pool.length });
    }
  }

  const st = modelStandings(g.content, g.state, g.state.models, serveEff, labTokEff).get(m.id);
  let standingTier = '';
  let standingText = '';
  if (st) {
    standingTier = st.tier;
    if (st.tier === 'world_top') standingText = `♛ #1 worldwide · ${st.worldLists.slice(0, 3).join(' · ')}`;
    else if (st.tier === 'lab_top') standingText = `★ Best in your lab · ${st.labLists.slice(0, 3).join(' · ')}`;
    else if (st.tier === 'outclassed') standingText = `▼ Outclassed by ${st.outclassedBy}`;
    else standingText = 'Not #1 in any category';
  }

  const teacherName = m.teacher ? (g.state.models.list.find((x) => x.id === m.teacher)?.name ?? '') : '';
  const pauseReason = g.state.clock.pauseReason ?? '';
  const autoPaused = g.state.clock.paused && pauseReason.endsWith('finished');

  return {
    id: m.id,
    name: m.name,
    area: m.area,
    areaName: g.content.byId.areas.get(m.area)?.name ?? m.area,
    sizeName: sizeProfile(m.size, m.paramsB ?? 0, g.content.byId.sizes).label,
    distilled: m.teacher !== null,
    teacherName,
    aiIndex: mine?.aiIndex ?? 0,
    rank: rank || 1,
    totalModels: adjusted.length,
    tps: mine?.tps ?? 100,
    ttft: mine?.ttft ?? 0.3,
    benchmarks,
    defaultClass,
    pricePerM,
    taskPrice: mine?.taskPrice ?? pricePerM,
    tokenEff: mine?.tokenEff ?? 1,
    onPareto: myIdx >= 0 && front.includes(myIdx),
    wonLabel: mine ? wonClassesLabel(mine.id, bestByClass) : '',
    standingTier,
    standingText,
    autoPaused,
  };
}

export function ModelReadyModal() {
  const [pickClass, setPickClass] = useState<PriceClass | null>(null);
  const [customInput, setCustomInput] = useState('');
  const [draftName, setDraftName] = useState('');
  const [lastId, setLastId] = useState('');
  const pendingId = useView((g) => (g.state.events.tray.length === 0 ? g.state.models.pendingReview : ''), []).value;
  const switched = pendingId !== '' && pendingId !== lastId;
  if (switched) {
    setLastId(pendingId);
    setPickClass(null);
    setCustomInput('');
    setDraftName('');
  }
  const effPick = switched ? null : pickClass;
  const effInput = switched ? '' : customInput;
  const parsedCustom = effInput.trim() !== '' ? Number(effInput) : 0;
  const validCustom = Number.isFinite(parsedCustom) && parsedCustom >= 0.01 && parsedCustom <= 10_000 ? parsedCustom : 0;
  const json = useView((g) => JSON.stringify(reviewView(g, effPick, validCustom)), [effPick, validCustom]).value;
  const v = JSON.parse(json) as ReviewView | null;

  const g0 = game();
  const activeClass = effPick ?? v?.defaultClass ?? 'standard';

  const resetDraft = (): void => {
    setPickClass(null);
    setCustomInput('');
    setDraftName('');
  };

  const resumeIfAutoPaused = (): void => {
    if (v?.autoPaused) command('clock/setPaused', { paused: false });
  };

  const onKeepInternal = (): void => {
    if (!v) return;
    resetDraft();
    command('models/keepInternal', { id: v.id });
    resumeIfAutoPaused();
  };

  const onRelease = (e: Event): void => {
    e.preventDefault();
    if (!v) return;
    const trimmed = draftName.trim();
    const payload = validCustom > 0 ? { customPrice: validCustom } : { priceClass: activeClass };
    if (command('models/release', { id: v.id, ...(trimmed ? { name: trimmed } : {}), ...payload }).ok) {
      resetDraft();
      resumeIfAutoPaused();
    }
  };

  const onRetire = (): void => {
    if (!v) return;
    if (command('models/retire', { id: v.id }).ok) {
      resetDraft();
      resumeIfAutoPaused();
    }
  };

  return (
    <Sheet open={Boolean(v)} title={v ? `Model ready: ${v.name}` : 'Model ready'} onClose={onKeepInternal} wide testId="model-ready-modal">
      {v && (
        <form class={css['body']} onSubmit={onRelease}>
          <div class={css['meta']}>
            <span>
              {v.areaName} · {v.sizeName}
              {v.distilled && v.teacherName ? ` · distilled from ${v.teacherName}` : ''}
            </span>
            <span class={css['unreleasedPill']}>UNRELEASED</span>
            {v.autoPaused && <span class={css['pausedPill']}>Paused for review</span>}
          </div>

          {v.standingText && (
            <p class={css['standing']} data-standing={v.standingTier}>
              {v.standingText}
            </p>
          )}

          <dl class={css['stats']}>
            <div>
              <dt>Total AI Index</dt>
              <dd class={k['num']}>
                <b>{fmt.ai(v.aiIndex)}</b> <span class={k['muted']}>(#{v.rank}/{v.totalModels})</span>
              </dd>
            </div>
            <div>
              <dt>Output speed</dt>
              <dd class={k['num']}>{v.tps} tok/s</dd>
            </div>
            <div>
              <dt>Latency (TTFT)</dt>
              <dd class={k['num']}>{v.ttft.toFixed(2)} s</dd>
            </div>
            <div>
              <dt>Pareto preview</dt>
              <dd>{v.wonLabel ? `★ ${v.wonLabel}` : v.onPareto ? 'On Pareto frontier' : 'Off frontier'}</dd>
            </div>
          </dl>

          {v.benchmarks.length > 0 && (
            <div class={css['benches']}>
              <h4>Benchmark breakdown</h4>
              <ul class={css['benchList']}>
                {v.benchmarks.map((b) => (
                  <li key={b.label}>
                    <div class={css['benchHead']}>
                      <span>{b.label}</span>
                      <span class={k['num']}>
                        <b>{fmt.ai(b.score)}</b> <small class={k['muted']}>#{b.rank}/{b.total}</small>
                      </span>
                    </div>
                    <div class={css['track']} aria-hidden="true">
                      <span class={css['fill']} style={{ width: `${Math.max(4, Math.min(100, b.score)).toFixed(1)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div class={css['releaseOpts']}>
            <label class={css['field']}>
              <span>Release name</span>
              <input
                class={k['input']}
                value={draftName}
                maxLength={MAX_MODEL_NAME}
                placeholder={v.name}
                autocomplete="off"
                spellcheck={false}
                onInput={(e) => setDraftName(e.currentTarget.value)}
                data-testid="review-name"
              />
            </label>
            <div class={css['field']}>
              <span>
                Price presets ({fmt.unit('money', v.pricePerM)}/M
                {v.tokenEff !== 1 ? ` · ${fmt.unit('money', v.taskPrice)}/task at ${fmt.mult(v.tokenEff)} tok eff` : ''})
              </span>
              <fieldset class={k['seg']} aria-label="Release price class" data-testid="review-price-class">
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
            <label class={css['field']}>
              <span>Custom price ($/M tokens)</span>
              <input
                class={k['input']}
                type="number"
                min="0.01"
                max="10000"
                step="any"
                value={effInput}
                placeholder={`Preset: ${fmt.unit('money', priceForClass(g0.content, v.area, activeClass))}/M (min $0.01)`}
                onInput={(e) => setCustomInput(e.currentTarget.value)}
                data-testid="review-custom-price"
              />
            </label>
          </div>

          <div class={css['actions']}>
            <button type="submit" class={`${k['btn']} ${k['primary']}`} data-testid="review-release">
              Release
            </button>
            <button type="button" class={k['btn']} onClick={onKeepInternal} data-testid="review-keep">
              Keep internal
            </button>
            <button type="button" class={`${k['btn']} ${css['retireBtn']}`} onClick={onRetire} data-testid="review-retire">
              Retire
            </button>
          </div>
          <p class={css['hint']}>Keeping a model internal keeps it off public leaderboards — you can release or retire it anytime in Lab › Models.</p>
        </form>
      )}
    </Sheet>
  );
}
