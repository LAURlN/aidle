/**
 * Validation of the S3 content (research nodes, staff roles, research and
 * staff tuning). Called from `validateContent`.
 */
import type { Content } from './content.ts';
import type { Cond } from './types.ts';

const ID_RE = /^[a-z][a-z0-9_]*$/;

export function validatePeople(c: Content, cond: (where: string, x: Cond) => void): string[] {
  const errors: string[] = [];
  const err = (where: string, msg: string): void => {
    errors.push(`${where}: ${msg}`);
  };

  for (const [kind, list] of [
    ['research', c.research],
    ['researchTracks', c.researchTracks],
    ['experiments', c.experiments],
    ['staff', c.staff],
  ] as const) {
    const seen = new Set<string>();
    for (const item of list) {
      if (seen.has(item.id)) err(kind, `duplicate id "${item.id}"`);
      seen.add(item.id);
      if (!ID_RE.test(item.id)) err(kind, `id "${item.id}" is not snake_case`);
    }
  }

  for (const e of c.experiments) {
    const where = `experiment ${e.id}`;
    if (!(e.days > 0) || !Number.isFinite(e.days)) err(where, 'days must be > 0');
    if (!(e.insight > 0) || !Number.isFinite(e.insight)) err(where, 'insight must be > 0');
    if (e.when) cond(where, e.when);
  }

  for (const t of c.researchTracks) {
    const where = `researchTrack ${t.id}`;
    if (!(t.baseCost > 0) || !Number.isFinite(t.baseCost)) err(where, 'baseCost must be > 0');
    if (!(t.costGrowth > 1) || !Number.isFinite(t.costGrowth)) err(where, 'costGrowth must be > 1');
    if (t.unlock && !c.byId.unlocks.has(t.unlock)) err(where, `unknown unlock "${t.unlock}"`);
    if (t.mods.length === 0) err(where, 'needs at least one modifier');
    for (const m of t.mods) if (!c.byId.stats.has(m.stat)) err(where, `modifier targets unknown stat "${m.stat}"`);
  }

  for (const n of c.research) {
    const where = `research ${n.id}`;
    if (!(n.cost > 0) || !Number.isFinite(n.cost)) err(where, 'cost must be > 0');
    if (!Number.isFinite(n.hist)) err(where, 'hist must be a year');
    for (const p of n.prereqs ?? []) if (!c.byId.research.has(p)) err(where, `unknown prerequisite "${p}"`);
    for (const m of n.mods ?? []) if (!c.byId.stats.has(m.stat)) err(where, `modifier targets unknown stat "${m.stat}"`);
  }
  // The tree must be acyclic, or a paper could never open.
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (id: string, path: string[]): void => {
    const s = state.get(id);
    if (s === 'done') return;
    if (s === 'visiting') {
      err(`research ${id}`, `prerequisite cycle ${[...path, id].join(' → ')}`);
      return;
    }
    state.set(id, 'visiting');
    for (const p of c.byId.research.get(id)?.prereqs ?? []) if (c.byId.research.has(p)) visit(p, [...path, id]);
    state.set(id, 'done');
  };
  for (const n of c.research) visit(n.id, []);

  for (const s of c.staff) {
    if (!(s.salary >= 0)) err(`staff ${s.id}`, 'salary must be ≥ 0');
    if (!(s.hireDays >= 0)) err(`staff ${s.id}`, 'hireDays must be ≥ 0');
    // Role unlocks may name rows a later slice adds (launch_table, safety): an unknown id just keeps the role closed.
  }

  const r = c.tuning.research;
  if (r) {
    if (!c.byId.resources.has(r.insight)) err('tuning.research', `unknown resource "${r.insight}"`);
    for (const id of [r.hubUnlock, r.access.unlock]) if (!c.byId.unlocks.has(id)) err('tuning.research', `unknown unlock "${id}"`);
    if (!(r.earlyCostGrowth >= 1)) err('tuning.research', 'earlyCostGrowth must be ≥ 1');
    if (!(r.access.width > 0)) err('tuning.research', 'access.width must be > 0');
  }
  const st = c.tuning.staff;
  if (st) {
    if (!c.byId.resources.has(st.cash)) err('tuning.staff', `unknown resource "${st.cash}"`);
    if (!c.byId.curves.has(st.needCurve)) err('tuning.staff', `unknown curve "${st.needCurve}"`);
    if (!(st.morale.halfLifeDays > 0) || !(st.morale.layoffDays > 0)) err('tuning.staff', 'morale half-life and layoff days must be > 0');
    if (st.batchByEra.length === 0 || st.batchByEra.some((b) => b.length === 0 || b.some((n) => !(n >= 1)))) err('tuning.staff', 'every era needs hire batches ≥ 1');
  }
  return errors;
}
