/**
 * Web Audio voice primitives and generative ambient music voices.
 *
 * Every voice is short-lived, soft-attacked to prevent clicks, and disconnects
 * itself on `ended` so long sessions keep CPU and memory flat.
 */
import { midiToFreq, type ScheduledNote } from './composer.ts';

export const AUDIO_EPS = 0.0001;

export function connectPanned(ctx: AudioContext, node: AudioNode, dest: AudioNode, pan: number): AudioNode {
  if (typeof ctx.createStereoPanner !== 'function' || Math.abs(pan) < 0.01) {
    node.connect(dest);
    return node;
  }
  const panner = ctx.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, pan));
  node.connect(panner);
  panner.connect(dest);
  return panner;
}

export interface ToneSpec {
  freq: number;
  when: number;
  attack: number;
  decay: number;
  gain: number;
  type: OscillatorType;
  filterHz?: number;
  filterEndHz?: number;
  detune?: number;
  pan?: number;
}

export function playTone(ctx: AudioContext, dest: AudioNode, spec: ToneSpec): void {
  const osc = ctx.createOscillator();
  osc.type = spec.type;
  osc.frequency.setValueAtTime(spec.freq, spec.when);
  if (spec.detune) osc.detune.setValueAtTime(spec.detune, spec.when);

  const env = ctx.createGain();
  env.gain.setValueAtTime(AUDIO_EPS, spec.when);
  env.gain.linearRampToValueAtTime(Math.max(AUDIO_EPS, spec.gain), spec.when + Math.max(0.004, spec.attack));
  env.gain.exponentialRampToValueAtTime(AUDIO_EPS, spec.when + spec.attack + Math.max(0.02, spec.decay));

  let last: AudioNode = osc;
  let filter: BiquadFilterNode | null = null;
  if (spec.filterHz !== undefined) {
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(spec.filterHz, spec.when);
    if (spec.filterEndHz !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, spec.filterEndHz), spec.when + spec.attack + spec.decay * 0.7);
    }
    last.connect(filter);
    last = filter;
  }
  last.connect(env);
  const out = connectPanned(ctx, env, dest, spec.pan ?? 0);

  const stopAt = spec.when + spec.attack + spec.decay + 0.04;
  osc.start(spec.when);
  osc.stop(stopAt);
  osc.addEventListener(
    'ended',
    () => {
      osc.disconnect();
      filter?.disconnect();
      env.disconnect();
      if (out !== env) out.disconnect();
    },
    { once: true },
  );
}

export function playFilteredNoise(
  ctx: AudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  spec: { when: number; attack: number; decay: number; gain: number; freq: number; q: number; pan?: number },
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(spec.freq, spec.when);
  filter.Q.setValueAtTime(spec.q, spec.when);

  const env = ctx.createGain();
  env.gain.setValueAtTime(AUDIO_EPS, spec.when);
  env.gain.linearRampToValueAtTime(Math.max(AUDIO_EPS, spec.gain), spec.when + Math.max(0.004, spec.attack));
  env.gain.exponentialRampToValueAtTime(AUDIO_EPS, spec.when + spec.attack + Math.max(0.02, spec.decay));

  src.connect(filter);
  filter.connect(env);
  const out = connectPanned(ctx, env, dest, spec.pan ?? 0);

  const stopAt = spec.when + spec.attack + spec.decay + 0.03;
  src.start(spec.when);
  src.stop(stopAt);
  src.addEventListener(
    'ended',
    () => {
      src.disconnect();
      filter.disconnect();
      env.disconnect();
      if (out !== env) out.disconnect();
    },
    { once: true },
  );
}

/** Schedules a single generative music note/chord onto an era sub-bus. */
export function scheduleMusicNote(
  ctx: AudioContext,
  dest: AudioNode,
  note: ScheduledNote,
  when: number,
  stepSec: number,
  noiseBuf: AudioBuffer,
): void {
  const dur = Math.max(0.12, note.durationSteps * stepSec);
  const v = note.velocity;

  if (note.kind === 'pad') {
    const perVoice = (0.12 * v) / Math.max(1, Math.sqrt(note.midis.length));
    const attack = Math.min(1.6, dur * 0.34);
    const decay = Math.max(0.8, dur * 0.85);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, when);
    filter.frequency.linearRampToValueAtTime(920, when + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(420, when + dur);
    filter.connect(dest);

    let remaining = note.midis.length;
    for (let i = 0; i < note.midis.length; i++) {
      const freq = midiToFreq(note.midis[i]!);
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, when);
      osc.detune.setValueAtTime((i % 2 === 0 ? -1 : 1) * 4.5, when);

      const env = ctx.createGain();
      env.gain.setValueAtTime(AUDIO_EPS, when);
      env.gain.linearRampToValueAtTime(perVoice, when + attack);
      env.gain.exponentialRampToValueAtTime(AUDIO_EPS, when + attack + decay);

      osc.connect(env);
      env.connect(filter);
      osc.start(when);
      osc.stop(when + attack + decay + 0.05);
      osc.addEventListener(
        'ended',
        () => {
          osc.disconnect();
          env.disconnect();
          remaining -= 1;
          if (remaining <= 0) filter.disconnect();
        },
        { once: true },
      );
    }
    return;
  }

  const midi = note.midis[0];
  if (midi === undefined) return;
  const freq = midiToFreq(midi);

  if (note.kind === 'pluck') {
    playTone(ctx, dest, {
      freq,
      when,
      attack: 0.012,
      decay: Math.min(2.2, dur * 0.9),
      gain: 0.14 * v,
      type: 'triangle',
      filterHz: 2100,
      filterEndHz: 560,
      pan: note.pan,
    });
    playTone(ctx, dest, {
      freq: freq * 2,
      when,
      attack: 0.008,
      decay: Math.min(0.65, dur * 0.35),
      gain: 0.032 * v,
      type: 'sine',
      pan: note.pan,
    });
    playFilteredNoise(ctx, dest, noiseBuf, {
      when,
      attack: 0.003,
      decay: 0.022,
      gain: 0.015 * v,
      freq: Math.min(3200, freq * 3.5),
      q: 2.5,
      pan: note.pan,
    });
    return;
  }

  if (note.kind === 'pulse') {
    playTone(ctx, dest, {
      freq,
      when,
      attack: 0.016,
      decay: Math.min(0.42, dur * 0.8),
      gain: 0.15 * v,
      type: 'sine',
      filterHz: 620,
      filterEndHz: 280,
      pan: note.pan,
    });
    playTone(ctx, dest, {
      freq: freq * 2,
      when,
      attack: 0.012,
      decay: Math.min(0.22, dur * 0.45),
      gain: 0.035 * v,
      type: 'triangle',
      filterHz: 850,
      pan: note.pan,
    });
    return;
  }

  if (note.kind === 'shimmer') {
    playTone(ctx, dest, {
      freq,
      when,
      attack: 0.32,
      decay: Math.min(2.6, dur),
      gain: 0.055 * v,
      type: 'sine',
      pan: note.pan,
    });
    return;
  }

  if (note.kind === 'air') {
    playFilteredNoise(ctx, dest, noiseBuf, {
      when,
      attack: Math.min(1.0, dur * 0.4),
      decay: Math.min(1.8, dur * 0.7),
      gain: 0.026 * v,
      freq: Math.min(2600, Math.max(500, freq * 1.5)),
      q: 5.5,
      pan: note.pan,
    });
  }
}
