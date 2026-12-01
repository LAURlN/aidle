/**
 * Crisp geometric glyphs for the Frontier chart, legend toggles and tables,
 * paired with token colours so no lab is ever identified by colour alone.
 */
import type { LabShape } from './data.ts';

export type GlyphKind = LabShape | 'you' | 'youHollow';

export function LabGlyph({ shape, class: cls }: { shape: GlyphKind; class?: string }) {
  return (
    <svg class={cls} viewBox="0 0 12 12" width="10" height="10" aria-hidden="true" focusable="false">
      {shape === 'you' && <circle cx="6" cy="6" r="4.4" fill="currentColor" stroke="var(--sheet)" stroke-width="1.5" />}
      {shape === 'youHollow' && <circle cx="6" cy="6" r="3.8" fill="var(--sheet)" stroke="currentColor" stroke-width="2" />}
      {shape === 'diamond' && <polygon points="6,1 11,6 6,11 1,6" fill="currentColor" stroke="var(--sheet)" stroke-width="1.2" />}
      {shape === 'hollowDiamond' && <polygon points="6,1.6 10.4,6 6,10.4 1.6,6" fill="var(--sheet)" stroke="currentColor" stroke-width="1.9" />}
      {shape === 'triangle' && <polygon points="6,1.2 11,10.2 1,10.2" fill="currentColor" stroke="var(--sheet)" stroke-width="1.2" />}
      {shape === 'down' && <polygon points="1,1.8 11,1.8 6,10.8" fill="currentColor" stroke="var(--sheet)" stroke-width="1.2" />}
      {shape === 'square' && <rect x="1.8" y="1.8" width="8.4" height="8.4" rx="1" fill="currentColor" stroke="var(--sheet)" stroke-width="1.2" />}
      {shape === 'cross' && <path d="M4.3 1.2H7.7V4.3H10.8V7.7H7.7V10.8H4.3V7.7H1.2V4.3H4.3Z" fill="currentColor" stroke="var(--sheet)" stroke-width="1.1" />}
      {shape === 'star' && <polygon points="6,1 7.6,4.2 11.1,4.7 8.5,7.1 9.1,10.6 6,8.9 2.9,10.6 3.5,7.1 0.9,4.7 4.4,4.2" fill="currentColor" stroke="var(--sheet)" stroke-width="1" />}
    </svg>
  );
}
