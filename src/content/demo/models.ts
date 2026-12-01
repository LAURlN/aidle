/**
 * Areas, size tiers and focus axes moved to the m1 pack (`content/m1/models.ts`, S4).
 */
import type { ResourceDef } from '#engine/core/content.ts';

/**
 * Inputs to model training (§5d): pre-training eats Data (tokens), RL eats
 * compute plus Environments. Declared now so saves already carry them; nothing
 * produces or spends them until M1, so they stay out of the HUD.
 */
export const trainingInputs: ResourceDef[] = [
  { id: 'data', name: 'Data', unit: 'tokens' },
  { id: 'environments', name: 'Environments', unit: 'count' },
];
