/**
 * Lab › Frontier (GDD §3.7 Portfolio, mockup C): the all-time capability curve.
 * Plots your lab's benchmark capability (primary) alongside rival labs' step
 * lines and release markers, the world standard per open area, the running
 * pre-train's projection, and open funding promises. Includes interactive lab
 * toggles, hover/tap marker tips, a ranked side list, and an accessible
 * release table below. [NEON] copy is placeholder.
 */
import { useState } from 'preact/hooks';
import { fmt } from '#ui/bridge/fmt.ts';
import { useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatBreakdown } from '#ui/kit/StatBreakdown.tsx';
import { Tip } from '#ui/kit/Tip.tsx';
import type { PanelComponents } from '../types.ts';
import { AAIndex } from './AAIndex.tsx';
import { Chart } from './Chart.tsx';
import { frontierAreas, frontierData, type FrontierData, type LabTone } from './data.ts';
import { LabGlyph, type GlyphKind } from './LabGlyph.tsx';
import { frontierPriceData, type FrontierPriceData } from './price-data.ts';
import { PriceChart } from './PriceChart.tsx';
import css from './frontier.module.css';

const TABLE_PREVIEW = 12;

interface TableRow {
  id: string;
  name: string;
  labName: string;
  areaName: string;
  date: string;
  year: number;
  bench: number;
  you: boolean;
  tone?: LabTone;
  shape: GlyphKind;
}

function ReleaseTable({ d, hidden }: { d: FrontierData; hidden: ReadonlySet<string> }) {
  const [expanded, setExpanded] = useState(false);
  const rows: TableRow[] = [
    ...d.runs.map((r) => ({
      id: `you-${r.id}`,
      name: r.name,
      labName: d.labName,
      areaName: r.distilled ? `${r.areaName} · distilled` : r.areaName,
      date: r.date,
      year: r.year,
      bench: r.bench,
      you: true,
      shape: (r.distilled ? 'youHollow' : 'you') as GlyphKind,
    })),
    ...d.rivals
      .filter((r) => !hidden.has(r.lab))
      .map((r) => ({
        id: r.id,
        name: r.name,
        labName: r.labName,
        areaName: r.areaName,
        date: r.date,
        year: r.year,
        bench: r.bench,
        you: false,
        tone: r.tone,
        shape: r.shape as GlyphKind,
      })),
  ].toSorted((a, b) => b.year - a.year || b.bench - a.bench);

  if (rows.length === 0) return null;
  const shown = expanded ? rows : rows.slice(0, TABLE_PREVIEW);
  const more = rows.length - shown.length;

  return (
    <section class={css['history']} aria-label="Release history">
      <div class={css['historyHead']}>
        <h3>Release history</h3>
        <span class={k['muted']}>{rows.length} releases</span>
      </div>
      <table class={css['table']} data-testid="frontier-releases">
        <thead>
          <tr>
            <th scope="col">Model</th>
            <th scope="col">Date</th>
            <th scope="col">Cap</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id} data-you={r.you || undefined} data-tone={r.tone}>
              <th scope="row">
                <b>{r.name}</b>
                <small>
                  <LabGlyph shape={r.shape} class={r.you ? css['rowGlyphYou'] : css['rowGlyph']} />
                  <span>
                    {r.labName} · {r.areaName}
                  </span>
                </small>
              </th>
              <td class={k['num']}>{r.date}</td>
              <td class={k['num']}>{fmt.c(r.bench)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > TABLE_PREVIEW && (
        <div class={css['historyFoot']}>
          <button type="button" class={k['btn']} onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Show fewer' : `Show all ${rows.length} releases (${more} more)`}
          </button>
        </div>
      )}
    </section>
  );
}

type FrontierMode = 'index' | 'price' | 'speed' | 'time';

function Frontier() {
  const [pick, setPick] = useState<string | null>(null);
  const [mode, setMode] = useState<FrontierMode>('index');
  const defaultArea = useView((g) => {
    const areas = frontierAreas(g);
    if (areas.some((a) => a.id === 'text')) return 'text';
    const latest = g.state.models.list.at(-1)?.area;
    if (latest && areas.some((a) => a.id === latest)) return latest;
    return areas[0]?.id ?? 'vision';
  }, []).value;
  const activeArea = pick ?? defaultArea;
  const json = useView((g) => JSON.stringify(frontierData(g, activeArea)), [activeArea]).value;
  const d = JSON.parse(json) as FrontierData;
  const priceJson = useView((g) => (mode !== 'time' ? JSON.stringify(frontierPriceData(g, activeArea)) : ''), [activeArea, mode]).value;
  const priceData = priceJson ? (JSON.parse(priceJson) as FrontierPriceData) : null;
  const [hiddenList, setHiddenList] = useState<string[]>([]);
  const hidden = new Set(hiddenList);
  const toggleLab = (labId: string): void => {
    setHiddenList((prev) => (prev.includes(labId) ? prev.filter((id) => id !== labId) : [...prev, labId]));
  };

  const subtitle =
    mode === 'index'
      ? `Total Artificial Intelligence Index for current live ${d.areaName.toLowerCase()} models.`
      : mode === 'price'
        ? `${d.areaName} AI Index vs blended price ($/M tokens) with dynamic Pareto price classes.`
        : mode === 'speed'
          ? `${d.areaName} AI Index vs output speed (tok/s) and time-to-first-token latency.`
          : `${d.areaName} benchmark capability over time across your lab and rivals.`;

  return (
    <section class={`${k['card']} ${css['card']}`} aria-label="Frontier">
      <header class={css['head']}>
        <div>
          <h2>{mode === 'index' ? 'Total Artificial Intelligence Index' : 'Frontier'}</h2>
          <p class={k['muted']}>{subtitle}</p>
        </div>
        <div class={css['headRight']}>
          <fieldset class={k['seg']} aria-label="Chart view" data-testid="frontier-mode">
            <button type="button" aria-pressed={mode === 'index'} onClick={() => setMode('index')}>
              AI Index
            </button>
            <button type="button" aria-pressed={mode === 'price'} onClick={() => setMode('price')}>
              Price
            </button>
            <button type="button" aria-pressed={mode === 'speed'} onClick={() => setMode('speed')}>
              Speed
            </button>
            <button type="button" aria-pressed={mode === 'time'} onClick={() => setMode('time')}>
              Over time
            </button>
          </fieldset>
          {d.areas.length > 1 && (
            <fieldset class={k['seg']} aria-label="Model type" data-testid="frontier-area">
              {d.areas.map((a) => (
                <button key={a.id} type="button" aria-pressed={a.id === d.area} onClick={() => setPick(a.id)}>
                  {a.name}
                </button>
              ))}
            </fieldset>
          )}
          <p class={css['labC']} data-testid="stat-lab.c">
            <span>Lab C</span>
            <Tip label="Why: Lab C" content={() => <StatBreakdown stat="lab.c" />}>
              <b class={k['num']}>{d.labC > 0 ? fmt.c(d.labC) : '—'}</b>
            </Tip>
          </p>
        </div>
      </header>
      {mode === 'index' && priceData ? (
        <AAIndex data={priceData} hidden={hidden} onToggle={toggleLab} />
      ) : (mode === 'price' || mode === 'speed') && priceData ? (
        <PriceChart data={priceData} axis={mode} hidden={hidden} onToggle={toggleLab} />
      ) : (
        <>
          <div class={css['body']}>
            <Chart d={d} hidden={hidden} onToggle={toggleLab} />
            <aside class={css['board']} aria-label="Best shipped">
              <h3>Best shipped · {d.areaName}</h3>
              {d.board.length === 0 ? (
                <p class={k['muted']}>Nothing shipped yet.</p>
              ) : (
                <ol>
                  {d.board.map((r, i) => (
                    <li key={`${r.lab}-${r.who}`} data-you={r.you || undefined} data-tone={r.tone}>
                      <span class={k['num']}>{i + 1}</span>
                      <span class={css['who']}>
                        <b>
                          <LabGlyph shape={r.you ? 'you' : (r.shape ?? 'diamond')} class={r.you ? css['rowGlyphYou'] : css['rowGlyph']} />
                          <span class={css['whoName']}>
                            {r.name}
                            {i === 0 && <span aria-label="first"> ♛</span>}
                          </span>
                        </b>
                        <small>{r.who}</small>
                      </span>
                      <b class={k['num']}>{fmt.c(r.c)}</b>
                    </li>
                  ))}
                </ol>
              )}
            </aside>
          </div>
          <ReleaseTable d={d} hidden={hidden} />
        </>
      )}
    </section>
  );
}

export const panels: PanelComponents = { lab_frontier: Frontier };
