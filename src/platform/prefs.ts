/**
 * Device preferences (this browser only, not part of the save): theme,
 * notation, reduced effects, UI scale, ticker. Game settings that belong to
 * the player across playthroughs (auto-pause) live in the save's `meta` instead.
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
}

const KEY = 'aidle.prefs';
export const UI_SCALES = [0.9, 1, 1.1, 1.25] as const;
const DEFAULTS: Prefs = { theme: 'system', notation: 'standard', reducedEffects: false, uiScale: 1, ticker: true };

function load(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>;
    return {
      theme: raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : 'system',
      notation: raw.notation === 'scientific' || raw.notation === 'engineering' ? raw.notation : 'standard',
      reducedEffects: raw.reducedEffects === true,
      uiScale: (UI_SCALES as readonly number[]).includes(raw.uiScale ?? 1) ? (raw.uiScale ?? 1) : 1,
      ticker: raw.ticker !== false,
    };
  } catch {
    return DEFAULTS;
  }
}

export const prefs = signal<Prefs>(load());

const systemDark = (): boolean => matchMedia('(prefers-color-scheme: dark)').matches;

/** The theme actually shown. `?theme=` in the URL wins without being saved (screenshots, tests). */
export function effectiveTheme(p: Prefs = prefs.value): 'light' | 'dark' {
  const forced = new URLSearchParams(location.search).get('theme');
  if (forced === 'light' || forced === 'dark') return forced;
  return p.theme === 'system' ? (systemDark() ? 'dark' : 'light') : p.theme;
}

function apply(p: Prefs): void {
  const root = document.documentElement;
  root.dataset['theme'] = effectiveTheme(p);
  root.dataset['reduced'] = String(p.reducedEffects);
  // Lets fixed bottom bars (the decision peek) sit above the ticker when it is shown.
  root.dataset['ticker'] = String(p.ticker);
  root.style.setProperty('--ui-scale', String(p.uiScale));
}

export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]): void {
  prefs.value = { ...prefs.value, [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs.value));
  } catch {
    // Preferences still apply for this session.
  }
  apply(prefs.value);
}

/** Applies prefs now and follows OS theme changes while the theme is "system". */
export function initPrefs(): void {
  apply(prefs.value);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => apply(prefs.value));
}

/** Reduced effects from the OS or the in-game toggle. */
export const reducedMotion = (): boolean => prefs.value.reducedEffects || matchMedia('(prefers-reduced-motion: reduce)').matches;
