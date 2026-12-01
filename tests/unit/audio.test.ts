/**
 * Unit tests for audio preferences (defaults, clamping, normalization) and
 * pure audio modules (generative composer, event→SFX mapping).
 */
import { describe, expect, it } from 'vitest';
import { clampVolume, DEFAULT_PREFS, normalizePrefs, prefs, setPref } from '#platform/prefs.ts';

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
