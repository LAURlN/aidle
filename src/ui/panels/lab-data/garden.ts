/**
 * Corpus Garden view logic, pure so it can be unit-tested: the flat cell
 * encoding `useView` compares, and the tap state machine (tap a plot to pick
 * it up, tap another cell to move it there; works by touch, mouse and keys).
 */
import type { Content, DataDef } from '#engine/core/content.ts';
import { gardenEffects } from '#engine/systems/data/formula.ts';
import type { Plot } from '#engine/systems/data/index.ts';

export interface CellView {
  /** '' for an empty cell. */
  source: string;
  short: string;
  name: string;
  tag: string;
  weed: boolean;
  /** Ids of the combos this plot is part of, joined by spaces ('' for none). */
  combos: string;
}

const FIELDS = 6;

/** Flat primitive encoding of the grid (6 strings per cell), for `shallowEq`. */
export function encodeGarden(garden: readonly Plot[], content: Content, dd: DataDef): string[] {
  const fx = gardenEffects(garden, content, dd);
  const byCell = garden.map(() => new Set<string>());
  for (const [id, a, b] of fx.pairs) {
    byCell[a]?.add(id);
    byCell[b]?.add(id);
  }
  return garden.flatMap((p, i) => {
    const def = p.source === '' ? undefined : content.byId.dataSources.get(p.source);
    return [p.source, def?.short ?? '', def?.name ?? '', def?.tag ?? def?.id ?? '', p.weed ? '1' : '', [...(byCell[i] ?? [])].join(' ')];
  });
}

export function decodeGarden(flat: readonly string[]): CellView[] {
  const out: CellView[] = [];
  for (let i = 0; i + FIELDS - 1 < flat.length; i += FIELDS) {
    const [source = '', short = '', name = '', tag = '', weed = '', combos = ''] = flat.slice(i, i + FIELDS);
    out.push({ source, short, name, tag, weed: weed === '1', combos });
  }
  return out;
}

export type Tap = { kind: 'none' } | { kind: 'pick'; cell: number } | { kind: 'drop' } | { kind: 'move'; from: number; to: number };

/**
 * What a tap on `cell` does, given the plot picked up (or null):
 * nothing picked + plot → pick it up; nothing picked + empty → nothing;
 * the same cell again → put it down; any other cell → move (swap) there.
 */
export function tapCell(picked: number | null, cell: number, empty: boolean): Tap {
  if (picked === null) return empty ? { kind: 'none' } : { kind: 'pick', cell };
  if (picked === cell) return { kind: 'drop' };
  return { kind: 'move', from: picked, to: cell };
}

/** Accessible name for a cell: what is there, its state and what a tap will do. [NEON] */
export function cellLabel(c: CellView, index: number, cols: number, picked: number | null): string {
  const where = `row ${Math.floor(index / cols) + 1}, column ${(index % cols) + 1}`;
  const what = c.source === '' ? 'empty' : `${c.name}${c.weed ? ', overgrown by Model Collapse' : ''}${c.combos ? ', in a combo' : ''}`;
  const action = picked === null ? (c.source === '' ? '' : 'pick up') : picked === index ? 'put back' : 'move here';
  return [`${where}: ${what}`, action].filter(Boolean).join('. ');
}
