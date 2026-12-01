/**
 * Audio mixer graph:
 *   Era sub-buses (1, 2, 3) → musicDry + musicFX (reverb/delay) → musicBus ─┐
 *   sfxBus (+ gentle slapback echo) ────────────────────────────────────────┼→ masterBus → limiter → destination
 *
 * Music and SFX keep separate wet paths so setting Music = 0% silences all
 * music reverb tails and setting SFX = 0% silences all SFX completely.
 */
import type { MusicEra } from './composer.ts';
import { createEffectsBus, type EffectsBus } from './fx.ts';

export interface MixerLevels {
  muted: boolean;
  master: number;
  music: number;
  sfx: number;
}

/** Perceptual quadratic volume taper so low-to-mid slider positions feel natural. */
export function volumeToGain(level: number): number {
  if (!Number.isFinite(level) || level <= 0) return 0;
  const clamped = Math.min(1, level);
  return clamped * clamped;
}

export interface AudioMixer {
  readonly masterBus: GainNode;
  readonly musicBus: GainNode;
  readonly sfxBus: GainNode;
  readonly eraBuses: Readonly<Record<MusicEra, GainNode>>;
  applyLevels: (levels: MixerLevels) => void;
  crossfadeTo: (era: MusicEra, durationSec?: number) => void;
  dispose: () => void;
}

const SMOOTH_TAU = 0.03;
const ERAS: readonly MusicEra[] = [1, 2, 3];

export function createMixer(ctx: AudioContext, initialEra: MusicEra = 1): AudioMixer {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 18;
  limiter.ratio.value = 3;
  limiter.attack.value = 0.01;
  limiter.release.value = 0.18;
  limiter.connect(ctx.destination);

  const masterBus = ctx.createGain();
  masterBus.gain.value = 0;
  masterBus.connect(limiter);

  const musicBus = ctx.createGain();
  musicBus.gain.value = 0;
  musicBus.connect(masterBus);

  const musicDry = ctx.createGain();
  musicDry.gain.value = 0.78;
  musicDry.connect(musicBus);

  const musicFx: EffectsBus = createEffectsBus(ctx);
  musicFx.out.connect(musicBus);

  // Per-era sub-buses enable click-free overlapping crossfades between eras.
  const makeEraBus = (active: boolean): GainNode => {
    const bus = ctx.createGain();
    bus.gain.value = active ? 1 : 0;
    bus.connect(musicDry);
    const revSend = ctx.createGain();
    revSend.gain.value = 0.45;
    bus.connect(revSend);
    revSend.connect(musicFx.reverbIn);
    const delSend = ctx.createGain();
    delSend.gain.value = 0.24;
    bus.connect(delSend);
    delSend.connect(musicFx.delayIn);
    return bus;
  };

  const eraBuses: Record<MusicEra, GainNode> = {
    1: makeEraBus(initialEra === 1),
    2: makeEraBus(initialEra === 2),
    3: makeEraBus(initialEra === 3),
  };

  // SFX bus with a subtle warm space tail isolated from the music bus.
  const sfxBus = ctx.createGain();
  sfxBus.gain.value = 0;
  const sfxOut = ctx.createGain();
  sfxOut.gain.value = 1;
  sfxOut.connect(masterBus);
  sfxBus.connect(sfxOut);

  const sfxDelay = ctx.createDelay(0.5);
  sfxDelay.delayTime.value = 0.14;
  const sfxTone = ctx.createBiquadFilter();
  sfxTone.type = 'lowpass';
  sfxTone.frequency.value = 2200;
  const sfxWet = ctx.createGain();
  sfxWet.gain.value = 0.16;
  sfxBus.connect(sfxDelay);
  sfxDelay.connect(sfxTone);
  sfxTone.connect(sfxWet);
  sfxWet.connect(sfxOut);

  return {
    masterBus,
    musicBus,
    sfxBus,
    eraBuses,

    applyLevels(levels) {
      const now = ctx.currentTime;
      const master = levels.muted ? 0 : volumeToGain(levels.master);
      const music = volumeToGain(levels.music);
      const sfx = volumeToGain(levels.sfx);
      masterBus.gain.setTargetAtTime(master, now, SMOOTH_TAU);
      musicBus.gain.setTargetAtTime(music, now, SMOOTH_TAU);
      sfxBus.gain.setTargetAtTime(sfx, now, SMOOTH_TAU);
    },

    crossfadeTo(era, durationSec = 4.0) {
      const now = ctx.currentTime;
      const dur = Math.max(0.05, durationSec);
      for (const id of ERAS) {
        const g = eraBuses[id].gain;
        const current = g.value;
        g.cancelScheduledValues(now);
        g.setValueAtTime(current, now);
        g.linearRampToValueAtTime(id === era ? 1 : 0, now + dur);
      }
    },

    dispose() {
      for (const id of ERAS) eraBuses[id].disconnect();
      musicFx.dispose();
      musicDry.disconnect();
      musicBus.disconnect();
      sfxDelay.disconnect();
      sfxTone.disconnect();
      sfxWet.disconnect();
      sfxBus.disconnect();
      sfxOut.disconnect();
      masterBus.disconnect();
      limiter.disconnect();
    },
  };
}
