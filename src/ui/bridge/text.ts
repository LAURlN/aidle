/**
 * `{var}` templating for content text (decisions.md D6). Unknown variables are
 * left visible as `{name}` so a typo shows up in playtests instead of vanishing.
 */
import type { GameState } from '#engine/state.ts';

const VARS: Record<string, (s: Readonly<GameState>) => string> = {
  lab: (s) => s.info.labName,
};

export function fillText(text: string, state: Readonly<GameState>): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => VARS[name]?.(state) ?? whole);
}
