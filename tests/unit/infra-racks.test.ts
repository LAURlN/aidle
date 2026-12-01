/** The rack hall layout (GDD §3.3): blocks follow the Split, idle ones are hatched, orders are dashed. */
import { describe, expect, it } from 'vitest';
import { apportion, cardsPerUnit, decodeUnit, encodeUnit, hallUnits, MAX_UNITS } from '#ui/panels/infra-fleet/racks.ts';

const zero = { train: 0, serve: 0, research: 0, safety: 0 };

describe('rack hall', () => {
  it('draws one block per card until the hall is full, then doubles the block size', () => {
    expect(cardsPerUnit(10, 0)).toBe(1);
    expect(cardsPerUnit(MAX_UNITS, 0)).toBe(1);
    expect(cardsPerUnit(MAX_UNITS + 1, 0)).toBe(2);
    expect(cardsPerUnit(30_000, 2_000)).toBe(128);
  });

  it('apportions blocks by largest remainder', () => {
    expect(apportion(10, [0.7, 0.2, 0.1, 0])).toEqual([7, 2, 1, 0]);
    expect(apportion(3, [1, 1, 1, 0])).toEqual([1, 1, 1, 0]);
    expect(apportion(5, [0, 0, 0, 0])).toEqual([0, 0, 0, 0]);
  });

  it('colours blocks by slice and hatches the idle share of each slice', () => {
    const { perUnit, units } = hallUnits({
      lots: [['G1', 6], ['G3', 4]],
      pending: [['P', 3]],
      alloc: { ...zero, train: 6, research: 4 },
      used: { ...zero, train: 3, research: 4 },
    });
    expect(perUnit).toBe(1);
    expect(units.map((u) => u.slice)).toEqual(['train', 'train', 'train', 'train', 'train', 'train', 'research', 'research', 'research', 'research', 'pending', 'pending', 'pending']);
    // Half of train is idle: its last three blocks are hatched; research is fully busy.
    expect(units.filter((u) => u.idle).length).toBe(3);
    expect(units.slice(3, 6).every((u) => u.idle && u.slice === 'train')).toBe(true);
    expect(units.map((u) => u.gen)).toEqual(['G1', 'G1', 'G1', 'G1', 'G1', 'G1', 'G3', 'G3', 'G3', 'G3', 'P', 'P', 'P']);
  });

  it('shows everything idle when no compute is allocated, and round-trips its encoding', () => {
    const { units } = hallUnits({ lots: [['G1', 2]], pending: [], alloc: zero, used: zero });
    expect(units).toEqual([
      { slice: 'research', idle: true, gen: 'G1' },
      { slice: 'research', idle: true, gen: 'G1' },
    ]);
    for (const u of units) expect(decodeUnit(encodeUnit(u))).toEqual(u);
  });

  it('scales earlier when given a smaller mobile hall capacity', () => {
    const { perUnit, units } = hallUnits({ lots: [['G1', 129]], pending: [], alloc: zero, used: zero }, 128);
    expect(perUnit).toBe(2);
    expect(units.length).toBeLessThanOrEqual(128);
  });
});
