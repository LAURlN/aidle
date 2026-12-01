/**
 * Floating "+N" numbers at the element that produced them. Pooled and capped,
 * transform/opacity only, skipped entirely under reduced effects (ui-ux.md §7).
 * Targets are elements carrying `data-fx="<id>"`.
 */
import { reducedMotion } from '#platform/prefs.ts';
import { num } from '#shared/format/index.ts';
import css from './fx.module.css';

const MAX_LIVE = 20;
let live = 0;

export function floatAt(target: string, value: number): void {
  if (live >= MAX_LIVE || reducedMotion()) return;
  const el = document.querySelector<HTMLElement>(`[data-fx="${CSS.escape(target)}"]`);
  if (!el) return;
  const box = el.getBoundingClientRect();
  if (box.width === 0) return;

  const span = document.createElement('span');
  span.className = css['float'] ?? '';
  span.textContent = `+${num(value)}`;
  span.setAttribute('aria-hidden', 'true');
  // A little horizontal jitter keeps rapid taps from stacking into one blob.
  const x = box.left + box.width / 2 + (Math.random() - 0.5) * box.width * 0.4;
  span.style.left = `${x}px`;
  span.style.top = `${box.top}px`;
  document.body.append(span);
  live++;

  const anim = span.animate(
    [
      { transform: 'translate(-50%, 0)', opacity: 1 },
      { transform: 'translate(-50%, -48px)', opacity: 0 },
    ],
    { duration: 900, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
  );
  anim.onfinish = (): void => {
    span.remove();
    live--;
  };
}
