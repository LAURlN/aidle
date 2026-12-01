/**
 * Every buyable assigned to a panel: unlocked ones as BuyRows, the next one
 * in the unlock schedule as a teaser silhouette, later ones hidden.
 */
import { entryLock } from '#engine/core/unlocks.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import { BuyRow } from './BuyRow.tsx';
import k from './kit.module.css';
import { QtyToggle } from './QtyToggle.tsx';
import { Teaser } from './Teaser.tsx';

function TeaserFor({ id }: { id: string }) {
  const def = game().content.byId.buyables.get(id);
  const lock = useView((g) => entryLock(def?.unlock, g.cond()), [id], (a, b) => a.status === b.status && a.progress.toFixed(2) === b.progress.toFixed(2)).value;
  return def ? <Teaser title={def.name} lock={lock} /> : null;
}

export function BuyList({ panel, title }: { panel: string; title: string }) {
  // [id, status] pairs, from the unlock entry gating each buyable.
  const flat = useView(
    (g) =>
      g.content.buyables.filter((b) => b.panel === panel).flatMap((b) => [b.id, entryLock(b.unlock, g.cond()).status]),
    [panel],
    shallowEq,
  ).value;
  const rows: { id: string; status: string }[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) if (flat[i + 1] !== 'locked') rows.push({ id: flat[i] ?? '', status: flat[i + 1] ?? '' });

  return (
    <section class={k['card']} aria-label={title}>
      <div class={k['cardHead']}>
        <h3>{title}</h3>
        <QtyToggle />
      </div>
      <ul>
        {rows.map((r) =>
          r.status === 'open' ? (
            <BuyRow key={r.id} id={r.id} />
          ) : (
            <li key={r.id}>
              <TeaserFor id={r.id} />
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
