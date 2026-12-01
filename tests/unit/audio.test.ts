/**
 * Unit tests for audio preferences (defaults, clamping, normalization) and
 * pure audio modules (generative composer, event→SFX mapping, rate limiting).
 */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { Game } from '#engine/game.ts';
import { AudioEngine, createPrng, ERA_PROFILES, eraProfileId, GenerativeComposer, midiToFreq, volumeToGain, type MusicEra } from '#platform/audio/index.ts';
import { clampVolume, DEFAULT_PREFS, normalizePrefs, prefs, setPref } from '#platform/prefs.ts';
import { allowSfx, SOUND_MAP, soundForCommand, soundForOutbox, startAudioBridge, type SfxId } from '#ui/audio/index.ts';
import { command } from '#ui/bridge/command.ts';
import { setGame } from '#ui/bridge/session.ts';

describe('audio prefs', () => {
  it('uses sensible calm defaults (music ~35%, sfx ~55%, unmuted)', () => {
    expect(DEFAULT_PREFS.audioMuted).toBe(false);
    expect(DEFAULT_PREFS.masterVolume).toBe(1);
    expect(DEFAULT_PREFS.musicVolume).toBe(0.35);
    expect(DEFAULT_PREFS.sfxVolume).toBe(0.55);
  });

  it('clamps finite volumes to [0, 1] and falls back on bad values', () => {
    expect(clampVolume(-0.25, 0.5)).toBe(0);
    expect(clampVolume(1.8, 0.5)).toBe(1);
    expect(clampVolume(0.42, 0.5)).toBe(0.42);
    expect(clampVolume(Number.NaN, 0.35)).toBe(0.35);
    expect(clampVolume(Infinity, 0.55)).toBe(0.55);
    expect(clampVolume('loud', 0.55)).toBe(0.55);
    expect(clampVolume(undefined, 0.35)).toBe(0.35);
  });

  it('normalizes partial or malformed stored prefs safely', () => {
    const p = normalizePrefs({
      audioMuted: true,
      masterVolume: 2.5,
      musicVolume: -1,
      sfxVolume: Number.NaN,
    });
    expect(p.audioMuted).toBe(true);
    expect(p.masterVolume).toBe(1);
    expect(p.musicVolume).toBe(0);
    expect(p.sfxVolume).toBe(DEFAULT_PREFS.sfxVolume);
  });

  it('clamps out-of-range values passed through setPref', () => {
    const prev = prefs.value;
    try {
      setPref('musicVolume', 1.5);
      expect(prefs.value.musicVolume).toBe(1);
      setPref('sfxVolume', -0.4);
      expect(prefs.value.sfxVolume).toBe(0);
      setPref('audioMuted', true);
      expect(prefs.value.audioMuted).toBe(true);
    } finally {
      prefs.value = prev;
    }
  });
});

describe('generative composer', () => {
  it('produces identical sequences for the same seed and varies across seeds', () => {
    const run = (seed: number) => {
      const c = new GenerativeComposer(seed, 1);
      return Array.from({ length: 48 }, () => c.nextStep());
    };
    expect(run(2012)).toEqual(run(2012));
    expect(run(2012)).not.toEqual(run(2025));
  });

  it('maps MIDI 69 to 440 Hz and clamps era indices into 1–3', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 6);
    expect(midiToFreq(57)).toBeCloseTo(220, 6);
    expect(eraProfileId(0)).toBe(1);
    expect(eraProfileId(1)).toBe(1);
    expect(eraProfileId(2)).toBe(2);
    expect(eraProfileId(3)).toBe(3);
    expect(eraProfileId(5)).toBe(3);
    expect(eraProfileId(Number.NaN)).toBe(1);
  });

  it('keeps every melodic pluck inside the active era scale', () => {
    for (const era of [1, 2, 3] as MusicEra[]) {
      const profile = ERA_PROFILES[era];
      const tonicPc = profile.rootMidi % 12;
      const c = new GenerativeComposer(42 + era, era);
      let pluckCount = 0;
      const outOfScale: number[] = [];
      for (let i = 0; i < 128; i++) {
        const step = c.nextStep();
        for (const n of step.notes) {
          if (n.kind !== 'pluck') continue;
          pluckCount++;
          for (const m of n.midis) {
            const pc = (m - tonicPc + 120) % 12;
            if (!profile.scaleIntervals.includes(pc)) outOfScale.push(m);
          }
        }
      }
      expect(pluckCount).toBeGreaterThan(8);
      expect(outOfScale).toEqual([]);
    }
  });

  it('gives each era distinct texture: Era 1 sparse without pulse, Era 2 adds pulse, Era 3 adds faster motion & air', () => {
    const collect = (era: MusicEra) => {
      const c = new GenerativeComposer(99, era);
      const counts = { pad: 0, pluck: 0, pulse: 0, shimmer: 0, air: 0 };
      let stepSec = 0;
      for (let i = 0; i < 96; i++) {
        const s = c.nextStep();
        stepSec = s.stepSec;
        for (const n of s.notes) counts[n.kind]++;
      }
      return { counts, stepSec };
    };
    const e1 = collect(1);
    const e2 = collect(2);
    const e3 = collect(3);

    expect(e1.counts.pad).toBe(6);
    expect(e1.counts.pulse).toBe(0);
    expect(e1.counts.shimmer).toBe(0);
    expect(e2.counts.pulse).toBeGreaterThan(20);
    expect(e3.counts.pulse).toBeGreaterThan(20);
    expect(e3.counts.air).toBeGreaterThan(0);
    expect(e1.stepSec).toBeGreaterThan(e2.stepSec);
    expect(e2.stepSec).toBeGreaterThan(e3.stepSec);
  });

  it('switches era cleanly onto a fresh phrase downbeat and updates keyContext', () => {
    const c = new GenerativeComposer(7, 1);
    for (let i = 0; i < 5; i++) c.nextStep();
    expect(c.keyContext().era).toBe(1);
    c.setEra(3);
    expect(c.keyContext().era).toBe(3);
    const first = c.nextStep();
    expect(first.era).toBe(3);
    expect(first.notes.some((n) => n.kind === 'pad')).toBe(true);
    expect(first.chordName).toBe('Dm9');
  });

  it('PRNG stays in [0, 1)', () => {
    const r = createPrng(123456);
    for (let i = 0; i < 100; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('event → sound mapping and rate limiting', () => {
  it('maps engine outbox signals to the right musical cues', () => {
    expect(soundForOutbox({ type: 'unlock', id: 'research_hub' })).toBe('unlock');
    expect(soundForOutbox({ type: 'decision', cardId: 'c1' })).toBe('decision');
    expect(soundForOutbox({ type: 'ending', id: 'bankrupt' })).toBe('ending');
    expect(soundForOutbox({ type: 'toast', text: 'A new era: Attention', key: 'era' })).toBe('eraChange');
    expect(soundForOutbox({ type: 'toast', text: 'Vision 1: training finished', key: 'run:j1' })).toBe('trainingDone');
    expect(soundForOutbox({ type: 'toast', text: 'Dropout trial: +8 ✦', key: 'exp:dropout' })).toBe('paperBought');
    expect(soundForOutbox({ type: 'toast', text: 'Saved.', key: 'save' })).toBeNull();
    expect(soundForOutbox({ type: 'paused', reason: 'Decision' })).toBeNull();
    expect(soundForOutbox({ type: 'fx', name: 'gain', target: 'insight', value: 1 })).toBeNull();
  });

  it('maps major player commands and failed commands, leaving routine controls silent', () => {
    expect(soundForCommand('research/buy', true)).toBe('paperBought');
    expect(soundForCommand('models/launch', true)).toBe('modelLaunched');
    expect(soundForCommand('fleet/buy', true)).toBe('purchase');
    expect(soundForCommand('staff/hire', true)).toBe('purchase');
    expect(soundForCommand('data/license', true)).toBe('purchase');
    expect(soundForCommand('fleet/buy', false)).toBe('error');
    expect(soundForCommand('fleet/buy', false, true)).toBeNull();
    expect(soundForCommand('clock/setPaused', true)).toBeNull();
    expect(soundForCommand('clock/setSpeed', true)).toBeNull();
    expect(soundForCommand('compute/setSplit', true)).toBeNull();
    expect(soundForCommand('seen/mark', true)).toBeNull();
  });

  it('rate-limits repeated cues per sound id', () => {
    const last = new Map<SfxId, number>([['purchase', 1000]]);
    expect(allowSfx(last, 'purchase', 1000 + SOUND_MAP.minGapMs.purchase - 1)).toBe(false);
    expect(allowSfx(last, 'purchase', 1000 + SOUND_MAP.minGapMs.purchase)).toBe(true);
    expect(allowSfx(last, 'paperBought', 1005)).toBe(true);
  });
});

describe('mixer taper and headless AudioEngine safety', () => {
  it('applies a smooth perceptual gain curve clamped to [0, 1]', () => {
    expect(volumeToGain(0)).toBe(0);
    expect(volumeToGain(-0.5)).toBe(0);
    expect(volumeToGain(Number.NaN)).toBe(0);
    expect(volumeToGain(0.5)).toBeCloseTo(0.25, 6);
    expect(volumeToGain(1)).toBe(1);
    expect(volumeToGain(2)).toBe(1);
  });

  it('no-ops cleanly without throwing when AudioContext is missing', () => {
    const engine = new AudioEngine({ seed: 123 });
    expect(engine.isAvailable).toBe(false);
    expect(engine.isUnlocked).toBe(false);
    expect(() => {
      engine.start();
      engine.setEra(2);
      engine.setPaused(true);
      engine.setPaused(false);
      engine.setSeed(999);
      engine.applyPrefs({
        audioMuted: false,
        masterVolume: 0.8,
        musicVolume: 0.35,
        sfxVolume: 0.55,
        reducedEffects: true,
      });
      expect(engine.playSfx('purchase')).toBe(false);
      engine.dispose();
    }).not.toThrow();
  });

  it('wires the UI audio bridge cleanly against a Game in headless Node without throwing', () => {
    const g = Game.create(content, { seed: 77, nowMs: 0 });
    setGame(g);
    const stop = startAudioBridge();
    try {
      expect(() => {
        command('clock/setPaused', { paused: true });
        command('clock/setPaused', { paused: false });
        command('fleet/buy', { gen: 'gpu_g1', n: 1 });
        command('world/incident', { severity: 'minor' });
      }).not.toThrow();
    } finally {
      stop();
    }
  });
});
