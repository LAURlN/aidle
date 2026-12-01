/**
 * Device preferences (this browser only, not part of the save): theme,
 * notation, reduced effects, UI scale, ticker, and audio levels. Game settings
 * that belong to the player across playthroughs (auto-pause) live in the save's
 * `meta` instead.
 * The storage key and theme values are mirrored by the pre-paint script in index.html.
 */
import { signal } from '@preact/signals';
import type { Notation } from '#shared/format/index.ts';

export type ThemePref = 'system' | 'light' | 'dark';

export interface Prefs {
  theme: ThemePref;
  notation: Notation;
  reducedEffects: boolean;
  uiScale: number;
  ticker: boolean;
  audioMuted: boolean;
  /** 0–1 linear slider values; the mixer applies a perceptual taper. */
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
}

const KEY = 'aidle.prefs';
export const UI_SCALES = [0.9, 1, 1.1, 1.25] as const;

export const DEFAULT_PREFS: Readonly<Prefs> = {
  theme: 'system',
  notation: 'standard',
  reducedEffects: false,
  uiScale: 1,
  ticker: true,
  audioMuted: false,
  masterVolume: 1,
  musicVolume: 0.35,
  sfxVolume: 0.55,
};

/** Clamps a volume preference to [0, 1], falling back on non-finite or non-numeric input. */
export function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

/** Normalizes a partial/untrusted stored object into a complete, valid `Prefs`. */
export function normalizePrefs(raw: Partial<Prefs> | null | undefined): Prefs {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    theme: src.theme === 'light' || src.theme === 'dark' ? src.theme : 'system',
    notation: src.notation === 'scientific' || src.notation === 'engineering' ? src.notation : 'standard',
    reducedEffects: src.reducedEffects === true,
    uiScale: (UI_SCALES as readonly number[]).includes(src.uiScale ?? 1) ? (src.uiScale ?? 1) : 1,
    ticker: src.ticker !== false,
    audioMuted: src.audioMuted === true,
    masterVolume: clampVolume(src.masterVolume, DEFAULT_PREFS.masterVolume),
    musicVolume: clampVolume(src.musicVolume, DEFAULT_PREFS.musicVolume),
    sfxVolume: clampVolume(src.sfxVolume, DEFAULT_PREFS.sfxVolume),
  };
}

function load(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>;
    return normalizePrefs(raw);
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export const prefs = signal<Prefs>(load());

const systemDark = (): boolean => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)').matches : false);

/** The theme actually shown. `?theme=` in the URL wins without being saved (screenshots, tests). */
export function effectiveTheme(p: Prefs = prefs.value): 'light' | 'dark' {
  const forced = typeof location === 'object' ? new URLSearchParams(location.search).get('theme') : null;
  if (forced === 'light' || forced === 'dark') return forced;
  return p.theme === 'system' ? (systemDark() ? 'dark' : 'light') : p.theme;
}

function apply(p: Prefs): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset['theme'] = effectiveTheme(p);
  root.dataset['reduced'] = String(p.reducedEffects);
  // Lets fixed bottom bars (the decision peek) sit above the ticker when it is shown.
  root.dataset['ticker'] = String(p.ticker);
  root.style.setProperty('--ui-scale', String(p.uiScale));
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]): void {
  const next = normalizePrefs({ ...prefs.value, [key]: value });
  prefs.value = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Preferences still apply for this session.
  }
  apply(next);
}

/** Applies prefs now and follows OS theme changes while the theme is "system". */
export function initPrefs(): void {
  apply(prefs.value);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => apply(prefs.value));
}

/** Reduced effects from the OS or the in-game toggle. */
export const reducedMotion = (): boolean =>
  prefs.value.reducedEffects || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
