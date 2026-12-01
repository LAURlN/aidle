import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { Game } from '#engine/game.ts';

describe('__id__', () => {
  it('ticks and handles its commands', () => {
    const g = Game.create(content, { seed: 1, nowMs: 0, checks: true });
    g.advance(10);
    expect(g.state.__id__.progress).toBeCloseTo(10);
    expect(g.dispatch('__id__/reset', {}).ok).toBe(true);
    expect(g.state.__id__.progress).toBe(0);
  });

  it('is dt-invariant: one big step equals many small ones', () => {
    const a = Game.create(content, { seed: 1, nowMs: 0 });
    const b = Game.create(content, { seed: 1, nowMs: 0 });
    a.advance(120);
    for (let i = 0; i < 2400; i++) b.step(0.05);
    expect(a.state.__id__.progress).toBeCloseTo(b.state.__id__.progress, 6);
  });
});
