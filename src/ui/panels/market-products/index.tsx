/**
 * Market › Products (GDD §3.7 Market, direction §5b): what you sell, how much
 * of its demand the Serve slice covers, and the Launch Table. Tapping a
 * product opens its model; the buttons reprice or take it off the market.
 * [NEON] all copy here is placeholder.
 */
import { select } from '#ui/app/ui-state.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { Meter } from '#ui/kit/Meter.tsx';
import { StatTile } from '#ui/kit/StatTile.tsx';
import type { PanelComponents } from '../types.ts';
import { productsView, type ProductRowView, type ProductsView } from './data.ts';
import { LaunchTable } from './LaunchTable.tsx';
import css from './products.module.css';

function Row({ r }: { r: ProductRowView }) {
  const prices = game().content.launchOptions.filter((o) => o.kind === 'price');
  const short = r.fill < 0.995;
  return (
    <li class={css['row']} data-testid={`product-${r.id}`}>
      <button type="button" class={css['rowMain']} onClick={() => select({ kind: 'model', id: r.modelId })} aria-label={`${r.name}: open its model`}>
        <span class={css['who']}>
          <b>{r.name}</b>
          <small>
            {r.formName} · review {r.score.toFixed(1)} · {fmt.pct(r.share)} of its market
          </small>
        </span>
        <span class={css['nums']}>
          <b class={k['num']}>{fmt.rate('money', r.revenue)}</b>
          <small>margin {fmt.pct(r.margin)}</small>
        </span>
      </button>
      <div class={css['served']}>
        <Meter value={r.fill} label={`${r.name}: demand served`} />
        <span data-tone={short ? 'bad' : undefined}>
          {short ? '▼ ' : '✓ '}
          {fmt.pct(r.fill)} served of {fmt.rate('tokens', r.tokens)}
        </span>
      </div>
      <div class={css['rowActions']}>
        <fieldset class={k['seg']}>
          <legend class="sr-only">{`${r.name}: price`}</legend>
          {prices.map((o) => (
            <button key={o.id} type="button" aria-pressed={o.id === r.price} onClick={() => command('models/reprice', { id: r.id, price: o.id })}>
              {o.name}
            </button>
          ))}
        </fieldset>
        <button type="button" class={`${k['btn']} ${k['small']}`} onClick={() => command('models/unlaunch', { id: r.id })}>
          Take off market
        </button>
      </div>
    </li>
  );
}

function Products() {
  const d = JSON.parse(useView((g) => JSON.stringify(productsView(g)), []).value) as ProductsView;
  return (
    <div class={css['stack']}>
      <section class={`${k['card']} ${css['hero']}`} aria-label="Your products">
        <div class={css['tiles']}>
          <StatTile stat="income.market" label="Product revenue" rate />
          <StatTile stat="market.fill" label="Demand served" />
          <StatTile stat="users.tokens" label="Tokens served" rate />
          <StatTile stat="market.share.text" label="Text market share" />
        </div>
      </section>
      <section class={k['card']} aria-label="On sale">
        <div class={css['head']}>
          <h3>On sale</h3>
          <p class={k['muted']}>
            {d.live} of {d.cap} products your staff can run.
          </p>
        </div>
        {d.rows.length === 0 ? (
          <p class={k['empty']}>Nothing on sale yet. Launch a model below.</p>
        ) : (
          <ul class={css['rows']}>
            {d.rows.map((r) => (
              <Row key={r.id} r={r} />
            ))}
          </ul>
        )}
      </section>
      {d.open && <LaunchTable full={d.live >= d.cap} />}
    </div>
  );
}

export const panels: PanelComponents = { market_products: Products };
