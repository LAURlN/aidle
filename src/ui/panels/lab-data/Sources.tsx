/**
 * Lab › Data rows: the web crawl (share choices and crawls on their way) and
 * one row per data source on offer. Tapping a row explains the number behind
 * it; the buttons sign, buy, cancel or toggle. [NEON] copy is placeholder.
 */
import type { DataSourceDef } from '#engine/core/content.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { crawlQuote, webRemaining, yearOf } from '#engine/systems/data/formula.ts';
import { benchCap } from '#engine/systems/models/formula.ts';
import type { Game } from '#engine/game.ts';
import { select } from '#ui/app/ui-state.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import fl from '../infra-fleet/fleet.module.css';
import css from './data.module.css';

const tok = (x: number): string => fmt.unit('tokens', x);

export function Crawl() {
  const g = game();
  const dd = g.content.tuning.data;
  const flat = useView(
    (gm) => {
      if (!dd) return [];
      const left = webRemaining(gm.content, dd, yearOf(gm.state, gm.content), gm.state.data.crawled);
      const quotes = dd.crawl.choices.flatMap((share) => {
        const q = crawlQuote(dd, left, share);
        return [tok(q.tokens), fmt.moneyShort(q.price)];
      });
      const trips = gm.state.data.crawls.flatMap((c) => [tok(c.tokens), fmt.day(c.arriveDay, gm.content)]);
      return [tok(left), String(quotes.length), ...quotes, ...trips];
    },
    [],
    shallowEq,
  ).value;
  if (!dd) return null;
  const [left = '', n = '0', ...rest] = flat;
  const quotes = rest.slice(0, Number(n));
  const trips: string[][] = [];
  for (let i = Number(n); i + 1 < rest.length; i += 2) trips.push(rest.slice(i, i + 2));
  return (
    <section class={k['card']} aria-label="Web crawl">
      <div class={k['cardHead']}>
        <h3>Web crawl</h3>
        <span class={k['muted']}>
          {dd.crawl.days} days · {fmt.moneyShort(dd.crawl.pricePerToken * 1e9)} per 1B tokens
        </span>
      </div>
      <div class={css['crawl']}>
        <button type="button" class={fl['info']} onClick={() => select({ kind: 'stat', id: 'data.webRemaining' })} aria-label="Web left to crawl: details">
          <span class={fl['meta']}>Left on the web</span>
          <b class={k['num']}>{left}</b>
        </button>
        <div class={css['choices']}>
          {dd.crawl.choices.map((share, i) => (
            <button key={share} type="button" class={fl['buy']} data-ready="true" onClick={() => command('data/crawl', { share })} aria-label={`Crawl ${fmt.pct(share)} of the web: ${quotes[i * 2]} for ${quotes[i * 2 + 1]}`}>
              <b>Crawl {fmt.pct(share)}</b>
              <span class={fl['price']}>{quotes[i * 2 + 1]}</span>
              <span class={fl['sub']}>{quotes[i * 2]}</span>
            </button>
          ))}
        </div>
      </div>
      {trips.length > 0 && (
        <ul class={`${fl['list']} ${fl['orders']}`}>
          {trips.map(([what, when], i) => (
            <li key={i}>
              <span>┄ {what} crawling</span>
              <span class={k['muted']}>arrives {when}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Tokens one synthetic-data job asks for. [NEON] */
const SYNTH_TOKENS = 1e12;

/** The strongest live text or image model: the default synthetic-data teacher. */
const bestTeacher = (g: Game): Game['state']['models']['list'][number] | undefined =>
  g.state.models.list
    .filter((m) => !m.retired && g.content.byId.areas.get(m.area)?.data)
    .reduce<Game['state']['models']['list'][number] | undefined>((b, m) => (!b || benchCap(m) > benchCap(b) ? m : b), undefined);

/** [held, meta, button label, price, ready, open] for one source row. */
function rowView(g: Game, def: DataSourceDef): string[] {
  const dd = g.content.tuning.data;
  const s = g.state.data;
  const held = def.kind === 'optin' ? (s.optIn ? 1 : 0) : (s.licences[def.id] ?? 0);
  const year = yearOf(g.state, g.content);
  const when = def.kind === 'optin' ? dd?.optIn.when : def.when;
  const open = dd !== undefined && isUnlocked(g.state, dd.textUnlock) && def.fromYear <= year && (!when || g.check(when));
  const q = `quality ${def.quality.toFixed(2)}`;
  if (def.kind === 'licence') {
    return [String(held), `${fmt.rate('tokens', def.yieldPerYear ?? 0)} · ${fmt.rate('money', def.costPerYear ?? 0)} · ${q}`, 'Sign', `${fmt.moneyShort((def.costPerYear ?? 0) / 12)}/mo`, open ? '1' : '', open ? '1' : ''];
  }
  if (def.kind === 'oneoff') {
    const done = held >= (def.maxUnits ?? 1);
    const ready = open && !done && (g.state.resources[dd?.cash ?? 'cash'] ?? 0) >= (def.price ?? 0);
    return [String(held), `${tok(def.tokens ?? 0)} at once · ${q}`, done ? 'Bought' : 'Buy', fmt.moneyShort(def.price ?? 0), ready ? '1' : '', open || done ? '1' : ''];
  }
  if (def.kind === 'optin') return [String(held), `${fmt.pct(dd?.optIn.share ?? 0)} of served tokens · draws Heat · ${q}`, held ? '● On' : '○ Off', '', open ? '1' : '', open ? '1' : ''];
  if (def.kind === 'synthetic') {
    const teacher = bestTeacher(g);
    return ['0', `a training job on ${teacher ? teacher.name : 'a text model'} · ${fmt.pct(g.stat('data.synthShare'))} of the corpus`, 'Make', tok(SYNTH_TOKENS), open && teacher ? '1' : '', open ? '1' : ''];
  }
  return [String(held), def.description ?? '', '', '', '', ''];
}

function SourceRow({ def }: { def: DataSourceDef }) {
  const [held = '0', meta = '', label = '', price = '', ready = '', open = ''] = useView((g) => rowView(g, def), [def.id], shallowEq).value;
  const act = (): void => {
    if (def.kind === 'optin') command('data/setOptIn', { on: held === '0' });
    else if (def.kind === 'synthetic') {
      const teacher = bestTeacher(game());
      if (teacher) command('models/queueRun', { kind: 'synth', teacher: teacher.id, tokens: SYNTH_TOKENS });
    } else command('data/license', { source: def.id });
  };
  return (
    <li class={fl['row']} data-soon={open ? undefined : 'true'} data-testid={`source-${def.id}`}>
      <button type="button" class={fl['info']} onClick={() => select({ kind: 'stat', id: def.kind === 'licence' ? 'data.rate' : 'data.quality' })} aria-label={`${def.name}: details`}>
        <span class={fl['name']}>
          <span class={css['tagChip']} data-tag={def.tag ?? def.id} aria-hidden="true">
            {def.short}
          </span>
          {def.name}
          {(def.kind === 'licence' || def.kind === 'oneoff') && <span class={fl['count']}>×{held}</span>}
        </span>
        <span class={fl['meta']}>{meta}</span>
        {!open && label && <span class={fl['meta']}>not on offer yet</span>}
      </button>
      {label && (
        <span class={fl['actions']}>
          {def.kind === 'licence' && (
            <button type="button" class={`${k['btn']} ${fl['side']}`} disabled={held === '0'} onClick={() => command('data/cancel', { source: def.id })} aria-label={`Cancel one ${def.name} licence`}>
              Cancel
            </button>
          )}
          {def.kind === 'optin' ? (
            <button type="button" class={`${k['btn']} ${fl['toggle']} ${held !== '0' ? k['primary'] : ''}`} aria-pressed={held !== '0'} disabled={!open && held === '0'} onClick={act}>
              {label}
            </button>
          ) : (
            <button type="button" class={fl['buy']} data-ready={ready === '1'} disabled={label === 'Bought'} onClick={act} aria-label={`${label} ${def.name} for ${price}`}>
              <b>
                <span aria-hidden="true">{ready === '1' ? '✓' : '○'}</span> {label}
              </b>
              <span class={fl['price']}>{price}</span>
            </button>
          )}
        </span>
      )}
    </li>
  );
}

export function Sources() {
  const g = game();
  const ids = useView(
    (gm) => {
      const year = yearOf(gm.state, gm.content);
      const s = gm.state.data;
      return gm.content.dataSources
        .filter((d) => d.kind !== 'crawl' && d.kind !== 'public')
        .filter((d) => {
          if ((s.licences[d.id] ?? 0) > 0) return true;
          if (d.kind === 'optin') return s.optIn || gm.check(gm.content.tuning.data?.optIn.when ?? { always: true });
          return d.fromYear <= year + 1 && (!d.when || gm.check(d.when));
        })
        .map((d) => d.id);
    },
    [],
    shallowEq,
  ).value;
  return (
    <section class={k['card']} aria-label="Data sources">
      <div class={k['cardHead']}>
        <h3>Sources</h3>
        <span class={k['muted']}>licences bill every month</span>
      </div>
      {ids.length === 0 ? (
        <p class={fl['note']}>No one sells text data yet. Crawl the web.</p>
      ) : (
        <ul class={fl['list']}>
          {ids.flatMap((id) => {
            const def = g.content.byId.dataSources.get(id);
            return def ? [<SourceRow key={id} def={def} />] : [];
          })}
        </ul>
      )}
    </section>
  );
}
