/**
 * PLACEHOLDER content pack (M0). It exists only to exercise every foundation
 * feature end to end: tap action, geometric generator with buy-max, a stat with
 * an explained modifier stack, a teased-then-unlocked panel, the unlock
 * schedule, one decision, ticker lines and feed posts.
 *
 * Real game content arrives in M1 from the GDD and replaces this folder.
 * Text here is deliberately plain; the writers' room owns the final voice.
 */
import type { ContentPack } from '#engine/core/content.ts';
import { areas, focus, sizes, trainingInputs } from './models.ts';
import { events, feed, news } from './stories.ts';

export const pack: ContentPack = {
  id: 'demo',

  resources: [
    { id: 'insight', name: 'Insight', unit: 'count', rateStat: 'insight.rate', hud: 1 },
    { id: 'cash', name: 'Cash', unit: 'money', rateStat: 'cash.rate', hud: 2, reveal: { unlocked: 'research_hub' } },
    ...trainingInputs,
  ],

  stats: [
    { id: 'insight.rate', name: 'Insight per second', base: 0, unit: 'count', min: 0 },
    { id: 'cash.rate', name: 'Cash per second', base: 0, unit: 'money', min: 0 },
    { id: 'experiment.yield', name: 'Insight per experiment', base: 1, unit: 'count', min: 0 },
    { id: 'offline.capSec', name: 'Offline progress cap', base: 8 * 3600, unit: 'seconds', min: 0 },
  ],

  actions: [{ id: 'run_experiment', name: 'Run Experiment', panel: 'demo_bench', grants: [{ res: 'insight', amountStat: 'experiment.yield' }] }],

  buyables: [
    {
      id: 'grad_student',
      name: 'Grad Student',
      flavor: 'Placeholder generator. Works for pizza.',
      panel: 'demo_bench',
      cost: [{ res: 'insight', base: 10, growth: 1.15 }],
      mods: [{ stat: 'insight.rate', op: 'flat', value: 0.5 }],
      unlock: 'grad_students',
    },
    {
      id: 'coffee_machine',
      name: 'Coffee Machine',
      flavor: 'Placeholder upgrade. Multiplies everything the students do.',
      panel: 'demo_notebook',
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
      panel: 'demo_grants',
      cost: [{ res: 'insight', base: 40, growth: 1.2 }],
      mods: [{ stat: 'cash.rate', op: 'flat', value: 1 }],
    },
  ],

  unlocks: [
    { id: 'grad_students', order: 10, name: 'Hiring', when: { lifetime: 'insight', gte: 15 }, target: { system: 'demo_hiring' }, blurb: 'Hire a grad student to run experiments for you.' },
    { id: 'notebook', order: 20, name: 'Lab Notebook', when: { owned: 'grad_student', gte: 4 }, target: { panel: 'demo_notebook' }, blurb: 'See where your numbers come from.' },
    { id: 'research_hub', order: 30, name: 'Research', when: { lifetime: 'insight', gte: 2500 }, target: { hub: 'research' }, blurb: 'Grant writers turn insight into cash.' },
    { id: 'world_hub', order: 40, name: 'World', when: { lifetime: 'cash', gte: 3000 }, target: { hub: 'world' }, blurb: 'People are talking about you.' },
    { id: 'market_hub', order: 50, name: 'Market', when: { lifetime: 'cash', gte: 1e5 }, target: { hub: 'market' } },
    { id: 'infra_hub', order: 60, name: 'Infra', when: { lifetime: 'insight', gte: 1e8 }, target: { hub: 'infra' } },
  ],

  panels: [
    { id: 'demo_bench', hub: 'lab', order: 10, title: 'Bench' },
    { id: 'demo_notebook', hub: 'lab', order: 20, title: 'Notebook', unlock: 'notebook' },
    { id: 'demo_grants', hub: 'research', order: 10, title: 'Grants' },
    { id: 'demo_feed', hub: 'world', order: 10, title: 'Feed' },
  ],

  events,
  feed,
  news,
  areas,
  sizes,
  focus,
};
