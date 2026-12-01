/**
 * M1 bot players (GDD §6). One heuristic player with three temperaments:
 * - steady: the default. Trains back to back, buys cards and leases with a
 *   cash reserve, reads the cheapest paper it can, hires against runway,
 *   ships what the schedule opens, raises at fair terms, takes the default
 *   of every decision.
 * - rusher: maximises compute and borrows (thin reserve, stretch rounds).
 * - hoarder: a minimal fleet and high cash.
 *
 * Like any player it only issues real commands; a refused command is simply
 * skipped. Numbers here are heuristics, not tuning: tune content, not the bot.
 */
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { netRate } from '#engine/systems/economy/selectors.ts';
import type { Strategy } from './strategy.ts';

interface Style {
  name: string;
  /** Months of burn kept in the bank before buying hardware or hiring. */
  reserveMonths: number;
  /** Share of spare cash spent on cards per check-in. */
  cardShare: number;
  /** Hype Debt valuation multiple (1 = fair). */
  k: number;
  /** Researchers wanted = `perYear` × (year − 2012) + 1 (capped by cash). */
  researchersPerYear: number;
}

export const STYLES: Record<string, Style> = {
  steady: { name: 'steady', reserveMonths: 9, cardShare: 0.5, k: 1, researchersPerYear: 3 },
  rusher: { name: 'rusher', reserveMonths: 2, cardShare: 0.9, k: 1.5, researchersPerYear: 5 },
  hoarder: { name: 'hoarder', reserveMonths: 24, cardShare: 0.15, k: 0.8, researchersPerYear: 2 },
};

const ok = (g: Game, cmd: string, payload: unknown): boolean => (g.dispatch as (c: string, p: unknown) => { ok: boolean })(cmd, payload).ok;
const has = (g: Game, id: string): boolean => isUnlocked(g.state, id);
const stat = (g: Game, id: string): number => {
  const v = g.stat(id);
  return Number.isFinite(v) ? v : 0;
};

/** Cash we keep: `months` of net burn, at least $5k. */
function reserve(g: Game, months: number): number {
  const net = netRate(g.content, 'cash', (id) => g.stat(id));
  return Math.max(5_000, net < 0 ? (-net / 12) * months : 0);
}

function decide(g: Game): void {
  // Copy: choosing removes the card from the tray.
  for (const card of g.state.events.tray.slice()) {
    const def = g.content.byId.events.get(card.event);
    if (def) ok(g, 'events/choose', { cardId: card.cardId, choiceId: def.defaultChoice });
  }
}

function finance(g: Game, st: Style): void {
  if (!has(g, 'funding') || stat(g, 'finance.roundReady') < 1) return;
  const lead = g.state.finance.offeredLeads[0] ?? '';
  if (has(g, 'hype_debt')) {
    // Steady raises when the runway gets short; the rusher whenever a round is open.
    if (st.name === 'rusher' || stat(g, 'finance.runwayMo') < 24) ok(g, 'finance/raise', { k: st.k, dilution: 0.15, lead });
  } else ok(g, 'finance/acceptOffer', {});
}

function experiments(g: Game): void {
  if (has(g, 'split') || g.state.research.active.id) return;
  const offered = g.state.research.offered.flatMap((id) => {
    const def = g.content.byId.experiments.get(id);
    return def ? [def] : [];
  });
  if (offered.length === 0) return;
  // Before training runs open, pick the shortest card to unlock them on time; after that, best insight per day.
  const pick = !has(g, 'train_runs')
    ? offered.toSorted((a, b) => a.days - b.days)[0]
    : offered.toSorted((a, b) => b.insight / b.days - a.insight / a.days)[0];
  if (pick) ok(g, 'research/startExperiment', { id: pick.id });
}

function research(g: Game): void {
  if (!has(g, 'research_hub')) return;
  const open = g.content.research.filter((n) => !g.state.flags[`research.${n.id}`] && (n.prereqs ?? []).every((p) => g.state.flags[`research.${p}`]));
  for (const n of open.toSorted((a, b) => a.cost - b.cost)) if (!ok(g, 'research/buy', { node: n.id })) break;
}

function fleet(g: Game, st: Style): void {
  if (!has(g, 'infra_hub')) return;
  const year = stat(g, 'time.year');
  const cash = g.state.resources['cash'] ?? 0;
  // Room first: lease the next facility once power runs short.
  if (stat(g, 'fleet.kwShare') >= 0.8 && has(g, 'facilities')) {
    const leased = new Set(g.state.fleet.facilities.map((l) => l.tier));
    const next = g.content.facilities.filter((f) => !f.start && f.fromYear <= year && !leased.has(f.id)).toSorted((a, b) => a.kwCap - b.kwCap)[0];
    if (next && cash - reserve(g, st.reserveMonths) > next.setup + next.lease / 4) ok(g, 'fleet/lease', { tier: next.id });
  }
  const gen = g.content.hardware.filter((h) => h.fromYear <= year).at(-1);
  if (!gen) return;
  const spare = (cash - reserve(g, st.reserveMonths)) * st.cardShare;
  let n = Math.floor(spare / gen.price);
  // The second card is the first action the Infra hub offers (GDD §4.1): always worth it.
  if (n < 1 && stat(g, 'compute.accelerators') < 2 && cash > gen.price * 1.5) n = 1;
  for (; n >= 1; n = Math.floor(n / 2)) if (ok(g, 'fleet/buy', { gen: gen.id, n })) break;
}

function staff(g: Game, st: Style): void {
  if (!has(g, 'talent')) return;
  const cash = g.state.resources['cash'] ?? 0;
  if (cash < reserve(g, st.reserveMonths) * 1.5) return;
  const year = stat(g, 'time.year');
  const want = Math.floor(st.researchersPerYear * (year - 2012)) + 1;
  if (stat(g, 'staff.research') + stat(g, 'staff.pending') < want) ok(g, 'staff/hire', { role: 'research', count: 1 });
  if (has(g, 'split') && stat(g, 'fleet.coverage') < 1) ok(g, 'staff/hire', { role: 'infra', count: 1 });
  if (has(g, 'launch_table') && stat(g, 'staff.product') < 2 + stat(g, 'market.products')) ok(g, 'staff/hire', { role: 'product', count: 1 });
  if (has(g, 'safety') && stat(g, 'safety.coverage') < 0.6) ok(g, 'staff/hire', { role: 'safety', count: 1 });
}

function split(g: Game): void {
  if (!has(g, 'split')) return;
  const want = has(g, 'launch_table') && stat(g, 'market.products') > 0 ? 'balanced' : 'train_push';
  if (g.state.compute.preset !== want) ok(g, 'compute/setPreset', { id: want });
}

/** The best model in an area (highest bench), not distilled. */
const bestIn = (g: Game, area: string) => g.state.models.list.filter((m) => m.area === area && !m.retired && m.teacher === null).toSorted((a, b) => b.base.runC - a.base.runC)[0];

function training(g: Game): void {
  // Release any finished internal models so the bot competes on public boards and markets.
  for (const m of g.state.models.list) {
    if (!m.retired && m.internal) ok(g, 'models/release', { id: m.id });
  }
  if (!has(g, 'train_runs')) return;
  const textOpen = has(g, 'text_area');
  // Data: crawl whenever the waiting run is short and nothing is on the way.
  if (textOpen && stat(g, 'data.shortfall') > 0 && g.state.data.crawls.length === 0) ok(g, 'data/crawl', { share: 0.25 });
  // One run at a time in vision; with text open, keep one waiting so its data need shows.
  if (g.state.models.queue.length > (textOpen ? 1 : 0)) return;
  // Era 1 GPU choice: once we have a model and 2+ cards, leave the GPU free for a picked experiment when insight is needed for Research / first paper.
  if (!has(g, 'split') && stat(g, 'models.count') >= 1 && stat(g, 'compute.accelerators') >= 2 && stat(g, 'research.papers') < 1 && g.state.research.active.id) return;
  const text = bestIn(g, 'text');
  // Post-training and distillation once they open (one at a time, like a careful lab).
  if (text && has(g, 'rlhf') && !text.post.some((r) => r.method === 'rlhf') && ok(g, 'models/queueRun', { kind: 'rl', model: text.id, method: 'rlhf', intensity: 'standard' })) return;
  if (text && has(g, 'distill') && stat(g, 'models.distilled') < 1 && ok(g, 'models/queueRun', { kind: 'distill', teacher: text.id, size: 'mini' })) return;
  const lengths = g.content.tuning.models?.lengths.filter((l) => isUnlocked(g.state, l.unlock)) ?? [];
  const days = lengths.at(-1)?.days ?? 7;
  for (const area of textOpen ? ['text', 'vision'] : ['vision']) if (ok(g, 'models/queueRun', { kind: 'pretrain', area, days })) return;
}

function market(g: Game): void {
  if (!has(g, 'market_hub')) return;
  const live = (form: string): boolean => g.state.models.products.some((p) => p.form === form);
  if (!live('licence')) ok(g, 'models/launch', { form: 'licence' });
  if (!has(g, 'launch_table')) return;
  const text = bestIn(g, 'text');
  if (!text) return;
  if (!live('api')) ok(g, 'models/launch', { form: 'api', model: text.id, price: 'standard', announce: 'event' });
  if (!live('chat') && text.post.some((r) => r.method === 'rlhf')) ok(g, 'models/launch', { form: 'chat', model: text.id, price: 'standard', personality: 'balanced', announce: 'event' });
}

export function steady(style: Style = STYLES['steady']!): Strategy {
  return {
    name: style.name,
    act(g) {
      decide(g);
      finance(g, style);
      market(g);
      experiments(g);
      training(g);
      research(g);
      staff(g, style);
      fleet(g, style);
      split(g);
    },
  };
}
