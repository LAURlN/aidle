/** The persistent log (state ring buffer), newest first, stamped with the in-game date. */
import { fmt } from '#ui/bridge/fmt.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import css from './LogList.module.css';

export function LogList() {
  // Flattened [date, text, date, text, …] so the view can compare with shallowEq.
  const flat = useView((g) => g.state.log.toReversed().flatMap((e) => [fmt.day(e.day, g.content), e.text]), [], shallowEq).value;
  if (flat.length === 0) return <p class={css['none']}>Nothing has happened yet.</p>;
  const rows: [string, string][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) rows.push([flat[i] ?? '', flat[i + 1] ?? '']);
  return (
    <ol class={css['log']} aria-label="Log">
      {rows.map(([when, text], i) => (
        <li key={rows.length - i}>
          <time>{when}</time>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  );
}
