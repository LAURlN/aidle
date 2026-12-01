/**
 * The shared list row (ui-ux.md §14.4): name, count, effect, and a buy button
 * with price, ETA and affordability. Tapping the row opens the inspector; the
 * button buys. In inspect mode (ⓘ) the button inspects instead.
 */
import { inspectMode, qty, select, selection } from '#ui/app/ui-state.ts';
import { buyView, modText, sameBuyView } from '#ui/bridge/buyables.ts';
import { command } from '#ui/bridge/command.ts';
import { game, useView } from '#ui/bridge/session.ts';
import { toast } from '#ui/bridge/toasts.ts';
import css from './BuyRow.module.css';

const GLYPH: Record<string, string> = { ready: '✓', almost: '◐', short: '○', maxed: '★' };

export function buyNow(id: string): void {
  const res = command('economy/buy', { id, qty: qty.value });
  const name = game().content.byId.buyables.get(id)?.name ?? id;
  // Buy Max always reports what it bought (players hate a silent Max).
  if (res.ok && qty.value === 'max') toast(`Bought ${res.count ?? 0} × ${name}`, { key: `bought:${id}`, tone: 'good' });
}

export function BuyRow({ id }: { id: string }) {
  const def = game().content.byId.buyables.get(id);
  const v = useView((g) => buyView(g, id, qty.value), [id], sameBuyView).value;
  if (!def || v.status === 'locked') return null;
  const selected = selection.value?.kind === 'buyable' && selection.value.id === id;
  const effects = def.mods.map((m) => modText(m, game().content)).join(' · ');
  const maxed = v.status === 'maxed';

  return (
    <li class={`${css['row']} ${selected ? css['selected'] : ''}`} data-status={v.status} data-testid={`row-${id}`}>
      <button type="button" class={css['body']} onClick={() => select({ kind: 'buyable', id })} aria-label={`${def.name}: details`}>
        <span class={css['name']}>
          {def.name}
          <span class={css['count']}>{def.maxLevel === 1 ? (v.owned ? 'Owned' : '') : `×${v.owned}`}</span>
        </span>
        <span class={css['effect']}>
          {effects}
          {def.maxLevel !== 1 && ' each'}
        </span>
      </button>
      <button
        type="button"
        class={css['buy']}
        disabled={maxed}
        style={v.status === 'almost' ? { '--fill': String(v.frac) } : undefined}
        onClick={() => (inspectMode.value ? select({ kind: 'buyable', id }) : buyNow(id))}
        aria-label={maxed ? `${def.name}: maxed` : `Buy ${v.n} ${def.name} for ${v.price}${v.eta ? `, affordable in ${v.eta}` : ''}`}
      >
        <span class={css['line1']}>
          <span aria-hidden="true">{GLYPH[v.status]}</span> {maxed ? 'Maxed' : `Buy ×${v.n}`}
        </span>
        {!maxed && <span class={css['price']}>{v.price}</span>}
        {v.eta && <span class={css['eta']}>in {v.eta}</span>}
      </button>
    </li>
  );
}
