/**
 * Papers tree logic, pure: a paper's effect as one short line, and the tier
 * layout (one column per historical year) with edge coordinates for the DAG.
 */
import type { Content, ResearchNodeDef } from '#engine/core/content.ts';
import type { ModSpec } from '#engine/core/types.ts';
import { mult, num, pct } from '#shared/format/index.ts';

const AREA_STAT = /^algo\.eff\.(\w+)$/;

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
