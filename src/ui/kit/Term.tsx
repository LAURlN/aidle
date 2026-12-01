/**
 * A game term in running text. Tapping it opens its Lab Notebook entry
 * (GDD §3.10). The dotted underline marks it as a link to an explanation.
 */
import type { ComponentChildren } from 'preact';
import { notebookEntry } from '#ui/app/ui-state.ts';
import css from './Term.module.css';

export function Term({ id, children }: { id: string; children: ComponentChildren }) {
  return (
    <button type="button" class={css['term']} onClick={() => (notebookEntry.value = id)} aria-label={`${typeof children === 'string' ? children : id}: open in the Lab Notebook`}>
      {children}
    </button>
  );
}
