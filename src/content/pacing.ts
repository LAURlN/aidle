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
  decisionSpacingSec: 180,
  decisionTrayMax: 3,
  unlockMinGapSec: 30,
  milestones: [
    { id: 'first_hire', label: 'First grad student', when: { owned: 'grad_student' }, targetMin: [0.1, 1.5] },
    { id: 'notebook', label: 'Notebook unlocked', when: { unlocked: 'notebook' }, targetMin: [0.5, 4] },
    { id: 'research_hub', label: 'Research hub', when: { unlocked: 'research_hub' }, targetMin: [2, 8] },
    { id: 'world_hub', label: 'World hub', when: { unlocked: 'world_hub' }, targetMin: [3, 12] },
  ],
};
