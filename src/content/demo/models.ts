/**
 * Model-portfolio labels and tuning (direction.md §5b). Working names only:
 * the writers pick final tier and area names in M1. Offsets are placeholders.
 */
import type { AreaDef, FocusDef, ResourceDef, SizeTierDef } from '#engine/core/content.ts';

export const areas: AreaDef[] = [
  { id: 'vision', name: 'Vision' },
  { id: 'text', name: 'Text' },
  { id: 'image', name: 'Image' },
  { id: 'voice', name: 'Voice' },
  { id: 'video', name: 'Video' },
  { id: 'world', name: 'World models' },
  { id: 'robotics', name: 'Robotics' },
];

export const sizes: SizeTierDef[] = [
  { id: 'nano', name: 'Nano', capabilityOffset: -1.5, serveCost: 0.05 },
  { id: 'mini', name: 'Mini', capabilityOffset: -0.75, serveCost: 0.2 },
  { id: 'pro', name: 'Pro', capabilityOffset: 0, serveCost: 1 },
  { id: 'ultra', name: 'Ultra', capabilityOffset: 0.5, serveCost: 4 },
];

export const focus: FocusDef[] = [
  { id: 'reasoning', name: 'Reasoning' },
  { id: 'coding', name: 'Coding' },
  { id: 'creative', name: 'Creative' },
  { id: 'agentic', name: 'Agentic' },
  { id: 'speed', name: 'Speed' },
];

/**
 * Inputs to model training (§5d): pre-training eats Data (tokens), RL eats
 * compute plus Environments. Declared now so saves already carry them; nothing
 * produces or spends them until M1, so they stay out of the HUD.
 */
export const trainingInputs: ResourceDef[] = [
  { id: 'data', name: 'Data', unit: 'tokens' },
  { id: 'environments', name: 'Environments', unit: 'count' },
];
