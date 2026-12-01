/**
 * Validation of the S7 content: rivals, benchmarks, the world standard and
 * rival tuning. Called from `validateContent`.
 */
import type { Content } from './content.ts';
import { AREAS, type Cond } from './types.ts';

const ID_RE = /^[a-z][a-z0-9_]*$/;

export function validateRivals(c: Content, cond: (where: string, when: Cond) => void): string[] {
  const errors: string[] = [];
  const err = (where: string, msg: string): void => {
    errors.push(`${where}: ${msg}`);
  };
  const isArea = (a: string): boolean => (AREAS as readonly string[]).includes(a);
  const axes = new Set(c.focus.map((f) => f.id));
  for (const [kind, list] of [['rivals', c.rivals], ['benchmarks', c.benchmarks], ['worldStandard', c.worldStandard]] as const) {
    const seen = new Set<string>();
    for (const item of list) {
      if (seen.has(item.id)) err(kind, `duplicate id "${item.id}"`);
      seen.add(item.id);
      if (!ID_RE.test(item.id)) err(kind, `id "${item.id}" is not snake_case`);
    }
  }
  for (const w of c.worldStandard) {
    if (!isArea(w.id)) err(`worldStandard ${w.id}`, 'unknown area');
    w.points.forEach(([x, y], i) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) err(`worldStandard ${w.id}`, 'points must be finite');
      if (i > 0 && !(x > (w.points[i - 1]?.[0] ?? -Infinity))) err(`worldStandard ${w.id}`, 'points must be sorted by year');
    });
  }
  for (const b of c.benchmarks) {
    const where = `benchmark ${b.id}`;
    if (!isArea(b.area)) err(where, `unknown area "${b.area}"`);
    if (axes.size > 0 && !axes.has(b.axis)) err(where, `unknown focus axis "${b.axis}"`);
    if (!(b.w > 0) || !Number.isFinite(b.mid) || !Number.isFinite(b.from)) err(where, 'needs w > 0 and finite mid and from');
  }
  for (const r of c.rivals) {
    const where = `rival ${r.id}`;
    if (r.areas.length === 0) err(where, 'needs at least one area');
    for (const a of r.areas) if (!isArea(a.area)) err(where, `unknown area "${a.area}"`);
    if (!(r.cadence > 0)) err(where, 'cadence must be > 0');
    if (!(r.sigma >= 0) || !(r.priceMult >= 0) || !(r.aggr >= 0 && r.aggr <= 1)) err(where, 'needs sigma ≥ 0, priceMult ≥ 0 and aggr in 0–1');
    for (const axis of Object.keys(r.focus ?? {})) if (!axes.has(axis)) err(where, `unknown focus axis "${axis}"`);
    if (r.distills) cond(where, r.distills.when);
  }
  const t = c.tuning.rivals;
  if (t) {
    if (!(t.keep >= 1) || !(t.indexSize >= 1)) err('tuning.rivals', 'keep and indexSize must be ≥ 1');
    if (!(t.firstRelease[0] >= 0 && t.firstRelease[1] >= t.firstRelease[0])) err('tuning.rivals', 'firstRelease must be [low, high] with 0 ≤ low ≤ high');
    if (!(t.cadenceJitter >= 0 && t.cadenceJitter < 1) || !(t.cadenceCut >= 0 && t.cadenceCut < 1)) err('tuning.rivals', 'cadenceJitter and cadenceCut must be in [0, 1)');
    if (!(t.priceDecay >= 0 && t.priceDecay < 1)) err('tuning.rivals', 'priceDecay must be in [0, 1)');
    for (const id of [t.gates.board, t.gates.pareto]) if (!c.byId.unlocks.has(id)) err('tuning.rivals', `unknown unlock "${id}"`);
    for (const e of t.eras) {
      if (!(e.era >= 2) || !isArea(e.area)) err('tuning.rivals', `era row ${e.era} needs era ≥ 2 and a known area`);
      if (e.when) cond(`tuning.rivals era ${e.era}`, e.when);
    }
  }
  return errors;
}
