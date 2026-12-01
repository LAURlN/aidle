/**
 * Condition DSL: evaluate, describe ("Requires: …") and progress (0..1).
 * All three stay in one file so a new condition kind can't be half-implemented.
 */
import { byUnit, duration } from '#shared/format/index.ts';
import type { Content } from './content.ts';
import type { CoreState } from './state.ts';
import type { Cond, Id } from './types.ts';

export interface CondCtx {
  readonly state: Readonly<CoreState>;
  readonly content: Content;
  stat(id: string): number;
}

const ratio = (have: number, need: number): number => (need <= 0 ? 1 : Math.max(0, Math.min(1, have / need)));

export function evaluate(c: Cond, ctx: CondCtx): boolean {
  if ('all' in c) return c.all.every((x) => evaluate(x, ctx));
  if ('any' in c) return c.any.some((x) => evaluate(x, ctx));
  if ('not' in c) return !evaluate(c.not, ctx);
  if ('always' in c) return true;
  if ('res' in c) return (ctx.state.resources[c.res] ?? 0) >= c.gte;
  if ('lifetime' in c) return (ctx.state.lifetime[c.lifetime] ?? 0) >= c.gte;
  if ('owned' in c) return (ctx.state.owned[c.owned] ?? 0) >= (c.gte ?? 1);
  if ('stat' in c) return 'lte' in c ? ctx.stat(c.stat) <= c.lte : ctx.stat(c.stat) >= c.gte;
  if ('flag' in c) {
    const v = ctx.state.flags[c.flag];
    return c.eq === undefined ? v !== undefined && v !== false : v === c.eq;
  }
  if ('unlocked' in c) return ctx.state.unlocks[c.unlocked] !== undefined;
  if ('since' in c) return ctx.state.time.simSec - (ctx.state.unlocks[c.since] ?? Infinity) >= c.sec;
  return ctx.state.time.simSec >= c.simSec;
}

/** 0..1 completion, for teaser progress bars. `all` takes the weakest part. */
export function progress(c: Cond, ctx: CondCtx): number {
  if ('all' in c) return c.all.length === 0 ? 1 : Math.min(...c.all.map((x) => progress(x, ctx)));
  if ('any' in c) return c.any.length === 0 ? 0 : Math.max(...c.any.map((x) => progress(x, ctx)));
  if ('res' in c) return ratio(ctx.state.resources[c.res] ?? 0, c.gte);
  if ('lifetime' in c) return ratio(ctx.state.lifetime[c.lifetime] ?? 0, c.gte);
  if ('owned' in c) return ratio(ctx.state.owned[c.owned] ?? 0, c.gte ?? 1);
  if ('stat' in c) return 'lte' in c ? (evaluate(c, ctx) ? 1 : 0) : ratio(ctx.stat(c.stat), c.gte);
  if ('since' in c) {
    const at = ctx.state.unlocks[c.since];
    return at === undefined ? 0 : ratio(ctx.state.time.simSec - at, c.sec);
  }
  if ('simSec' in c) return ratio(ctx.state.time.simSec, c.simSec);
  return evaluate(c, ctx) ? 1 : 0;
}

/** Player-facing requirement text, e.g. "500 Insight earned · 3 Grad Students". */
export function describe(c: Cond, content: Content): string {
  if ('all' in c) return c.all.map((x) => describe(x, content)).join(' · ');
  if ('any' in c) return c.any.map((x) => describe(x, content)).join(' or ');
  if ('not' in c) return `not (${describe(c.not, content)})`;
  if ('always' in c) return 'Available';
  if ('res' in c) {
    const r = content.byId.resources.get(c.res);
    return `${byUnit(r?.unit ?? 'count', c.gte)} ${r?.name ?? c.res}`;
  }
  if ('lifetime' in c) {
    const r = content.byId.resources.get(c.lifetime);
    return `${byUnit(r?.unit ?? 'count', c.gte)} ${r?.name ?? c.lifetime} earned`;
  }
  if ('owned' in c) return `${c.gte ?? 1} ${content.byId.buyables.get(c.owned)?.name ?? c.owned}`;
  if ('stat' in c) {
    const s = content.byId.stats.get(c.stat);
    const [op, v]: [string, number] = 'lte' in c ? ['≤', c.lte] : ['≥', c.gte];
    return `${s?.name ?? c.stat} ${op} ${byUnit(s?.unit ?? 'count', v)}`;
  }
  if ('flag' in c) {
    if (c.eq === undefined && c.flag.startsWith('research.')) {
      const paper = content.byId.research.get(c.flag.slice('research.'.length));
      if (paper) return `${paper.name.startsWith('The ') ? paper.name : `the ${paper.name}`} paper`;
    }
    return c.eq === undefined ? c.flag : `${c.flag} = ${String(c.eq)}`;
  }
  if ('unlocked' in c) return content.byId.unlocks.get(c.unlocked)?.name ?? c.unlocked;
  if ('since' in c) return `${duration(c.sec)} after ${content.byId.unlocks.get(c.since)?.name ?? c.since}`;
  return `${duration(c.simSec)} played`;
}

/** Short player-facing requirement for an unlock id, omitting schedule spacing timers (`since`). */
export function unlockRequirement(unlockId: Id | undefined, content: Content): string {
  const entry = unlockId === undefined ? undefined : content.byId.unlocks.get(unlockId);
  if (!entry) return '';
  const cond = entry.when;
  if ('all' in cond) {
    const main = cond.all.filter((x) => !('since' in x));
    if (main.length > 0) return describe(main.length === 1 ? main[0]! : { all: main }, content);
  }
  return describe(cond, content);
}
