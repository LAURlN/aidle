/**
 * View-model for buyable rows and the inspector: price for the chosen
 * quantity, affordability state and ETA, as primitives only.
 */
import { etaSec, maxBuyable, priceFor } from '#engine/core/cost.ts';
import type { Content } from '#engine/core/content.ts';
import type { ModSpec, Qty } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { netRate, perSimSec } from '#engine/systems/economy/selectors.ts';
import { fmt } from './fmt.ts';

/** Affordability, each with a non-colour cue in the row (ui-ux.md §5). */
export type BuyStatus = 'ready' | 'almost' | 'short' | 'maxed' | 'locked';

export interface BuyView {
  status: BuyStatus;
  owned: number;
  /** Levels the button buys (Max shows its count). */
  n: number;
  price: string;
  /** "" when affordable; else "in 2m 05s" at current net rates, or the shortfall ("need 40 Insight") when income can't get there. */
  eta: string;
  /** 0..1 share of the price the player already has (fills the "almost" button). */
  frac: number;
}

export function buyView(g: Game, id: string, q: Qty): BuyView {
  const def = g.content.byId.buyables.get(id);
  const s = g.state;
  const owned = s.owned[id] ?? 0;
  if (!def) return { status: 'locked', owned, n: 0, price: '', eta: '', frac: 0 };
  if (!isUnlocked(s, def.unlock)) return { status: 'locked', owned, n: 0, price: '', eta: '', frac: 0 };
  const room = (def.maxLevel ?? Infinity) - owned;
  if (room <= 0) return { status: 'maxed', owned, n: 0, price: '', eta: '', frac: 1 };

  const have = (res: string): number => s.resources[res] ?? 0;
  const n = q === 'max' ? Math.max(1, maxBuyable(def.cost, owned, have, room)) : Math.min(q, room);
  const prices = priceFor(def.cost, owned, n);
  let frac = 1;
  for (const p of prices) frac = Math.min(frac, p.amount > 0 ? Math.max(0, have(p.res)) / p.amount : 1);
  const label = (res: string, amount: number): string => {
    const r = g.content.byId.resources.get(res);
    return `${fmt.unit(r?.unit ?? 'count', amount)}${r?.unit === 'money' ? '' : ` ${r?.name ?? res}`}`;
  };
  const price = prices.map((p) => label(p.res, p.amount)).join(' + ');
  if (frac >= 1) return { status: 'ready', owned, n, price, eta: '', frac: 1 };
  const eta = etaSec(prices, have, (res) => perSimSec(netRate(g.content, res, (st) => g.stat(st)), s, g.content));
  let when = `in ${fmt.duration(eta)}`;
  if (!Number.isFinite(eta)) {
    const short = prices.find((p) => have(p.res) < p.amount);
    when = short ? `need ${label(short.res, short.amount - Math.max(0, have(short.res)))}` : '';
  }
  return { status: frac >= 0.5 ? 'almost' : 'short', owned, n, price, eta: when, frac };
}

export const sameBuyView = (a: BuyView, b: BuyView): boolean =>
  a.status === b.status && a.owned === b.owned && a.n === b.n && a.price === b.price && a.eta === b.eta && Math.abs(a.frac - b.frac) < 0.01;

/** "+0.5 Insight per second", "×1.5 Insight per second", per level when it scales. */
export function modText(spec: ModSpec, content: Content): string {
  const def = content.byId.stats.get(spec.stat);
  const name = def?.name ?? spec.stat;
  const unit = def?.unit ?? 'count';
  const v = spec.op === 'flat' ? `+${fmt.unit(unit, spec.value)}` : spec.op === 'inc' ? `+${fmt.pct(spec.value)}` : spec.op === 'mul' ? fmt.mult(spec.value) : `^${fmt.num(spec.value)}`;
  return `${v} ${name}`;
}
