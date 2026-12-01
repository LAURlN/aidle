/**
 * Platform audio entry point: singleton Web Audio engine plus pure exports.
 */
import { AudioEngine } from './engine.ts';

export { createPrng, ERA_PROFILES, eraProfileId, GenerativeComposer, midiToFreq, type KeyContext, type MusicEra, type ScheduledNote } from './composer.ts';
export { AudioEngine, type AudioEngineOptions, type AudioPrefsState } from './engine.ts';
export { volumeToGain } from './mixer.ts';
export type { SfxId } from './sfx.ts';

/** Singleton browser audio engine; safe no-op in Node, tests, and automated browsers. */
export const audio = new AudioEngine();
