/** Research hub panels (demo content): grants, hardware and the salaried team. */
import { STAFF_ROLES, type StaffRole } from '#engine/core/types.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import { BuyList } from '#ui/kit/BuyList.tsx';
import k from '#ui/kit/kit.module.css';
import { StatTile } from '#ui/kit/StatTile.tsx';
import type { PanelComponents } from '../types.ts';
import css from '../panels.module.css';

function RoleRow({ role }: { role: StaffRole }) {
  const def = game().content.byId.staff.get(role);
  const [count, pending] = useView(
    (g) => [g.state.staff.roster[role], g.state.staff.pending.filter((p) => p.role === role).reduce((n, p) => n + p.count, 0)],
    [role],
    shallowEq,
  ).value;
  if (!def) return null;
  return (
    <li class={css['role']}>
      <div>
        <b>{def.name}</b>
        <span class={k['muted']}>
          {` ×${count ?? 0}`}
          {pending ? ` (+${pending} hiring)` : ''} · {fmt.rate('money', def.salary)} each
        </span>
      </div>
      <div class={css['roleActions']}>
        <button type="button" class={`${k['btn']} ${k['small']}`} disabled={!count} onClick={() => command('staff/layoff', { role, count: 1 })} aria-label={`Lay off one ${def.name}`}>
          −1
        </button>
        <button type="button" class={`${k['btn']} ${k['small']}`} onClick={() => command('staff/hire', { role, count: 1 })} aria-label={`Hire one ${def.name}`}>
          Hire
        </button>
      </div>
    </li>
  );
}

function Grants() {
  return (
    <>
      <BuyList panel="research_grants" title="Grants and hardware" />
      <section class={k['card']} aria-label="Team">
        <div class={k['cardHead']}>
          <h3>Team</h3>
          <StatTile stat="payroll.total" label="Payroll" rate />
        </div>
        <ul>
          {STAFF_ROLES.map((r) => (
            <RoleRow key={r} role={r} />
          ))}
        </ul>
      </section>
    </>
  );
}

export const panels: PanelComponents = { research_grants: Grants };
