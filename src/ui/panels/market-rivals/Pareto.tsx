/**
 * Price and smarts (GDD §2.7, direction §5b): rival text models by price per
 * million tokens (log) against the Intelligence Index, with the frontier as a
 * step line. A toggle swaps price for serving speed. Your best index is a
 * dashed line; a rival that distils your model shows a straw to it. Every
 * point is also a row in the table under the chart. [NEON] copy is placeholder.
 */
import { useState } from 'preact/hooks';
import { fmt } from '#ui/bridge/fmt.ts';
import k from '#ui/kit/kit.module.css';
import { frontierOf, type Axis, type DotView } from './data.ts';
import css from './rivals.module.css';

const W = 400;
const H = 220;
const pct = (v: number, of: number): string => `${(v / of) * 100}%`;

export function Pareto({ dots, ii, version }: { dots: DotView[]; ii: number; version: number }) {
  const [axis, setAxis] = useState<Axis>('price');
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
  const summary = `Text models: ${dots.length - mine} rival, ${mine} yours, ${front.length} on the frontier. Index v${version}.`;
  return (
    <section class={k['card']} aria-label="Price and smarts">
      <div class={css['paretoHead']}>
        <div>
          <h3>Price and smarts</h3>
          <p class={k['muted']}>Text models. Index v{version}: the newest benchmarks.</p>
        </div>
        <fieldset class={k['seg']} aria-label="Horizontal axis">
          <button type="button" aria-pressed={axis === 'price'} onClick={() => setAxis('price')}>
            Price
          </button>
          <button type="button" aria-pressed={axis === 'speed'} onClick={() => setAxis('speed')}>
            Speed
          </button>
        </fieldset>
      </div>
      {dots.length === 0 ? (
        <p class={k['empty']}>Nobody sells a text model yet.</p>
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
                <i class={css['keyYou']} aria-hidden="true" /> your best index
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
              <th scope="col">Index</th>
              <th scope="col">To frontier</th>
            </tr>
          </thead>
          <tbody>
            {dots.map((d, i) => (
              <tr key={d.id} data-you={d.you || undefined}>
                <th scope="row">
                  <b>{d.name}</b>
                  <small>
                    {d.you ? `you · ${fmt.pct(d.share)} share` : d.labName}
                    {d.straw && ` · distils ${d.straw}`}
                  </small>
                </th>
                <td class={k['num']}>{axis === 'price' ? fmt.unit('money', d.price) : fmt.mult(d.speed)}</td>
                <td class={k['num']}>{fmt.num(Math.round(d.ii))}</td>
                <td class={k['num']}>{onFront.has(i) ? 'on it' : fmt.signed(Math.round(delta[i] ?? 0))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
