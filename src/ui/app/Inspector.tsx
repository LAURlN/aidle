/**
 * Details on demand: the same component is the desktop inspector column and
 * the bottom sheet on smaller screens (ui-ux.md §14). With nothing selected it
 * shows the next goal from the unlock schedule (the goal chip is the tutorial).
 */
import { nextUnlock } from '#engine/core/unlocks.ts';
import { buyView, modText, sameBuyView } from '#ui/bridge/buyables.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import { ActionButton } from '#ui/kit/ActionButton.tsx';
import { buyNow } from '#ui/kit/BuyRow.tsx';
import k from '#ui/kit/kit.module.css';
import { Meter } from '#ui/kit/Meter.tsx';
import { QtyToggle } from '#ui/kit/QtyToggle.tsx';
import { ModelDetail } from '#ui/panels/lab-models/ModelDetail.tsx';
import { StatBreakdown } from '#ui/kit/StatBreakdown.tsx';
import css from './Inspector.module.css';
import { qty, selection } from './ui-state.ts';

function NextGoal() {
  const [name, hint, progress, blurb] = useView(
    (g) => {
      const next = nextUnlock(g.state, g.content);
      return next ? [next.name, g.describe(next.when), g.progress(next.when).toFixed(2), next.blurb ?? ''] : [];
    },
    [],
    shallowEq,
  ).value;
  if (name === undefined) return <p class={css['hint']}>Everything in this build is unlocked.</p>;
  return (
    <div class={css['goal']} data-testid="next-goal">
      <span class={css['kicker']}>Next</span>
      <b>{name}</b>
      <span class={css['hint']}>Requires: {hint}</span>
      <Meter value={Number(progress)} label={`Progress to ${name}`} />
      {blurb && <span class={css['hint']}>{blurb}</span>}
    </div>
  );
}

function BuyableDetail({ id }: { id: string }) {
  const g = game();
  const def = g.content.byId.buyables.get(id);
  const v = useView((gm) => buyView(gm, id, qty.value), [id], sameBuyView).value;
  if (!def) return null;
  const stats = [...new Set(def.mods.map((m) => m.stat))];
  return (
    <div class={css['detail']}>
      <h3>{def.name}</h3>
      {def.flavor && <p class={css['flavor']}>{def.flavor}</p>}
      <dl class={css['facts']}>
        <dt>Owned</dt>
        <dd>
          {v.owned}
          {def.maxLevel !== undefined && ` / ${def.maxLevel}`}
        </dd>
        <dt>Effect</dt>
        <dd>
          {def.mods.map((m) => modText(m, g.content)).join(' · ')}
          {def.maxLevel !== 1 && ' per level'}
        </dd>
        {v.status !== 'maxed' && (
          <>
            <dt>Cost ×{v.n}</dt>
            <dd class={k['num']}>{v.price}</dd>
          </>
        )}
        {v.eta && (
          <>
            <dt>Affordable</dt>
            <dd class={k['num']}>{v.eta}</dd>
          </>
        )}
      </dl>
      {v.status !== 'maxed' && (
        <div class={css['buy']}>
          <QtyToggle />
          <button type="button" class={`${k['btn']} ${k['primary']}`} disabled={v.status !== 'ready'} onClick={() => buyNow(id)}>
            Buy ×{v.n}
          </button>
        </div>
      )}
      {stats.map((s) => (
        <div key={s} class={css['why']}>
          <StatBreakdown stat={s} />
        </div>
      ))}
    </div>
  );
}

export function Inspector() {
  const sel = selection.value;
  const g = game();
  let body;
  if (!sel) body = <NextGoal />;
  else if (sel.kind === 'buyable') body = <BuyableDetail id={sel.id} />;
  else if (sel.kind === 'model') body = <ModelDetail id={sel.id} />;
  else if (sel.kind === 'action') {
    const def = g.content.byId.actions.get(sel.id);
    body = (
      <div class={css['detail']}>
        <h3>{def?.name}</h3>
        <ActionButton id={sel.id} />
        {def?.grants.map((gr) => (
          <div key={gr.amountStat} class={css['why']}>
            <StatBreakdown stat={gr.amountStat} />
          </div>
        ))}
      </div>
    );
  } else
    body = (
      <div class={css['why']}>
        <StatBreakdown stat={sel.id} />
      </div>
    );

  return (
    <section class={css['inspector']} aria-label="Inspector" data-testid="inspector">
      {sel && (
        <button type="button" class={css['clear']} onClick={() => (selection.value = null)}>
          ← Next goal
        </button>
      )}
      {body}
    </section>
  );
}
