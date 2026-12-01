/**
 * Price and smarts (GDD §2.7, direction §5b): Pareto frontier for every open
 * model area (Vision, Text, Image). Plots rival models and your products by
 * price (log) or serving speed against benchmark score, with the frontier step
 * line and full breakdown table below. [NEON] copy is placeholder.
 */
import { useState } from 'preact/hooks';
import { bestAtOrUnderClasses, PRICE_CLASSES, PRICE_CLASS_LABEL, withinPriceClass, wonClassesLabel, type PriceClass } from '#engine/systems/models/pricing.ts';
import { select } from '#ui/app/ui-state.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import k from '#ui/kit/kit.module.css';
import { frontierOf, type Axis, type DotView, type ParetoAreaView } from './data.ts';
import css from './rivals.module.css';

const W = 400;
const H = 220;
const pct = (v: number, of: number): string => `${(v / of) * 100}%`;

type ClassFilter = 'all' | PriceClass;

export function Pareto({ areas, version }: { areas: ParetoAreaView[]; version: number }) {
  const [pickArea, setPickArea] = useState<string | null>(null);
  const [axis, setAxis] = useState<Axis>('price');
  const [priceClass, setPriceClass] = useState<ClassFilter>('all');
  const active =
    areas.find((a) => a.area === pickArea) ??
    areas.find((a) => a.isIndex && a.dots.some((d) => d.price > 0)) ??
    areas.find((a) => a.dots.length > 0) ??
    areas[0];
  if (!active) return null;

  const priced = active.dots.filter((d) => d.price > 0);
  const bestByClass = bestAtOrUnderClasses(priced, active.refPrice, (d) => d.ii);
  const dots = axis === 'price' ? priced.filter((d) => priceClass === 'all' || withinPriceClass(d.price, active.refPrice, priceClass)) : active.dots;
  const ii = active.youBest;
  const { front, delta } = frontierOf(dots, axis);
  const xv = (d: DotView): number => Math.log10(axis === 'price' ? d.price : d.speed);
  const xs = dots.map(xv);
  const xlo = xs.length > 0 ? Math.floor(Math.min(...xs) - 0.15) : -1;
  const xhi = xs.length > 0 ? Math.ceil(Math.max(...xs) + 0.15) : 1;
  const ys = [...dots.map((d) => d.ii), ...(ii > 0 ? [ii] : [])];
  const ylo = Math.max(0, Math.floor((Math.min(...ys) - 5) / 10) * 10);
  const yhi = Math.min(100, Math.max(ylo + 20, Math.ceil((Math.max(...ys) + 5) / 10) * 10));
  const x = (v: number): number => ((v - xlo) / (xhi - xlo || 1)) * W;
  const y = (v: number): number => H - ((v - ylo) / (yhi - ylo || 1)) * H;
  // The frontier, from its best end: cheapest (left) for price, fastest (right) for speed.
  const steps = front.map((i) => [x(xs[i] ?? 0), y(dots[i]?.ii ?? 0)] as const);
  const path = steps.length === 0 ? '' : `M${steps.map(([px, py], j) => (j === 0 ? `${px.toFixed(1)},${py.toFixed(1)}` : `H${px.toFixed(1)} V${py.toFixed(1)}`)).join(' ')} H${axis === 'price' ? W : 0}`;
  const onFront = new Set(front);
  // Label frontier points from the smartest down, skipping any that would sit on a placed label.
  const labelled: number[] = [];
  for (const i of front.toSorted((a, b) => (dots[b]?.ii ?? 0) - (dots[a]?.ii ?? 0))) {
    const [px, py] = [x(xs[i] ?? 0), y(dots[i]?.ii ?? 0)];
    if (labelled.every((j) => Math.abs(x(xs[j] ?? 0) - px) > W * 0.22 || Math.abs(y(dots[j]?.ii ?? 0) - py) > H * 0.09)) labelled.push(i);
  }
  const xTicks = Array.from({ length: xhi - xlo + 1 }, (_, i) => xlo + i);
  const yTicks = Array.from({ length: (yhi - ylo) / 10 + 1 }, (_, i) => ylo + i * 10);
  const xLabel = (e: number): string => (axis === 'price' ? fmt.unit('money', 10 ** e) : fmt.mult(10 ** e));
  const mine = dots.filter((d) => d.you).length;
  const summary = `${active.name} models: ${dots.length - mine} rival, ${mine} yours, ${front.length} on the frontier.${active.isIndex ? ` Index v${version}.` : ''}`;
  return (
    <section class={k['card']} aria-label="Price and smarts">
      <div class={css['paretoHead']}>
        <div>
          <h3>Price and smarts</h3>
          <p class={k['muted']}>
            {active.name} models.{active.isIndex ? ` Index v${version}: the newest benchmarks.` : ` Scored on ${active.name.toLowerCase()} benchmarks.`}
          </p>
        </div>
        <div class={css['paretoControls']}>
          {areas.length > 1 && (
            <fieldset class={k['seg']} aria-label="Pareto model type" data-testid="pareto-area">
              {areas.map((a) => (
                <button key={a.area} type="button" aria-pressed={a.area === active.area} onClick={() => setPickArea(a.area)}>
                  {a.name}
                </button>
              ))}
            </fieldset>
          )}
          <fieldset class={k['seg']} aria-label="Horizontal axis">
            <button type="button" aria-pressed={axis === 'price'} onClick={() => setAxis('price')}>
              Price
            </button>
            <button type="button" aria-pressed={axis === 'speed'} onClick={() => setAxis('speed')}>
              Speed
            </button>
          </fieldset>
        </div>
      </div>
      {axis === 'price' && priced.length > 0 && (
        <div class={css['classBar']}>
          <fieldset class={k['seg']} aria-label="Price class" data-testid="pareto-class">
            <button type="button" aria-pressed={priceClass === 'all'} onClick={() => setPriceClass('all')}>
              All classes
            </button>
            {PRICE_CLASSES.map((pc) => (
              <button key={pc} type="button" aria-pressed={priceClass === pc} onClick={() => setPriceClass(pc)}>
                {pc === 'flagship' ? PRICE_CLASS_LABEL[pc] : `≤ ${PRICE_CLASS_LABEL[pc]}`}
              </button>
            ))}
          </fieldset>
        </div>
      )}
      {dots.length === 0 ? (
        <p class={k['empty']}>
          No {axis === 'price' && priceClass !== 'all' ? `${PRICE_CLASS_LABEL[priceClass].toLowerCase()} ` : axis === 'price' ? 'priced ' : ''}
          {active.name.toLowerCase()} models yet.
        </p>
      ) : (
        <figure class={css['chart']}>
          <div class={css['plot']}>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary}>
              {yTicks.map((v) => (
                <line key={v} class={css['grid']} x1="0" x2={W} y1={y(v)} y2={y(v)} />
              ))}
              {ii > 0 && <line class={css['youLine']} x1="0" x2={W} y1={y(ii)} y2={y(ii)} />}
              {ii > 0 && dots.map((d, i) => (d.straw ? <line key={d.id} class={css['straw']} x1={x(xs[i] ?? 0)} x2={x(xs[i] ?? 0)} y1={y(d.ii)} y2={y(ii)} /> : null))}
              {path && <path class={css['front']} d={path} />}
            </svg>
            {dots.map((d, i) => (
              <i key={d.id} class={css['pt']} data-front={onFront.has(i) || undefined} data-you={d.you || undefined} style={{ left: pct(x(xs[i] ?? 0), W), top: pct(y(d.ii), H) }} aria-hidden="true" />
            ))}
            {labelled.map((i) => (
              <span key={i} class={css['ptLabel']} style={{ left: pct(x(xs[i] ?? 0), W), top: pct(y(dots[i]?.ii ?? 0), H) }}>
                {dots[i]?.name}
              </span>
            ))}
            {ii > 0 && (
              <span class={css['youLabel']} style={{ top: pct(y(ii), H) }}>
                you: {fmt.num(Math.round(ii))}
              </span>
            )}
            {yTicks.map((v) => (
              <span key={v} class={css['yTick']} style={{ top: pct(y(v), H) }}>
                {v}
              </span>
            ))}
            {xTicks.map((e) => (
              <span key={e} class={css['xTick']} style={{ left: pct(x(e), W) }}>
                {xLabel(e)}
              </span>
            ))}
          </div>
          <figcaption class={css['legend']}>
            <span>
              <i class={css['keyFront']} aria-hidden="true" /> frontier: the smartest at or under each {axis === 'price' ? 'price' : 'speed'}
            </span>
            <span>
              <i class={css['keyPt']} aria-hidden="true" /> a rival model
            </span>
            {mine > 0 && (
              <span>
                <i class={css['keyPt']} data-you aria-hidden="true" /> your product
              </span>
            )}
            {ii > 0 && (
              <span>
                <i class={css['keyYou']} aria-hidden="true" /> your best score
              </span>
            )}
            {dots.some((d) => d.straw) && (
              <span>
                <i class={css['keyStraw']} aria-hidden="true" /> distils your model
              </span>
            )}
          </figcaption>
        </figure>
      )}
      {dots.length > 0 && (
        <table class={css['table']}>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">{axis === 'price' ? 'Per M tokens' : 'Speed'}</th>
              <th scope="col">Score</th>
              <th scope="col">To frontier</th>
            </tr>
          </thead>
          <tbody>
            {dots.map((d, i) => {
              const won = d.price > 0 ? wonClassesLabel(d.id, bestByClass) : '';
              return (
                <tr key={d.id} data-you={d.you || undefined}>
                  <th scope="row">
                    {d.you && d.modelId ? (
                      <button type="button" class={css['modelLink']} onClick={() => select({ kind: 'model', id: d.modelId! })}>
                        <b>
                          {d.name}
                          {won && <span class={css['classBest']}> ★ {won}</span>}
                        </b>
                        <small>
                          {`you${d.size ? ` · ${d.size}` : ''}${d.estimated ? ' · est. price' : ` · ${fmt.pct(d.share)} share`}`}
                          {d.price > 0 ? ` · ${d.priceClassLabel}` : ''}
                        </small>
                      </button>
                    ) : (
                      <>
                        <b>
                          {d.name}
                          {won && <span class={css['classBest']}> ★ {won}</span>}
                        </b>
                        <small>
                          {d.labName}
                          {d.price > 0 ? ` · ${d.priceClassLabel}` : ''}
                          {d.straw && ` · distils ${d.straw}`}
                        </small>
                      </>
                    )}
                  </th>
                  <td class={k['num']}>{axis === 'price' ? `${d.estimated ? '~' : ''}${fmt.unit('money', d.price)}` : fmt.mult(d.speed)}</td>
                  <td class={k['num']}>{fmt.num(Math.round(d.ii))}</td>
                  <td class={k['num']}>{onFront.has(i) ? 'on it' : fmt.signed(Math.round(delta[i] ?? 0))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
