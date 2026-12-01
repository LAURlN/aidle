import { QTYS, qty } from '#ui/app/ui-state.ts';
import k from './kit.module.css';

/** One buy-quantity toggle per list: ×1 / ×10 / ×100 / Max (ui-ux.md §5). */
export function QtyToggle() {
  return (
    <fieldset class={k['seg']}>
      <legend class="sr-only">Buy quantity</legend>
      {QTYS.map((q) => (
        <button key={String(q)} type="button" aria-pressed={qty.value === q} onClick={() => (qty.value = q)}>
          {q === 'max' ? 'Max' : `×${q}`}
        </button>
      ))}
    </fieldset>
  );
}
