/**
 * Closed-form geometric costs. Level k costs base × g^k, so buying n levels
 * from `owned` costs base × g^owned × (g^n − 1) / (g − 1).
 */
import type { CostSpec, Id } from './types.ts';

/** Total cost of the next `n` levels of one cost line. */
export function costOfN(spec: CostSpec, owned: number, n: number): number {
  if (n <= 0) return 0;
  const g = spec.growth ?? 1;
  if (g === 1) return spec.base * n;
  return (spec.base * g ** owned * (g ** n - 1)) / (g - 1);
}

/** Largest n with costOfN(spec, owned, n) ≤ budget. Never overspends. */
export function maxAffordable(spec: CostSpec, owned: number, budget: number): number {
  if (!(spec.base > 0)) return Infinity;
  if (!(budget > 0)) return 0;
  const g = spec.growth ?? 1;
  let n = g === 1 ? Math.floor(budget / spec.base) : Math.floor(Math.log((budget * (g - 1)) / (spec.base * g ** owned) + 1) / Math.log(g));
  if (!Number.isFinite(n) || n < 0) n = 0;
  // The log can land off either way through float error; settle exactly with
  // a galloping then binary search. Stepping by one never ends past 2^53,
  // where n + 1 === n, so the answer is capped at MAX_SAFE_INTEGER.
  const MAX = Number.MAX_SAFE_INTEGER;
  const fits = (k: number): boolean => costOfN(spec, owned, k) <= budget;
  n = Math.min(n, MAX);
  let lo: number; // fits(lo)
  let hi: number; // !fits(hi)
  if (fits(n)) {
    lo = n;
    for (let step = 1; ; step *= 2) {
      if (lo === MAX) return MAX;
      const k = Math.min(MAX, n + step);
      if (!fits(k)) {
        hi = k;
        break;
      }
      lo = k;
    }
  } else {
    hi = n;
    lo = 0;
    for (let step = 1; n - step > 0; step *= 2) {
      if (fits(n - step)) {
        lo = n - step;
        break;
      }
      hi = n - step;
    }
  }
  while (hi - lo > 1) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

export interface Price {
  res: Id;
  amount: number;
}

export function priceFor(specs: readonly CostSpec[], owned: number, n: number): Price[] {
  return specs.map((s) => ({ res: s.res, amount: costOfN(s, owned, n) }));
}

/** How many levels can be bought right now across every cost line, capped by `cap`. */
export function maxBuyable(specs: readonly CostSpec[], owned: number, have: (res: Id) => number, cap = Infinity): number {
  let n = cap;
  for (const s of specs) n = Math.min(n, maxAffordable(s, owned, have(s.res)));
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

/**
 * Seconds until every price line is affordable at the given net rates.
 * 0 when already affordable, Infinity when some line never gets there.
 */
export function etaSec(prices: readonly Price[], have: (res: Id) => number, rate: (res: Id) => number): number {
  let worst = 0;
  for (const p of prices) {
    const missing = p.amount - have(p.res);
    if (missing <= 0) continue;
    const r = rate(p.res);
    worst = Math.max(worst, r > 0 ? missing / r : Infinity);
  }
  return worst;
}
