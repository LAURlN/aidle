/**
 * A small generic content pack for ENGINE tests, not game content: a tap
 * action, a geometric generator with buy-max, an upgrade, a stat with an
 * explained modifier stack, a teased panel, an unlock chain, one decision,
 * ticker lines and feed posts. It was the M0 demo pack; the game stopped
 * shipping it in S8. Engine tests merge it with `pacing` to cover core
 * features the M1 content doesn't use (buyables, generators).
 *
 * Rates are per in-game year (decisions D16): `Y` sim seconds per year in Era 1.
 */
import type { ContentPack } from '#engine/core/content.ts';
import { economyStats } from './economy.ts';
import { trainingInputs } from './models.ts';
import { events, feed, news } from './stories.ts';

/** Sim seconds per in-game year in Era 1: converts the M0 per-second numbers. */
const Y = 1080;

export const pack: ContentPack = {
  id: 'basic',

  resources: [
    { id: 'insight', name: 'Insight', unit: 'count', rateStat: 'insight.rate', hud: 1 },
    ...trainingInputs,
  ],

  stats: [
    { id: 'insight.rate', name: 'Insight per year', base: 0, unit: 'count', min: 0 },
    { id: 'experiment.yield', name: 'Insight per experiment', base: 1, unit: 'count', min: 0 },
    ...economyStats,
  ],

  actions: [{ id: 'run_experiment', name: 'Run Experiment', panel: 'lab_training', grants: [{ res: 'insight', amountStat: 'experiment.yield' }] }],

  buyables: [
    {
      id: 'grad_student',
      name: 'Grad Student',
      flavor: 'Placeholder generator. Works for pizza.',
      panel: 'lab_training',
      cost: [{ res: 'insight', base: 10, growth: 1.15 }],
      mods: [{ stat: 'insight.rate', op: 'flat', value: 0.5 * Y }],
      unlock: 'grad_students',
    },
    {
      id: 'coffee_machine',
      name: 'Coffee Machine',
      flavor: 'Placeholder upgrade. Multiplies everything the students do.',
      panel: 'lab_training',
      cost: [{ res: 'insight', base: 60, growth: 4 }],
      maxLevel: 3,
      mods: [
        { stat: 'insight.rate', op: 'mul', value: 1.5 },
        { stat: 'experiment.yield', op: 'flat', value: 1 },
      ],
    },
    {
      id: 'grant_writer',
      name: 'Grant Writer',
      flavor: 'Placeholder generator. Turns insight into money, on paper.',
      panel: 'research_grants',
      cost: [{ res: 'insight', base: 40, growth: 1.2 }],
      mods: [{ stat: 'income.licensing', op: 'flat', value: 1 * Y }],
    },
    {
      id: 'gpu_rig',
      name: 'GPU Rig',
      flavor: 'Placeholder hardware. Fast, loud, and it bills you every second.',
      panel: 'research_grants',
      cost: [{ res: 'cash', base: 25, growth: 1.15 }],
      mods: [
        { stat: 'insight.rate', op: 'flat', value: 3 * Y },
        { stat: 'compute.flops', op: 'flat', value: 1e12 },
        { stat: 'cost.hardware', op: 'flat', value: 0.6 * Y },
      ],
    },
  ],

  unlocks: [
    { id: 'grad_students', order: 10, name: 'Hiring', when: { lifetime: 'insight', gte: 15 }, target: { system: 'demo_hiring' }, blurb: 'Hire a grad student to run experiments for you.' },
    // GDD §4.1 row 3:00 (S2): a minute after the Models tab (m1/models.ts). S8 rewrites this schedule.
    { id: 'infra_hub', order: 25, name: 'Infra', when: { since: 'models_tab', sec: 60 }, target: { hub: 'infra' }, blurb: 'A second card halves run time.' },
    { id: 'research_hub', order: 30, name: 'Research', when: { all: [{ lifetime: 'insight', gte: 2500 }, { since: 'infra_hub', sec: 40 }] }, target: { hub: 'research' }, blurb: 'Grant writers turn insight into cash.' },
    { id: 'world_hub', order: 40, name: 'World', when: { lifetime: 'cash', gte: 1200 }, target: { hub: 'world' }, blurb: 'People are talking about you.' },
    { id: 'market_hub', order: 50, name: 'Market', when: { lifetime: 'cash', gte: 1e5 }, target: { hub: 'market' } },
    { id: 'evals_tab', order: 70, name: 'Evals', when: { lifetime: 'insight', gte: 1e10 }, target: { panel: 'lab_evals' } },
  ],

  panels: [
    // Frontier, Training and Models moved to the m1 pack (S4); Evals stays here until a later milestone.
    { id: 'lab_evals', hub: 'lab', order: 40, title: 'Evals', unlock: 'evals_tab' },
    { id: 'research_grants', hub: 'research', order: 10, title: 'Grants' },
    { id: 'world_feed', hub: 'world', order: 10, title: 'Feed' },
  ],

  events,
  feed,
  news,
};

/**
 * The parts of `pack` that don't collide with the M1 game content: the
 * buyables, the Grants panel, the hiring row, one decision, feed and ticker.
 * Merge them with M1 through `withGame` (with-game.ts).
 */
export const extras: ContentPack = {
  id: 'basic_extras',
  buyables: pack.buyables ?? [],
  unlocks: (pack.unlocks ?? []).filter((u) => u.id === 'grad_students'),
  panels: (pack.panels ?? []).filter((p) => p.id === 'research_grants'),
  events,
  feed,
  news,
};
