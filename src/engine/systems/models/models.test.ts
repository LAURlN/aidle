import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { Game } from '#engine/game.ts';
import { capability, CEILING_HEADROOM, DISTILL_SHARE, focusProfile, labC, rlOutcome } from './formula.ts';

const sizes = content.byId.sizes;

describe('models', () => {
  it('registers a pre-trained model with a normalised focus and a ceiling', () => {
    const g = Game.newCareer(content, { seed: 1, nowMs: 0 });
    const res = g.dispatch('models/register', { name: 'Cat Detector', area: 'vision', size: 'pro', focus: { reasoning: 1, speed: 3 }, runC: 17.7 });
    expect(res.ok).toBe(true);
    const m = g.state.models.list[0]!;
    expect(m.focus).toEqual({ reasoning: 0.25, speed: 0.75 });
    expect(m.base.ceiling).toBe(17.7 + CEILING_HEADROOM);
    expect(capability(m, sizes)).toBe(17.7);
    expect(focusProfile(m, sizes)['speed']).toBeCloseTo(17.7 * 0.75);
  });

  it('rejects bad areas, sizes, focus and teachers', () => {
    const g = Game.newCareer(content, { seed: 1, nowMs: 0 });
    const base = { name: 'x', area: 'text', size: 'mini', focus: { coding: 1 }, runC: 20 } as const;
    expect(g.dispatch('models/register', { ...base, area: 'smell' as 'text' }).ok).toBe(false);
    expect(g.dispatch('models/register', { ...base, size: 'mega' as 'mini' }).ok).toBe(false);
    expect(g.dispatch('models/register', { ...base, focus: { vibes: 1 } }).ok).toBe(false);
    expect(g.dispatch('models/register', { ...base, focus: { coding: 0 } }).ok).toBe(false);
    expect(g.dispatch('models/register', { ...base, teacher: 'm99' }).ok).toBe(false);
  });

  it('distils a student from a teacher at a share of its capability', () => {
    const g = Game.newCareer(content, { seed: 1, nowMs: 0 });
    g.dispatch('models/register', { name: 'Big', area: 'text', size: 'ultra', focus: { reasoning: 1 }, runC: 24 });
    g.dispatch('models/register', { name: 'Small', area: 'text', size: 'mini', focus: { speed: 1 }, teacher: 'm1' });
    const [teacher, student] = g.state.models.list;
    expect(student!.teacher).toBe('m1');
    expect(student!.base.runC).toBeCloseTo(capability(teacher!, sizes) + Math.log10(DISTILL_SHARE));
    // Distilled students don't raise the lab's headline C.
    expect(labC(g.state.models.list)).toBe(24);
  });

  it('RL post-training approaches the ceiling with diminishing returns', () => {
    const g = Game.newCareer(content, { seed: 1, nowMs: 0 });
    g.dispatch('models/register', { name: 'Base', area: 'text', size: 'pro', focus: { coding: 1 }, runC: 22 });
    const gains: number[] = [];
    for (let i = 0; i < 4; i++) {
      expect(g.dispatch('models/postTrain', { modelId: 'm1', method: 'rlvr', compute: 1e21 }).ok).toBe(true);
      gains.push(g.state.models.list[0]!.post[i]!.gain);
    }
    for (let i = 1; i < gains.length; i++) expect(gains[i]!).toBeLessThan(gains[i - 1]!);
    const m = g.state.models.list[0]!;
    expect(capability(m, sizes)).toBeLessThan(m.base.ceiling);
    expect(m.post[0]!.rewardHack).toBeGreaterThan(0);
    expect(g.dispatch('models/postTrain', { modelId: 'm1', method: 'magic' as 'rlhf', compute: 1 }).ok).toBe(false);
  });

  it('rlOutcome gains nothing at the ceiling or without compute', () => {
    expect(rlOutcome(23, 23, 22, 'rlhf', 1e22).gain).toBe(0);
    expect(rlOutcome(22, 23, 22, 'rlhf', 0).gain).toBe(0);
  });
});
