/**
 * Research (GDD §2.8, §3.5, §5.4): insight, papers (the research tree) and
 * engineer access. Every rate is per in-game year.
 *
 * [NEON] every name, note, label and text in this file is a placeholder.
 */
import type { ActionDef, ExperimentDef, PanelDef, ResearchDef, ResearchNodeDef, ResourceDef, StatDef } from '#engine/core/content.ts';
import type { ModSpec } from '#engine/core/types.ts';

/** Insight (✦): what the lab has learned. Researchers and experiments make it; papers cost it. */
export const insight: ResourceDef = { id: 'insight', name: 'Insight', unit: 'count', rateStat: 'insight.rate', hud: 1 };

/** Picked Era 1 experiments (GDD §2.8, §3.5, §4.1): one runs at a time on the lab's GPU; retires at the Split. [NEON] */
export const researchExperiments: ExperimentDef[] = [
  {
    id: 'lr_sweep',
    name: 'Learning-rate sweep',
    days: 5,
    insight: 8,
    summary: 'Grid-search step sizes on the validation split.',
    result: 'Learning-rate sweep converged at 1e-3 without exploding.',
  },
  {
    id: 'dropout_trial',
    name: 'Dropout trial',
    days: 6,
    insight: 10,
    summary: 'Drop random units during forward passes to cut overfitting.',
    result: 'Dropout trial cut validation error by two points.',
  },
  {
    id: 'crop_augment',
    name: 'Random-crop augmentation',
    days: 7,
    insight: 12,
    summary: 'Flip and crop training images on the CPU between batches.',
    result: 'Random-crop augmentation stretched the dataset without new labels.',
  },
  {
    id: 'weight_decay',
    name: 'Weight-decay sweep',
    days: 8,
    insight: 16,
    when: { stat: 'models.count', gte: 1 },
    summary: 'Test L2 regularisation across layers of the latest model.',
    result: 'Weight-decay sweep tamed late-epoch validation drift.',
  },
  {
    id: 'bigger_batch',
    name: 'Bigger-batch test',
    days: 10,
    insight: 22,
    when: { stat: 'compute.accelerators', gte: 2 },
    summary: 'Split minibatches across multiple GPUs and measure scaling.',
    result: 'Bigger-batch test exposed PCIe sync overhead between cards.',
  },
  {
    id: 'momentum_schedule',
    name: 'Momentum schedule',
    days: 12,
    insight: 28,
    when: { unlocked: 'research_hub' },
    summary: 'Decay learning rate in steps with Nesterov momentum.',
    result: 'Momentum schedule shaved a third off time to plateau.',
  },
  {
    id: 'batch_norm_trial',
    name: 'Batch-norm trial',
    days: 14,
    insight: 36,
    when: { stat: 'compute.accelerators', gte: 4 },
    summary: 'Normalise layer activations per minibatch for deeper nets.',
    result: 'Batch-norm trial stabilised a twelve-layer stack on the first try.',
  },
  {
    id: 'skip_connect_probe',
    name: 'Skip-connection probe',
    days: 18,
    insight: 50,
    when: { stat: 'time.year', gte: 2014 },
    summary: 'Add identity shortcuts so gradients survive past twenty layers.',
    result: 'Skip-connection probe kept gradients alive back to layer one.',
  },
];

/** The opening verb (GDD §4.1, §2.8): tap Run Experiment for `experiment.yield` ✦. It lives on the Training tab. */
export const researchActions: ActionDef[] = [{ id: 'run_experiment', name: 'Run Experiment', panel: 'lab_training', grants: [{ res: 'insight', amountStat: 'experiment.yield' }] }];

/** Algorithmic efficiency × `x` in the given areas (all M1 areas by default). */
const algo = (x: number, areas: string[] = ['vision', 'text', 'image']): ModSpec[] => areas.map((a) => ({ stat: `algo.eff.${a}`, op: 'mul', value: x }));
const mul = (stat: string, value: number): ModSpec => ({ stat, op: 'mul', value });
const add = (stat: string, value: number): ModSpec => ({ stat, op: 'flat', value });
/** Cluster cap steps 8 → 64 → 512 → 4,096 → 32,768 → 200,000; each node multiplies the one before (they chain). */
const cap = (from: number, to: number): ModSpec => mul('cluster.cap', to / from);

export const researchNodes: ResearchNodeDef[] = [
  { id: 'relu_dropout', name: 'ReLU and dropout', hist: 2012, cost: 20, mods: algo(1.2) },
  { id: 'cuda_kernels', name: 'Custom GPU kernels', hist: 2012, cost: 40, mods: [add('compute.mfu', 0.03)] },
  { id: 'data_aug', name: 'Data augmentation', hist: 2012, cost: 60, prereqs: ['relu_dropout'], mods: algo(1.25, ['vision']) },
  { id: 'multi_gpu', name: 'Multi-GPU training', hist: 2013, cost: 90, prereqs: ['cuda_kernels'], mods: [cap(8, 64)] },
  { id: 'word_vectors', name: 'Word vectors', hist: 2013, cost: 120, prereqs: ['relu_dropout'], mods: [mul('research.mult', 1.1)] },
  { id: 'deep_rl', name: 'Deep RL plays games', hist: 2013, cost: 160, prereqs: ['word_vectors'], note: 'Launch buzz for vision' },
  { id: 'adam', name: 'Adam optimiser', hist: 2014, cost: 220, prereqs: ['relu_dropout'], mods: algo(1.15) },
  { id: 'gans', name: 'GANs', hist: 2014, cost: 300, prereqs: ['adam'], note: 'Opens the image branch' },
  { id: 'attention', name: 'Attention', hist: 2014, cost: 450, prereqs: ['word_vectors'], mods: algo(1.2, ['text']) },
  { id: 'batchnorm', name: 'Batch norm', hist: 2015, cost: 500, prereqs: ['adam'], mods: algo(1.1) },
  { id: 'resnet', name: 'Residual nets', hist: 2015, cost: 700, prereqs: ['batchnorm'], mods: algo(1.5, ['vision']) },
  { id: 'knowledge_distill', name: 'Knowledge distillation', hist: 2015, cost: 900, prereqs: ['resnet'], note: 'Needed for distillation' },
  { id: 'parallel_sgd', name: 'Data-parallel SGD', hist: 2016, cost: 1_200, prereqs: ['multi_gpu'], mods: [cap(64, 512)] },
  { id: 'transformer', name: 'The Transformer', hist: 2017, cost: 1_800, prereqs: ['attention'], mods: algo(1.5, ['text']), note: 'Opens text models' },
  { id: 'mixed_precision', name: 'Mixed precision', hist: 2017, cost: 2_500, prereqs: ['parallel_sgd'], mods: [add('compute.mfu', 0.04)] },
  { id: 'pretraining', name: 'Generative pre-training', hist: 2018, cost: 4_000, prereqs: ['transformer'], mods: algo(1.15, ['text']) },
  { id: 'scaling_laws', name: 'Scaling laws', hist: 2018, cost: 5_000, prereqs: ['pretraining'], note: 'Shows the forecast line' },
  { id: 'model_parallel', name: 'Model parallelism', hist: 2018, cost: 6_000, prereqs: ['mixed_precision'], mods: [cap(512, 4_096)] },
  { id: 'data_filtering', name: 'Data filtering', hist: 2019, cost: 8_000, prereqs: ['pretraining'], note: 'Data quality ×1.1' },
  { id: 'few_shot', name: 'Few-shot learners', hist: 2019, cost: 10_000, prereqs: ['scaling_laws'], note: 'Needed for the API' },
  { id: 'zero_sharding', name: 'Sharded optimiser', hist: 2020, cost: 15_000, prereqs: ['model_parallel'], mods: [cap(4_096, 32_768)] },
  { id: 'diffusion', name: 'Diffusion', hist: 2020, cost: 15_000, prereqs: ['gans'], mods: algo(1.3, ['image']) },
  { id: 'code_models', name: 'Code models', hist: 2021, cost: 20_000, prereqs: ['few_shot'], note: 'Opens the coding market; coding fit ×1.2' },
  { id: 'clip', name: 'Image-text pairs', hist: 2021, cost: 20_000, prereqs: ['transformer', 'diffusion'], mods: algo(1.2, ['image']) },
  { id: 'instruction_tuning', name: 'Instruction tuning', hist: 2021, cost: 25_000, prereqs: ['few_shot'], note: 'Chat fit +0.2' },
  { id: 'moe', name: 'Mixture of experts', hist: 2021, cost: 50_000, prereqs: ['zero_sharding'], mods: [...algo(1.25, ['text']), mul('serve.eff', 0.7)] },
  { id: 'latent_diffusion', name: 'Latent diffusion', hist: 2022, cost: 35_000, prereqs: ['clip'], note: 'Opens image models' },
  { id: 'rlhf', name: 'RL from human feedback', hist: 2022, cost: 40_000, prereqs: ['instruction_tuning'], note: 'Opens RLHF' },
  { id: 'job_scheduler', name: 'Cluster scheduler', hist: 2022, cost: 40_000, prereqs: ['zero_sharding'], note: 'Two training jobs at once' },
  { id: 'chinchilla', name: 'Compute-optimal scaling', hist: 2022, cost: 60_000, prereqs: ['scaling_laws'], mods: algo(1.3, ['text']) },
  { id: 'flash_attention', name: 'Fused attention', hist: 2022, cost: 70_000, prereqs: ['mixed_precision'], mods: [add('compute.mfu', 0.04)] },
  { id: 'quantization', name: 'Quantisation', hist: 2022, cost: 60_000, prereqs: ['moe'], mods: [mul('serve.eff', 0.6)] },
  { id: 'red_teaming', name: 'Red teaming', hist: 2022, cost: 50_000, prereqs: ['rlhf'], mods: [mul('incident.mult', 0.75)] },
  { id: 'weight_security', name: 'Weight security', hist: 2023, cost: 80_000, prereqs: ['red_teaming'], mods: [add('security', 0.5)] },
  { id: 'synthetic_data', name: 'Synthetic data', hist: 2023, cost: 100_000, prereqs: ['chinchilla'], note: 'Opens synthetic data' },
  { id: 'spec_decoding', name: 'Speculative decoding', hist: 2023, cost: 120_000, prereqs: ['quantization'], mods: [mul('serve.eff', 0.75)] },
  { id: 'long_context', name: 'Long context', hist: 2023, cost: 150_000, prereqs: ['flash_attention'], note: 'Enterprise fit +0.3' },
  { id: 'tool_use', name: 'Tool use', hist: 2023, cost: 150_000, prereqs: ['code_models'], note: 'Agentic focus counts for coding' },
  { id: 'rlvr', name: 'RL with verifiable rewards', hist: 2024, cost: 220_000, prereqs: ['rlhf', 'code_models'], note: 'Opens RLVR' },
  { id: 'posttrain_headroom', name: 'Post-training headroom', hist: 2024, cost: 250_000, prereqs: ['rlvr'], mods: [add('ceiling.headroom', 0.2)] },
  { id: 'fp8', name: '8-bit training', hist: 2024, cost: 300_000, prereqs: ['flash_attention'], mods: [mul('compute.flops', 1.4)] },
  { id: 'cot_monitoring', name: 'Reasoning monitors', hist: 2025, cost: 350_000, prereqs: ['rlvr'], mods: [mul('rl.hackMult', 0.6)] },
  { id: 'multi_site', name: 'Multi-site training', hist: 2025, cost: 400_000, prereqs: ['job_scheduler'], mods: [cap(32_768, 200_000)] },
];

export const researchTuning: ResearchDef = {
  insight: 'insight',
  hubUnlock: 'research_hub',
  earlyCostGrowth: 2,
  fieldBase: 150,
  fieldGrowth: 1.45,
  fieldFromYear: 2012,
  headExp: 0.85,
  teamSteps: [10, 25, 50, 100, 250],
  teamStep: 0.1,
  utilFloor: 0.4,
  moraleBase: 0.7,
  moraleSlope: 0.6,
  experiments: { scale: 100, ref: 4.5e11, exp: 0.5 },
  access: { unlock: 'engineer_access', slope: 0.7, max: 1.5, from: 24.5, width: 2, tokensPerHead: 3.65e8, flopCoef: 2, flopDiv: 120, leakRate: 0.3 },
};

const mult = (id: string, name: string, description: string): StatDef => ({ id, name, base: 1, unit: 'mult', min: 0, description });

export const researchStats: StatDef[] = [
  { id: 'insight.rate', name: 'Insight per year', base: 0, unit: 'count', min: 0 },
  { id: 'experiment.yield', name: 'Experiment yield', base: 1, unit: 'mult', min: 0, description: 'Multiplies the insight gained from picked experiments.' },
  { id: 'insight.team', name: 'Insight from researchers', base: 0, unit: 'count', min: 0, description: 'Field maturity × researchers^0.85 × team, slice, morale and research multipliers.' },
  { id: 'research.papers', name: 'Papers read', base: 0, unit: 'count', min: 0 },
  mult('research.mult', 'Research speed', 'Multiplies what researchers find. Papers and engineer access raise it.'),
  mult('algo.eff.vision', 'Vision algorithms', 'Multiplies effective training compute for vision runs.'),
  mult('algo.eff.text', 'Text algorithms', 'Multiplies effective training compute for text runs.'),
  mult('algo.eff.image', 'Image algorithms', 'Multiplies effective training compute for image runs.'),
  { id: 'cluster.cap', name: 'Cluster cap (cards per job)', base: 8, unit: 'count', min: 1, description: 'The most cards one training job can use. The rest of the train slice sits idle.' },
  { id: 'ceiling.headroom', name: 'Post-training headroom', base: 0.8, unit: 'count', min: 0, description: 'How far post-training can lift a model above its base.' },
  mult('rl.hackMult', 'Reward hacking ×', 'Scales how much RL gain is reward hacking.'),
  mult('incident.mult', 'Incident risk ×', 'Scales the chance of a safety incident.'),
  mult('serve.eff', 'Serving cost ×', 'Compute per token served. Lower is cheaper.'),
  { id: 'security', name: 'Security', base: 0, unit: 'pct', min: 0, max: 1, description: 'Cuts the chance that model weights leak.' },
  { id: 'research.access', name: 'Engineer access', base: 0, unit: 'pct', min: 0, max: 1, description: 'Share of engineers using the best internal model.' },
  { id: 'serve.internal', name: 'Internal model use', base: 0, unit: 'flopsRate', min: 0, description: 'Serving compute staff use through engineer access.' },
  { id: 'research.leakRate', name: 'Leak risk per year', base: 0, unit: 'pct', min: 0, description: 'Yearly chance that weights leak through engineer access.' },
];

export const researchPanels: PanelDef[] = [{ id: 'research_papers', hub: 'research', order: 5, title: 'Papers' }];
