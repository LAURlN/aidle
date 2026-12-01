/**
 * Pacing knobs and targets. The governor reads the knobs at runtime; the
 * balance bot (`npm run balance`) reports milestone times against `targetMin`
 * and asserts the unlock spacing.
 *
 * PLACEHOLDER targets for the demo pack. The M1 GDD's minute-by-minute unlock
 * schedule replaces them (real spacing: one new system every 5–10 minutes).
 */
import type { PacingDef } from '#engine/core/content.ts';

export const pacing: PacingDef = {
  // Calm pace (direction.md §2b): roughly one decision every 10–20 minutes mid-game.
  decisionSpacingSec: 600,
  decisionTrayMax: 3,
  unlockMinGapSec: 30,
  decisionsPerHourMax: 6,
  // About one in-game year per 50 real minutes at 1×: 2012 to the endgame in ~15–20 hours.
  calendar: { startYear: 2012, startMonth: 1, realMinPerYear: 50 },
  milestones: [
    { id: 'first_hire', label: 'First grad student', when: { owned: 'grad_student' }, targetMin: [0.1, 1.5] },
    { id: 'models_tab', label: 'Models tab unlocked', when: { unlocked: 'models_tab' }, targetMin: [0.5, 4] },
    { id: 'research_hub', label: 'Research hub', when: { unlocked: 'research_hub' }, targetMin: [2, 8] },
    { id: 'world_hub', label: 'World hub', when: { unlocked: 'world_hub' }, targetMin: [3, 12] },
  ],
};
