/**
 * Synthesized Web Audio effects: an algorithmic stereo impulse-response
 * ConvolverNode reverb, a damped tape-style feedback DelayNode, and a shared
 * noise buffer for gentle mallet/paper/air transients. Zero external files.
 */
import { createPrng } from './composer.ts';

/**
 * Generates a warm, dark-decaying stereo impulse response for `ConvolverNode`.
 * A brief fade-in avoids clicky early transients, and a 1-pole lowpass smooths
 * high frequencies so the tail sounds like a calm room rather than metallic hiss.
 */
export function createImpulseResponse(ctx: BaseAudioContext, durationSec = 2.4, decay = 2.8): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const buffer = ctx.createBuffer(2, length, rate);
  const rand = createPrng(0x4149444c);
  const fadeSamples = Math.min(length, Math.floor(rate * 0.025));

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const fadeIn = i < fadeSamples ? i / fadeSamples : 1;
      const env = fadeIn * (1 - t) ** decay;
      const white = rand() * 2 - 1;
      // Progressive lowpass damping: brighter early reflections, darker tail.
      const alpha = 0.28 - 0.18 * t;
      lp += alpha * (white - lp);
      data[i] = lp * env * 0.65;
    }
  }
  return buffer;
}

/** Shared stereo noise buffer for filtered-noise attacks and Era 3 air swells. */
export function createNoiseBuffer(ctx: BaseAudioContext, durationSec = 1.2): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const buffer = ctx.createBuffer(2, length, rate);
  const rand = createPrng(0x6e6f6973);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = rand() * 2 - 1;
  }
  return buffer;
}

export interface EffectsBus {
  reverbIn: GainNode;
  delayIn: GainNode;
  out: GainNode;
  dispose: () => void;
}

/**
 * Builds the shared ambient send bus:
 *   reverbIn → lowpass → ConvolverNode → wet gain → out
 *   delayIn  → DelayNode ↔ (lowpass + feedback) → wet gain → out (and subtle send to reverb)
 */
export function createEffectsBus(ctx: AudioContext): EffectsBus {
  const out = ctx.createGain();
  out.gain.value = 1;

  // Reverb path
  const reverbIn = ctx.createGain();
  reverbIn.gain.value = 1;
  const reverbTone = ctx.createBiquadFilter();
  reverbTone.type = 'lowpass';
  reverbTone.frequency.value = 3400;
  const convolver = ctx.createConvolver();
  convolver.buffer = createImpulseResponse(ctx);
  const reverbWet = ctx.createGain();
  reverbWet.gain.value = 0.42;

  reverbIn.connect(reverbTone);
  reverbTone.connect(convolver);
  convolver.connect(reverbWet);
  reverbWet.connect(out);

  // Damped feedback delay path
  const delayIn = ctx.createGain();
  delayIn.gain.value = 1;
  const delay = ctx.createDelay(1.5);
  delay.delayTime.value = 0.36;
  const delayTone = ctx.createBiquadFilter();
  delayTone.type = 'lowpass';
  delayTone.frequency.value = 1750;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.28;
  const delayWet = ctx.createGain();
  delayWet.gain.value = 0.26;
  const delayToReverb = ctx.createGain();
  delayToReverb.gain.value = 0.18;

  delayIn.connect(delay);
  delay.connect(delayTone);
  delayTone.connect(feedback);
  feedback.connect(delay);
  delayTone.connect(delayWet);
  delayWet.connect(out);
  delayTone.connect(delayToReverb);
  delayToReverb.connect(reverbIn);

  return {
    reverbIn,
    delayIn,
    out,
    dispose() {
      reverbIn.disconnect();
      reverbTone.disconnect();
      convolver.disconnect();
      reverbWet.disconnect();
      delayIn.disconnect();
      delay.disconnect();
      delayTone.disconnect();
      feedback.disconnect();
      delayWet.disconnect();
      delayToReverb.disconnect();
      out.disconnect();
    },
  };
}
