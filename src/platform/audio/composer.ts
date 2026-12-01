/**
 * Pure generative ambient music composer (no DOM or Web Audio globals).
 *
 * Uses a seeded Mulberry32 PRNG and small era-specific harmonic rule sets so
 * each playthrough has varied, calm, evolving ambient music rather than random
 * notes. Exposes the active key/chord so sound effects can tune to the music.
 */

export type MusicEra = 1 | 2 | 3;

export type VoiceKind = 'pad' | 'pluck' | 'pulse' | 'shimmer' | 'air';

export interface ScheduledNote {
  kind: VoiceKind;
  /** MIDI note numbers (pads hold a chord; melodic/pulse voices hold one note). */
  midis: readonly number[];
  /** 0–1 musical velocity. */
  velocity: number;
  /** Length measured in scheduler steps. */
  durationSteps: number;
  /** Stereo pan hint in [-0.6, 0.6]. */
  pan: number;
}

export interface KeyContext {
  era: MusicEra;
  /** Tonic MIDI note in the middle octave (D4 = 62). */
  rootMidi: number;
  /** Active chord voicing as MIDI notes. */
  chordMidis: readonly number[];
  /** Scale pitch classes in semitones above the tonic. */
  scaleIntervals: readonly number[];
}

export interface StepOutput {
  era: MusicEra;
  stepIndex: number;
  /** Real-time length of this step in seconds on the AudioContext clock. */
  stepSec: number;
  chordName: string;
  notes: readonly ScheduledNote[];
}

interface ChordDef {
  name: string;
  /** Base voicing (bass + upper voices) in MIDI note numbers. */
  midis: readonly number[];
  /** Bass root MIDI note for the soft pulse. */
  bassMidi: number;
  /** Weighted next-chord indices (same order as the era's chord list). */
  next: readonly number[];
}

export interface EraProfile {
  era: MusicEra;
  bpm: number;
  /** Eighth-note steps per chord phrase (16 = two 4/4 bars). */
  phraseSteps: number;
  rootMidi: number;
  scaleIntervals: readonly number[];
  chords: readonly ChordDef[];
  padVelocity: number;
  pluckChance: number;
  pulseVelocity: number;
  shimmerChance: number;
  /** Syncopated pulse mask over 16 eighth-note steps (0 = silent, >0 = accent weight). */
  pulsePattern: readonly number[];
  /** Octave shift bounds for plucks relative to tonic (semitones). */
  pluckRange: readonly [number, number];
}

const TONIC_D4 = 62;

export const ERA_PROFILES: Readonly<Record<MusicEra, EraProfile>> = {
  // Era 1 (Garage, 2012–16): sparse, warm, lo-fi plucks over slow D-major / B-minor pads.
  1: {
    era: 1,
    bpm: 68,
    phraseSteps: 16,
    rootMidi: TONIC_D4,
    scaleIntervals: [0, 2, 4, 7, 9, 11],
    chords: [
      { name: 'Dmaj7', midis: [50, 57, 61, 66], bassMidi: 50, next: [0.1, 0.4, 0.35, 0.15] },
      { name: 'Bm7', midis: [47, 54, 57, 62], bassMidi: 47, next: [0.25, 0.05, 0.45, 0.25] },
      { name: 'Gmaj7', midis: [43, 50, 54, 59], bassMidi: 43, next: [0.35, 0.2, 0.05, 0.4] },
      { name: 'Aadd9', midis: [45, 52, 57, 59], bassMidi: 45, next: [0.55, 0.3, 0.1, 0.05] },
    ],
    padVelocity: 0.34,
    pluckChance: 0.26,
    pulseVelocity: 0,
    shimmerChance: 0,
    pulsePattern: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    pluckRange: [57, 76],
  },
  // Era 2 (Attention, 2017–20): curious D Lydian harmony; a soft muted pulse joins with more motion.
  2: {
    era: 2,
    bpm: 82,
    phraseSteps: 16,
    rootMidi: TONIC_D4,
    scaleIntervals: [0, 2, 4, 6, 7, 9, 11],
    chords: [
      { name: 'Dmaj9', midis: [50, 57, 61, 64, 66], bassMidi: 50, next: [0.05, 0.35, 0.3, 0.2, 0.1] },
      { name: 'E/D', midis: [50, 56, 59, 64], bassMidi: 50, next: [0.35, 0.05, 0.3, 0.15, 0.15] },
      { name: 'Bm9', midis: [47, 54, 57, 61, 62], bassMidi: 47, next: [0.2, 0.15, 0.05, 0.4, 0.2] },
      { name: 'Gmaj7#11', midis: [43, 50, 54, 59, 61], bassMidi: 43, next: [0.3, 0.1, 0.15, 0.05, 0.4] },
      { name: 'Asus2', midis: [45, 52, 57, 59, 64], bassMidi: 45, next: [0.5, 0.2, 0.2, 0.05, 0.05] },
    ],
    padVelocity: 0.42,
    pluckChance: 0.38,
    pulseVelocity: 0.34,
    shimmerChance: 0.25,
    pulsePattern: [0.9, 0, 0.55, 0, 0.75, 0, 0.5, 0.35, 0.85, 0, 0.55, 0, 0.7, 0, 0.5, 0.3],
    pluckRange: [59, 81],
  },
  // Era 3+ (Chat Window, 2021–25+): fuller, brighter D Dorian with subtle harmonic tension and air.
  3: {
    era: 3,
    bpm: 94,
    phraseSteps: 16,
    rootMidi: TONIC_D4,
    scaleIntervals: [0, 2, 3, 5, 7, 9, 10],
    chords: [
      { name: 'Dm9', midis: [50, 57, 60, 64, 65], bassMidi: 50, next: [0.05, 0.35, 0.25, 0.2, 0.15] },
      { name: 'Bbmaj7#11', midis: [46, 53, 57, 62, 64], bassMidi: 46, next: [0.25, 0.05, 0.4, 0.15, 0.15] },
      { name: 'Csus2', midis: [48, 55, 58, 62, 67], bassMidi: 48, next: [0.4, 0.15, 0.05, 0.2, 0.2] },
      { name: 'Gm9', midis: [43, 50, 53, 57, 58], bassMidi: 43, next: [0.25, 0.15, 0.2, 0.05, 0.35] },
      { name: 'Asus4', midis: [45, 52, 57, 62, 64], bassMidi: 45, next: [0.55, 0.2, 0.1, 0.1, 0.05] },
    ],
    padVelocity: 0.5,
    pluckChance: 0.46,
    pulseVelocity: 0.42,
    shimmerChance: 0.55,
    pulsePattern: [0.95, 0, 0.4, 0.65, 0, 0.45, 0.7, 0, 0.9, 0, 0.5, 0.35, 0.75, 0, 0.6, 0.35],
    pluckRange: [60, 86],
  },
};

/** Maps any 1-based engine era number to a defined musical era profile. */
export function eraProfileId(era: number): MusicEra {
  if (!Number.isFinite(era) || era <= 1) return 1;
  if (era === 2) return 2;
  return 3;
}

/** Converts a MIDI note number (69 = A4) to frequency in Hz. */
export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Mulberry32 deterministic PRNG returning floats in [0, 1). */
export function createPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted(weights: readonly number[], rand: () => number): number {
  let total = 0;
  for (const w of weights) total += Math.max(0, w);
  if (total <= 0) return 0;
  let r = rand() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= Math.max(0, weights[i] ?? 0);
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/** Builds all valid scale MIDI notes within [minMidi, maxMidi]. */
function scalePool(profile: EraProfile): number[] {
  const [minMidi, maxMidi] = profile.pluckRange;
  const tonicPc = profile.rootMidi % 12;
  const out: number[] = [];
  for (let m = minMidi; m <= maxMidi; m++) {
    const pc = (m - tonicPc + 120) % 12;
    if (profile.scaleIntervals.includes(pc)) out.push(m);
  }
  return out;
}

/** Picks a melodic note favoring chord tones and smooth stepwise motion from the previous note. */
function pickMelodyNote(profile: EraProfile, chord: ChordDef, lastMidi: number, rand: () => number): number {
  const pool = scalePool(profile);
  const chordPcs = new Set(chord.midis.map((m) => m % 12));
  const weights = pool.map((m) => {
    const dist = Math.abs(m - lastMidi);
    const proximity = dist === 0 ? 0.25 : dist <= 3 ? 2.4 : dist <= 5 ? 1.8 : dist <= 7 ? 1.1 : 0.4;
    const harmonic = chordPcs.has(m % 12) ? 2.1 : 1;
    return proximity * harmonic;
  });
  const idx = pickWeighted(weights, rand);
  return pool[idx] ?? chord.midis[chord.midis.length - 1] ?? profile.rootMidi;
}

export class GenerativeComposer {
  private readonly rand: () => number;
  private era: MusicEra;
  private chordIndex = 0;
  private stepInPhrase = 0;
  private stepIndex = 0;
  private freshEra = true;
  private lastPluckMidi: number;
  private lastPluckStep = -4;

  constructor(seed: number, era = 1) {
    this.rand = createPrng(seed);
    this.era = eraProfileId(era);
    this.lastPluckMidi = ERA_PROFILES[this.era].rootMidi + 7;
  }

  get currentEra(): MusicEra {
    return this.era;
  }

  /** Switches musical era; resets to the start of a phrase so the new era enters cleanly. */
  setEra(era: number): MusicEra {
    const next = eraProfileId(era);
    if (next === this.era) return this.era;
    this.era = next;
    this.chordIndex = 0;
    this.stepInPhrase = 0;
    this.freshEra = true;
    this.lastPluckStep = this.stepIndex - 4;
    return this.era;
  }

  /** Current harmonic key & chord, used to tune SFX cues to the music. */
  keyContext(): KeyContext {
    const profile = ERA_PROFILES[this.era];
    const chord = profile.chords[this.chordIndex] ?? profile.chords[0]!;
    return {
      era: this.era,
      rootMidi: profile.rootMidi,
      chordMidis: chord.midis,
      scaleIntervals: profile.scaleIntervals,
    };
  }

  /** Advances one eighth-note step and returns the musical events to schedule. */
  nextStep(): StepOutput {
    const profile = ERA_PROFILES[this.era];
    const stepSec = 60 / profile.bpm / 2;

    // Advance chord on phrase boundaries, holding the tonic on a fresh era's first phrase.
    if (this.stepInPhrase === 0) {
      if (this.freshEra) this.freshEra = false;
      else {
        const prev = profile.chords[this.chordIndex] ?? profile.chords[0]!;
        this.chordIndex = pickWeighted(prev.next, this.rand);
      }
    }
    const chord = profile.chords[this.chordIndex] ?? profile.chords[0]!;
    const notes: ScheduledNote[] = [];

    // 1. Pad swell at the start of every 2-bar phrase.
    if (this.stepInPhrase === 0) {
      notes.push({
        kind: 'pad',
        midis: chord.midis,
        velocity: profile.padVelocity,
        durationSteps: profile.phraseSteps,
        pan: 0,
      });
      // Subtle airy breath texture on chord transitions in Era 3.
      if (this.era === 3 && this.rand() < 0.65) {
        notes.push({
          kind: 'air',
          midis: [chord.midis[chord.midis.length - 1] ?? profile.rootMidi + 12],
          velocity: 0.22,
          durationSteps: 8,
          pan: (this.rand() - 0.5) * 0.5,
        });
      }
    }

    // 2. Soft rhythmic pulse (Era 2 & 3).
    const pulseWeight = profile.pulsePattern[this.stepInPhrase] ?? 0;
    if (pulseWeight > 0 && profile.pulseVelocity > 0) {
      const pulseMidi = this.pickPulseMidi(chord, this.stepInPhrase);
      notes.push({
        kind: 'pulse',
        midis: [pulseMidi],
        velocity: profile.pulseVelocity * pulseWeight * (0.9 + this.rand() * 0.2),
        durationSteps: this.era === 3 ? 1.4 : 1.8,
        pan: (this.stepInPhrase % 4 === 0 ? -0.12 : 0.12),
      });
    }

    // 3. Gentle melodic pluck with breathing room (never on back-to-back steps in Era 1).
    const minPluckGap = this.era === 1 ? 2 : 1;
    const metricBoost = this.stepInPhrase % 4 === 0 ? 1.35 : this.stepInPhrase % 2 === 0 ? 1.05 : 0.72;
    if (this.stepIndex - this.lastPluckStep >= minPluckGap && this.rand() < profile.pluckChance * metricBoost) {
      const midi = pickMelodyNote(profile, chord, this.lastPluckMidi, this.rand);
      this.lastPluckMidi = midi;
      this.lastPluckStep = this.stepIndex;
      notes.push({
        kind: 'pluck',
        midis: [midi],
        velocity: 0.42 + this.rand() * 0.28,
        durationSteps: this.era === 1 ? 4.5 : this.era === 2 ? 3.5 : 2.8,
        pan: (this.rand() - 0.5) * 0.85,
      });
    }

    // 4. Occasional upper harmonic shimmer on bar midpoints (Era 2 & 3).
    if ((this.stepInPhrase === 0 || this.stepInPhrase === 8) && profile.shimmerChance > 0 && this.rand() < profile.shimmerChance) {
      const upper = chord.midis[chord.midis.length - 1] ?? profile.rootMidi;
      notes.push({
        kind: 'shimmer',
        midis: [upper + 12],
        velocity: this.era === 3 ? 0.3 : 0.22,
        durationSteps: 7,
        pan: (this.rand() - 0.5) * 0.9,
      });
    }

    const out: StepOutput = {
      era: this.era,
      stepIndex: this.stepIndex,
      stepSec,
      chordName: chord.name,
      notes,
    };

    this.stepIndex += 1;
    this.stepInPhrase = (this.stepInPhrase + 1) % profile.phraseSteps;
    return out;
  }

  private pickPulseMidi(chord: ChordDef, step: number): number {
    if (step === 0 || step === 8) return chord.bassMidi;
    if (step % 4 === 2) return chord.bassMidi + 7; // fifth
    if (this.era === 3 && step % 4 === 3) return chord.bassMidi + 12; // octave tension accent
    return chord.bassMidi;
  }
}
