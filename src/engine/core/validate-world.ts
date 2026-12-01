/**
 * Validation of the S8 content: board seats, remarks, notebook entries and
 * world tuning (gauges, incidents, the board, event outcomes). Called from
 * `validateContent`.
 */
import type { Content } from './content.ts';
import type { Cond } from './types.ts';

const ID_RE = /^[a-z][a-z0-9_]*$/;
/** Request flag an event choice sets to ask the world for an outcome (D18). */
const OUTCOME_REQ = 'req.world.outcome.';

export function validateWorld(c: Content, cond: (where: string, when: Cond) => void): string[] {
  const errors: string[] = [];
  const err = (where: string, msg: string): void => {
    errors.push(`${where}: ${msg}`);
  };
  const stat = (where: string, id: string): void => {
    if (!c.byId.stats.has(id)) err(where, `unknown stat "${id}"`);
  };
  for (const [kind, list] of [['boardSeats', c.boardSeats], ['remarks', c.remarks], ['notebook', c.notebook]] as const) {
    const seen = new Set<string>();
    for (const item of list) {
      if (seen.has(item.id)) err(kind, `duplicate id "${item.id}"`);
      seen.add(item.id);
      if (!ID_RE.test(item.id)) err(kind, `id "${item.id}" is not snake_case`);
    }
  }
  for (const b of c.boardSeats) for (const m of b.mods ?? []) stat(`boardSeat ${b.id}`, m.stat);
  for (const r of c.remarks) cond(`remark ${r.id}`, r.when);
  for (const n of c.notebook) if (n.when) cond(`notebook ${n.id}`, n.when);

  const w = c.tuning.world;
  const outcomeIds = new Set(w?.outcomes.map((o) => o.id) ?? []);
  // Every outcome an event asks for must exist.
  for (const e of c.events) {
    for (const ch of e.choices) {
      for (const ef of ch.effects) {
        if ('setFlag' in ef && ef.setFlag.startsWith(OUTCOME_REQ) && !outcomeIds.has(ef.setFlag.slice(OUTCOME_REQ.length))) err(`event ${e.id}/${ch.id}`, `unknown world outcome "${ef.setFlag.slice(OUTCOME_REQ.length)}"`);
      }
    }
  }
  if (!w) return errors;
  for (const id of [w.hype, w.heat, w.cash]) if (!c.byId.resources.has(id)) err('tuning.world', `unknown resource "${id}"`);
  for (const id of [w.hypeUnlock, w.board.unlock]) if (!c.byId.unlocks.has(id)) err('tuning.world', `unknown unlock "${id}"`);
  for (const id of [w.coverage.usedStat, w.coverage.needStat, w.incidents.exposureStat, ...(w.incidents.multStat ? [w.incidents.multStat] : []), w.incidents.capabilityStat, w.board.gapStat, w.leak.stat]) stat('tuning.world', id);
  if (!(w.gauges.max > 0) || !(w.gauges.hypeHalfLifeDays > 0) || !(w.gauges.heatHalfLifeDays > 0) || !(w.board.halfLifeDays > 0)) err('tuning.world', 'gauge max and half-lives must be > 0');
  if (!(w.board.promise.days > 0) || !(w.board.gapScale > 0)) err('tuning.world', 'promise days and gapScale must be > 0');
  if (w.incidents.severities.length === 0) err('tuning.world', 'needs at least one incident severity');
  for (const s of w.incidents.severities) if (!(s.weight >= 0)) err(`severity ${s.id}`, 'weight must be ≥ 0');
  const seenOutcome = new Set<string>();
  for (const o of w.outcomes) {
    const where = `outcome ${o.id}`;
    if (seenOutcome.has(o.id)) err('outcomes', `duplicate id "${o.id}"`);
    seenOutcome.add(o.id);
    if (!ID_RE.test(o.id)) err('outcomes', `id "${o.id}" is not snake_case`);
    if (o.otherwise && !outcomeIds.has(o.otherwise)) err(where, `unknown outcome "${o.otherwise}"`);
    if (o.chanceStat) stat(where, o.chanceStat);
    if (o.chance !== undefined && !(o.chance >= 0 && o.chance <= 1)) err(where, 'chance must be 0–1');
    if (o.ending && !c.byId.endings.has(o.ending)) err(where, `unknown ending "${o.ending}"`);
    if (o.spend && !c.byId.resources.has(o.spend.res)) err(where, `unknown resource "${o.spend.res}"`);
    if (o.ifSeat && !c.byId.boardSeats.has(o.ifSeat.seat)) err(where, `unknown board seat "${o.ifSeat.seat}"`);
    for (const m of o.mods ?? []) {
      stat(where, m.stat);
      if (!(m.days > 0)) err(where, 'timed modifiers need days > 0');
    }
  }
  return errors;
}
