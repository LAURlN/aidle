/**
 * A tap action (the opening verb): the biggest control on its panel. Holding
 * it repeats with gentle acceleration, so progress never depends on rapid
 * clicking (ui-ux.md §5, RSI complaints).
 */
import { useEffect, useRef } from 'preact/hooks';
import { inspectMode, select } from '#ui/app/ui-state.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, useView } from '#ui/bridge/session.ts';
import css from './ActionButton.module.css';
import { StatBreakdown } from './StatBreakdown.tsx';
import { Tip } from './Tip.tsx';

const HOLD_DELAY_MS = 450;
const REPEAT_START_MS = 220;
const REPEAT_MIN_MS = 70;

export function ActionButton({ id }: { id: string }) {
  const def = game().content.byId.actions.get(id);
  const grant = def?.grants[0];
  const yieldText = useView((g) => {
    if (!grant) return '';
    const r = g.content.byId.resources.get(grant.res);
    return `+${fmt.unit(r?.unit ?? 'count', g.stat(grant.amountStat))} ${r?.name ?? grant.res}`;
  }, [id]).value;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatedRef = useRef(false);

  const stop = (): void => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = null;
  };
  useEffect(() => stop, []);
  if (!def || !grant) return null;

  const act = (): void => {
    if (inspectMode.value) select({ kind: 'action', id });
    else command('economy/tap', { id });
  };
  const repeat = (delay: number): void => {
    timerRef.current = setTimeout(() => {
      repeatedRef.current = true;
      act();
      repeat(Math.max(REPEAT_MIN_MS, delay * 0.85));
    }, delay);
  };

  return (
    <div class={css['wrap']}>
      <button
        type="button"
        class={css['action']}
        data-fx={id}
        data-testid={`action-${id}`}
        onPointerDown={(e) => {
          if (e.button !== 0 || inspectMode.value) return;
          repeatedRef.current = false;
          timerRef.current = setTimeout(() => repeat(REPEAT_START_MS), HOLD_DELAY_MS - REPEAT_START_MS);
        }}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onClick={() => {
          // After a hold, the release click would add one more; skip it.
          if (repeatedRef.current) repeatedRef.current = false;
          else act();
        }}
      >
        {def.name}
      </button>
      <Tip label={`${def.name} yield`} content={() => <StatBreakdown stat={grant.amountStat} />}>
        <span class={css['yield']}>{yieldText}</span>
      </Tip>
    </div>
  );
}
