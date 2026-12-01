/**
 * Stats that S1 reads before their writers exist (GDD §7.1: "a slice that needs
 * a stat not yet written uses the stat's base value as a stub"). When a slice
 * lands, it MOVES its rows from here into its own content file (ids stay).
 *
 * [NEON] names are placeholders.
 */
import type { StatDef } from '#engine/core/content.ts';

export const stubStats: StatDef[] = [
  // S2 fleet
  { id: 'fleet.resale', name: 'Fleet resale value', base: 0, unit: 'money', min: 0 },
  { id: 'compute.accelerators', name: 'Accelerators', base: 0, unit: 'count', min: 0 },
  // S3 staff
  { id: 'staff.total', name: 'Staff', base: 0, unit: 'count', min: 0 },
  // S4 / S7 models and the bar
  { id: 'lab.bench.text', name: 'Best text benchmark capability', base: 0, unit: 'count', description: '0 until the lab has a text model.' },
  { id: 'lab.benchGap.text', name: 'Text gap to the bar', base: 0, unit: 'count' },
  { id: 'lab.benchGap.vision', name: 'Vision gap to the bar', base: 0, unit: 'count' },
  { id: 'bar.text', name: 'Text bar', base: 0, unit: 'count' },
];
