/** The Corpus Garden view (GDD §3.8): flat cell encoding and the tap-to-pick, tap-to-place logic. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { cellLabel, decodeGarden, encodeGarden, tapCell } from '#ui/panels/lab-data/garden.ts';

const dd = content.tuning.data!;
const empty = () => ({ source: '', weed: false });

describe('Corpus Garden view', () => {
  it('encodes every cell as flat primitives and marks combo members and weeds', () => {
    const garden = Array.from({ length: 16 }, empty);
    garden[0] = { source: 'code_repos', weed: false };
    garden[1] = { source: 'science_licence', weed: false };
    garden[5] = { source: 'synthetic', weed: true };
    const flat = encodeGarden(garden, content, dd);
    expect(flat.every((x) => typeof x === 'string')).toBe(true);
    const cells = decodeGarden(flat);
    expect(cells).toHaveLength(16);
    expect(cells[0]).toMatchObject({ short: 'C', tag: 'code', combos: 'math_corpus', weed: false });
    expect(cells[1]?.combos).toBe('math_corpus');
    expect(cells[5]).toMatchObject({ short: 'Syn', weed: true, combos: '' });
    expect(cells[2]?.source).toBe('');
  });

  it('tap picks a plot up, tap elsewhere moves it, tap again puts it back; empty cells do nothing first', () => {
    expect(tapCell(null, 3, true)).toEqual({ kind: 'none' });
    expect(tapCell(null, 3, false)).toEqual({ kind: 'pick', cell: 3 });
    expect(tapCell(3, 3, false)).toEqual({ kind: 'drop' });
    expect(tapCell(3, 7, true)).toEqual({ kind: 'move', from: 3, to: 7 });
    expect(tapCell(3, 7, false)).toEqual({ kind: 'move', from: 3, to: 7 });
  });

  it('labels each cell with place, content and what a tap will do', () => {
    const [cell] = decodeGarden(encodeGarden([{ source: 'news_licence', weed: true }, ...Array.from({ length: 15 }, empty)], content, dd));
    expect(cellLabel(cell!, 0, 4, null)).toBe('row 1, column 1: News archive, overgrown by Model Collapse. pick up');
    expect(cellLabel(cell!, 0, 4, 0)).toContain('put back');
    expect(cellLabel(cell!, 0, 4, 6)).toContain('move here');
  });
});
