/**
 * Infra › Fleet (GDD §3.3): the rack hall hero, deliveries, the card rows and
 * (once unlocked) the autopilot policy. [NEON] copy is placeholder.
 */
import { isUnlocked } from '#engine/core/unlocks.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatTile } from '#ui/kit/StatTile.tsx';
import type { PanelComponents } from '../types.ts';
import { Cards } from './Cards.tsx';
import css from './fleet.module.css';
import { RackHall } from './RackHall.tsx';

function Orders() {
  const flat = useView(
    (g) =>
      g.state.fleet.pending.flatMap((o) => {
        const name = g.content.byId.hardware.get(o.gen)?.name ?? o.gen;
        const late = o.arriveDay <= g.state.time.day;
        return [`${o.count} × ${name}`, late ? '⚠ waiting for power' : `arrives ${fmt.day(o.arriveDay, g.content)}`, late ? '1' : '0'];
      }),
    [],
    shallowEq,
  ).value;
  if (flat.length === 0) return null;
  const rows: string[][] = [];
  for (let i = 0; i + 2 < flat.length; i += 3) rows.push(flat.slice(i, i + 3));
  return (
    <section class={k['card']} aria-label="Deliveries">
      <div class={k['cardHead']}>
        <h3>On order</h3>
      </div>
      <ul class={`${css['list']} ${css['orders']}`}>
        {rows.map(([what, when, late], i) => (
          <li key={i}>
            <span>{what}</span>
            <span class={late === '1' ? css['warn'] : k['muted']}>{when}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const TARGETS = [0.7, 0.8, 0.9];
const BUDGETS = [0, 1e5, 1e6, 1e7, 1e8, 1e9];
const RETIRE = [0, 2, 3, 4];

function Autopilot() {
  const [open, on, target, budget, retire] = useView(
    (g) => {
      const fl = g.content.tuning.fleet;
      const ap = g.state.fleet.autopilot;
      return [fl !== undefined && isUnlocked(g.state, fl.autopilotUnlock), ap.on, ap.targetUtil, ap.budgetPerMo, ap.retireAfterGens];
    },
    [],
    shallowEq,
  ).value;
  if (!open) return null;
  const set = (p: { on?: boolean; targetUtil?: number; budgetPerMo?: number; retireAfterGens?: number }): void => {
    command('fleet/setAutopilot', p);
  };
  return (
    <section class={k['card']} aria-label="Autopilot">
      <div class={k['cardHead']}>
        <h3>Autopilot</h3>
        <span class={k['muted']}>orders cards within budget; only retires old cards once replaced</span>
      </div>
      <div class={css['policy']}>
        <button type="button" class={`${k['btn']} ${css['toggle']} ${on ? k['primary'] : ''}`} aria-pressed={Boolean(on)} onClick={() => set({ on: !on })}>
          {on ? '● On' : '○ Off'}
        </button>
        <label>
          Buy when busier than
          <select value={String(target)} onChange={(e) => set({ targetUtil: Number(e.currentTarget.value) })}>
            {TARGETS.map((t) => (
              <option key={t} value={String(t)}>
                {fmt.pct(t)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Budget per month
          <select value={String(budget)} onChange={(e) => set({ budgetPerMo: Number(e.currentTarget.value) })}>
            {BUDGETS.map((b) => (
              <option key={b} value={String(b)}>
                {b === 0 ? 'Nothing' : fmt.moneyShort(b)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Retire cards
          <select value={String(retire)} onChange={(e) => set({ retireAfterGens: Number(e.currentTarget.value) })}>
            {RETIRE.map((r) => (
              <option key={r} value={String(r)}>
                {r === 0 ? 'Never' : `${r} generations old`}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  );
}

function Fleet() {
  return (
    <>
      <section class={`${k['card']} ${css['hero']}`} aria-label="Rack hall">
        <RackHall />
        <div class={css['tiles']}>
          <StatTile stat="compute.flops" label="Compute" />
          <StatTile stat="compute.accelerators" label="Cards" />
          <StatTile stat="fleet.kw" label="Power used" />
          <StatTile stat="cost.hardware" label="Upkeep" rate />
          <StatTile stat="fleet.resale" label="Resale" />
        </div>
      </section>
      <Cards />
      <Orders />
      <Autopilot />
    </>
  );
}

export const panels: PanelComponents = { infra_fleet: Fleet };
