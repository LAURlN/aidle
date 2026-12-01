/**
 * The M1 game content plus the basic test pack's buyables, decision and feed,
 * for engine tests that need both (buy, explain, upkeep by buyable, dev commands).
 */
import { mergePacks } from '#engine/core/content.ts';
import { pack as m1 } from '#content/m1/index.ts';
import { pacing } from '#content/pacing.ts';
import { extras } from './index.ts';

export const withGame = mergePacks([m1, extras], pacing);
