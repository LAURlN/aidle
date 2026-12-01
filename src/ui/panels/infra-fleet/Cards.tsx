/**
 * Infra › Fleet rows: one per generation on sale or owned, plus the next one
 * as a dashed teaser. Each row shows FLOP per watt, upkeep and resale; tapping
 * it explains the fleet's compute; the buttons buy and sell (GDD §3.3).
 */
import type { HardwareDef } from '#engine/core/content.ts';
import { gensBehind, HOURS_PER_YEAR, installedKw, isHardwareOnSale, leadDays, newerOnSale, resaleEach, yearOf } from '#engine/systems/fleet/formula.ts';
import { quote } from '#engine/systems/fleet/quote.ts';
import type { Game } from '#engine/game.ts';
import { curveAt } from '#engine/core/curve.ts';
import { qty, select } from '#ui/app/ui-state.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import { toast } from '#ui/bridge/toasts.ts';
import k from '#ui/kit/kit.module.css';
import { QtyToggle } from '#ui/kit/QtyToggle.tsx';
import css from './fleet.module.css';

export const quoteView = (g: Game) => ({ state: g.state, slice: g.state.fleet, content: g.content, stat: (id: string) => g.stat(id) });

/** $ per kW-year of power where the next card would go: the fleet's average, or the first lease's rate. */
function powerPerKwYear(g: Game): number {
  const kw = installedKw(g.state.fleet, g.content);
  const total = Object.values(g.state.fleet.flows.power).reduce((a, b) => a + b, 0);
  if (kw > 0 && total > 0) return total / kw;
  const f = g.content.facilities[0];
  const c = f ? g.content.byId.curves.get(f.elecCurve) : undefined;
  return f && c ? HOURS_PER_YEAR * curveAt(c, yearOf(g.state, g.content)) * f.pue : 0;
}

function rowView(g: Game, def: HardwareDef): string[] {
  const fl = g.content.tuning.fleet;
  const owned = g.state.fleet.lots.filter((l) => l.gen === def.id).reduce((a, l) => a + l.count, 0);
  const year = yearOf(g.state, g.content);
  const labC = g.stat('lab.c');
  const upkeep = def.kw * powerPerKwYear(g) + (fl?.maintenance ?? 0) * def.price;
  const resale = fl ? (owned > 0 ? (g.state.fleet.flows.resale[def.id] ?? 0) / owned : resaleEach(def, fl, 0, newerOnSale(g.content, def, year, labC))) : 0;
  const q = fl ? quote(quoteView(g), fl, def.id, qty.value) : { n: 0, price: 0, reason: 'No fleet rules' };
  const lead = Math.round(leadDays(def, g.content, year));
  return [
    String(owned),
    `${fmt.unit('flopsRate', def.peak)} · ${fmt.unit('flopsRate', def.peak / (def.kw * 1000))} per W · ${fmt.rate('money', upkeep)} upkeep · resale ${fmt.moneyShort(resale)}`,
    String(q.n),
    fmt.moneyShort(q.price),
    q.reason,
    lead <= 0 ? 'delivered at once' : `arrives in ${lead} d`,
  ];
}

function buy(def: HardwareDef): void {
  const res = command('fleet/buy', { gen: def.id, n: qty.value });
  if (res.ok) toast(`Ordered ${res.count ?? 0} × ${def.name}`, { key: `order:${def.id}`, tone: 'good' }); // [NEON]
}

function sell(def: HardwareDef): void {
  const res = command('fleet/sell', { gen: def.id, n: qty.value });
  if (res.ok) toast(`Sold ${res.count ?? 0} × ${def.name}`, { key: `sold:${def.id}` }); // [NEON]
}

function CardRow({ def }: { def: HardwareDef }) {
  const [owned = '0', meta = '', n = '0', price = '', reason = '', lead = ''] = useView((g) => rowView(g, def), [def.id], shallowEq).value;
  const ready = reason === '';
  return (
    <li class={css['row']} data-testid={`card-${def.id}`}>
      <button type="button" class={css['info']} onClick={() => select({ kind: 'stat', id: 'compute.peak' })} aria-label={`${def.name}: details`}>
        <span class={css['name']}>
          {def.name}
          <span class={css['count']}>×{owned}</span>
        </span>
        <span class={css['meta']}>{meta}</span>
      </button>
      <span class={css['actions']}>
        <button type="button" class={`${k['btn']} ${css['side']}`} disabled={owned === '0'} onClick={() => sell(def)} aria-label={`Sell ${def.name}`}>
          Sell
        </button>
        <button type="button" class={css['buy']} data-ready={ready} onClick={() => buy(def)} aria-label={`Buy ${n} ${def.name} for ${price}${ready ? '' : `: ${reason}`}`}>
          <b>
            <span aria-hidden="true">{ready ? '✓' : '○'}</span> Buy ×{n}
          </b>
          <span class={css['price']}>{price}</span>
          <span class={css['sub']}>{ready ? lead : reason}</span>
        </button>
      </span>
    </li>
  );
}

/** Generations owned or on sale (the newest three), then '|', then the next one coming (if any). */
function shownIds(g: Game): string[] {
  const year = yearOf(g.state, g.content);
  const labC = g.stat('lab.c');
  const owned = new Set(g.state.fleet.lots.map((l) => l.gen));
  const shown = g.content.hardware.filter((h) => owned.has(h.id) || (isHardwareOnSale(h, year, labC) && gensBehind(g.content, h, year, labC) <= 2)).map((h) => h.id);
  const next = g.content.hardware.find((h) => !isHardwareOnSale(h, year, labC));
  return [...shown, '|', ...(next ? [next.id] : [])];
}

export function Cards() {
  const g = game();
  const ids = useView(shownIds, [], shallowEq).value;
  const cut = ids.indexOf('|');
  const hw = g.content.byId.hardware;
  const shown = ids.slice(0, cut).flatMap((id) => hw.get(id) ?? []);
  const next = hw.get(ids[cut + 1] ?? '');
  return (
    <section class={k['card']} aria-label="Cards">
      <div class={k['cardHead']}>
        <h3>Cards</h3>
        <QtyToggle />
      </div>
      <ul class={css['list']}>
        {shown.map((def) => (
          <CardRow key={def.id} def={def} />
        ))}
        {next && (
          <li class={css['row']} data-soon="true">
            <span class={css['info']}>
              <span class={css['name']}>{next.name}</span>
              <span class={css['meta']}>
                {next.unlockC !== undefined ? `On sale at Lab C ${fmt.c(next.unlockC)} (or ${Math.floor(next.fromYear)})` : `On sale from ${Math.floor(next.fromYear)}`} · {fmt.unit('flopsRate', next.peak)}
              </span>
            </span>
          </li>
        )}
      </ul>
    </section>
  );
}
