/**
 * Money and rate selectors (direction.md §2b): gross income, upkeep, net rate
 * and runway. Rates are per in-game year (decisions D16); `perSimSec` converts
 * one for ETAs at the current era's speed.
 */
import { secPerYear } from '#engine/core/calendar.ts';
import type { Content, ResourceDef } from '#engine/core/content.ts';
import type { CoreState } from '#engine/core/state.ts';

type StatFn = (id: string) => number;

/** Σ income lines per in-game year (`rateStat` plus `incomeStats`). */
export function grossRate(def: ResourceDef, stat: StatFn): number {
  let v = def.rateStat ? stat(def.rateStat) : 0;
  for (const s of def.incomeStats ?? []) v += stat(s);
  return v;
}

/** Σ upkeep lines per in-game year. */
export function upkeepRate(def: ResourceDef, stat: StatFn): number {
  let v = 0;
  for (const s of def.upkeepStats ?? []) v += stat(s);
  return v;
}

/** Gross income minus every upkeep line, per in-game year. */
export function netRate(content: Content, res: string, stat: StatFn): number {
  const def = content.byId.resources.get(res);
  return def ? grossRate(def, stat) - upkeepRate(def, stat) : 0;
}

/** A per-year rate as per sim second at the era in force (for ETAs; eras change the speed). */
export function perSimSec(perYear: number, state: Readonly<CoreState>, content: Content): number {
  return perYear / secPerYear(state.time.era, content.pacing.calendar);
}

/** In-game months until `amount` hits zero at `netPerYear`: Infinity when not burning, 0 when already ≤ 0. */
export function runwayMonths(amount: number, netPerYear: number): number {
  if (netPerYear >= 0) return Infinity;
  return amount <= 0 ? 0 : amount / (-netPerYear / 12);
}
