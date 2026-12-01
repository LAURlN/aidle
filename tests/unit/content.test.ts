import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { pack } from '../fixtures/content/basic/index.ts';
import { pacing } from '#content/pacing.ts';
import { describe as describeCond, unlockRequirement } from '#engine/core/cond.ts';
import { mergePacks, type ContentPack } from '#engine/core/content.ts';
import { validateContent } from '#engine/core/validate.ts';

const withPatch = (patch: Partial<ContentPack>): string[] => validateContent(mergePacks([{ ...pack, ...patch }], pacing));

describe('content validation', () => {
  it('the shipped content is valid', () => {
    expect(validateContent(content)).toEqual([]);
  });

  it('every panel referenced by content exists, and every hub but Lab has an unlock', () => {
    const hubsWithUnlock = content.unlocks.flatMap((u) => ('hub' in u.target ? [u.target.hub] : []));
    expect(new Set(hubsWithUnlock)).toEqual(new Set(['research', 'market', 'infra', 'world']));
  });

  it('catches broken references', () => {
    expect(withPatch({ buyables: [{ ...pack.buyables![0]!, cost: [{ res: 'nope', base: 1 }] }] })).toContainEqual(expect.stringContaining('unknown resource "nope"'));
    expect(withPatch({ unlocks: [...pack.unlocks!, { id: 'x', order: 10, name: 'X', when: { owned: 'ghost' }, target: { panel: 'lab_training' } }] })).toEqual(
      expect.arrayContaining([expect.stringContaining('order 10 is used twice'), expect.stringContaining('unknown buyable "ghost"')]),
    );
  });

  it('catches bad ids, growth and default choices', () => {
    const errors = withPatch({
      stats: [...pack.stats!, { id: 'bad stat', name: 'x', base: 0, unit: 'count' }],
      buyables: [{ ...pack.buyables![0]!, cost: [{ res: 'insight', base: 1, growth: 0.9 }] }],
      events: [{ ...pack.events![0]!, defaultChoice: 'present' }],
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('not snake_case'),
        expect.stringContaining('growth must be ≥ 1'),
        expect.stringContaining('default choice must have no cost'),
      ]),
    );
  });

  it('checks the calendar', () => {
    const bad = validateContent(mergePacks([pack], { ...pacing, calendar: { startYear: 2012, startMonth: 13, segments: [{ fromYear: 2012, realMinPerYear: 0, name: 'x' }] } }));
    expect(bad).toContainEqual(expect.stringContaining('pacing.calendar'));
  });

  it('turns research flags and area unlock requirements into player-readable words', () => {
    expect(describeCond({ flag: 'research.transformer' }, content)).toBe('The Transformer paper');
    expect(describeCond({ flag: 'research.latent_diffusion' }, content)).toBe('the Latent diffusion paper');
    expect(unlockRequirement('text_area', content)).toBe('The Transformer paper');
    expect(unlockRequirement('image_area', content)).toBe('the Latent diffusion paper');
  });
});
