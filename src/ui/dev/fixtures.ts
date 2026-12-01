/**
 * Named starting states for playtests, screenshots and e2e tests:
 * `?debug=1&fixture=<name>`. Built by running real commands on a fresh game
 * (not stored JSON), so they keep working as content changes. A fixture
 * session never writes to real storage.
 */
import type { Content } from '#engine/core/content.ts';
import { Game } from '#engine/game.ts';
import { worldAt } from '#engine/systems/models/formula.ts';

type Build = (g: Game) => void;

/** Small steps so unlock-schedule entries fire one at a time, in order. */
function settle(g: Game, seconds = 1): void {
  g.advance(seconds);
}

/** The first minute: a starter experiment finished, training runs just opened, nothing queued. */
function opening(g: Game): void {
  g.dispatch('research/startExperiment', { id: 'lr_sweep' });
  settle(g, 45);
}

/** A few minutes in: a starter experiment finished, training runs open, a vision run on the way. */
const early: Build = (g) => {
  opening(g);
  g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7 });
  settle(g, 10);
};

/** Research and World open, cash, a second card, a model and a first paper. */
const research: Build = (g) => {
  early(g);
  settle(g, 30);
  for (const id of ['models_tab', 'infra_hub', 'research_hub', 'market_hub', 'world_hub']) g.dispatch('debug/unlock', { id });
  g.dispatch('debug/grant', { res: 'cash', amount: 2000 });
  g.dispatch('fleet/buy', { gen: 'gpu_g1', n: 1 });
  g.dispatch('debug/grant', { res: 'insight', amount: 6000 });
  g.dispatch('research/buy', { node: 'relu_dropout' });
  settle(g, 120);
  g.dispatch('models/register', { name: 'Garage-1', area: 'vision', size: 'mini', focus: { reasoning: 1, speed: 1 }, runC: 17.7, dataTokens: 1.2e9 });
};

/** `research` plus an open decision card (the game auto-paused). */
const decision: Build = (g) => {
  research(g);
  g.state.clock.paused = false;
  g.state.clock.pauseReason = null;
  g.dispatch('events/fire', { id: 'ev_glyph_offer' });
};

const late: Build = (g) => {
  research(g);
  g.dispatch('debug/unlockAll', {});
  g.dispatch('debug/grant', { res: 'cash', amount: 2e5 });
  g.dispatch('debug/grant', { res: 'insight', amount: 5e7 });
  settle(g, 60);
};

/** Investors open, a round taken, a year of burn behind: the Finance chart, P&L and offer. */
const funding: Build = (g) => {
  research(g);
  g.dispatch('debug/unlock', { id: 'market_hub' });
  g.dispatch('debug/unlock', { id: 'funding' });
  g.dispatch('debug/mod', { stat: 'income.licensing', value: 60_000 });
  g.dispatch('debug/mod', { stat: 'cost.payroll', value: 180_000 });
  g.dispatch('debug/mod', { stat: 'fleet.resale', value: 40_000 });
  settle(g);
  g.dispatch('finance/acceptOffer', {});
  settle(g, 600);
};

/** Hype Debt open: the round builder with an open promise from a stretch round. */
const hype: Build = (g) => {
  funding(g);
  g.dispatch('debug/unlock', { id: 'hype_debt' });
  settle(g, 300);
  // From the second round on, a lead takes a board seat (S8).
  g.dispatch('finance/raise', { k: 1.5, dilution: 0.15, lead: g.state.finance.offeredLeads[0] ?? '' });
  settle(g, 300);
};

/** Past the credit line after the grace period: the urgent crisis card is open. */
const crisis: Build = (g) => {
  funding(g);
  g.dispatch('debug/grant', { res: 'cash', amount: -2.5e6 - (g.state.resources['cash'] ?? 0) });
  settle(g, 300);
};

/** The playthrough has ended in bankruptcy: the ending report. */
const ended: Build = (g) => {
  research(g);
  // Nothing left to fire-sell, so the crisis has no way out.
  g.dispatch('fleet/sell', { gen: 'gpu_g1', n: 'max' });
  g.dispatch('debug/unlock', { id: 'funding' });
  g.dispatch('debug/grant', { res: 'cash', amount: -1e8 });
  settle(g, 300);
};

/**
 * Infra in 2017: the Split live with a training job, an office and a cage,
 * a mixed fleet with some idle racks, cards on order and a lease being built.
 */
const infra: Build = (g) => {
  research(g);
  for (const id of ['infra_hub', 'facilities', 'split']) g.dispatch('debug/unlock', { id });
  g.dispatch('debug/grant', { res: 'cash', amount: 1.2e7 });
  g.dispatch('fleet/buy', { gen: 'gpu_g1', n: 'max' });
  settle(g, 20);
  g.state.time.day += 365 * 3.3; // to spring 2015: newer cards and a colo cage on offer
  g.dispatch('fleet/lease', { tier: 'office' });
  g.dispatch('fleet/lease', { tier: 'colo_cage' });
  settle(g, 200);
  g.dispatch('fleet/buy', { gen: 'gpu_g3', n: 120 });
  settle(g, 40);
  g.state.time.day += 365 * 1.9; // to early 2017
  g.dispatch('fleet/buy', { gen: 'gpu_p', n: 400 });
  g.dispatch('fleet/lease', { tier: 'colo_suite' });
  // Stand-ins for S3/S4 demand: the job can't use all of its slice, research is short of work.
  g.dispatch('debug/mod', { stat: 'train.demand', value: 1.6e15 });
  g.dispatch('debug/mod', { stat: 'research.demand', value: 1.2e14 });
  g.dispatch('compute/setPreset', { id: 'train_push' });
  settle(g, 160);
  g.dispatch('fleet/buy', { gen: 'gpu_p', n: 200 });
  settle(g, 1);
};

/** Fires unlock-schedule entries now, out of order (the dev panel's command). */
function open(g: Game, ...ids: string[]): void {
  for (const id of ids) g.dispatch('debug/unlock', { id });
}

/** A vision run past half way, with the forecast line on, a compute bump that beats it, and an experiment waiting for the GPU. */
const training: Build = (g) => {
  opening(g);
  g.dispatch('debug/unlock', { id: 'train_runs' });
  g.state.flags['research.scaling_laws'] = true;
  g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7 });
  const exp = g.state.research.offered[0];
  if (exp) g.dispatch('research/startExperiment', { id: exp });
  settle(g, 8);
  g.dispatch('debug/mod', { stat: 'compute.flops', value: 1.5e11 });
  settle(g, 5);
};

/** A small portfolio: a finished run with its report, a text base with RL layers, a distilled student. */
const portfolio: Build = (g) => {
  opening(g);
  g.dispatch('debug/unlock', { id: 'train_runs' });
  g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7 });
  settle(g, 25);
  g.dispatch('debug/unlock', { id: 'models_tab' });
  open(g, 'text_area', 'sizes_focus', 'rlhf', 'rlvr', 'distill');
  g.dispatch('models/register', { name: 'Chatterbox 1', area: 'text', size: 'ultra', focus: { reasoning: 2, creative: 1 }, runC: 20 });
  g.dispatch('debug/mod', { stat: 'compute.flops', value: 3e13 });
  const id = g.state.models.list.at(-1)?.id ?? '';
  for (const method of ['rlhf', 'rlhf', 'rlvr'] as const) {
    g.dispatch('models/queueRun', { kind: 'rl', model: id, method, intensity: 'heavy' });
    settle(g, 40);
  }
  g.dispatch('models/queueRun', { kind: 'distill', teacher: id, size: 'mini' });
  settle(g, 30);
  g.dispatch('models/queueRun', { kind: 'pretrain', area: 'text', days: 7, size: 'pro', focus: { coding: 3, reasoning: 1 } });
  settle(g, 2);
};

/**
 * Data in mid-2023: two crawls in, a third on its way, four licences and book
 * scans in the Corpus Garden (Code + Science and News + Forum combos), two
 * synthetic batches moved side by side with a weed, and a queued run short of tokens.
 */
const data: Build = (g) => {
  research(g);
  for (const id of ['text_area', 'corpus_garden']) g.dispatch('debug/unlock', { id });
  g.state.time.day += 365 * 11.4; // to mid-2023: every source is on offer
  g.dispatch('debug/grant', { res: 'cash', amount: 3e9 });
  g.dispatch('data/crawl', { share: 0.25 });
  g.dispatch('data/crawl', { share: 0.25 });
  settle(g, 240);
  for (const source of ['code_repos', 'science_licence', 'news_licence', 'forum_licence', 'book_scans']) g.dispatch('data/license', { source });
  // Stand-ins for S3/S4: the synthetic-data paper and two batches from a training job.
  g.state.flags['research.synthetic_data'] = true;
  for (let i = 0; i < 2; i++) {
    g.state.flags['req.data.synth'] = 1.5e11;
    settle(g);
  }
  const synth = g.state.data.garden.flatMap((p, i) => (p.source === 'synthetic' ? [i] : []));
  const [a = 0, b = 0] = synth;
  // Move the second batch next to the first, onto an empty cell if there is one.
  const near = [a - 4, a % 4 > 0 ? a - 1 : -1, a % 4 < 3 ? a + 1 : -1, a + 4].filter((i) => i >= 0 && i < 16);
  const next = near.find((i) => g.state.data.garden[i]?.source === '') ?? near[0] ?? a;
  if (b !== next) g.dispatch('data/move', { from: b, to: next });
  const weed = g.state.data.garden[next];
  if (weed) weed.weed = true;
  g.dispatch('debug/grant', { res: 'data_seen', amount: 4e12 });
  g.dispatch('debug/mod', { stat: 'train.dataNeed', value: 1.2e13 });
  g.dispatch('data/crawl', { share: 0.1 });
  settle(g, 2);
};

/**
 * Research and people (S3): two years of hiring with monthly history, papers
 * read (one ahead of its year), a layoff still fading, then 2017 with the
 * Split, infra staff and the engineer access dial open.
 */
const talent: Build = (g) => {
  research(g);
  for (const id of ['research_hub', 'talent']) g.dispatch('debug/unlock', { id });
  g.dispatch('debug/grant', { res: 'cash', amount: 4e7 });
  g.dispatch('debug/grant', { res: 'insight', amount: 4_000 });
  for (const node of ['relu_dropout', 'cuda_kernels', 'data_aug', 'multi_gpu', 'word_vectors', 'adam', 'attention']) g.dispatch('research/buy', { node });
  for (let month = 0; month < 30; month++) {
    g.dispatch('staff/hire', { role: 'research', count: 1 });
    settle(g, 90);
  }
  g.dispatch('staff/layoff', { role: 'research', count: 3 });
  settle(g, 180);
  g.state.time.day += 365 * 2.2; // to spring 2017
  for (const id of ['infra_hub', 'split', 'engineer_access']) g.dispatch('debug/unlock', { id });
  g.dispatch('debug/mod', { stat: 'lab.bestReal.text', value: 25.6 });
  g.dispatch('debug/mod', { stat: 'lab.c', value: 24 });
  g.dispatch('research/setAccess', { a: 0.3 });
  for (let i = 0; i < 4; i++) {
    g.dispatch('staff/hire', { role: 'infra', count: 1 });
    g.dispatch('staff/hire', { role: 'research', count: 5 });
    settle(g, 150);
  }
};

/**
 * The field in spring 2019 (S7): seven years of rival vision releases, the
 * first text rivals, your vision and text models just over the world standard,
 * and Market › Rivals with the price-and-smarts chart open.
 */
const rivals: Build = (g) => {
  early(g);
  // Let the starter vision run finish in 2012 before stepping through the years.
  settle(g, 20);
  open(g, 'market_hub', 'models_tab', 'text_area', 'rivals_vision', 'pareto');
  const w = (area: string, yr: number): number => worldAt(g.content.byId.worldStandard.get(area)?.points ?? [], yr);
  // Step across 2012–2019 so both your lab and rivals build a multi-year Frontier history.
  for (const [stepYrs, yr, name, delta] of [
    [1.8, 2013.8, 'Eyeball 2', -0.1],
    [2.0, 2015.8, 'Eyeball 4', 0.15],
    [1.7, 2017.5, 'Eyeball 5', 0.2],
  ] as const) {
    g.state.time.day += 365 * stepYrs;
    settle(g, 10);
    g.dispatch('models/register', { name, area: 'vision', size: 'pro', focus: { reasoning: 1 }, runC: w('vision', yr) + delta });
  }
  g.state.time.day += 365 * 1.8;
  settle(g, 30);
  g.dispatch('models/register', { name: 'Eyeball 6', area: 'vision', size: 'pro', focus: { reasoning: 1 }, runC: w('vision', 2019.3) + 0.4 });
  g.dispatch('models/register', { name: 'Chatterbox 2', area: 'text', size: 'ultra', focus: { reasoning: 2, creative: 1 }, runC: w('text', 2019.3) + 0.1 });
  settle(g, 2);
};

/**
 * Market › Products and Contracts (S6): the 2019 field from `rivals`, a fleet
 * of Datacenter V cards and the Split, the vision licence signed, a text
 * API on sale and a Mini ready to launch.
 */
const market: Build = (g) => {
  rivals(g);
  open(g, 'infra_hub', 'facilities', 'split', 'launch_table');
  g.dispatch('debug/grant', { res: 'cash', amount: 5e7 });
  g.dispatch('fleet/lease', { tier: 'colo_cage' });
  g.state.time.day += 62;
  settle(g, 5);
  g.dispatch('fleet/buy', { gen: 'gpu_v', n: 120 });
  g.dispatch('staff/hire', { role: 'product', count: 2 });
  g.state.time.day += 47;
  settle(g, 20);
  const text = g.state.models.list.find((m) => m.area === 'text');
  g.dispatch('models/launch', { form: 'licence' });
  if (text) g.dispatch('models/launch', { form: 'api', model: text.id, price: 'standard', announce: 'event' });
  // A cheaper Mini, not yet on sale, so the Launch Table opens on a live preview.
  if (text) g.dispatch('models/register', { name: 'Chatterbox 2 Mini', area: 'text', size: 'mini', teacher: text.id, focus: { reasoning: 1, speed: 2 } });
  settle(g, 20);
};

/**
 * The World hub with the board seated and Heat running (S8): a lead investor
 * on the board, months of incidents on the sparkline, their cards resolved.
 */
const world: Build = (g) => {
  hype(g);
  for (const id of ['world_hub', 'decisions', 'board', 'heat']) g.dispatch('debug/unlock', { id });
  for (const severity of ['embarrassment', 'scandal', 'embarrassment', 'breach', 'embarrassment']) {
    settle(g, 150);
    g.dispatch('world/incident', { severity });
  }
  settle(g, 60);
  // A copy: resolving a card removes it from the tray.
  for (const card of g.state.events.tray.slice()) {
    const def = g.content.byId.events.get(card.event);
    if (def) g.dispatch('events/choose', { cardId: card.cardId, choiceId: def.defaultChoice });
  }
  settle(g, 2);
};

export const FIXTURES: Record<string, Build> = { fresh: () => {}, early, research, decision, late, funding, hype, crisis, ended, infra, training, portfolio, data, talent, rivals, market, world };

export function buildFixture(name: string, content: Content, nowMs: number): Game | null {
  const build = FIXTURES[name];
  if (!build) return null;
  const g = Game.create(content, { seed: 42, nowMs });
  build(g);
  // Fixtures run starter jobs during setup; clear any setup-time review modal and its auto-pause.
  g.state.models.pendingReview = '';
  if (g.state.clock.paused && g.state.clock.pauseReason?.endsWith('finished') && g.state.events.tray.length === 0) {
    g.state.clock.paused = false;
    g.state.clock.pauseReason = null;
  }
  g.outbox.drain();
  return g;
}
