/**
 * Market › Contracts (GDD §2.1 Licensing, §4.1 `market_hub`): Era 1 licences.
 * A signed licence always sells your best model in its area for a fee that
 * follows the segment's size and your share; it needs no serving compute.
 * [NEON] all copy here is placeholder.
 */
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatTile } from '#ui/kit/StatTile.tsx';
import { contractsView, type ContractView } from '../market-products/data.ts';
import css from '../market-products/products.module.css';
import type { PanelComponents } from '../types.ts';

function Contract({ c }: { c: ContractView }) {
  return (
    <section class={`${k['card']} ${css['contract']}`} aria-label={c.name} data-testid={`contract-${c.form}`}>
      <div>
        <h3>{c.name}</h3>
        <p class={k['muted']}>
          {c.signed ? `Signed. Sells ${c.model || 'your best model'} (${c.area}).` : `Licence your best ${c.area} model to app makers.`}
          {c.rivals > 0 && ` ${c.rivals} rival ${c.rivals === 1 ? 'lab sells' : 'labs sell'} here too.`}
        </p>
      </div>
      <dl class={css['facts']}>
        <div>
          <dt>Fees</dt>
          <dd>{fmt.rate('money', c.revenue)}</dd>
        </div>
        <div>
          <dt>Your share</dt>
          <dd>{fmt.pct(c.share)}</dd>
        </div>
        <div>
          <dt>Market size</dt>
          <dd>{c.size > 0 ? fmt.rate('money', c.size) : '—'}</dd>
        </div>
        <div>
          <dt>Buyers in the market</dt>
          <dd>{fmt.pct(c.adoption)}</dd>
        </div>
      </dl>
      <div>
        {c.signed ? (
          <button type="button" class={`${k['btn']} ${k['small']}`} onClick={() => command('models/unlaunch', { id: c.productId })}>
            End the licence
          </button>
        ) : (
          <button type="button" class={`${k['btn']} ${k['primary']}`} disabled={!!c.why} onClick={() => command('models/launch', { form: c.form })} data-testid={`sign-${c.form}`}>
            Sign the licence
          </button>
        )}
        {!c.signed && c.why && <p class={k['muted']}>{c.why}.</p>}
      </div>
    </section>
  );
}

function Contracts() {
  const list = JSON.parse(useView((g) => JSON.stringify(contractsView(g)), []).value) as ContractView[];
  return (
    <div class={css['stack']}>
      <section class={`${k['card']} ${css['hero']}`} aria-label="Licensing">
        <div class={css['tiles']}>
          <StatTile stat="income.licensing" label="Licence fees" rate />
        </div>
      </section>
      {list.map((c) => (
        <Contract key={c.form} c={c} />
      ))}
    </div>
  );
}

export const panels: PanelComponents = { market_contracts: Contracts };
