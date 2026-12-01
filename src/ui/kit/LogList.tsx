/**
 * The persistent log (state ring buffer), newest first, stamped with the in-game date.
 * Staff remarks (GDD §3.10) show as a quote with the speaker's role.
 */
import { REMARK_MARK } from '#engine/systems/world/talk.ts';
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
          <Line text={text} />
        </li>
      ))}
    </ol>
  );
}

function Line({ text }: { text: string }) {
  if (!text.startsWith(REMARK_MARK)) return <span>{text}</span>;
  const body = text.slice(REMARK_MARK.length);
  const at = body.indexOf(': ');
  const speaker = at > 0 ? body.slice(0, at) : '';
  return (
    <span class={css['remark']}>
      {speaker && <b>{speaker}</b>}
      <q>{at > 0 ? body.slice(at + 2) : body}</q>
    </span>
  );
}
