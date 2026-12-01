/** Pure UI logic that runs in Node: the toast queue, breakpoints and text templating. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { Game } from '#engine/game.ts';
import { layoutFor } from '#ui/app/ui-state.ts';
import { fillText } from '#ui/bridge/text.ts';
import { addToast, pruneToasts, TOAST_MAX, TOAST_TTL_MS, type Toast } from '#ui/bridge/toasts.ts';

const t = (key: string): Omit<Toast, 'id' | 'count' | 'at'> => ({ key, text: key, tone: 'info' });

describe('toast queue', () => {
  it('coalesces repeats by key into one toast with a count', () => {
    let list = addToast([], t('a'), 0);
    list = addToast(list, t('a'), 100);
    expect(list).toHaveLength(1);
    expect(list[0]?.count).toBe(2);
    expect(list[0]?.at).toBe(100);
  });

  it(`keeps at most ${TOAST_MAX}, dropping the oldest`, () => {
    let list: Toast[] = [];
    for (const k of ['a', 'b', 'c', 'd']) list = addToast(list, t(k), 0);
    expect(list.map((x) => x.key)).toEqual(['b', 'c', 'd']);
  });

  it('expires plain toasts but keeps toasts with an action', () => {
    let list = addToast([], t('plain'), 0);
    list = addToast(list, { ...t('update'), action: { label: 'Reload', run: () => {} } }, 0);
    expect(pruneToasts(list, TOAST_TTL_MS - 1)).toBe(list);
    expect(pruneToasts(list, TOAST_TTL_MS).map((x) => x.key)).toEqual(['update']);
  });
});

describe('breakpoints (decisions.md D3)', () => {
  it.each([
    [390, 'mobile'],
    [599, 'mobile'],
    [600, 'compact'],
    [1023, 'compact'],
    [1024, 'desktop'],
    [1439, 'desktop'],
    [1440, 'wide'],
  ] as const)('%i px is %s', (w, layout) => {
    expect(layoutFor(w)).toBe(layout);
  });
});

describe('{var} templating', () => {
  it('fills known variables and leaves unknown ones visible', () => {
    const g = Game.create(content, { seed: 1, nowMs: 0 });
    expect(fillText('{lab} hires {nobody}', g.state)).toBe('Garage Labs hires {nobody}');
  });
});
