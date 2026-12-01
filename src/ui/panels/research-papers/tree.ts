/**
 * Papers tree logic, pure: a paper's effect as one short line, and the tier
 * layout (one column per historical year) with edge coordinates for the DAG.
 */
import type { Content, ResearchNodeDef } from '#engine/core/content.ts';
import type { Cond, ModSpec } from '#engine/core/types.ts';
import type { NodeStatus } from '#engine/systems/research/formula.ts';
import { mult, num, pct } from '#shared/format/index.ts';

const AREA_STAT = /^algo\.eff\.(\w+)$/;

function condMentionsPaper(c: Cond, nodeId: string): boolean {
  const key = `research.${nodeId}`;
  if ('flag' in c) return c.flag === key;
  if ('all' in c) return c.all.some((x) => condMentionsPaper(x, nodeId));
  if ('any' in c) return c.any.some((x) => condMentionsPaper(x, nodeId));
  return false;
}

/** Names of game systems/features that this paper unlocks (for crisp card badges). */
export function paperUnlockLabels(nodeId: string, content: Content): string[] {
  const out = content.unlocks.filter((u) => condMentionsPaper(u.when, nodeId)).map((u) => u.name);
  if (nodeId === 'code_models' && !out.includes('Coding API')) out.push('Coding API');
  if (nodeId === 'synthetic_data' && !out.includes('Synthetic data')) out.push('Synthetic data');
  return out;
}

function modText(m: ModSpec, content: Content): string {
  const def = content.byId.stats.get(m.stat);
  const name = def?.name ?? m.stat;
  if (m.op === 'mul') return `${name} ${mult(m.value)}`;
  if (m.op === 'inc' || (m.op === 'flat' && def?.unit === 'pct')) return `${name} +${pct(m.value)}`;
  return `${name} ${m.value >= 0 ? '+' : ''}${num(m.value)}`;
}

/** "Algorithms ×1.2 (all areas) · Utilisation (MFU) +3 pts · Opens text models". [NEON] */
export function effectText(node: ResearchNodeDef, content: Content): string {
  const mods = node.mods ?? [];
  const parts: string[] = [];
  // The same algo multiplier on every M1 area reads as one effect.
  const algo = mods.filter((m) => AREA_STAT.test(m.stat) && m.op === 'mul');
  const allAreas = algo.length >= 3 && algo.every((m) => m.value === algo[0]?.value);
  if (allAreas) parts.push(`Algorithms ${mult(algo[0]?.value ?? 1)} (all areas)`);
  for (const m of mods) if (!(allAreas && algo.includes(m))) parts.push(modText(m, content));
  if (node.note) parts.push(node.note);
  return parts.join(' · ');
}

/** The stat to explain when the row is tapped: the first one the paper changes. */
export const detailStat = (node: ResearchNodeDef): string | undefined => node.mods?.[0]?.stat;

export interface TreeLayout {
  /** Historical years, one column each, oldest first. */
  years: number[];
  /** Node id → [column, row]. */
  cells: Map<string, [number, number]>;
  /** Edges between visible nodes: [from id, to id]. */
  edges: [string, string][];
  rows: number;
}

export function layoutTree(nodes: readonly ResearchNodeDef[]): TreeLayout {
  const years = [...new Set(nodes.map((n) => Math.floor(n.hist)))].toSorted((a, b) => a - b);
  const cells = new Map<string, [number, number]>();
  const fill = years.map(() => 0);
  let rows = 0;
  for (const n of nodes) {
    const col = years.indexOf(Math.floor(n.hist));
    const row = fill[col] ?? 0;
    fill[col] = row + 1;
    rows = Math.max(rows, row + 1);
    cells.set(n.id, [col, row]);
  }
  const edges: [string, string][] = [];
  for (const n of nodes) for (const p of n.prereqs ?? []) if (cells.has(p)) edges.push([p, n.id]);
  return { years, cells, edges, rows };
}

export interface ScrollFocusInput {
  nodes: readonly ResearchNodeDef[];
  layout: TreeLayout;
  statusOf: (node: ResearchNodeDef) => NodeStatus;
  affordable: (node: ResearchNodeDef) => boolean;
}

/**
 * Column to bring near the left edge when Research › Papers opens:
 * 1. Earliest column holding an open, affordable paper;
 * 2. Else earliest column holding any open paper;
 * 3. Else earliest column holding any unread paper;
 * 4. Else the last column (or 0 if empty).
 */
export function focusColumn(input: ScrollFocusInput): number {
  let buyable = Infinity;
  let open = Infinity;
  let unread = Infinity;
  for (const n of input.nodes) {
    const col = input.layout.cells.get(n.id)?.[0];
    if (col === undefined) continue;
    const st = input.statusOf(n);
    if (st === 'done') continue;
    if (col < unread) unread = col;
    if (st === 'open') {
      if (col < open) open = col;
      if (input.affordable(n) && col < buyable) buyable = col;
    }
  }
  if (Number.isFinite(buyable)) return buyable;
  if (Number.isFinite(open)) return open;
  if (Number.isFinite(unread)) return unread;
  return Math.max(0, input.layout.years.length - 1);
}

/** Horizontal scroll offset (CSS px) that places `col` near the left edge with context before it. */
export function scrollLeftForColumn(col: number, colWidth: number, gapX: number, contextPx = 64): number {
  if (col <= 0) return 0;
  return Math.max(0, col * (colWidth + gapX) - contextPx);
}
