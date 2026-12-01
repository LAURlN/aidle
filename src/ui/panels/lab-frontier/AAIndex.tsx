/**
 * Lab › Frontier — Total Artificial Intelligence Index (default view, Artificial Analysis style).
 * Ranks current LIVE models (excluding retired models) with horizontal comparison
 * bars and a full multi-metric table (AI Index, sub-indices, blended price,
 * output speed tok/s, latency TTFT, value Index/$, and dynamic Pareto crowns).
 */
import { useState } from 'preact/hooks';
import { wonClassesLabel } from '#engine/systems/models/pricing.ts';
import { select } from '#ui/app/ui-state.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import k from '#ui/kit/kit.module.css';
import { LabGlyph } from './LabGlyph.tsx';
import { priceFrontierOf, type AAMetric, type FrontierPriceData, type FrontierPricePoint } from './price-data.ts';
import css from './aa-index.module.css';

const METRICS: readonly { id: AAMetric; label: string }[] = [
  { id: 'total', label: 'Total AI Index' },
  { id: 'general', label: 'General' },
  { id: 'coding', label: 'Coding' },
  { id: 'creative', label: 'Creative' },
  { id: 'fast', label: 'Fast' },
  { id: 'value', label: 'Value (Index/$)' },
];

function metricValue(p: FrontierPricePoint, m: AAMetric): number | null {
  if (m === 'total') return p.aiIndex;
  if (m === 'general') return p.sub.general;
  if (m === 'coding') return p.sub.coding;
  if (m === 'creative') return p.sub.creative;
  if (m === 'fast') return p.sub.fast;
  return p.price > 0 ? p.value : null;
}

export function AAIndex({
  data,
  hidden,
  onToggle,
}: {
  data: FrontierPriceData;
  hidden: ReadonlySet<string>;
  onToggle: (labId: string) => void;
}) {
  const [metric, setMetric] = useState<AAMetric>('total');
  const visible = data.points.filter((p) => p.you || !hidden.has(p.lab));
  const availableMetrics = METRICS.filter((m) => m.id === 'total' || visible.some((p) => metricValue(p, m.id) !== null));
  const activeMetric = availableMetrics.some((m) => m.id === metric) ? metric : 'total';

  const priced = visible.filter((p) => p.price > 0);
  const { front, bestByClass } = priceFrontierOf(priced, 'price', data.refPrice);
  const onPareto = new Set(front.map((i) => priced[i]?.id).filter(Boolean));

  const ranked = visible
    .map((p) => ({ p, val: metricValue(p, activeMetric) }))
    .filter((x): x is { p: FrontierPricePoint; val: number } => x.val !== null)
    .toSorted((a, b) => b.val - a.val || a.p.price - b.p.price);

  const maxVal = activeMetric === 'value' ? Math.max(...ranked.map((r) => r.val), 1) : 100;
  const hasCoding = visible.some((p) => p.sub.coding !== null);
  const hasCreative = visible.some((p) => p.sub.creative !== null);

  return (
    <div class={css['wrap']} data-testid="aa-index">
      <div class={css['barHead']}>
        <div>
          <h3>
            Total Artificial Intelligence Index · {data.areaName}
            {data.version > 0 && data.area === 'text' ? ` v${data.version}` : ''}
          </h3>
          <p class={k['muted']}>Current live models ranked by benchmark intelligence, output speed, latency, and price efficiency.</p>
        </div>
        <fieldset class={k['seg']} aria-label="Index metric" data-testid="aa-metric">
          {availableMetrics.map((m) => (
            <button key={m.id} type="button" aria-pressed={m.id === activeMetric} onClick={() => setMetric(m.id)}>
              {m.label}
            </button>
          ))}
        </fieldset>
      </div>

      {data.labs.length > 0 && (
        <div class={css['labBar']}>
          <span class={css['labYou']}>
            <LabGlyph shape="you" class={css['glyphYou']} /> Your live models
          </span>
          {data.labs.map((lab) => (
            <button
              key={lab.id}
              type="button"
              class={css['labToggle']}
              data-tone={lab.tone}
              aria-pressed={!hidden.has(lab.id)}
              onClick={() => onToggle(lab.id)}
            >
              <LabGlyph shape={lab.shape} class={css['glyph']} />
              <span>{lab.name}</span>
            </button>
          ))}
        </div>
      )}

      {ranked.length === 0 ? (
        <p class={k['empty']}>Train a live {data.areaName.toLowerCase()} model or wait for a rival release.</p>
      ) : (
        <>
          <ol class={css['bars']} aria-label={`${data.areaName} ${activeMetric} ranking`}>
            {ranked.slice(0, 10).map(({ p, val }, i) => {
              const won = p.price > 0 ? wonClassesLabel(p.id, bestByClass) : '';
              const widthPct = Math.max(4, Math.min(100, (val / maxVal) * 100));
              return (
                <li key={p.id} class={css['barRow']} data-you={p.you || undefined} data-tone={p.tone}>
                  <span class={`${k['num']} ${css['rank']}`}>{i + 1}</span>
                  {p.you && p.modelId ? (
                    <button
                      type="button"
                      class={css['barBtn']}
                      aria-label={`${p.name}: open model options`}
                      onClick={() => select({ kind: 'model', id: p.modelId })}
                      data-testid={`aa-open-${p.modelId}`}
                    >
                      <div class={css['barLabel']}>
                        <span class={css['modelName']}>
                          <LabGlyph shape={p.shape} class={css['glyphYou']} />
                          <b>{p.name}</b>
                          {i === 0 && <span aria-label="leader"> ♛</span>}
                          {p.size && <span class={css['sizeTag']}>{p.size}</span>}
                          {p.internal && <span class={css['unreleasedTag']}>UNRELEASED</span>}
                          {won && <span class={css['crownTag']}>★ {won}</span>}
                        </span>
                        <b class={`${k['num']} ${css['barVal']}`}>
                          {activeMetric === 'value' ? `${val.toFixed(1)}/$` : val.toFixed(1)}
                        </b>
                      </div>
                      <div class={css['track']} aria-hidden="true">
                        <span class={css['fill']} style={{ width: `${widthPct.toFixed(1)}%` }} />
                      </div>
                    </button>
                  ) : (
                    <div class={css['barBody']}>
                      <div class={css['barLabel']}>
                        <span class={css['modelName']}>
                          <LabGlyph shape={p.shape} class={css['glyph']} />
                          <b>{p.name}</b>
                          {i === 0 && <span aria-label="leader"> ♛</span>}
                          {won && <span class={css['crownTag']}>★ {won}</span>}
                        </span>
                        <b class={`${k['num']} ${css['barVal']}`}>
                          {activeMetric === 'value' ? `${val.toFixed(1)}/$` : val.toFixed(1)}
                        </b>
                      </div>
                      <div class={css['track']} aria-hidden="true">
                        <span class={css['fill']} style={{ width: `${widthPct.toFixed(1)}%` }} />
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>

          <div class={css['tableWrap']}>
            <table class={css['table']} data-testid="aa-table">
              <thead>
                <tr>
                  <th scope="col">Model</th>
                  <th scope="col">AI Index</th>
                  {hasCoding && <th scope="col">Coding</th>}
                  {hasCreative && <th scope="col">Creative</th>}
                  <th scope="col">Task $</th>
                  <th scope="col">Tok eff</th>
                  <th scope="col">Speed</th>
                  <th scope="col">TTFT</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map(({ p }) => {
                  const pareto = onPareto.has(p.id);
                  return (
                    <tr key={p.id} data-you={p.you || undefined} data-tone={p.tone}>
                      <th scope="row">
                        {p.you && p.modelId ? (
                          <button type="button" class={css['rowBtn']} onClick={() => select({ kind: 'model', id: p.modelId })}>
                            <b>
                              {p.name}
                              {p.internal && <span class={css['unreleasedTag']}> UNRELEASED</span>}
                              {pareto && <span class={css['paretoTag']}> Pareto</span>}
                            </b>
                            <small>
                              <LabGlyph shape={p.shape} class={css['glyphYou']} />
                              <span>
                                {p.labName}
                                {p.size ? ` · ${p.size}` : ''}
                                {p.price > 0 ? ` · ${p.priceClassLabel}` : ''}
                              </span>
                            </small>
                          </button>
                        ) : (
                          <>
                            <b>
                              {p.name}
                              {p.internal && <span class={css['unreleasedTag']}> UNRELEASED</span>}
                              {pareto && <span class={css['paretoTag']}> Pareto</span>}
                            </b>
                            <small>
                              <LabGlyph shape={p.shape} class={css['glyph']} />
                              <span>
                                {p.labName}
                                {p.price > 0 ? ` · ${p.priceClassLabel}` : ''}
                              </span>
                            </small>
                          </>
                        )}
                      </th>
                      <td class={k['num']}>
                        <b>{p.aiIndex.toFixed(1)}</b>
                      </td>
                      {hasCoding && <td class={k['num']}>{p.sub.coding !== null ? p.sub.coding.toFixed(1) : '—'}</td>}
                      {hasCreative && <td class={k['num']}>{p.sub.creative !== null ? p.sub.creative.toFixed(1) : '—'}</td>}
                      <td class={k['num']}>{p.price > 0 ? `${p.estimated ? '~' : ''}${fmt.unit('money', p.taskPrice)}` : 'open'}</td>
                      <td class={k['num']}>{fmt.mult(p.tokenEff)}</td>
                      <td class={k['num']}>{p.tps} tok/s</td>
                      <td class={k['num']}>{p.ttft.toFixed(2)} s</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
