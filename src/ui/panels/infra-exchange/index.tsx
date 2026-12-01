/**
 * Infra › Exchange (GDD §2.4, §3.3, Era 3): rent idle compute to others at the
 * spot price. Income = idle FLOP/s ÷ 1e15 × 8,760 × spot × 0.5.
 * [NEON] copy is placeholder.
 */
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatTile } from '#ui/kit/StatTile.tsx';
import fl from '../infra-fleet/fleet.module.css';
import type { PanelComponents } from '../types.ts';

function Exchange() {
  const on = useView((g) => g.state.fleet.rentOut, []).value;
  const spot = useView((g) => `${fmt.unit('money', g.stat('fleet.spot'))} per PFLOP/s-hour`, []).value;
  return (
    <>
      <section class={`${k['card']} ${fl['hero']}`} aria-label="Rent out">
        <div class={`${fl['policy']} ${fl['flush']}`}>
          <button type="button" class={`${k['btn']} ${fl['wideToggle']} ${on ? k['primary'] : ''}`} aria-pressed={on} onClick={() => command('fleet/setRentOut', { on: !on })} data-testid="rent-out">
            {on ? '● Rent out idle compute: On' : '○ Rent out idle compute: Off'}
          </button>
          <span class={k['muted']}>{spot}. Buyers pay half the spot price for whatever sits idle.</span>
        </div>
        <div class={fl['tiles']}>
          <StatTile stat="fleet.spot" label="Spot price" />
          <StatTile stat="split.idle" label="Idle compute" />
          <StatTile stat="income.rental" label="Rental income" rate />
        </div>
      </section>
      <p class={`${k['card']} ${fl['note']}`}>Rented compute still counts as idle in the Split: it earns, but it trains nothing of yours.</p>
    </>
  );
}

export const panels: PanelComponents = { infra_exchange: Exchange };
