/**
 * Research › Talent (GDD §3.6, §2.8): the headcount chart with morale, one
 * row per open role (heads, hires on the way, market salary, the next team
 * step, hire batches with their recruiting fee), and the engineer access dial
 * once it unlocks. Tapping a row explains its headcount; the buttons act.
 * [NEON] copy is placeholder.
 */
import type { StaffRoleDef } from '#engine/core/content.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { nextTeamStep } from '#engine/systems/research/formula.ts';
import { batchesFor, hireQuote, pendingHeads } from '#engine/systems/staff/formula.ts';
import type { Game } from '#engine/game.ts';
import { select } from '#ui/app/ui-state.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatTile } from '#ui/kit/StatTile.tsx';
import type { PanelComponents } from '../types.ts';
import { HeadChart } from './HeadChart.tsx';
import css from './talent.module.css';

const view = (g: Game) => ({ state: g.state, slice: g.state.staff, content: g.content, stat: (id: string) => g.stat(id) });

/** [heads, pending, next arrival label, salary/mo, team step line, ...per batch: size, fee, ready] */
function rowView(g: Game, def: StaffRoleDef): string[] {
  const s = g.state.staff;
  const pending = pendingHeads(s, def.id);
  const next = s.pending.filter((p) => p.role === def.id).reduce((d, p) => Math.min(d, p.readyDay), Infinity);
  const rules = g.content.tuning.staff;
  const batches = rules ? batchesFor(rules, g.state.time.era) : [1];
  const research = g.content.tuning.research;
  const step = def.id === 'research' && research ? nextTeamStep(research, s.roster.research) : null;
  const salary = hireQuote(view(g), def.id, 1).salary;
  const out = [String(s.roster[def.id]), String(pending), Number.isFinite(next) ? fmt.day(next, g.content) : '', fmt.rate('money', salary), step === null || !research ? '' : `+${fmt.pct(research.teamStep)} insight at ${step} researchers`];
  for (const n of batches) {
    const q = hireQuote(view(g), def.id, n);
    out.push(String(n), fmt.moneyShort(q.fee), q.reason ? '0' : '1');
  }
  return out;
}

function RoleRow({ def }: { def: StaffRoleDef }) {
  const [heads = '0', pending = '0', next = '', salary = '', step = '', ...batch] = useView((g) => rowView(g, def), [def.id], shallowEq).value;
  const buttons: [string, string, string][] = [];
  for (let i = 0; i + 2 < batch.length; i += 3) buttons.push([batch[i] ?? '1', batch[i + 1] ?? '', batch[i + 2] ?? '0']);
  const meta = [`${salary} each`, `${def.hireDays} days to join`, step].filter(Boolean).join(' · ');
  return (
    <li class={css['row']} data-testid={`role-${def.id}`}>
      <button type="button" class={css['info']} onClick={() => select({ kind: 'stat', id: def.countStat })} aria-label={`${def.name}: details`}>
        <span class={css['name']}>
          {def.name}
          <span class={css['count']}>×{heads}</span>
        </span>
        <span class={css['meta']}>{meta}</span>
        <span class={css['pending']}>{pending !== '0' ? `+${pending} joining ${next}` : '\u00A0'}</span>
      </button>
      <span class={css['actions']}>
        <button type="button" class={`${k['btn']} ${css['side']}`} disabled={heads === '0'} onClick={() => command('staff/layoff', { role: def.id, count: 1 })} aria-label={`Let one ${def.name} go`}>
          −1
        </button>
        {buttons.map(([n, fee, ready]) => (
          <button key={n} type="button" class={css['hire']} data-ready={ready === '1'} onClick={() => command('staff/hire', { role: def.id, count: Number(n) })} aria-label={`Hire ${n} ${def.name} for a ${fee} fee`}>
            <b>
              <span aria-hidden="true">{ready === '1' ? '✓' : '○'}</span> Hire{n === '1' ? '' : ` ×${n}`}
            </b>
            <span class={css['price']}>{fee}</span>
            <span class={css['sub']}>fee</span>
          </button>
        ))}
      </span>
    </li>
  );
}

function AccessDial() {
  const [open = '0', a = '0'] = useView((g) => {
    const rules = g.content.tuning.research;
    return [rules && isUnlocked(g.state, rules.access.unlock) ? '1' : '0', String(Math.round(g.state.research.access * 100))];
  }, [], shallowEq).value;
  if (open !== '1') return null;
  return (
    <section class={k['card']} aria-label="Engineer access">
      <div class={k['cardHead']}>
        <h3>Engineer access</h3>
        <span class={k['muted']}>Staff use the best model: faster research, more serving load, leak risk</span>
      </div>
      <div class={css['dial']}>
        <label class={css['range']}>
          <span>
            Access <b class={k['num']}>{fmt.pct(Number(a) / 100)}</b>
          </span>
          <input type="range" min={0} max={100} step={5} value={a} onInput={(e) => command('research/setAccess', { a: Number(e.currentTarget.value) / 100 })} />
        </label>
        <div class={css['tiles']}>
          <StatTile stat="research.mult" label="Research speed" />
          <StatTile stat="serve.internal" label="Serving load" />
          <StatTile stat="research.leakRate" label="Leak risk / yr" />
        </div>
      </div>
    </section>
  );
}

function Talent() {
  const g = game();
  const ids = useView(
    (gm) => gm.content.staff.filter((r) => isUnlocked(gm.state, r.unlock) || gm.state.staff.roster[r.id] > 0 || pendingHeads(gm.state.staff, r.id) > 0).map((r) => r.id),
    [],
    shallowEq,
  ).value;
  return (
    <>
      <section class={`${k['card']} ${css['hero']}`} aria-label="Team">
        <HeadChart />
        <div class={css['tiles']}>
          <StatTile stat="staff.total" label="Staff" />
          <StatTile stat="cost.payroll" label="Payroll" rate />
          <StatTile stat="staff.morale" label="Morale" />
          <StatTile stat="staff.moraleTarget" label="Heading to" />
          <StatTile stat="staff.attrition" label="Leaving / yr" />
        </div>
      </section>
      <section class={k['card']} aria-label="Roles">
        <div class={k['cardHead']}>
          <h3>Roles</h3>
          <StatTile stat="staff.talentIndex" label="Salary market" />
        </div>
        <ul class={css['list']}>
          {ids.flatMap((id) => {
            const def = g.content.byId.staff.get(id);
            return def ? [<RoleRow key={id} def={def} />] : [];
          })}
        </ul>
      </section>
      <AccessDial />
    </>
  );
}

export const panels: PanelComponents = { research_talent: Talent };
