/**
 * Stats that S1 reads before their writers exist (GDD §7.1: "a slice that needs
 * a stat not yet written uses the stat's base value as a stub"). When a slice
 * lands, it MOVES its rows from here into its own content file (ids stay).
 *
 * [NEON] names are placeholders.
 */
import type { StatDef } from '#engine/core/content.ts';

export const stubStats: StatDef[] = [
  // S8 world
  { id: 'safety.coverage', name: 'Safety coverage', base: 0, unit: 'pct', min: 0, max: 1 },
  // S5 data reads this (writer: models market, S6)
  { id: 'users.tokens', name: 'Tokens served per year', base: 0, unit: 'tokens', min: 0 },
  // S7 rivals, read by S3 (morale, salaries)
  { id: 'lab.leadAreas', name: 'Areas where we are #1', base: 0, unit: 'count', min: 0 },
  { id: 'talent.pressure', name: 'Talent pressure', base: 0, unit: 'pct', min: 0, max: 0.5, description: 'Rivals poaching raises every salary.' },
];
