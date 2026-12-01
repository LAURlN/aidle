/**
 * Lab › Frontier — Price & performance chart.
 * Plots capability (C) against price per M tokens (log scale) or relative
 * serving speed, with price-class bands (Economy / Budget / Standard / Flagship),
 * Pareto step line, lab toggles, interactive marker tips, and class leaderboard.
 */
import { useState } from 'preact/hooks';
import { PRICE_CLASSES, PRICE_CLASS_LABEL, type PriceClass } from '#engine/systems/models/pricing.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import k from '#ui/kit/kit.module.css';
import { Tip } from '#ui/kit/Tip.tsx';
import { LabGlyph } from './LabGlyph.tsx';
import { priceFrontierOf, type FrontierPriceAxis, type FrontierPriceData, type FrontierPricePoint } from './price-data.ts';
import css from './price-chart.module.css';

const W = 560;
const H = 260;
const pct = (v: number, of: number): string => `${(v / of) * 100}%`;

type ClassFilter = 'all' | PriceClass;

function PointTip({ p, onFront, bestInClass, gap }: { p: FrontierPricePoint; onFront: boolean; bestInClass: boolean; gap: number }) {
  return (
    <div class={css['tip']}>
      <b>{p.name}</b>
      <span class={css['tipMeta']}>
        {p.labName}
        {p.size ? ` · ${p.size}` : ''} · {p.priceClassLabel}
      </span>
      <dl class={css['tipStats']}>
        <div>
          <dt>Capability</dt>
          <dd class={k['num']}>{fmt.c(p.bench)}</dd>
        </div>
        {p.price > 0 && (
          <div>
            <dt>{p.estimated ? 'Est. price' : 'Price'}</dt>
            <dd class={k['num']}>
              {p.estimated ? '~' : ''}
              {fmt.unit('money', p.price)}/M
            </dd>
          </div>
        )}
        <div>
          <dt>Speed</dt>
          <dd class={k['num']}>{fmt.mult(p.speed)}</dd>
        </div>
        <div>
          <dt>Frontier</dt>
          <dd class={k['num']}>{onFront ? 'on frontier' : fmt.cDelta(gap)}</dd>
        </div>
      </dl>
      {bestInClass && <span class={css['tipNote']}>★ Best in {p.priceClassLabel} class</span>}
    </div>
  );
}

export function PriceChart({
  data,
  hidden,
  onToggle,
}: {
  data: FrontierPriceData;
  hidden: ReadonlySet<string>;
  onToggle: (labId: string) => void;
}) {
  const [axis, setAxis] = useState<FrontierPriceAxis>('price');
  const [priceClass, setPriceClass] = useState<ClassFilter>('all');

  const visibleLabs = data.points.filter((p) => p.you || !hidden.has(p.lab));
  const priced = visibleLabs.filter((p) => p.price > 0);
  const fullFrontier = priceFrontierOf(axis === 'price' ? priced : visibleLabs, axis);
  const shown = axis === 'price' ? priced.filter((p) => priceClass === 'all' || p.priceClass === priceClass) : visibleLabs;
  const { front, delta } = priceFrontierOf(shown, axis);
  const onFront = new Set(front);

  const xv = (p: FrontierPricePoint): number => Math.log10(Math.max(1e-4, axis === 'price' ? p.price : p.speed));
  const xs = shown.map(xv);
  const xlo = xs.length > 0 ? Math.floor(Math.min(...xs) - 0.2) : -1;
  const xhi = xs.length > 0 ? Math.ceil(Math.max(...xs) + 0.2) : 1;
  const ys = shown.map((p) => p.bench);
  const ylo = ys.length > 0 ? Math.floor(Math.min(...ys) - 0.35) : 15;
  const yhi = ys.length > 0 ? Math.max(ylo + 1, Math.ceil(Math.max(...ys) + 0.35)) : 20;
  const x = (v: number): number => ((v - xlo) / (xhi - xlo || 1)) * W;
  const y = (v: number): number => H - ((v - ylo) / (yhi - ylo || 1)) * H;

  const steps = front.map((i) => [x(xs[i] ?? 0), y(shown[i]?.bench ?? ylo)] as const);
  const path =
    steps.length === 0
      ? ''
      : `M${steps.map(([px, py], j) => (j === 0 ? `${px.toFixed(1)},${py.toFixed(1)}` : `H${px.toFixed(1)} V${py.toFixed(1)}`)).join(' ')} H${axis === 'price' ? W : 0}`;

  const xTicks = Array.from({ length: xhi - xlo + 1 }, (_, i) => xlo + i);
  const ySpan = Math.max(1, yhi - ylo);
  const yStep = ySpan > 8 ? 2 : 1;
  const yTicks: number[] = [];
  for (let c = ylo; c <= yhi; c += yStep) yTicks.push(c);

  // Price-class vertical dividers on the log price axis (0.25×, 0.65×, 1.5× refPrice).
  const dividers =
    axis === 'price' && priceClass === 'all'
      ? [0.25, 0.65, 1.5]
          .map((mult) => ({ mult, lx: Math.log10(data.refPrice * mult) }))
          .filter((d) => d.lx > xlo + 0.05 && d.lx < xhi - 0.05)
      : [];

  const summary = `${data.areaName} price and performance: ${shown.length} models, ${front.length} on the Pareto frontier.`;
  const ordered = shown
    .map((p, idx) => ({ p, idx }))
    .toSorted((a, b) => b.p.bench - a.p.bench || a.p.price - b.p.price);

  return (
    <div class={css['wrap']} data-testid="frontier-price-view">
      <div class={css['controls']}>
        {axis === 'price' && (
          <fieldset class={k['seg']} aria-label="Price class" data-testid="frontier-price-class">
            <button type="button" aria-pressed={priceClass === 'all'} onClick={() => setPriceClass('all')}>
              All classes
            </button>
            {PRICE_CLASSES.map((pc) => (
              <button key={pc} type="button" aria-pressed={priceClass === pc} onClick={() => setPriceClass(pc)}>
                {PRICE_CLASS_LABEL[pc]}
              </button>
            ))}
          </fieldset>
        )}
        <fieldset class={k['seg']} aria-label="Horizontal axis" data-testid="frontier-price-axis">
          <button type="button" aria-pressed={axis === 'price'} onClick={() => setAxis('price')}>
            Price
          </button>
          <button type="button" aria-pressed={axis === 'speed'} onClick={() => setAxis('speed')}>
            Speed
          </button>
        </fieldset>
      </div>

      {shown.length === 0 ? (
        <p class={k['empty']}>
          No {axis === 'price' && priceClass !== 'all' ? `${PRICE_CLASS_LABEL[priceClass].toLowerCase()} ` : ''}
          {data.areaName.toLowerCase()} models to plot yet.
        </p>
      ) : (
        <figure class={css['figure']}>
          <div class={css['plot']}>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary}>
              {yTicks.map((c) => (
                <line key={c} class={css['grid']} x1="0" x2={W} y1={y(c)} y2={y(c)} />
              ))}
              {dividers.map((d) => (
                <line key={d.mult} class={css['divider']} x1={x(d.lx)} x2={x(d.lx)} y1="0" y2={H} />
              ))}
              {path && <path class={css['front']} d={path} />}
            </svg>
            {shown.map((p, i) => {
              const best = p.price > 0 && fullFrontier.bestByClass[p.priceClass] === p.id;
              return (
                <span key={p.id} class={css['markerWrap']} style={{ left: pct(x(xs[i] ?? 0), W), top: pct(y(p.bench), H) }}>
                  <Tip
                    label={`${p.name} (${p.labName}): cap ${fmt.c(p.bench)}, ${p.price > 0 ? `${fmt.unit('money', p.price)}/M` : 'unpriced'}`}
                    content={() => <PointTip p={p} onFront={onFront.has(i)} bestInClass={best} gap={delta[i] ?? 0} />}
                  >
                    <button
                      type="button"
                      class={p.you ? css['markerYou'] : css['markerRival']}
                      data-tone={p.tone}
                      data-front={onFront.has(i) || undefined}
                      aria-label={`${p.name}: ${p.priceClassLabel}, cap ${fmt.c(p.bench)}`}
                    >
                      <LabGlyph shape={p.shape} class={css['glyph']} />
                    </button>
                  </Tip>
                </span>
              );
            })}
            {yTicks.map((c) => (
              <span key={c} class={css['yTick']} style={{ top: pct(y(c), H) }}>
                {c}
              </span>
            ))}
            {xTicks.map((e) => (
              <span key={e} class={css['xTick']} style={{ left: pct(x(e), W) }}>
                {axis === 'price' ? fmt.unit('money', 10 ** e) : fmt.mult(10 ** e)}
              </span>
            ))}
          </div>

          <figcaption class={css['legend']}>
            <span class={css['legendStatic']}>
              <i class={css['keyFront']} aria-hidden="true" /> Pareto frontier (best cap at or under each {axis === 'price' ? 'price' : 'speed'})
            </span>
            <span class={css['legendStatic']}>
              <LabGlyph shape="you" class={css['legendGlyphYou']} /> your models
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
              <th scope="col">Class</th>
              <th scope="col">{axis === 'price' ? 'Per M tokens' : 'Speed'}</th>
              <th scope="col">Cap</th>
              <th scope="col">Frontier</th>
            </tr>
          </thead>
          <tbody>
            {ordered.map(({ p, idx }) => {
              const best = p.price > 0 && fullFrontier.bestByClass[p.priceClass] === p.id;
              return (
                <tr key={p.id} data-you={p.you || undefined} data-tone={p.tone}>
                  <th scope="row">
                    <b>
                      {p.name}
                      {best && <span class={css['bestBadge']}> ★ Best</span>}
                    </b>
                    <small>
                      <LabGlyph shape={p.shape} class={p.you ? css['rowGlyphYou'] : css['rowGlyph']} />
                      <span>
                        {p.labName}
                        {p.size ? ` · ${p.size}` : ''}
                        {p.estimated ? ' · est. price' : ''}
                      </span>
                    </small>
                  </th>
                  <td>{p.priceClassLabel}</td>
                  <td class={k['num']}>{axis === 'price' ? `${p.estimated ? '~' : ''}${fmt.unit('money', p.price)}` : fmt.mult(p.speed)}</td>
                  <td class={k['num']}>{fmt.c(p.bench)}</td>
                  <td class={k['num']}>{onFront.has(idx) ? 'on it' : fmt.cDelta(delta[idx] ?? 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
