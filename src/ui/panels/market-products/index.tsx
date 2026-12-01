/**
 * Market › Products (GDD §3.7 Market, direction §5b): what you sell, how much
 * of its demand the Serve slice covers, and the Launch Table. Tapping a
 * product opens its model; the buttons reprice or take it off the market.
 * [NEON] all copy here is placeholder.
 */
import { useState } from 'preact/hooks';
import { select } from '#ui/app/ui-state.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { Meter } from '#ui/kit/Meter.tsx';
import { StatTile } from '#ui/kit/StatTile.tsx';
import type { PanelComponents } from '../types.ts';
import { productsView, type ProductRowView, type ProductsView, type SegmentRowView } from './data.ts';
import { LaunchTable } from './LaunchTable.tsx';
import css from './products.module.css';

const SENSITIVITY_LABEL: Readonly<Record<SegmentRowView['priceSensitivity'], string>> = {
  economy: 'Price-driven',
  balanced: 'Balanced',
  quality: 'Quality-driven',
};

function Segments({ segments }: { segments: SegmentRowView[] }) {
  if (segments.length === 0) return null;
  return (
    <section class={k['card']} aria-label="Market segments" data-testid="market-segments">
      <div class={css['head']}>
        <h3>Markets by specialization</h3>
        <p class={k['muted']}>Each market rewards a different model focus and price tier. A stronger supermodel can win across markets, or you can launch specialists.</p>
      </div>
      <table class={css['segTable']}>
        <thead>
          <tr>
            <th scope="col">Market</th>
            <th scope="col">Rewards</th>
            <th scope="col">Size</th>
            <th scope="col">Your share</th>
          </tr>
        </thead>
        <tbody>
          {segments.map((s) => (
            <tr key={s.id} data-active={s.mine > 0 || undefined}>
              <th scope="row">
                <b>{s.name}</b>
                <small>
                  {s.areaName} · {fmt.pct(s.adoption)} adopted
                </small>
              </th>
              <td>
                <span>{s.focusLabel}</span>
                <small>{SENSITIVITY_LABEL[s.priceSensitivity]}</small>
              </td>
              <td class={k['num']}>
                {fmt.rate('money', s.size)}
                {s.expansion > 1.05 && <small>{fmt.mult(s.expansion)} {s.driver || 'growth'}</small>}
              </td>
              <td class={k['num']}>
                <b>{fmt.pct(s.mine)}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Row({ r }: { r: ProductRowView }) {
  const prices = game().content.launchOptions.filter((o) => o.kind === 'price');
  const [customInput, setCustomInput] = useState(r.customPrice > 0 ? String(r.customPrice) : '');
  const short = r.fill < 0.995;
  const applyCustom = (e: Event): void => {
    e.preventDefault();
    const num = Number(customInput);
    if (Number.isFinite(num) && num >= 0.01 && num <= 10_000) {
      command('models/reprice', { id: r.id, customPrice: num });
    }
  };
  return (
    <li class={css['row']} data-testid={`product-${r.id}`}>
      <button type="button" class={css['rowMain']} onClick={() => select({ kind: 'model', id: r.modelId })} aria-label={`${r.name}: open its model`}>
        <span class={css['who']}>
          <b>{r.name}</b>
          <small>
            {r.formName} · {fmt.unit('money', r.pricePerM)}/M · review {r.score.toFixed(1)} · {fmt.pct(r.share)} of its market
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
            <button
              key={o.id}
              type="button"
              aria-pressed={r.customPrice <= 0 && o.id === r.price}
              onClick={() => {
                setCustomInput('');
                command('models/reprice', { id: r.id, price: o.id });
              }}
            >
              {o.name}
            </button>
          ))}
        </fieldset>
        <form class={css['repriceCustom']} onSubmit={applyCustom}>
          <input
            class={k['input']}
            type="number"
            min="0.01"
            max="10000"
            step="any"
            value={customInput}
            placeholder="$/M"
            aria-label={`${r.name}: custom price per M tokens`}
            onInput={(e) => setCustomInput(e.currentTarget.value)}
            data-testid={`reprice-custom-${r.id}`}
          />
          <button type="submit" class={`${k['btn']} ${k['small']}`}>
            Set $/M
          </button>
        </form>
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
      {d.open && <LaunchTable full={d.live >= d.cap} />}
      <section class={k['card']} aria-label="On sale">
        <div class={css['head']}>
          <h3>On sale</h3>
          <p class={k['muted']}>
            {d.live} of {d.cap} products your staff can run.
          </p>
        </div>
        {d.rows.length === 0 ? (
          <p class={k['empty']}>Nothing on sale yet. Launch a model above.</p>
        ) : (
          <ul class={css['rows']}>
            {d.rows.map((r) => (
              <Row key={r.id} r={r} />
            ))}
          </ul>
        )}
      </section>
      <Segments segments={d.segments} />
    </div>
  );
}

export const panels: PanelComponents = { market_products: Products };
