/**
 * Research › Papers (GDD §3.5): the research tree. A tiered list by
 * historical year on narrow panes; on wide panes the tiers become columns and
 * edges join each paper to the ones it builds on (a DAG), with a soft pulse on
 * edges into papers that just opened. Tapping a row explains the stat it
 * changes; the button reads the paper.
 * [NEON] copy is placeholder.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ResearchNodeDef } from '#engine/core/content.ts';
import { nodeCost, nodeStatus, visibleNodes, yearOf, yearsEarly } from '#engine/systems/research/formula.ts';
import { papersScrollLeft, select } from '#ui/app/ui-state.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatTile, ValueTile } from '#ui/kit/StatTile.tsx';
import type { PanelComponents } from '../types.ts';
import css from './papers.module.css';
import { Roadmap } from './Roadmap.tsx';
import { detailStat, effectText, focusColumn, layoutTree, paperUnlockLabels, scrollLeftForColumn, type TreeLayout } from './tree.ts';

// DAG geometry in CSS px; papers.module.css mirrors these numbers.
const COL_W = 204;
const GAP_X = 28;
const NODE_H = 168;
const GAP_Y = 10;
const HEAD_H = 30;

type TreeTab = 'all' | 'active' | 'roadmap';

const STATUS_GLYPH = { done: '✓', open: '○', locked: '·' } as const;

/** Visible paper ids in content order (stable, so the layout only grows). */
function useVisible(): string[] {
  return useView((g) => visibleNodes(g.content.research, g.state.research.done).map((n) => n.id), [], shallowEq).value;
}

function Paper({ node }: { node: ResearchNodeDef }) {
  const g = game();
  const [status = 'locked', cost = '', early = '0.0', ready = '0', factor = '', prereqKey = ''] = useView(
    (gm) => {
      const rules = gm.content.tuning.research;
      const st = nodeStatus(node, gm.state.research.done);
      const year = yearOf(gm.state, gm.content);
      const price = rules ? nodeCost(node, rules, year) : node.cost;
      const have = gm.state.resources[rules?.insight ?? 'insight'] ?? 0;
      const pq = (node.prereqs ?? []).map((pid) => (gm.state.research.done[pid] !== undefined ? '1' : '0')).join('');
      return [st, fmt.num(price), yearsEarly(node, year).toFixed(1), st === 'open' && have >= price ? '1' : '0', fmt.mult(price / node.cost), pq];
    },
    [node.id],
    shallowEq,
  ).value;
  const stat = detailStat(node);
  const effect = effectText(node, g.content);
  const unlocks = paperUnlockLabels(node.id, g.content);
  const prereqs = (node.prereqs ?? []).map((pid, i) => ({
    id: pid,
    name: g.content.byId.research.get(pid)?.name ?? pid,
    done: prereqKey[i] === '1',
  }));
  const yrs = Number(early);
  // The year is the tier heading; a row only adds how far ahead of history it is.
  const when = status !== 'done' && yrs > 0 ? `${early} yr early · cost ${factor}` : '';
  const head = (
    <>
      <span class={css['name']}>
        <span aria-hidden="true" class={css['glyph']}>
          {STATUS_GLYPH[status as keyof typeof STATUS_GLYPH]}
        </span>
        <span>{node.name}</span>
      </span>
      {unlocks.length > 0 && <span class={css['unlockPill']}>Unlocks: {unlocks.join(' · ')}</span>}
      <span class={css['effect']}>{effect}</span>
      {prereqs.length > 0 && status !== 'done' && (
        <span class={css['prereqs']}>
          Requires:{' '}
          {prereqs.map((p, idx) => (
            <span key={p.id} data-done={p.done || undefined}>
              {idx > 0 ? ' · ' : ''}
              {p.done ? '✓ ' : '○ '}
              {p.name}
            </span>
          ))}
        </span>
      )}
      {when && <span class={css['when']}>{when}</span>}
    </>
  );
  return (
    <li class={css['node']} data-status={status} data-testid={`paper-${node.id}`}>
      {stat ? (
        <button type="button" class={css['info']} onClick={() => select({ kind: 'stat', id: stat })} aria-label={`${node.name}: ${effect}. Details`}>
          {head}
        </button>
      ) : (
        <div class={css['info']}>{head}</div>
      )}
      {status === 'done' ? (
        <span class={css['read']}>✓ Read</span>
      ) : (
        <button
          type="button"
          class={css['buy']}
          data-ready={ready === '1'}
          disabled={status === 'locked'}
          onClick={() => command('research/buy', { node: node.id })}
          aria-label={status === 'locked' ? `${node.name}: read the papers it builds on first` : `Read ${node.name} for ${cost} insight`}
        >
          <b>{status === 'locked' ? 'Locked' : 'Read'}</b>
          <span class={css['price']}>✦ {cost}</span>
        </button>
      )}
    </li>
  );
}

/** Edges for the wide layout, in the same px grid the CSS uses. */
function Edges({ layout, ids }: { layout: TreeLayout; ids: string[] }) {
  const status = useView((g) => ids.map((id) => nodeStatus(g.content.byId.research.get(id)!, g.state.research.done)), [ids.join()], shallowEq).value;
  const by = new Map(ids.map((id, i) => [id, status[i] ?? 'locked']));
  const w = layout.years.length * (COL_W + GAP_X) - GAP_X;
  const h = HEAD_H + layout.rows * (NODE_H + GAP_Y);
  const mid = ([col, row]: [number, number]): [number, number] => [col * (COL_W + GAP_X), HEAD_H + row * (NODE_H + GAP_Y) + NODE_H / 2];
  return (
    <svg class={css['edges']} width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {layout.edges.map(([from, to]) => {
        const a = layout.cells.get(from);
        const b = layout.cells.get(to);
        if (!a || !b) return null;
        const [x1, y1] = mid(a);
        const [x2, y2] = mid(b);
        // Same column: a loop in the gap on the right; otherwise from the right edge to the left edge.
        const d =
          a[0] === b[0]
            ? `M${x1 + COL_W},${y1} C${x1 + COL_W + 20},${y1} ${x2 + COL_W + 20},${y2} ${x2 + COL_W},${y2}`
            : `M${x1 + COL_W},${y1} C${x1 + COL_W + GAP_X},${y1} ${x2 - GAP_X},${y2} ${x2},${y2}`;
        const st = by.get(to);
        return <path key={`${from}-${to}`} d={d} class={css[st === 'done' ? 'edgeDone' : st === 'open' ? 'edgeOpen' : 'edgeLocked']} />;
      })}
    </svg>
  );
}

function Tree() {
  const g = game();
  const [tab, setTab] = useState<TreeTab>('all');
  const ids = useVisible();
  const doneIds = useView((gm) => Object.keys(gm.state.research.done).toSorted(), [], shallowEq).value;
  const doneSet = new Set(doneIds);
  const allNodes = ids.flatMap((id) => {
    const n = g.content.byId.research.get(id);
    return n ? [n] : [];
  });
  const nodes = tab === 'active' ? allNodes.filter((n) => !doneSet.has(n.id)) : allNodes;
  const shownIds = nodes.map((n) => n.id);
  const layout = layoutTree(nodes);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const autoScrollRef = useRef<number | null>(null);
  // Wide panes open on the earliest actionable column (or restore the player's last scroll),
  // instantaneously without smooth-scroll animation so reduced effects are respected.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const saved = papersScrollLeft.value;
    let target: number;
    if (saved !== null) {
      target = saved;
    } else {
      const gm = game();
      const rules = gm.content.tuning.research;
      const year = yearOf(gm.state, gm.content);
      const have = gm.state.resources[rules?.insight ?? 'insight'] ?? 0;
      const vis = visibleNodes(gm.content.research, gm.state.research.done);
      const col = focusColumn({
        nodes: vis,
        layout: layoutTree(vis),
        statusOf: (n) => nodeStatus(n, gm.state.research.done),
        affordable: (n) => have >= (rules ? nodeCost(n, rules, year) : n.cost),
      });
      target = scrollLeftForColumn(col, COL_W, GAP_X);
    }
    const clamped = Math.max(0, Math.min(target, el.scrollWidth - el.clientWidth));
    autoScrollRef.current = clamped;
    el.scrollTo({ left: clamped, behavior: 'instant' });
  }, [tab]);
  const onScroll = (): void => {
    const el = scrollerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (autoScrollRef.current !== null && Math.abs(el.scrollLeft - autoScrollRef.current) <= 1) {
      autoScrollRef.current = null;
      return;
    }
    autoScrollRef.current = null;
    papersScrollLeft.value = el.scrollLeft;
  };
  return (
    <section class={`${k['card']} ${css['treeCard']}`} aria-label="Papers">
      <div class={css['treeHead']}>
        <div>
          <h3>Papers</h3>
          <span class={k['muted']}>Read early and each year ahead doubles the cost. Features unlock directly from papers.</span>
        </div>
        <fieldset class={k['seg']} aria-label="Papers view" data-testid="papers-filter">
          <button type="button" aria-pressed={tab === 'all'} onClick={() => setTab('all')}>
            All papers
          </button>
          <button type="button" aria-pressed={tab === 'active'} onClick={() => setTab('active')}>
            Ready &amp; next
          </button>
          <button type="button" aria-pressed={tab === 'roadmap'} onClick={() => setTab('roadmap')}>
            Unlock roadmap
          </button>
        </fieldset>
      </div>
      {tab === 'roadmap' ? (
        <Roadmap />
      ) : nodes.length === 0 ? (
        <p class={k['empty']}>Every visible paper has been read.</p>
      ) : (
        <div class={css['scroll']} ref={scrollerRef} onScroll={onScroll} data-testid="papers-scroll">
          <div class={css['tree']} style={{ '--cols': String(layout.years.length) }}>
            <Edges layout={layout} ids={shownIds} />
            {layout.years.map((year) => (
              <section key={year} class={css['tier']} aria-label={`Papers from ${year}`}>
                <h4 class={css['year']}>{year}</h4>
                <ul class={css['list']}>
                  {nodes
                    .filter((n) => Math.floor(n.hist) === year)
                    .map((n) => (
                      <Paper key={n.id} node={n} />
                    ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function Papers() {
  const [amount = '', open = '0'] = useView(
    (g) => [fmt.num(g.state.resources[g.content.tuning.research?.insight ?? 'insight'] ?? 0), String(g.content.research.filter((n) => nodeStatus(n, g.state.research.done) === 'open').length)],
    [],
    shallowEq,
  ).value;
  return (
    <>
      <section class={`${k['card']} ${css['hero']}`} aria-label="Insight">
        <div class={css['tiles']}>
          <ValueTile label="Insight" value={`✦ ${amount}`} />
          <StatTile stat="insight.rate" label="Insight rate" rate />
          <StatTile stat="research.papers" label="Papers read" />
          <ValueTile label="Ready to read" value={open} />
          <StatTile stat="research.mult" label="Research speed" />
        </div>
      </section>
      <Tree />
    </>
  );
}

export const panels: PanelComponents = { research_papers: Papers };
