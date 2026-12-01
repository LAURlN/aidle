/**
 * Toast stack: top-right on desktop, top-centre under the HUD on phones, never
 * over the nav or under the thumb (ui-ux.md §6). The polite live region
 * announces toasts only; ticking numbers are never live regions.
 */
import { useEffect } from 'preact/hooks';
import { dismissToast, pruneToasts, toasts } from '#ui/bridge/toasts.ts';
import css from './Toasts.module.css';

export function Toasts() {
  // One shared expiry sweep, not a timer per toast.
  useEffect(() => {
    const id = setInterval(() => {
      toasts.value = pruneToasts(toasts.value, Date.now());
    }, 500);
    return () => clearInterval(id);
  }, []);

  return (
    <div class={css['stack']} role="status" aria-live="polite">
      {toasts.value.map((t) => (
        <div key={t.id} class={css['toast']} data-tone={t.tone} data-testid="toast">
          <span class={css['text']}>
            {t.text}
            {t.count > 1 && <b class={css['count']}>{` ×${t.count}`}</b>}
          </span>
          {t.action && (
            <button
              type="button"
              class={css['action']}
              onClick={() => {
                t.action?.run();
                dismissToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button type="button" class={css['x']} aria-label="Dismiss" onClick={() => dismissToast(t.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
