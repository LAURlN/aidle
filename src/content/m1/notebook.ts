/**
 * Lab Notebook entries (GDD §5.11). An entry unlocks for good, across
 * playthroughs, the first time its concept appears. `<Term id>` in the UI opens it.
 *
 * [NEON] every title and text in this file is a placeholder.
 */
import type { NotebookDef } from '#engine/core/content.ts';
import type { Cond } from '#engine/core/types.ts';

const u = (id: string): Cond => ({ unlocked: id });
const f = (flag: string): Cond => ({ flag });

export const notebook: NotebookDef[] = [
  { id: 'experiment', title: 'Experiments', text: 'Small tests that earn Insight.' },
  { id: 'insight', title: 'Insight', text: 'What the lab has learned. Spend it on papers.' },
  { id: 'training_run', title: 'Training runs', text: 'Compute × days turns into a model.', when: u('train_runs') },
  { id: 'c_number', title: 'C', text: 'Log10 of the effective training compute. Higher is smarter.', when: u('models_tab') },
  { id: 'loss_curve', title: 'Loss curve', text: 'How wrong the model is, falling as it trains.', when: u('train_runs') },
  { id: 'world_bar', title: 'The bar', text: 'What the field ships. Beat it to lead.', when: u('models_tab') },
  { id: 'accelerator', title: 'Accelerators', text: 'Cards that do the maths. More cards, faster runs.', when: u('infra_hub') },
  { id: 'mfu', title: 'MFU', text: 'Share of peak FLOP the run really uses.', when: u('infra_hub') },
  { id: 'paper', title: 'Papers', text: 'Ideas bought with Insight. Each one changes a number.', when: u('research_hub') },
  { id: 'algo_eff', title: 'Algorithmic efficiency', text: 'Better methods get more C from the same compute.', when: u('research_hub') },
  { id: 'licensing', title: 'Licensing', text: 'Others pay to use your model.', when: u('market_hub') },
  { id: 'salary', title: 'Salaries', text: 'Paid all the time, busy or not.', when: u('talent') },
  { id: 'net_runway', title: 'Net and runway', text: 'Money in minus money out, and how long the cash lasts.', when: u('market_hub') },
  { id: 'leaderboard', title: 'Leaderboards', text: 'Who leads each area right now.', when: u('rivals_vision') },
  { id: 'facility_power', title: 'Power', text: 'Every card needs kW. Facilities cap it.', when: u('facilities') },
  { id: 'depreciation', title: 'Depreciation', text: 'Old cards sell for less every year.', when: u('facilities') },
  { id: 'split', title: 'The Split', text: 'Who gets the compute: training, serving, research or safety.', when: u('split') },
  { id: 'utilization', title: 'Utilization', text: 'Compute with work to do. The rest sits idle.', when: u('split') },
  { id: 'data_tokens', title: 'Data', text: 'Text runs eat tokens.', when: u('text_area') },
  { id: 'data_reuse', title: 'Reused data', text: 'Tokens seen before count for a quarter.', when: u('text_area') },
  { id: 'scaling_forecast', title: 'Scaling forecast', text: 'Where a bigger run should land.', when: f('research.scaling_laws') },
  { id: 'size_tier', title: 'Sizes', text: 'Smaller models are cheaper to serve.', when: { stat: 'models.count', gte: 3 } },
  { id: 'focus', title: 'Focus', text: 'What a model is good at.', when: { stat: 'models.count', gte: 3 } },
  { id: 'corpus_garden', title: 'Corpus Garden', text: 'How your data sources sit next to each other.', when: u('corpus_garden') },
  { id: 'funding', title: 'Funding rounds', text: 'Cash now for a share of the lab.', when: u('funding') },
  { id: 'credit_crisis', title: 'Credit and the crisis', text: 'Cash can go below zero, up to a limit.', when: u('funding') },
  { id: 'hype_debt', title: 'Hype Debt', text: 'A higher price now is a promise for later.', when: u('hype_debt') },
  { id: 'serve_demand', title: 'Serving', text: 'Users need compute to answer them.', when: { stat: 'users.tokens', gte: 1 } },
  { id: 'pareto', title: 'Price and smarts', text: 'Buyers want the best model for the price.', when: u('pareto') },
  { id: 'intelligence_index', title: 'Intelligence Index', text: 'The mean score on the newest benchmarks.', when: { stat: 'lab.ii', gte: 1 } },
  { id: 'board', title: 'The board', text: 'Investors with a vote. Keep their confidence.', when: u('board') },
  { id: 'base_ceiling', title: 'Ceilings', text: 'Post-training can only lift a model so far.', when: f('research.rlhf') },
  { id: 'rlhf', title: 'RLHF', text: 'Training on human ratings.', when: f('research.rlhf') },
  { id: 'heat', title: 'Heat', text: 'Public and political attention. Too much brings trouble.', when: u('heat') },
  { id: 'incident', title: 'Incidents', text: 'Products go wrong in public.', when: { any: [f('world.seen.embarrassment'), f('world.seen.scandal'), f('world.seen.breach')] } },
  { id: 'safety_coverage', title: 'Safety coverage', text: 'Safety compute against the work it needs.', when: u('safety') },
  { id: 'distillation', title: 'Distillation', text: 'A small model learns from a big one.', when: f('research.knowledge_distill') },
  { id: 'engineer_access', title: 'Engineer access', text: 'Your staff use the model. It helps, and it leaks.', when: u('engineer_access') },
  { id: 'rlvr', title: 'RLVR', text: 'Training on answers a program can check.', when: f('research.rlvr') },
  { id: 'reward_hacking', title: 'Reward hacking', text: 'The model learns the test, not the skill.', when: f('research.rlvr') },
  { id: 'rent_out', title: 'Renting out', text: 'Sell idle compute.', when: u('exchange') },
];
