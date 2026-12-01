/**
 * The Lab Notebook sheet (GDD §3.10): opened by any `<Term id>`. Shows the
 * entry, then every entry found so far (kept across playthroughs in
 * `meta.notebook`) so the player can browse. [NEON] copy is placeholder.
 */
import { shallowEq, useView } from '#ui/bridge/session.ts';
import { Sheet } from '#ui/kit/Sheet.tsx';
import css from './Notebook.module.css';
import { notebookEntry } from './ui-state.ts';

const close = (): void => {
  notebookEntry.value = null;
};

export function Notebook() {
  const id = notebookEntry.value;
  // [id, title, ...] of every entry found, in content order.
  const found = useView((g) => g.content.notebook.filter((n) => g.meta.notebook[n.id] !== undefined).flatMap((n) => [n.id, n.title]), [], shallowEq).value;
  const entry = useView((g) => (id === null ? [] : [g.content.notebook.find((n) => n.id === id)?.title ?? id, g.content.notebook.find((n) => n.id === id)?.text ?? '']), [id], shallowEq).value;
  const [title = '', text = ''] = entry;
  const others: [string, string][] = [];
  for (let i = 0; i + 1 < found.length; i += 2) if (found[i] !== id) others.push([found[i] ?? '', found[i + 1] ?? '']);
  return (
    <Sheet open={id !== null} title="Lab Notebook" onClose={close} testId="notebook">
      <article class={css['entry']}>
        <h3>{title}</h3>
        <p>{text || 'No entry yet.'}</p>
      </article>
      {others.length > 0 && (
        <nav class={css['index']} aria-label="Other notebook entries">
          <h4>Also in the notebook</h4>
          <ul>
            {others.map(([eid, etitle]) => (
              <li key={eid}>
                <button type="button" onClick={() => (notebookEntry.value = eid)}>
                  {etitle}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </Sheet>
  );
}
