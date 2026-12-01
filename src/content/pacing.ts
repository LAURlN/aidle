/**
 * Pacing knobs and targets (GDD §6). The governor reads the knobs at runtime;
 * the balance bot (`npm run balance`) reports milestone times against
 * `targetMin` for the steady strategy and asserts the unlock spacing.
 */
import type { PacingDef } from '#engine/core/content.ts';
import type { Cond } from '#engine/core/types.ts';
import { calendar } from './m1/calendar.ts';

const at = (stat: string, gte: number): Cond => ({ stat, gte });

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
  // GDD §6, for the steady strategy. [NEON] labels.
  milestones: [
    { id: 'm_first_run', label: 'First model', when: at('models.count', 1), targetMin: [0.5, 3] },
    { id: 'm_second_card', label: 'Second card', when: at('compute.accelerators', 2), targetMin: [2, 6] },
    { id: 'm_first_paper', label: 'First paper', when: at('research.papers', 1), targetMin: [5, 12] },
    { id: 'm_first_income', label: 'First income', when: at('income.licensing', 1), targetMin: [9, 18] },
    { id: 'm_first_hire', label: 'First researcher', when: at('staff.research', 1), targetMin: [14, 26] },
    // Once the leaderboard is open: the first model is #1 by default, before any rival ships.
    { id: 'm_vision_no1', label: '#1 in vision', when: { all: [{ unlocked: 'rivals_vision' }, at('lab.rank.vision', 1), { stat: 'lab.rank.vision', lte: 1 }] }, targetMin: [15, 60] },
    { id: 'm_c20', label: 'C 20', when: at('lab.c', 20), targetMin: [55, 95] },
    { id: 'm_split', label: 'The Split', when: { unlocked: 'split' }, targetMin: [92, 102] },
    { id: 'm_first_text', label: 'First text model', when: at('lab.bench.text', 1), targetMin: [105, 135] },
    { id: 'm_first_round', label: 'First round', when: at('finance.rounds', 1), targetMin: [155, 190] },
    { id: 'm_first_api', label: 'First API', when: at('market.live.api', 1), targetMin: [175, 210] },
    { id: 'm_c23_5', label: 'C 23.5', when: at('lab.c', 23.5), targetMin: [190, 260] },
    { id: 'm_first_chat', label: 'Chat live', when: at('market.live.chat', 1), targetMin: [255, 305] },
    { id: 'm_c25_3', label: 'C 25.3', when: at('lab.c', 25.3), targetMin: [300, 400] },
    { id: 'm_first_distill', label: 'First distilled model', when: at('models.distilled', 1), targetMin: [300, 345] },
    { id: 'm_c26_5', label: 'C 26.5', when: at('lab.c', 26.5), targetMin: [400, 450] },
  ],
};
