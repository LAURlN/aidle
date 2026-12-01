/**
 * Lab › Frontier — Price vs Index & Speed vs Index scatter charts (Artificial Analysis style).
 * Uses dynamic cumulative ("at or under") price-class caps so a cheaper, stronger
 * model automatically holds the crown for higher price tiers too.
 */
import { useState } from 'preact/hooks';
import { PRICE_CLASSES, PRICE_CLASS_LABEL, withinPriceClass, wonClassesLabel, type PriceClass } from '#engine/systems/models/pricing.ts';
import { select } from '#ui/app/ui-state.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import k from '#ui/kit/kit.module.css';
import { closeTip, Tip } from '#ui/kit/Tip.tsx';
import { LabGlyph } from './LabGlyph.tsx';
import { priceFrontierOf, type FrontierPriceAxis, type FrontierPriceData, type FrontierPricePoint } from './price-data.ts';
import css from './price-chart.module.css';

const W = 560;
const H = 260;
const pct = (v: number, of: number): string => `${(v / of) * 100}%`;

type ClassFilter = 'all' | PriceClass;

function fmtTickPrice(v: number): string {
  if (v < 0.1) return `$${v.toFixed(2)}`;
  if (v < 1) return `$${v.toFixed(1)}`;
  return fmt.unit('money', v);
}

function PointTip({ p, onFront, wonLabel, gap }: { p: FrontierPricePoint; onFront: boolean; wonLabel: string; gap: number }) {
  return (
    <div class={css['tip']}>
      <b>{p.name}</b>
      <span class={css['tipMeta']}>
        {p.labName}
        {p.size ? ` · ${p.size}` : ''} · {p.priceClassLabel}
      </span>
      <dl class={css['tipStats']}>
        <div>
          <dt>AI Index</dt>
          <dd class={k['num']}>{p.aiIndex.toFixed(1)}</dd>
        </div>
        {p.price > 0 && (
          <div>
            <dt>{p.estimated ? 'Est. list price' : 'List price'}</dt>
            <dd class={k['num']}>
              {p.estimated ? '~' : ''}
              {fmt.unit('money', p.price)}/M
            </dd>
          </div>
        )}
        {p.price > 0 && p.tokenEff !== 1 && (
          <div>
            <dt>Task price ({fmt.mult(p.tokenEff)} tok eff)</dt>
            <dd class={k['num']}>{fmt.unit('money', p.taskPrice)}/task</dd>
          </div>
        )}
        <div>
          <dt>Output speed</dt>
          <dd class={k['num']}>{p.tps} tok/s</dd>
        </div>
        <div>
          <dt>Latency (TTFT)</dt>
          <dd class={k['num']}>{p.ttft.toFixed(2)} s</dd>
        </div>
        <div>
          <dt>Frontier</dt>
          <dd class={k['num']}>{onFront ? 'on frontier' : fmt.signed(Math.round(gap))}</dd>
        </div>
      </dl>
      {wonLabel && <span class={css['tipNote']}>★ {wonLabel}</span>}
      {p.you && p.modelId && (
        <button
          type="button"
          class={`${k['btn']} ${k['small']} ${css['tipOpen']}`}
          onClick={() => {
            closeTip();
            select({ kind: 'model', id: p.modelId });
          }}
          data-testid="tip-open-model"
        >
          Open model options →
        </button>
      )}
    </div>
  );
}

export function PriceChart({
  data,
  axis,
  hidden,
  onToggle,
}: {
  data: FrontierPriceData;
  axis: FrontierPriceAxis;
  hidden: ReadonlySet<string>;
  onToggle: (labId: string) => void;
}) {
  const [priceClass, setPriceClass] = useState<ClassFilter>('all');

  const visibleLabs = data.points.filter((p) => p.you || !hidden.has(p.lab));
  const priced = visibleLabs.filter((p) => p.price > 0);
  const fullFrontier = priceFrontierOf(axis === 'price' ? priced : visibleLabs, axis, data.refPrice);
  const shown =
    axis === 'price'
      ? priced.filter((p) => priceClass === 'all' || withinPriceClass(p.taskPrice, data.refPrice, priceClass))
      : visibleLabs;
  const { front, delta } = priceFrontierOf(shown, axis, data.refPrice);
  const onFront = new Set(front);

  const xv = (p: FrontierPricePoint): number => Math.log10(Math.max(1e-4, axis === 'price' ? p.taskPrice : p.tps));
  const xs = shown.map(xv);
  const xlo = xs.length > 0 ? Math.floor(Math.min(...xs) - 0.15) : axis === 'price' ? -1 : 1;
  const xhi = xs.length > 0 ? Math.ceil(Math.max(...xs) + 0.15) : axis === 'price' ? 1 : 3;
  const ys = shown.map((p) => p.aiIndex);
  const ylo = ys.length > 0 ? Math.max(0, Math.floor((Math.min(...ys) - 5) / 10) * 10) : 0;
  const yhi = ys.length > 0 ? Math.min(100, Math.max(ylo + 20, Math.ceil((Math.max(...ys) + 5) / 10) * 10)) : 100;
  const x = (v: number): number => ((v - xlo) / (xhi - xlo || 1)) * W;
  const y = (v: number): number => H - ((v - ylo) / (yhi - ylo || 1)) * H;

  const steps = front.map((i) => [x(xs[i] ?? 0), y(shown[i]?.aiIndex ?? ylo)] as const);
  const path =
    steps.length === 0
      ? ''
      : `M${steps.map(([px, py], j) => (j === 0 ? `${px.toFixed(1)},${py.toFixed(1)}` : `H${px.toFixed(1)} V${py.toFixed(1)}`)).join(' ')} H${axis === 'price' ? W : 0}`;

  const xTicks = Array.from({ length: xhi - xlo + 1 }, (_, i) => xlo + i);
  const yStep = yhi - ylo > 50 ? 20 : 10;
  const yTicks: number[] = [];
  for (let v = ylo; v <= yhi; v += yStep) yTicks.push(v);

  const dividers =
    axis === 'price' && priceClass === 'all'
      ? [0.25, 0.65, 1.5]
          .map((mult) => ({ mult, lx: Math.log10(data.refPrice * mult) }))
          .filter((d) => d.lx > xlo + 0.05 && d.lx < xhi - 0.05)
      : [];

  const summary = `${data.areaName} ${axis === 'price' ? 'price' : 'speed'} vs Artificial Intelligence Index: ${shown.length} models, ${front.length} on the Pareto frontier.`;
  const ordered = shown
    .map((p, idx) => ({ p, idx }))
    .toSorted((a, b) => b.p.aiIndex - a.p.aiIndex || a.p.price - b.p.price);

  return (
    <div class={css['wrap']} data-testid="frontier-price-view">
      {axis === 'price' && (
        <div class={css['controls']}>
          <fieldset class={k['seg']} aria-label="Budget ceiling" data-testid="frontier-price-class">
            <button type="button" aria-pressed={priceClass === 'all'} onClick={() => setPriceClass('all')}>
              All prices
            </button>
            {PRICE_CLASSES.map((pc) => (
              <button key={pc} type="button" aria-pressed={priceClass === pc} onClick={() => setPriceClass(pc)}>
                {pc === 'flagship' ? PRICE_CLASS_LABEL[pc] : `≤ ${PRICE_CLASS_LABEL[pc]}`}
              </button>
            ))}
          </fieldset>
        </div>
      )}

      {shown.length === 0 ? (
        <p class={k['empty']}>
          No {axis === 'price' && priceClass !== 'all' ? `${PRICE_CLASS_LABEL[priceClass].toLowerCase()} ` : ''}
          {data.areaName.toLowerCase()} models to plot yet.
        </p>
      ) : (
        <figure class={css['figure']}>
          <div class={css['plot']}>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary}>
              {yTicks.map((v) => (
                <line key={v} class={css['grid']} x1="0" x2={W} y1={y(v)} y2={y(v)} />
              ))}
              {dividers.map((d) => (
                <line key={d.mult} class={css['divider']} x1={x(d.lx)} x2={x(d.lx)} y1="0" y2={H} />
              ))}
              {path && <path class={css['front']} d={path} />}
            </svg>
            {shown.map((p, i) => {
              const won = p.price > 0 ? wonClassesLabel(p.id, fullFrontier.bestByClass) : '';
              return (
                <span key={p.id} class={css['markerWrap']} style={{ left: pct(x(xs[i] ?? 0), W), top: pct(y(p.aiIndex), H) }}>
                  <Tip
                    label={`${p.name} (${p.labName}): AI Index ${p.aiIndex.toFixed(1)}, ${p.price > 0 ? `${fmt.unit('money', p.price)}/M` : `${p.tps} tok/s`}`}
                    class={p.you ? css['markerYou'] : css['markerRival']}
                    content={() => <PointTip p={p} onFront={onFront.has(i)} wonLabel={won} gap={delta[i] ?? 0} />}
                  >
                    <span data-tone={p.tone} data-front={onFront.has(i) || undefined}>
                      <LabGlyph shape={p.shape} class={css['glyph']} />
                    </span>
                  </Tip>
                </span>
              );
            })}
            {yTicks.map((v) => (
              <span key={v} class={css['yTick']} style={{ top: pct(y(v), H) }}>
                {v}
              </span>
            ))}
            {xTicks.map((e) => (
              <span key={e} class={css['xTick']} style={{ left: pct(x(e), W) }}>
                {axis === 'price' ? fmtTickPrice(10 ** e) : `${Math.round(10 ** e)} tok/s`}
              </span>
            ))}
          </div>

          <figcaption class={css['legend']}>
            <span class={css['legendStatic']}>
              <i class={css['keyFront']} aria-hidden="true" /> Pareto frontier (highest AI Index at or {axis === 'price' ? 'under each price' : 'above each speed'})
            </span>
            <span class={css['legendStatic']}>
              <LabGlyph shape="you" class={css['legendGlyphYou']} /> your live models
            </span>
            {data.labs.map((lab) => {
              const on = !hidden.has(lab.id);
              return (
                <button
                  key={lab.id}
                  type="button"
                  class={css['labToggle']}
                  data-tone={lab.tone}
                  aria-pressed={on}
                  onClick={() => onToggle(lab.id)}
                >
                  <LabGlyph shape={lab.shape} class={css['legendGlyph']} />
                  <span>{lab.name}</span>
                </button>
              );
            })}
          </figcaption>
        </figure>
      )}

      {ordered.length > 0 && (
        <table class={css['table']} data-testid="frontier-price-table">
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">{axis === 'price' ? 'Task price' : 'Speed'}</th>
              <th scope="col">TTFT</th>
              <th scope="col">AI Index</th>
              <th scope="col">Frontier</th>
            </tr>
          </thead>
          <tbody>
            {ordered.map(({ p, idx }) => {
              const won = p.price > 0 ? wonClassesLabel(p.id, fullFrontier.bestByClass) : '';
              return (
                <tr key={p.id} data-you={p.you || undefined} data-tone={p.tone}>
                  <th scope="row">
                    {p.you && p.modelId ? (
                      <button type="button" class={css['rowBtn']} onClick={() => select({ kind: 'model', id: p.modelId })}>
                        <b>
                          {p.name}
                          {won && <span class={css['bestBadge']}> ★ {won}</span>}
                        </b>
                        <small>
                          <LabGlyph shape={p.shape} class={css['rowGlyphYou']} />
                          <span>
                            {p.labName}
                            {p.size ? ` · ${p.size}` : ''}
                            {p.price > 0 ? ` · ${p.priceClassLabel}` : ''}
                            {p.estimated ? ' · est.' : ''}
                          </span>
                        </small>
                      </button>
                    ) : (
                      <>
                        <b>
                          {p.name}
                          {won && <span class={css['bestBadge']}> ★ {won}</span>}
                        </b>
                        <small>
                          <LabGlyph shape={p.shape} class={css['rowGlyph']} />
                          <span>
                            {p.labName}
                            {p.price > 0 ? ` · ${p.priceClassLabel}` : ''}
                          </span>
                        </small>
                      </>
                    )}
                  </th>
                  <td class={k['num']}>
                    {axis === 'price'
                      ? `${p.estimated ? '~' : ''}${fmt.unit('money', p.taskPrice)}${p.tokenEff !== 1 ? ` (${fmt.mult(p.tokenEff)})` : ''}`
                      : `${p.tps} tok/s`}
                  </td>
                  <td class={k['num']}>{p.ttft.toFixed(2)} s</td>
                  <td class={k['num']}>{p.aiIndex.toFixed(1)}</td>
                  <td class={k['num']}>{onFront.has(idx) ? 'on it' : fmt.signed(Math.round(delta[idx] ?? 0))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
