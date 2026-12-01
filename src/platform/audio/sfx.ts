/**
 * Synthesized sound effects, tuned to the active era's musical scale so cues
 * blend calmly with the ambient soundtrack.
 *
 * Reduced-effects behavior: softens SFX gain (×0.65) and omits extra noise or
 * shimmer transients while keeping every cue intelligible.
 */
import { midiToFreq, type KeyContext } from './composer.ts';
import { playFilteredNoise, playTone } from './voices.ts';

export type SfxId =
  | 'trainingDone'
  | 'paperBought'
  | 'purchase'
  | 'modelLaunched'
  | 'decision'
  | 'incident'
  | 'eraChange'
  | 'unlock'
  | 'error'
  | 'ending';

/** Picks a scale degree (0-based, wrapping octaves) relative to the active musical key. */
function scaleMidi(key: KeyContext, degree: number, octaveOffset = 0): number {
  const ints = key.scaleIntervals;
  const len = ints.length;
  const oct = Math.floor(degree / len) + octaveOffset;
  const idx = ((degree % len) + len) % len;
  return key.rootMidi + oct * 12 + (ints[idx] ?? 0);
}

/** Plays a short, quiet, key-tuned sound effect onto `dest`. */
export function playSfxVoice(
  ctx: AudioContext,
  dest: AudioNode,
  id: SfxId,
  key: KeyContext,
  noiseBuf: AudioBuffer,
  reduced: boolean,
): void {
  const now = ctx.currentTime + 0.005;
  const g = reduced ? 0.65 : 1;

  switch (id) {
    case 'trainingDone': {
      // Warm 3-note ascending chime (1 → 5 → 9).
      const notes = [scaleMidi(key, 0, 0), scaleMidi(key, 4, 0), scaleMidi(key, 1, 1)];
      notes.forEach((m, i) => {
        playTone(ctx, dest, {
          freq: midiToFreq(m),
          when: now + i * 0.085,
          attack: 0.01,
          decay: 0.65 + i * 0.12,
          gain: (0.14 - i * 0.015) * g,
          type: 'triangle',
          filterHz: 2400,
          filterEndHz: 750,
          pan: (i - 1) * 0.22,
        });
      });
      break;
    }

    case 'paperBought': {
      // Soft paper-brush noise + bright harmonic fifth.
      if (!reduced) {
        playFilteredNoise(ctx, dest, noiseBuf, { when: now, attack: 0.005, decay: 0.065, gain: 0.04 * g, freq: 2400, q: 1.6 });
      }
      playTone(ctx, dest, { freq: midiToFreq(scaleMidi(key, 2, 0)), when: now + 0.015, attack: 0.008, decay: 0.34, gain: 0.11 * g, type: 'triangle', filterHz: 2200 });
      playTone(ctx, dest, { freq: midiToFreq(scaleMidi(key, 4, 0)), when: now + 0.075, attack: 0.008, decay: 0.45, gain: 0.12 * g, type: 'sine', pan: 0.15 });
      break;
    }

    case 'purchase': {
      // Tactile wooden marimba dyad.
      playTone(ctx, dest, { freq: midiToFreq(scaleMidi(key, 0, 0)), when: now, attack: 0.006, decay: 0.16, gain: 0.12 * g, type: 'triangle', filterHz: 1500, filterEndHz: 480 });
      playTone(ctx, dest, { freq: midiToFreq(scaleMidi(key, 2, 0)), when: now + 0.055, attack: 0.006, decay: 0.22, gain: 0.1 * g, type: 'sine', pan: 0.12 });
      break;
    }

    case 'modelLaunched': {
      // Celebratory warm pad bloom + 4-note rising arpeggio.
      for (const m of [scaleMidi(key, 0, -1), scaleMidi(key, 4, -1)]) {
        playTone(ctx, dest, { freq: midiToFreq(m), when: now, attack: 0.12, decay: 1.1, gain: 0.09 * g, type: 'sine', filterHz: 900 });
      }
      const arp = [scaleMidi(key, 0, 0), scaleMidi(key, 2, 0), scaleMidi(key, 4, 0), scaleMidi(key, 0, 1)];
      arp.forEach((m, i) => {
        playTone(ctx, dest, {
          freq: midiToFreq(m),
          when: now + i * 0.075,
          attack: 0.01,
          decay: 0.65 + i * 0.14,
          gain: 0.12 * g,
          type: 'triangle',
          filterHz: 2800,
          filterEndHz: 900,
          pan: (i - 1.5) * 0.18,
        });
      });
      break;
    }

    case 'decision': {
      // Calm, inquiring suspended interval (5th → 9th).
      playTone(ctx, dest, { freq: midiToFreq(scaleMidi(key, 4, 0)), when: now, attack: 0.015, decay: 0.55, gain: 0.12 * g, type: 'sine', pan: -0.15 });
      playTone(ctx, dest, { freq: midiToFreq(scaleMidi(key, 1, 1)), when: now + 0.15, attack: 0.018, decay: 0.72, gain: 0.11 * g, type: 'triangle', filterHz: 1800, pan: 0.15 });
      break;
    }

    case 'incident': {
      // Lower, darker cue: muted low tritone thrum + dim descending minor step.
      playTone(ctx, dest, { freq: midiToFreq(key.rootMidi - 12), when: now, attack: 0.03, decay: 0.95, gain: 0.18 * g, type: 'triangle', filterHz: 360, filterEndHz: 180 });
      playTone(ctx, dest, { freq: midiToFreq(key.rootMidi - 6), when: now + 0.04, attack: 0.04, decay: 0.85, gain: 0.1 * g, type: 'sine', filterHz: 420 });
      playTone(ctx, dest, { freq: midiToFreq(key.rootMidi - 1), when: now + 0.12, attack: 0.02, decay: 0.55, gain: 0.07 * g, type: 'triangle', filterHz: 700 });
      break;
    }

    case 'eraChange': {
      // Small musical flourish: open fifth swell + 5-note rising scale cascade.
      playTone(ctx, dest, { freq: midiToFreq(key.rootMidi - 12), when: now, attack: 0.2, decay: 1.5, gain: 0.11 * g, type: 'sine' });
      playTone(ctx, dest, { freq: midiToFreq(key.rootMidi - 5), when: now + 0.05, attack: 0.22, decay: 1.4, gain: 0.09 * g, type: 'triangle', filterHz: 1100 });
      [0, 1, 2, 4, 6].forEach((deg, i) => {
        playTone(ctx, dest, {
          freq: midiToFreq(scaleMidi(key, deg, i >= 4 ? 1 : 0)),
          when: now + i * 0.09,
          attack: 0.012,
          decay: 0.7 + i * 0.15,
          gain: (0.11 - i * 0.008) * g,
          type: 'triangle',
          filterHz: 2600,
          filterEndHz: 850,
          pan: (i - 2) * 0.2,
        });
      });
      break;
    }

    case 'unlock': {
      // Clean bright ascending sparkle (5th → octave → 10th).
      const notes = [scaleMidi(key, 4, 0), scaleMidi(key, 0, 1), ...(reduced ? [] : [scaleMidi(key, 2, 1)])];
      notes.forEach((m, i) => {
        playTone(ctx, dest, {
          freq: midiToFreq(m),
          when: now + i * 0.07,
          attack: 0.008,
          decay: 0.45 + i * 0.12,
          gain: (0.11 - i * 0.015) * g,
          type: 'sine',
          pan: (i - 1) * 0.25,
        });
      });
      break;
    }

    case 'error': {
      // Very soft muted low wooden double-tap (never a harsh buzzer).
      playTone(ctx, dest, { freq: midiToFreq(key.rootMidi - 7), when: now, attack: 0.006, decay: 0.09, gain: 0.08 * g, type: 'triangle', filterHz: 620 });
      playTone(ctx, dest, { freq: midiToFreq(key.rootMidi - 9), when: now + 0.065, attack: 0.006, decay: 0.13, gain: 0.075 * g, type: 'sine', filterHz: 520 });
      break;
    }

    case 'ending': {
      // Slow resonant resolving triad cadence.
      const chord = [scaleMidi(key, 0, -1), scaleMidi(key, 4, -1), scaleMidi(key, 2, 0), scaleMidi(key, 0, 1)];
      chord.forEach((m, i) => {
        playTone(ctx, dest, {
          freq: midiToFreq(m),
          when: now + i * 0.06,
          attack: 0.25,
          decay: 1.9,
          gain: 0.09 * g,
          type: i === 0 ? 'sine' : 'triangle',
          filterHz: 1400,
          filterEndHz: 420,
          pan: (i - 1.5) * 0.2,
        });
      });
      break;
    }
  }
}
