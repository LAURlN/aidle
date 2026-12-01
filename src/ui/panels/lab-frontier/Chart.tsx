/**
 * Lab › Frontier chart: unified benchmark capability over calendar years,
 * plotting your lab (primary) alongside each rival lab's step line and release
 * markers, world standard W, projected pre-train, and investor promises.
 * Interactive lab toggles show/hide rivals; every marker opens a Tip on hover
 * or tap. [NEON] copy is placeholder.
 */
import { worldAt } from '#engine/systems/models/formula.ts';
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
      {/* [NEON] placeholder copy */}
      <b>Benchmark capability</b>
      <p>Log10 C-equivalent scale shared by every series on this chart.</p>
      <p>Your models plot pre-training C + size offset + RL gains, matching rival releases, world standard W, and investor promises.</p>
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
          <dt>Capability</dt>
          <dd class={k['num']}>{fmt.c(run.bench)}</dd>
        </div>
        <div>
          <dt>{run.distilled ? 'Distilled C' : 'Run C'}</dt>
          <dd class={k['num']}>{fmt.c(run.runC)}</dd>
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
  const hasBias = Math.abs(item.bench - item.cap) >= 0.01;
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
          <dt>Capability</dt>
          <dd class={k['num']}>{fmt.c(item.bench)}</dd>
        </div>
        {hasBias && (
          <div>
            <dt>Real cap</dt>
            <dd class={k['num']}>{fmt.c(item.cap)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

export function Chart({ d, hidden, onToggle }: { d: FrontierData; hidden: ReadonlySet<string>; onToggle: (labId: string) => void }) {
  const { start, end, lo, hi, years, ticksC } = chartBounds(d);
  const x = (yr: number): number => ((yr - start) / (end - start)) * W;
  const y = (c: number): number => H - ((c - lo) / (hi - lo || 1)) * H;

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
  const summary = `Benchmark capability over time: your best ${Number.isFinite(youStep.best) ? fmt.c(youStep.best) : 'none yet'} (${d.runs.length} runs), ${visibleRivals.length} rival releases across ${rivalSteps.length} labs.`;

  return (
    <figure class={css['chart']}>
      <div class={css['axisHead']}>
        {/* [NEON] placeholder copy */}
        <Tip label="Why: Benchmark capability" content={() => <ScaleTip />}>
          <span class={css['yAxisLabel']}>Benchmark capability (log10)</span>
        </Tip>
        {thinned && <span class={css['thinNote']}>Showing each lab’s records & latest</span>}
      </div>

      <div class={css['plot']}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary}>
          {ticksC.map((c) => (
            <line key={c} class={css['grid']} x1="0" x2={W} y1={y(c)} y2={y(c)} />
          ))}
          <rect class={css['aheadBand']} x={x(d.now)} y="0" width={Math.max(0, W - x(d.now))} height={H} />
          <line class={css['nowLine']} x1={x(d.now)} x2={x(d.now)} y1="0" y2={H} />
          {d.world.map((w) => {
            const wStart = Math.max(start, w.pts[0]?.[0] ?? start);
            if (wStart >= end) return null;
            return (
              <path
                key={w.area}
                class={css['world']}
                d={Array.from({ length: 41 }, (_, i) => wStart + ((end - wStart) * i) / 40)
                  .map((yr, i) => `${i === 0 ? 'M' : 'L'}${x(yr).toFixed(1)},${y(worldAt(w.pts, yr)).toFixed(1)}`)
                  .join(' ')}
              />
            );
          })}
          {d.promises.map((p, i) => (
            <line key={i} class={css['promise']} x1={x(d.now)} x2={x(p.due)} y1={y(p.bar)} y2={y(p.bar)} />
          ))}
          {rivalSteps.map(({ lab, path }) => (
            <path key={lab.id} class={css['rivalLine']} data-tone={lab.tone} data-testid={`rival-line-${lab.id}`} d={path} />
          ))}
          {youStep.path && <path class={css['you']} d={youStep.path} />}
          {d.ahead && Number.isFinite(youStep.best) && <path class={css['ahead']} d={`M${x(d.now)},${y(youStep.best)} L${x(d.ahead.year)},${y(d.ahead.bench)}`} />}
        </svg>

        {rivalMarkers.map((r) => {
          const tipLabel = `${r.labName} ${r.name}, ${r.date}, capability ${fmt.c(r.bench)}`;
          return (
            <span key={r.id} class={css['markerPos']} data-tone={r.tone} data-testid={`rival-marker-${r.lab}`} style={{ left: pct(x(r.year), W), top: pct(y(r.bench), H) }}>
              <Tip class={css['markerBtn']} label={tipLabel} content={() => <RivalTip item={r} />}>
                <LabGlyph shape={r.shape} class={css['markerGlyph']} />
                <span class={css['srOnly']}>{tipLabel}</span>
              </Tip>
            </span>
          );
        })}

        {d.runs.map((r) => {
          const tipLabel = `${d.labName} ${r.name}, ${r.date}, capability ${fmt.c(r.bench)}`;
          return (
            <span key={r.id} class={`${css['markerPos']} ${css['markerYou']}`} data-testid="player-marker" style={{ left: pct(x(r.year), W), top: pct(y(r.bench), H) }}>
              <Tip class={css['markerBtn']} label={tipLabel} content={() => <PlayerTip run={r} labName={d.labName} />}>
                <LabGlyph shape={r.distilled ? 'youHollow' : 'you'} class={css['markerGlyphYou']} />
                <span class={css['srOnly']}>{tipLabel}</span>
              </Tip>
            </span>
          );
        })}

        {d.ahead && (
          <span class={css['aheadLabel']} style={{ left: pct(x(d.ahead.year), W), top: pct(y(d.ahead.bench), H) }}>
            {d.ahead.name} → {fmt.c(d.ahead.bench)}
          </span>
        )}
        {ticksC.map((c) => (
          <span key={c} class={css['yTick']} style={{ top: pct(y(c), H) }}>
            {c}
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
