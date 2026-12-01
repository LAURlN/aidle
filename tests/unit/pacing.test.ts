/**
 * Pacing rule (direction.md §5c): one new system at a time. The balance bot
 * plays the real content and no two unlock-schedule entries may fire within
 * `pacing.unlockMinGapSec` of each other.
 */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { PROFILES, runSim, unlockSpacingViolations } from '../../tools/balance/sim.ts';
import { steady } from '../../tools/balance/steady.ts';

const immediateUnlocks = new Set(content.unlocks.filter((u) => u.immediate).map((u) => u.id));

describe('unlock pacing', () => {
  it.each(Object.values(PROFILES))('$name play never unlocks two systems at once', (profile) => {
    const result = runSim(content, steady(), profile, 30 * 60, 1);
    // Guard against a vacuous pass: the sim must actually walk through the schedule.
    expect(Object.keys(result.unlocks).length).toBeGreaterThanOrEqual(3);
    expect(unlockSpacingViolations(result.unlocks, content.pacing.unlockMinGapSec, immediateUnlocks)).toEqual([]);
  });

  it('detects violations', () => {
    expect(unlockSpacingViolations({ a: 0, b: 10, c: 100 }, 30)).toEqual(['a → b: 10s apart (min 30s)']);
  });
});
