/**
 * Bot strategies. A strategy looks at the real Game and issues real commands,
 * exactly like a player would through the UI.
 */
import { priceFor } from '#engine/core/cost.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { choiceBlocker } from '#engine/systems/events/resolve.ts';

export interface Strategy {
  name: string;
  /** Called at every bot check-in while the player is "present". */
  act(game: Game): void;
}

/**
 * Total production per second across resources. All resources count 1:1 —
 * a placeholder valuation until the GDD gives exchange rates.
 */
function income(game: Game, tapsPerSec: number): number {
  let total = 0;
  for (const r of game.content.resources) if (r.rateStat) total += game.stat(r.rateStat);
  for (const a of game.content.actions) for (const g of a.grants) total += tapsPerSec * game.stat(g.amountStat);
  return total;
}

/** Δincome from one more level, measured by trying it on the real stat table. */
function marginalIncome(game: Game, id: string, tapsPerSec: number): number {
  const before = income(game, tapsPerSec);
  game.state.owned[id] = (game.state.owned[id] ?? 0) + 1;
  game.markDirty();
  const after = income(game, tapsPerSec);
  game.state.owned[id] = (game.state.owned[id] ?? 1) - 1;
  game.markDirty();
  return after - before;
}

/**
 * Greedy ROI: buys whatever pays itself back fastest (cost / Δincome), one
 * level at a time, while it is affordable. Decisions take the first choice
 * that is currently possible.
 */
export function greedyRoi(tapsPerSec: number): Strategy {
  return {
    name: 'greedy-roi',
    act(game) {
      for (let guard = 0; guard < 500; guard++) {
        let best: { id: string; payback: number } | null = null;
        for (const b of game.content.buyables) {
          const owned = game.state.owned[b.id] ?? 0;
          if (!isUnlocked(game.state, b.unlock) || owned >= (b.maxLevel ?? Infinity)) continue;
          const cost = priceFor(b.cost, owned, 1).reduce((s, p) => s + p.amount, 0);
          const gain = marginalIncome(game, b.id, tapsPerSec);
          if (gain <= 0) continue;
          const payback = cost / gain;
          if (!best || payback < best.payback) best = { id: b.id, payback };
        }
        // Buy only the best option; if it's not affordable yet, save up for it.
        if (!best || !game.dispatch('economy/buy', { id: best.id, qty: 1 }).ok) break;
      }
      const ctx = game.cond();
      // Copy: choosing removes the card from the tray mid-iteration.
      for (const card of game.state.events.tray.slice()) {
        const def = game.content.byId.events.get(card.event);
        const choice = def?.choices.find((c) => choiceBlocker({ ...ctx, check: (x) => game.check(x) }, c) === null);
        if (choice) game.dispatch('events/choose', { cardId: card.cardId, choiceId: choice.id });
      }
    },
  };
}
