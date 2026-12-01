/**
 * Stats that S1 reads before their writers exist (GDD §7.1: "a slice that needs
 * a stat not yet written uses the stat's base value as a stub"). When a slice
 * lands, it MOVES its rows from here into its own content file (ids stay).
 *
 * [NEON] names are placeholders.
 */
import type { StatDef } from '#engine/core/content.ts';

export const stubStats: StatDef[] = [
  // S3 staff
  { id: 'staff.total', name: 'Staff', base: 0, unit: 'count', min: 0 },
  // S3 research: what training reads (GDD §3.5 Publishes)
  { id: 'cluster.cap', name: 'Cluster cap (cards per job)', base: 8, unit: 'count', min: 1 },
  { id: 'algo.eff.vision', name: 'Vision algorithms', base: 1, unit: 'mult', min: 0 },
  { id: 'algo.eff.text', name: 'Text algorithms', base: 1, unit: 'mult', min: 0 },
  { id: 'algo.eff.image', name: 'Image algorithms', base: 1, unit: 'mult', min: 0 },
  { id: 'ceiling.headroom', name: 'Post-training headroom', base: 0.8, unit: 'count', min: 0 },
  { id: 'rl.hackMult', name: 'Reward hacking ×', base: 1, unit: 'mult', min: 0 },
  // S8 world
  { id: 'safety.coverage', name: 'Safety coverage', base: 0, unit: 'pct', min: 0, max: 1 },
  // S5 data reads this (writer: models market, S6)
  { id: 'users.tokens', name: 'Tokens served per year', base: 0, unit: 'tokens', min: 0 },
];
