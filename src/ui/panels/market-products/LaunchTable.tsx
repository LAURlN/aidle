/**
 * The Launch Table (GDD §3.7 Market, §5.5): pick a model, a form, a price
 * band, a personality (Chat) and an announcement; the preview shows what the
 * launch would do at today's market. [NEON] all copy here is placeholder.
 */
import { useState } from 'preact/hooks';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { previewView, tableView, type PreviewView, type TableView } from './data.ts';
import css from './products.module.css';

function Choice({ legend, items, value, set, testid }: { legend: string; items: { id: string; name: string; why?: string }[]; value: string; set: (id: string) => void; testid: string }) {
  return (
    <fieldset class={css['choice']} data-testid={testid}>
      <legend>{legend}</legend>
      <div class={k['seg']}>
        {items.map((o) => (
          <button key={o.id} type="button" aria-pressed={o.id === value} disabled={!!o.why} title={o.why || undefined} onClick={() => set(o.id)}>
            {o.name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Preview({ p }: { p: PreviewView }) {
  const empty = Boolean(p.error);
  const short = !empty && p.fill < 0.995;
  return (
    <dl class={css['preview']} data-empty={empty || undefined} data-testid="launch-preview">
      <div>
        <dt>Review score</dt>
        <dd>{empty ? '—' : `${p.score.toFixed(1)} / 10`}</dd>
      </div>
      <div>
        <dt>Demand</dt>
        <dd>{empty ? '—' : fmt.rate('tokens', p.tokens)}</dd>
      </div>
      <div>
        <dt>Compute to serve it</dt>
        <dd>
          {empty ? '—' : fmt.unit('flopsRate', p.flops)}
          <small data-tone={short ? 'bad' : undefined}>
            {empty ? '\u00A0' : `${short ? '▼ ' : '✓ '}${fmt.pct(p.fill)} served`}
          </small>
        </dd>
      </div>
      <div>
        <dt>Price</dt>
        <dd>
          {empty ? '—' : `${fmt.unit('money', p.price)} per M tokens`}
          <small>
            {empty ? '\u00A0' : p.tokenEff !== 1 ? `${fmt.unit('money', p.taskPrice)}/task · ${fmt.mult(p.tokenEff)} tok eff` : '\u00A0'}
          </small>
        </dd>
      </div>
      <div>
        <dt>Revenue</dt>
        <dd>{empty ? '—' : fmt.rate('money', p.revenue)}</dd>
      </div>
      <div>
        <dt>Gross margin</dt>
        <dd>{empty ? '—' : fmt.pct(p.margin)}</dd>
      </div>
      <div>
        <dt>Incidents</dt>
        <dd>{empty ? '—' : `${fmt.num(p.incident)} a year`}</dd>
      </div>
      <div>
        <dt>Buyers who pick it</dt>
        <dd>{empty ? '—' : fmt.pct(p.pick)}</dd>
      </div>
      <div>
        <dt>Launch</dt>
        <dd>
          {empty ? '—' : p.cost > 0 ? fmt.unit('money', p.cost) : 'free'}
          <small>
            {empty
              ? '\u00A0'
              : `hype ${fmt.signed(p.hype)}${p.heat > 0 ? ` · Heat +${fmt.num(p.heat)}` : ''}${p.board < 0 ? ` · board ${fmt.signed(p.board)}` : ''}`}
          </small>
        </dd>
      </div>
    </dl>
  );
}

export function LaunchTable({ full }: { full: boolean }) {
  const content = game().content;
  const opts = (kind: string) => content.launchOptions.filter((o) => o.kind === kind);
  const [form, setForm] = useState('api');
  const [model, setModel] = useState('');
  const [price, setPrice] = useState('standard');
  const [customPriceInput, setCustomPriceInput] = useState('');
  const [personality, setPersonality] = useState('balanced');
  const [announce, setAnnounce] = useState('quiet');
  const parsedCustom = customPriceInput.trim() !== '' ? Number(customPriceInput) : 0;
  const customPrice = Number.isFinite(parsedCustom) && parsedCustom >= 0.01 && parsedCustom <= 10_000 ? parsedCustom : 0;
  const table = JSON.parse(useView((g) => JSON.stringify(tableView(g, form)), [form]).value) as TableView;
  const fd = table.forms.find((f) => f.id === form);
  const pickable = table.models.filter((m) => !m.why);
  const chosen = pickable.some((m) => m.id === model) ? model : (pickable.at(-1)?.id ?? '');
  const draft = { form, model: chosen, price, ...(customPrice > 0 ? { customPrice } : {}), personality: fd?.personality ? personality : undefined, announce };
  const p = JSON.parse(useView((g) => JSON.stringify(previewView(g, draft)), [form, chosen, price, customPrice, personality, announce]).value) as PreviewView;
  const launch = (): void => {
    command('models/launch', draft);
  };
  return (
    <section class={`${k['card']} ${css['table']}`} aria-label="Launch Table">
      <div class={css['head']}>
        <h3>Launch Table</h3>
        <p class={k['muted']}>Preview at today’s market. Nothing ships until you press Launch.</p>
      </div>
      <div class={css['controls']}>
        <Choice
          legend="Form"
          items={table.forms}
          value={form}
          set={(next) => {
            setCustomPriceInput('');
            setForm(next);
          }}
          testid="launch-form"
        />
        <label class={css['modelPick']}>
          <span>Model</span>
          <select
            value={chosen}
            onChange={(e) => {
              setCustomPriceInput('');
              setModel((e.target as HTMLSelectElement).value);
            }}
            data-testid="launch-model"
          >
            {table.models.length === 0 && <option value="">No model for this form</option>}
            {table.models.map((m) => (
              <option key={m.id} value={m.id} disabled={!!m.why}>
                {m.name}
                {m.why && ` (${m.why})`}
              </option>
            ))}
          </select>
        </label>
        <div class={css['priceRow']}>
          <Choice
            legend="Price"
            items={opts('price')}
            value={customPrice > 0 ? '' : price}
            set={(id) => {
              setCustomPriceInput('');
              setPrice(id);
            }}
            testid="launch-price"
          />
          <label class={css['customPrice']}>
            <span>Custom $/M</span>
            <input
              class={k['input']}
              type="number"
              min="0.01"
              max="10000"
              step="any"
              value={customPriceInput}
              placeholder="Any $/M"
              onInput={(e) => setCustomPriceInput(e.currentTarget.value)}
              data-testid="launch-custom-price"
            />
          </label>
        </div>
        {fd?.personality && <Choice legend="Personality" items={opts('personality')} value={personality} set={setPersonality} testid="launch-personality" />}
        <Choice legend="Announcement" items={opts('announce')} value={announce} set={setAnnounce} testid="launch-announce" />
      </div>
      <Preview p={p} />
      <div class={css['actions']}>
        <button type="button" class={`${k['btn']} ${k['primary']}`} disabled={!!p.error || full} onClick={launch} data-testid="launch-go">
          Launch
        </button>
        {(p.error || full) && (
          <span class={k['muted']}>{p.error || 'Product staff are at capacity. Hire more to run another product.'}</span>
        )}
      </div>
    </section>
  );
}
