/**
 * Infra › Facilities (GDD §3.3, §5.2): the power meter hero (used, on order
 * and being built against capacity) and one row per lease tier. Tapping a row
 * explains the power capacity; the buttons lease and release.
 * [NEON] copy is placeholder.
 */
import type { FacilityDef } from '#engine/core/content.ts';
import { capKw, installedKw, leasesOf, leaseTerms, pendingKw, yearOf } from '#engine/systems/fleet/formula.ts';
import { canSpend } from '#engine/systems/fleet/quote.ts';
import type { Game } from '#engine/game.ts';
import { select } from '#ui/app/ui-state.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatTile } from '#ui/kit/StatTile.tsx';
import { quoteView } from '../infra-fleet/Cards.tsx';
import fl from '../infra-fleet/fleet.module.css';
import type { PanelComponents } from '../types.ts';
import css from './facilities.module.css';

const kw = (x: number): string => fmt.unit('kw', x);

function PowerMeter() {
  const [used, pending, cap, building] = useView(
    (g) => {
      const s = g.state.fleet;
      const ready = capKw(s, g.content);
      return [installedKw(s, g.content), pendingKw(s, g.content), ready, capKw(s, g.content, true) - ready];
    },
    [],
    shallowEq,
  ).value;
  const total = Math.max(1e-9, (cap ?? 0) + (building ?? 0));
  const w = (x = 0): string => `${Math.min(100, (100 * x) / total)}%`;
  const share = (cap ?? 0) > 0 ? (used ?? 0) / (cap ?? 1) : 0;
  return (
    <figure class={css['meter']}>
      {/* The caption below says everything the bar shows. */}
      <div class={css['bar']} aria-hidden="true">
        <span class={css['ready']} style={{ width: w(cap) }} />
        <span class={css['used']} style={{ width: w(used) }} />
        <span class={css['pending']} style={{ left: w(used), width: w(pending) }} />
      </div>
      <figcaption class={css['caption']}>
        <b class={k['num']}>
          {kw(used ?? 0)} of {kw(cap ?? 0)}
        </b>
        <span>{share >= 0.9 ? '⚠' : '●'} {fmt.pct(share)} used</span>
        {(pending ?? 0) > 0 && <span>▭ {kw(pending ?? 0)} on order</span>}
        {(building ?? 0) > 0 && <span>┄ {kw(building ?? 0)} being built</span>}
      </figcaption>
    </figure>
  );
}

function rowView(g: Game, def: FacilityDef): string[] {
  const rules = g.content.tuning.fleet;
  const s = g.state.fleet;
  const held = s.facilities.filter((f) => f.tier === def.id);
  const ready = held.filter((f) => f.ready).length;
  const building = held.filter((f) => !f.ready).map((f) => f.readyDay);
  const next = rules ? leaseTerms(def, rules, leasesOf(s, def.id)) : { lease: 0, setup: 0 };
  const afford = rules ? canSpend(quoteView(g), rules, next.setup) : false;
  const meta = [kw(def.kwCap), def.lease > 0 ? `${held.length > 0 ? 'next lease ' : ''}${fmt.rate('money', next.lease)} rent` : 'no rent', `PUE ${def.pue.toFixed(2)}`, def.leadDays > 0 ? `${def.leadDays} d to build` : ''].filter(Boolean).join(' · ');
  const soon = building.length > 0 ? `ready ${fmt.day(Math.min(...building), g.content)}` : '';
  return [String(ready), String(building.length), meta, fmt.moneyShort(next.setup), afford ? '1' : '0', soon, String(yearOf(g.state, g.content) >= def.fromYear)];
}

function LeaseRow({ def }: { def: FacilityDef }) {
  const [ready = '0', building = '0', meta = '', setup = '', afford = '0', soon = '', open = 'false'] = useView((g) => rowView(g, def), [def.id], shallowEq).value;
  const held = Number(ready) + Number(building);
  return (
    <li class={fl['row']} data-testid={`facility-${def.id}`}>
      <button type="button" class={fl['info']} onClick={() => select({ kind: 'stat', id: 'facility.kwCap' })} aria-label={`${def.name}: details`}>
        <span class={fl['name']}>
          {def.name}
          <span class={fl['count']}>
            ×{ready}
            {building !== '0' && ` +${building} building`}
          </span>
        </span>
        <span class={fl['meta']}>{meta}</span>
        {soon && <span class={fl['meta']}>{soon}</span>}
      </button>
      {!def.start && (
        <span class={fl['actions']}>
          {held > 0 && (
            <button type="button" class={`${k['btn']} ${fl['side']}`} onClick={() => command('fleet/release', { tier: def.id })} aria-label={`End a ${def.name} lease`}>
              End
            </button>
          )}
          <button type="button" class={fl['buy']} data-ready={afford === '1' && open === 'true'} onClick={() => command('fleet/lease', { tier: def.id })} aria-label={`Lease a ${def.name} for ${setup} setup`}>
            <b>
              <span aria-hidden="true">{afford === '1' ? '✓' : '○'}</span> Lease
            </b>
            <span class={fl['price']}>{setup}</span>
            <span class={fl['sub']}>{open === 'true' ? 'setup fee' : 'not available yet'}</span>
          </button>
        </span>
      )}
    </li>
  );
}

function Facilities() {
  const g = game();
  const ids = useView(
    (gm) => {
      const year = yearOf(gm.state, gm.content);
      const held = new Set(gm.state.fleet.facilities.map((f) => f.tier));
      return gm.content.facilities.filter((f) => held.has(f.id) || f.fromYear <= year + 1).map((f) => f.id);
    },
    [],
    shallowEq,
  ).value;
  return (
    <>
      <section class={`${k['card']} ${fl['hero']}`} aria-label="Power">
        <PowerMeter />
        <div class={fl['tiles']}>
          <StatTile stat="facility.kwCap" label="Capacity" />
          <StatTile stat="cost.facilities" label="Rent" rate />
          <StatTile stat="cost.hardware" label="Power and upkeep" rate />
        </div>
      </section>
      <section class={k['card']} aria-label="Leases">
        <div class={k['cardHead']}>
          <h3>Leases</h3>
          <span class={k['muted']}>each extra lease of a kind costs 15 % more</span>
        </div>
        <ul class={fl['list']}>
          {ids.flatMap((id) => {
            const def = g.content.byId.facilities.get(id);
            return def ? [<LeaseRow key={id} def={def} />] : [];
          })}
        </ul>
      </section>
    </>
  );
}

export const panels: PanelComponents = { infra_facilities: Facilities };
