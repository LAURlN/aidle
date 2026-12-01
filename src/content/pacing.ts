/**
 * Pacing knobs and targets. The governor reads the knobs at runtime; the
 * balance bot (`npm run balance`) reports milestone times against `targetMin`
 * and asserts the unlock spacing.
 *
 * The milestones are still the PLACEHOLDER demo targets: the GDD §6 table
 * replaces them in S8, together with the demo pack (they name stats that
 * don't exist until S2–S7).
 */
import type { PacingDef } from '#engine/core/content.ts';
import { calendar } from './m1/calendar.ts';

export const pacing: PacingDef = {
  // Calm pace (direction.md §2b): roughly one decision every 10–20 minutes mid-game.
  decisionSpacingSec: 600,
  decisionTrayMax: 3,
  unlockMinGapSec: 40,
  // GDD §6: new systems ≥ 40 s apart in minutes 0–8, ≥ 4 min until 2 h, ≥ 8 min after.
  systemGapSec: [
    [0, 40],
    [480, 240],
    [7200, 480],
  ],
  decisionsPerHourMax: 6,
  decisionsPerHourByEra: [3, 5, 6],
  // GDD §1: 18 / 30 / 45 real minutes per in-game year in Eras 1–3.
  calendar,
  milestones: [
    { id: 'first_hire', label: 'First grad student', when: { owned: 'grad_student' }, targetMin: [0.1, 1.5] },
    { id: 'models_tab', label: 'Models tab unlocked', when: { unlocked: 'models_tab' }, targetMin: [0.5, 4] },
    { id: 'research_hub', label: 'Research hub', when: { unlocked: 'research_hub' }, targetMin: [2, 8] },
    { id: 'world_hub', label: 'World hub', when: { unlocked: 'world_hub' }, targetMin: [3, 12] },
  ],
};
