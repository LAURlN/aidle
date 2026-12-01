/**
 * Bot strategies. A strategy looks at the real Game and issues real commands,
 * exactly like a player would through the UI.
 */
import { etaSec, priceFor } from '#engine/core/cost.ts';
import { hubLock, isUnlocked, panelLock } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { choiceBlocker } from '#engine/systems/events/resolve.ts';
import { netRate, perSimSec } from '#engine/systems/economy/selectors.ts';

export interface Strategy {
  name: string;
  /** Called at every bot check-in while the player is "present". */
  act(game: Game): void;
}

/**
 * Net production per second across resources (income minus upkeep). All
 * resources count 1:1, a placeholder valuation until the GDD gives exchange rates.
 */
function income(game: Game, tapsPerSec: number): number {
  let total = 0;
  const stat = (id: string): number => game.stat(id);
  for (const r of game.content.resources) total += perSimSec(netRate(game.content, r.id, stat), game.state, game.content);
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

/** What a player could see and click: unlocked, in an open panel of an open hub. */
function visible(game: Game, panelId: string, unlock: string | undefined): boolean {
  const panel = game.content.byId.panels.get(panelId);
  const ctx = game.cond();
  return isUnlocked(game.state, unlock) && !!panel && panelLock(panel, ctx).status === 'open' && hubLock(panel.hub, ctx).status === 'open';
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
          if (!visible(game, b.panel, b.unlock) || owned >= (b.maxLevel ?? Infinity)) continue;
          const prices = priceFor(b.cost, owned, 1);
          const gain = marginalIncome(game, b.id, tapsPerSec);
          // Time to afford counts too, so the bot never waits on a currency it isn't earning.
          const wait = etaSec(prices, (r) => game.state.resources[r] ?? 0, (r) => perSimSec(netRate(game.content, r, (id) => game.stat(id)), game.state, game.content));
          if (gain <= 0 || !Number.isFinite(wait)) continue;
          const payback = wait + prices.reduce((sum, p) => sum + p.amount, 0) / gain;
          if (!best || payback < best.payback) best = { id: b.id, payback };
        }
        // Buy only the best option; if it's not affordable yet, save up for it.
        if (!best || !game.dispatch('economy/buy', { id: best.id, qty: 1 }).ok) break;
      }
      // Keep the GPU busy: queue the longest open vision run when nothing is training (S8 tunes this).
      const lengths = game.content.tuning.models?.lengths.filter((l) => isUnlocked(game.state, l.unlock)) ?? [];
      const days = lengths.at(-1)?.days;
      if (days !== undefined && game.state.models.queue.length === 0) game.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days });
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
