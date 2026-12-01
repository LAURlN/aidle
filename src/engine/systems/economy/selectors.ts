/**
 * HUD-facing money selectors (direction.md §2b): net rate and runway.
 */
import type { Content } from '#engine/core/content.ts';

type StatFn = (id: string) => number;

/** Gross income minus every upkeep line, per second. */
export function netRate(content: Content, res: string, stat: StatFn): number {
  const def = content.byId.resources.get(res);
  if (!def) return 0;
  let net = def.rateStat ? stat(def.rateStat) : 0;
  for (const s of def.upkeepStats ?? []) net -= stat(s);
  return net;
}

/** Sim seconds until `amount` hits zero at `net` per second: Infinity when not burning, 0 when already ≤ 0. */
export function runwaySec(amount: number, net: number): number {
  if (net >= 0) return Infinity;
  return amount <= 0 ? 0 : amount / -net;
}
