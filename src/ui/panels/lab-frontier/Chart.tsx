/**
 * Lab › Frontier chart: unified benchmark capability over calendar years,
 * plotting your lab (primary) alongside each rival lab's step line and release
 * markers, world standard W, projected pre-train, and investor promises.
 * Interactive lab toggles show/hide rivals; every marker opens a Tip on hover
 * or tap. [NEON] copy is placeholder.
 */
import { select } from '#ui/app/ui-state.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import k from '#ui/kit/kit.module.css';
import { closeTip, Tip } from '#ui/kit/Tip.tsx';
import { chartBounds, stepPath, thinRivalReleases, type FrontierData, type PlayerRunView, type RivalReleaseView } from './data.ts';
import { LabGlyph } from './LabGlyph.tsx';
import css from './chart.module.css';

const W = 400;
const H = 200;
const pct = (v: number, of: number): string => `${(v / of) * 100}%`;

function ScaleTip() {
  return (
    <div class={css['tipBody']}>
      <b>Artificial Intelligence Index</b>
      <p>0–100 composite benchmark score shared across training forecasts, leaderboards, and Pareto views.</p>
      <p>Scores are measured against the current active benchmark suite for this area.</p>
    </div>
  );
}

function PlayerTip({ run, labName }: { run: PlayerRunView; labName: string }) {
  return (
    <div class={css['tipBody']}>
      <p class={css['tipLab']}>
        <LabGlyph shape={run.distilled ? 'youHollow' : 'you'} class={css['tipIcon']} />
        <span>{labName}</span>
        <small>{run.areaName}</small>
      </p>
      <b>{run.name}</b>
      <dl class={css['tipMeta']}>
        <div>
          <dt>Date</dt>
          <dd>{run.date}</dd>
        </div>
        <div>
          <dt>AI Index</dt>
          <dd class={k['num']}>{fmt.ai(run.aiIndex)}</dd>
        </div>
        <div>
          <dt>Size</dt>
          <dd>{run.size}</dd>
        </div>
      </dl>
      <button
        type="button"
        class={`${k['btn']} ${k['small']} ${css['tipOpen']}`}
        onClick={() => {
          closeTip();
          select({ kind: 'model', id: run.id });
        }}
        data-testid="tip-open-model"
      >
        Open model options →
      </button>
    </div>
  );
}

function RivalTip({ item }: { item: RivalReleaseView }) {
  const hasBias = Math.abs(item.aiIndex - item.realAiIndex) >= 0.2;
  return (
    <div class={css['tipBody']} data-tone={item.tone}>
      <p class={css['tipLab']}>
        <LabGlyph shape={item.shape} class={css['tipIcon']} />
        <span>{item.labName}</span>
        <small>{item.areaName}</small>
      </p>
      <b>{item.name}</b>
      <dl class={css['tipMeta']}>
        <div>
          <dt>Date</dt>
          <dd>{item.date}</dd>
        </div>
        <div>
          <dt>AI Index</dt>
          <dd class={k['num']}>{fmt.ai(item.aiIndex)}</dd>
        </div>
        {hasBias && (
          <div>
            <dt>Real index</dt>
            <dd class={k['num']}>{fmt.ai(item.realAiIndex)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export function Chart({ d, hidden, onToggle }: { d: FrontierData; hidden: ReadonlySet<string>; onToggle: (labId: string) => void }) {
  const { start, end, lo, hi, years, ticks } = chartBounds(d);
  const x = (yr: number): number => ((yr - start) / (end - start)) * W;
  const y = (score: number): number => H - ((score - lo) / (hi - lo || 1)) * H;

  const visibleRivals = d.rivals.filter((r) => !hidden.has(r.lab));
  const { shown: rivalMarkers, thinned } = thinRivalReleases(visibleRivals);

  const rivalSteps = d.labs
    .filter((lab) => !hidden.has(lab.id))
    .map((lab) => {
      const pts = d.rivals.filter((r) => r.lab === lab.id);
      const stopAt = lab.leaveYear !== null ? Math.min(d.now, lab.leaveYear) : d.now;
      const { path } = stepPath(pts, stopAt, x, y);
      return { lab, path };
    })
    .filter((s) => s.path.length > 0);

  const youStep = stepPath(d.runs, d.now, x, y);
  const summary = `Artificial Intelligence Index over time: your best ${Number.isFinite(youStep.best) ? fmt.ai(youStep.best) : 'none yet'} (${d.runs.length} runs), ${visibleRivals.length} rival releases across ${rivalSteps.length} labs.`;

  return (
    <figure class={css['chart']}>
      <div class={css['axisHead']}>
        <Tip label="Why: Artificial Intelligence Index" content={() => <ScaleTip />}>
          <span class={css['yAxisLabel']}>Artificial Intelligence Index (0–100)</span>
        </Tip>
        {thinned && <span class={css['thinNote']}>Showing each lab’s records & latest</span>}
      </div>

      <div class={css['plot']}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary}>
          {ticks.map((v) => (
            <line key={v} class={css['grid']} x1="0" x2={W} y1={y(v)} y2={y(v)} />
          ))}
          <rect class={css['aheadBand']} x={x(d.now)} y="0" width={Math.max(0, W - x(d.now))} height={H} />
          <line class={css['nowLine']} x1={x(d.now)} x2={x(d.now)} y1="0" y2={H} />
          {d.world.map((w) => {
            if (w.pts.length === 0) return null;
            return (
              <path
                key={w.area}
                class={css['world']}
                d={w.pts.map(([yr, ai], i) => `${i === 0 ? 'M' : 'L'}${x(yr).toFixed(1)},${y(ai).toFixed(1)}`).join(' ')}
              />
            );
          })}
          {d.promises.map((p, i) => (
            <line key={i} class={css['promise']} x1={x(d.now)} x2={x(p.due)} y1={y(p.barAi)} y2={y(p.barAi)} />
          ))}
          {rivalSteps.map(({ lab, path }) => (
            <path key={lab.id} class={css['rivalLine']} data-tone={lab.tone} data-testid={`rival-line-${lab.id}`} d={path} />
          ))}
          {youStep.path && <path class={css['you']} d={youStep.path} />}
          {d.ahead && Number.isFinite(youStep.best) && <path class={css['ahead']} d={`M${x(d.now)},${y(youStep.best)} L${x(d.ahead.year)},${y(d.ahead.aiIndex)}`} />}
        </svg>

        {rivalMarkers.map((r) => {
          const tipLabel = `${r.labName} ${r.name}, ${r.date}, AI Index ${fmt.ai(r.aiIndex)}`;
          return (
            <span key={r.id} class={css['markerPos']} data-tone={r.tone} data-testid={`rival-marker-${r.lab}`} style={{ left: pct(x(r.year), W), top: pct(y(r.aiIndex), H) }}>
              <Tip class={css['markerBtn']} label={tipLabel} content={() => <RivalTip item={r} />}>
                <LabGlyph shape={r.shape} class={css['markerGlyph']} />
                <span class={css['srOnly']}>{tipLabel}</span>
              </Tip>
            </span>
          );
        })}

        {d.runs.map((r) => {
          const tipLabel = `${d.labName} ${r.name}, ${r.date}, AI Index ${fmt.ai(r.aiIndex)}`;
          return (
            <span key={r.id} class={`${css['markerPos']} ${css['markerYou']}`} data-testid="player-marker" style={{ left: pct(x(r.year), W), top: pct(y(r.aiIndex), H) }}>
              <Tip class={css['markerBtn']} label={tipLabel} content={() => <PlayerTip run={r} labName={d.labName} />}>
                <LabGlyph shape={r.distilled ? 'youHollow' : 'you'} class={css['markerGlyphYou']} />
                <span class={css['srOnly']}>{tipLabel}</span>
              </Tip>
            </span>
          );
        })}

        {d.ahead && (
          <span class={css['aheadLabel']} style={{ left: pct(x(d.ahead.year), W), top: pct(y(d.ahead.aiIndex), H) }}>
            {d.ahead.name} → {fmt.ai(d.ahead.aiIndex)}
          </span>
        )}
        {ticks.map((v) => (
          <span key={v} class={css['yTick']} style={{ top: pct(y(v), H) }}>
            {v}
          </span>
        ))}
        {years.map((yr) => (
          <span key={yr} class={css['xTick']} style={{ left: pct(x(yr), W) }}>
            {yr}
          </span>
        ))}
        <span class={css['nowTick']} style={{ left: pct(x(d.now), W) }}>
          now
        </span>
      </div>

      {d.labs.length > 0 && (
        <fieldset class={css['labToggles']} aria-label="Show or hide rival labs">
          {d.labs.map((lab) => {
            const shown = !hidden.has(lab.id);
            return (
              <button key={lab.id} type="button" class={css['labToggle']} data-tone={lab.tone} data-testid={`legend-lab-${lab.id}`} aria-pressed={shown} onClick={() => onToggle(lab.id)}>
                <LabGlyph shape={lab.shape} class={css['toggleGlyph']} />
                <span>{lab.name}</span>
              </button>
            );
          })}
        </fieldset>
      )}

      <figcaption class={css['legend']}>
        <span>
          <i class={css['keyYou']} aria-hidden="true" /> your best
        </span>
        <span>
          <LabGlyph shape="you" class={css['keyGlyphYou']} /> your run
        </span>
        {d.runs.some((r) => r.distilled) && (
          <span>
            <LabGlyph shape="youHollow" class={css['keyGlyphYou']} /> distilled
          </span>
        )}
        {d.world.length > 0 && (
          <span>
            <i class={css['keyWorld']} aria-hidden="true" /> world W ({d.world.map((w) => w.name).join(', ')})
          </span>
        )}
        {d.ahead && (
          <span>
            <i class={css['keyAhead']} aria-hidden="true" /> run in progress
          </span>
        )}
        {d.promises.length > 0 && (
          <span>
            <i class={css['keyPromise']} aria-hidden="true" /> promise to investors
          </span>
        )}
      </figcaption>
    </figure>
  );
}
