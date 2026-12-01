/**
 * The whole M1 unlock schedule (GDD §4): one row per entry, fired strictly in
 * `order` (D12). Orders are the GDD minute × 10.
 *
 * Spacing (GDD §4, §6): every row also waits `since` the row before it:
 * 40 s in the first 8 minutes, 240 s after; `x` rows (extensions of a known
 * system) wait 90 s. Ids are permanent: systems and content read them.
 *
 * Triggers follow the state of the field, not the calendar, where the GDD
 * allows it (owner answer #1); the year only sets the default pace.
 *
 * [NEON] every name and blurb in this file is a placeholder.
 */
import type { UnlockDef } from '#engine/core/content.ts';
import type { Cond } from '#engine/core/types.ts';

const EARLY = 40;
const LATE = 240;
const EXT = 90;
const after = (id: string, sec: number, ...when: Cond[]): Cond => ({ all: [{ since: id, sec }, ...when] });
const year = (gte: number): Cond => ({ stat: 'time.year', gte });
const flag = (f: string): Cond => ({ flag: f });

export const unlocks: UnlockDef[] = [
  // ── Hour 1 (GDD §4.1) ─────────────────────────────────────────────────────
  { id: 'train_runs', order: 4, name: 'Training runs', when: { all: [{ simSec: EARLY }, { lifetime: 'insight', gte: 8 }] }, target: { system: 'training' }, blurb: 'The GPU idles at night. Queue a 7-day run.' },
  { id: 'models_tab', order: 17, name: 'Models', when: after('train_runs', EARLY, { stat: 'models.count', gte: 1 }), target: { panel: 'lab_models' }, blurb: 'Your first model is done. Open its card.' },
  { id: 'infra_hub', order: 30, name: 'Infra', when: after('models_tab', 60), target: { hub: 'infra' }, blurb: 'A second card would halve run time.' },
  {
    id: 'research_hub',
    order: 70,
    name: 'Research',
    // GDD says 30 ✦; idle experiments alone earn that in ~2 minutes, so 100 ✦ lands it near 7:00 (tuned with the bot).
    when: after('infra_hub', EARLY, { lifetime: 'insight', gte: 100 }, { stat: 'compute.accelerators', gte: 2 }),
    target: { hub: 'research' },
    blurb: 'Your old advisor sent a preprint. Read your first paper.',
  },
  {
    id: 'market_hub',
    order: 120,
    name: 'Market',
    when: after('research_hub', LATE, { any: [year(2012.55), { stat: 'lab.bench.vision', gte: 17.5 }] }),
    target: { hub: 'market' },
    blurb: 'A photo-sharing startup wants to license your model.',
  },
  { id: 'talent', order: 180, name: 'Talent', when: after('market_hub', LATE, { lifetime: 'cash', gte: 15_000 }), target: { panel: 'research_talent' }, blurb: 'A grad student asked for a job. Hire your first researcher.' },
  {
    id: 'rivals_vision',
    order: 250,
    name: 'Rivals',
    when: after('talent', LATE, { any: [{ stat: 'lab.rank.vision', gte: 2 }, year(2013.3)] }),
    target: { panel: 'market_rivals' },
    blurb: 'Someone just beat your score. Check the leaderboard.',
  },
  { id: 'run_lengths', order: 320, name: 'Longer runs', when: after('rivals_vision', EXT, { stat: 'compute.accelerators', gte: 4 }), target: { system: 'run_lengths' }, blurb: 'Twice the days, twice the FLOP.' },
  { id: 'facilities', order: 400, name: 'Facilities', when: after('run_lengths', LATE, { stat: 'fleet.kwShare', gte: 0.9 }), target: { panel: 'infra_facilities' }, blurb: 'The breaker tripped. Lease an office.' },
  {
    id: 'decisions',
    order: 480,
    name: 'Decisions',
    when: after('facilities', LATE, { any: [{ lifetime: 'cash', gte: 300_000 }, { stat: 'lab.leadAreas', gte: 1 }, year(2014.6)] }),
    target: { system: 'decisions' },
    blurb: 'A bigger company wants a word.',
  },
  {
    id: 'world_hub',
    order: 560,
    name: 'World',
    when: after('decisions', LATE, { any: [{ stat: 'lab.c', gte: 19.2 }, { lifetime: 'cash', gte: 1_000_000 }, year(2015)] }),
    target: { hub: 'world' },
    blurb: 'People are talking about you.',
  },
  {
    id: 'fleet_gens',
    order: 650,
    name: 'Card generations',
    when: after('world_hub', EXT, { any: [{ stat: 'compute.accelerators', gte: 8 }, year(2015.5)] }),
    target: { system: 'fleet_gens' },
    blurb: 'Newer cards do more per watt. Sell the old ones.',
  },
  { id: 'cluster_scale', order: 780, name: 'Bigger clusters', immediate: true, when: flag('research.parallel_sgd'), target: { system: 'cluster_scale' }, blurb: 'Runs can span a whole colo cage now.' },
  // ── Hour 2: Era 2 ─────────────────────────────────────────────────────────
  {
    id: 'split',
    order: 950,
    name: 'The Split',
    when: {
      any: [
        flag('research.parallel_sgd'),
        after('fleet_gens', LATE, { stat: 'staff.research', gte: 3 }, { any: [{ unlocked: 'text_area' }, { stat: 'lab.c', gte: 20 }, year(2017.1)] }),
      ],
    },
    target: { panel: 'infra_compute' },
    blurb: 'Decide what the cluster works on.',
  },
  { id: 'text_area', order: 1050, name: 'Text', immediate: true, when: flag('research.transformer'), target: { panel: 'lab_data' }, blurb: 'Text runs are open in Lab › Training, and Lab › Data is ready to crawl tokens.' },
  { id: 'forecast', order: 1180, name: 'Forecast', immediate: true, when: flag('research.scaling_laws'), target: { system: 'forecast' }, blurb: 'A researcher plotted loss against compute. It is a straight line.' },
  // ── After two hours (GDD §4.2) ────────────────────────────────────────────
  { id: 'rivals_text', order: 1300, name: 'Text rivals', when: after('split', LATE, { stat: 'rival.best.text', gte: 1 }), target: { system: 'rivals_text' }, blurb: 'A rival shipped a text model.' },
  { id: 'sizes_focus', order: 1400, name: 'Model sizes', when: after('rivals_text', LATE, { stat: 'lab.bench.text', gte: 1 }, { stat: 'models.count', gte: 4 }), target: { system: 'sizes_focus' }, blurb: 'Nano, Mini, Pro and Ultra: smaller models are cheaper and faster to serve.' },
  {
    id: 'corpus_garden',
    order: 1520,
    name: 'Corpus Garden',
    immediate: true,
    when: flag('research.data_filtering'),
    target: { system: 'corpus_garden' },
    blurb: 'Put sources side by side in Lab › Data. Some mix well.',
  },
  {
    id: 'funding',
    order: 1650,
    name: 'Investors',
    when: after('text_area', LATE, { any: [{ stat: 'finance.runwayMo', lte: 18 }, { all: [{ stat: 'lab.bench.text', gte: 1 }, { stat: 'lab.benchGap.text', gte: 0 }] }] }),
    target: { system: 'funding' },
    blurb: 'An investor is on the phone.',
  },
  {
    id: 'launch_table',
    order: 1800,
    name: 'Launch Table',
    immediate: true,
    when: flag('research.few_shot'),
    target: { panel: 'market_products' },
    blurb: 'Developers keep asking for access. Launch APIs and specialist products in Market › Products.',
  },
  { id: 'pareto', order: 1950, name: 'Price and smarts', when: after('funding', EXT, { unlocked: 'launch_table' }, { any: [{ stat: 'rival.best.text', gte: 1 }, { stat: 'market.products', gte: 1 }] }), target: { system: 'pareto' }, blurb: 'See who is cheap and who is smart.' },
  {
    id: 'fleet_autopilot',
    order: 2050,
    name: 'Fleet autopilot',
    when: after('pareto', EXT, { any: [{ stat: 'compute.accelerators', gte: 64 }, { stat: 'market.products', gte: 1 }, year(2020.3)] }),
    target: { system: 'fleet_autopilot' },
    blurb: 'Set a target and a budget; infra orders the cards.',
  },
  {
    id: 'hype_debt',
    order: 2200,
    name: 'Hype Debt',
    when: after('fleet_autopilot', LATE, { stat: 'finance.rounds', gte: 1 }, { stat: 'finance.roundReady', gte: 1 }),
    target: { system: 'hype_debt' },
    blurb: 'Lead investors are pitching. Pick a valuation.',
  },
  { id: 'board', order: 2350, name: 'The board', when: after('hype_debt', LATE, { stat: 'board.seats', gte: 1 }), target: { panel: 'world_board' }, blurb: 'Your lead investor took a board seat.' },
  // ── Era 3 ─────────────────────────────────────────────────────────────────
  {
    id: 'rlhf',
    order: 2550,
    name: 'RLHF',
    immediate: true,
    when: flag('research.rlhf'),
    target: { system: 'rlhf' },
    blurb: 'A researcher showed a demo: the model follows instructions. Switch Plan a run in Lab › Training to Post-train (RL), or open a model card.',
  },
  { id: 'heat', order: 2680, name: 'Heat', when: after('board', LATE, { unlocked: 'rlhf' }, { stat: 'users.tokens', gte: 1e12 }), target: { panel: 'world_heat' }, blurb: 'The press has noticed you.' },
  {
    id: 'safety',
    order: 2830,
    name: 'Safety',
    when: {
      any: [
        flag('research.red_teaming'),
        after('heat', LATE, { any: [flag('world.seen.scandal'), { stat: 'users.tokens', gte: 5e12 }, year(2022.9)] }),
      ],
    },
    target: { system: 'safety' },
    blurb: 'A safety researcher wants to join.',
  },
  {
    id: 'distill',
    order: 3000,
    name: 'Distillation',
    immediate: true,
    when: flag('research.knowledge_distill'),
    target: { system: 'distill' },
    blurb: 'Shrink large models into fast, cheap students. Switch Plan a run in Lab › Training to Distil, or open a model card.',
  },
  { id: 'image_area', order: 3180, name: 'Image', immediate: true, when: flag('research.latent_diffusion'), target: { system: 'image_area' }, blurb: 'Image runs are open in Lab › Training.' },
  {
    id: 'run_autopilot',
    order: 3330,
    name: 'Run autopilot',
    immediate: true,
    when: flag('research.job_scheduler'),
    target: { system: 'run_autopilot' },
    blurb: 'Ops can run two training jobs at once and repeat your last run automatically.',
  },
  {
    id: 'engineer_access',
    order: 3450,
    name: 'Engineer access',
    immediate: true,
    when: flag('research.tool_use'),
    target: { system: 'engineer_access' },
    blurb: 'Engineers can use your best internal model to accelerate research. Set the access dial in Research.',
  },
  {
    id: 'rlvr',
    order: 3650,
    name: 'RLVR',
    immediate: true,
    when: flag('research.rlvr'),
    target: { system: 'rlvr' },
    blurb: 'Train on answers a program can check. Pick RLVR under Post-train (RL) in Lab › Training.',
  },
  { id: 'exchange', order: 3850, name: 'Exchange', when: after('split', EXT, { stat: 'split.idleDays', gte: 60 }), target: { panel: 'infra_exchange' }, blurb: 'Rent idle compute to others.' },
  {
    id: 'enterprise',
    order: 4000,
    name: 'Enterprise',
    immediate: true,
    when: flag('research.long_context'),
    target: { system: 'enterprise' },
    blurb: 'Enterprise buyers want long-context contracts. Launch Enterprise in Market › Products.',
  },
];
