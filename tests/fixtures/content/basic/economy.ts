/**
 * PLACEHOLDER business model (direction.md §2b): the Split's train and serve
 * demand until the models slice writes them.
 */
import type { StatDef } from '#engine/core/content.ts';

export const economyStats: StatDef[] = [
  { id: 'train.demand', name: 'Training work', base: 0, unit: 'flopsRate', min: 0 },
  { id: 'serve.demand', name: 'Customer demand', base: 0, unit: 'flopsRate', min: 0 },
];

// The Split's slices and compute.flops moved to m1/hardware.ts (S2); staff roles and
// their stats to m1/staff.ts (S3).
