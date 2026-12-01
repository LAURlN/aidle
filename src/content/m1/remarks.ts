/**
 * Staff remarks (GDD §5.11): one log line each, "Speaker: text", when the
 * condition has held for `forDays`. Cooldown 30 in-game days unless noted.
 * Remarks that need stats not published yet (data short, RL flat, rate limit,
 * price capped, cluster cap, old fleet) come with S8 phase 2.
 *
 * [NEON] every speaker and line in this file is a placeholder.
 */
import type { RemarkDef } from '#engine/core/content.ts';

export const remarks: RemarkDef[] = [
  { id: 'rm_idle_split', speaker: 'Infra lead', text: 'Half the cluster is idle. We pay for that power.', when: { all: [{ unlocked: 'split' }, { stat: 'split.idleShare', gte: 0.4 }] }, forDays: 30 },
  { id: 'rm_runway', speaker: 'Founder', text: 'Six months of money left. Time to raise or cut.', when: { all: [{ unlocked: 'funding' }, { stat: 'finance.runwayMo', lte: 6 }] }, cooldownDays: 90 },
  { id: 'rm_heat', speaker: 'Safety lead', text: 'Reporters call every day now.', when: { res: 'heat', gte: 60 } },
  { id: 'rm_morale', speaker: 'Researcher', text: 'People are updating their CVs.', when: { all: [{ stat: 'staff.total', gte: 1 }, { stat: 'staff.morale', lte: 40 }] } },
];
