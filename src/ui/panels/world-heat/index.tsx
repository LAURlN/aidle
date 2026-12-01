/**
 * World › Heat (GDD §3.9): the Heat gauge (the only red in the game), a
 * monthly sparkline with incidents marked on it, where the Heat comes from,
 * and what keeps incidents down (safety coverage and the incident rate).
 * [NEON] copy is placeholder.
 */
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatTile } from '#ui/kit/StatTile.tsx';
import { Term } from '#ui/kit/Term.tsx';
import type { PanelComponents } from '../types.ts';
import { heatBand, incidentPoints, sourceName, sources } from './data.ts';
import css from './heat.module.css';

const W = 320;
const H = 64;
const BAND_TEXT = { calm: 'Calm', noticed: 'Noticed', hot: 'Hot', boiling: 'Boiling' } as const;
const SEVERITY_GLYPH: Record<string, string> = { embarrassment: '·', scandal: '!', breach: '‼' };

function Gauge() {
  const heat = useView((g) => Math.round(g.state.resources['heat'] ?? 0)).value;
  const band = heatBand(heat);
  return (
    <div class={css['gauge']} data-band={band}>
      <div class={css['reading']}>
        <span class={css['value']} data-testid="heat-value">
          {heat}
        </span>
        <span class={css['of']}>/ 100</span>
        <span class={css['band']}>
          <span aria-hidden="true">{band === 'calm' ? '○' : band === 'boiling' ? '▲▲' : '▲'}</span> {BAND_TEXT[band]}
        </span>
      </div>
      <meter class="sr-only" min={0} max={100} value={heat} aria-label={`Heat ${heat} of 100, ${BAND_TEXT[band]}`} />
      <div class={css['track']} aria-hidden="true">
        <div class={css['fill']} style={{ transform: `scaleX(${heat / 100})` }} />
      </div>
      <p class={css['hint']}>
        <Term id="heat">Heat</Term> cools by half every six months. Above 30 the board worries; above 60 staff morale drops.
      </p>
    </div>
  );
}

function Spark() {
  const g = game();
  // [...monthly samples, now] then the incident markers as [index, severity] pairs after a '|'.
  const flat = useView(
    (gm) => {
      const s = gm.state.world;
      const pts = [...s.heatHistory, gm.state.resources['heat'] ?? 0];
      const marks = incidentPoints(s.incidents, pts.length, Math.floor(gm.state.time.day / (365 / 12)));
      return [...pts.map((v) => v.toFixed(1)), '|', ...marks.flatMap((m) => [String(m.i), m.severity])];
    },
    [],
    shallowEq,
  ).value;
  const cut = flat.indexOf('|');
  const pts = flat.slice(0, cut).map(Number);
  const marks: [number, string][] = [];
  for (let i = cut + 1; i + 1 < flat.length; i += 2) marks.push([Number(flat[i]), flat[i + 1] ?? '']);
  const n = pts.length;
  const x = (i: number): number => (n <= 1 ? W : (i / (n - 1)) * W);
  const y = (v: number): number => H - (Math.max(0, Math.min(100, v)) / 100) * H;
  const line = (n <= 1 ? [0, W].map((px) => `${px},${y(pts[0] ?? 0)}`) : pts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).join(' ');
  const names = marks.map(([, sev]) => sourceName(g.content, sev));
  const summary = `Heat over the last ${Math.max(0, n - 1)} months: now ${Math.round(pts.at(-1) ?? 0)}, peak ${Math.round(Math.max(0, ...pts))}. ${marks.length} incidents in this window.`;
  return (
    <figure class={css['spark']}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={summary}>
        <line x1={0} x2={W} y1={y(30)} y2={y(30)} class={css['guide']} vector-effect="non-scaling-stroke" />
        <polyline points={line} class={css['line']} vector-effect="non-scaling-stroke" />
      </svg>
      {marks.map(([i, sev], j) => (
        <span key={j} class={css['mark']} style={{ left: `${(x(i) / W) * 100}%` }} title={names[j]} aria-hidden="true">
          {SEVERITY_GLYPH[sev] ?? '•'}
        </span>
      ))}
      <figcaption class={k['muted']}>
        Monthly, last 3 years · dashed line: 30 · marks: · embarrassment, ! scandal, ‼ breach
      </figcaption>
    </figure>
  );
}

function Sources() {
  const g = game();
  const flat = useView((gm) => sources(gm.state.world.heatSrc).flatMap(([id, v]) => [id, fmt.signed(Math.round(v * 10) / 10)]), [], shallowEq).value;
  const rows: [string, string][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) rows.push([flat[i] ?? '', flat[i + 1] ?? '']);
  return (
    <section class={k['card']} aria-label="Where the Heat comes from">
      <div class={k['cardHead']}>
        <h3>Where it comes from</h3>
        <span class={k['muted']}>fading with the gauge</span>
      </div>
      {rows.length === 0 ? (
        <p class={css['body']}>Nobody is paying attention yet.</p>
      ) : (
        <dl class={css['sources']} data-testid="heat-sources">
          {rows.map(([id, v]) => (
            <div key={id}>
              <dt>{sourceName(g.content, id)}</dt>
              <dd class={k['num']}>{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function Incidents() {
  const g = game();
  const flat = useView((gm) => gm.state.world.incidents.toReversed().slice(0, 5).flatMap((i) => [fmt.day(i.day, gm.content), i.severity]), [], shallowEq).value;
  const rows: [string, string][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) rows.push([flat[i] ?? '', flat[i + 1] ?? '']);
  return (
    <section class={k['card']} aria-label="Incidents">
      <div class={k['cardHead']}>
        <h3>
          <Term id="incident">Incidents</Term>
        </h3>
      </div>
      <div class={css['tiles']}>
        <StatTile stat="world.incidentRate" label="Expected per year" />
        <StatTile stat="safety.coverage" />
      </div>
      {rows.length === 0 ? (
        <p class={css['body']}>No incidents yet.</p>
      ) : (
        <ol class={css['incidents']}>
          {rows.map(([when, sev], i) => (
            <li key={i}>
              <time>{when}</time>
              <span>
                <span aria-hidden="true">{SEVERITY_GLYPH[sev] ?? '•'}</span> {sourceName(g.content, sev)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function HeatPanel() {
  return (
    <div class={css['panel']}>
      <section class={`${k['card']} ${css['hero']}`} aria-label="Heat">
        <Gauge />
        <Spark />
      </section>
      <Sources />
      <Incidents />
    </div>
  );
}

export const panels: PanelComponents = { world_heat: HeatPanel };
