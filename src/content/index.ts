/**
 * The game's content: every pack under `src/content/<pack>/` (discovered by
 * `npm run gen`) merged with the pacing table.
 */
import { mergePacks } from '#engine/core/content.ts';
import { packs } from './packs.gen.ts';
import { pacing } from './pacing.ts';

export const content = mergePacks(packs, pacing);
