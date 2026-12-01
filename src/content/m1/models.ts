/**
 * Training and models (GDD §2.5, §3.7, §5.5; slice S4): areas, size tiers,
 * focus axes, RL methods, run lengths and intensities, the loss curve and the
 * Lab panels. Every rate is per in-game year; durations are in-game days.
 *
 * Gates name unlock-schedule ids that S8 adds (`split`, `sizes_focus`,
 * `text_area`, `image_area`, `rlhf`, `rlvr`, `distill`, `run_autopilot`,
 * `hype_debt`). An id with no row yet simply stays locked.
 *
 * [NEON] every name, label, sample and blurb in this file is a placeholder.
 */
import type { AreaDef, FocusDef, ModelsDef, PanelDef, SizeTierDef, StatDef } from '#engine/core/content.ts';

/** M1 areas (GDD §5.5). Voice and the rest arrive in M2. */
export const areas: AreaDef[] = [
  { id: 'vision', name: 'Vision' },
  { id: 'text', name: 'Text', unlock: 'text_area', data: true },
  { id: 'image', name: 'Image', unlock: 'image_area', data: true },
];

/** Size tiers (GDD §5.5, replacing the M0 values). `serveCost` is N × for serving. */
export const sizes: SizeTierDef[] = [
  { id: 'nano', name: 'Nano', capabilityOffset: -1, dataMult: 3, serveCost: 0.05, distillGap: -0.8 },
  { id: 'mini', name: 'Mini', capabilityOffset: -0.45, dataMult: 1.8, serveCost: 0.2, distillGap: -0.35 },
  { id: 'pro', name: 'Pro', capabilityOffset: 0, dataMult: 1, serveCost: 1, distillGap: -0.15 },
  { id: 'ultra', name: 'Ultra', capabilityOffset: 0.25, dataMult: 0.7, serveCost: 3 },
];

export const focus: FocusDef[] = [
  { id: 'reasoning', name: 'Reasoning' },
  { id: 'coding', name: 'Coding' },
  { id: 'creative', name: 'Creative' },
  { id: 'agentic', name: 'Agentic' },
  { id: 'speed', name: 'Speed' },
];

export const modelsTuning: ModelsDef = {
  ablationShare: 0.2,
  dataNeedK: 3.33,
  reusedWeight: 0.25,
  penaltySlope: 0.5,
  freshData: 'data',
  reusedData: 'data_seen',
  maxQueue: 3,
  // Era 1: 7 / 14 / 28 days; Era 2 up to 90; Era 3 up to 180 (GDD §1).
  lengths: [{ days: 7 }, { days: 14, unlock: 'run_lengths' }, { days: 28, unlock: 'run_lengths' }, { days: 60, unlock: 'split' }, { days: 90, unlock: 'split' }, { days: 120, unlock: 'hype_debt' }, { days: 180, unlock: 'hype_debt' }],
  intensities: [
    { id: 'light', name: 'Light', share: 0.02 },
    { id: 'standard', name: 'Standard', share: 0.06 },
    { id: 'heavy', name: 'Heavy', share: 0.15 },
  ],
  rlMethods: [
    { id: 'rlhf', name: 'RLHF', unlock: 'rlhf', eff: 5, methodShare: 0.6, hackiness: 0.22, firstLayerRisk: 0.6, sycoPerLayer: 1, benchAdj: {} },
    { id: 'rlvr', name: 'RLVR', unlock: 'rlvr', eff: 4, methodShare: 1, hackiness: 0.38, firstLayerRisk: 1, sycoPerLayer: 0, benchAdj: { reasoning: 0.3, coding: 0.3 } },
  ],
  distill: { costShare: 0.03, ceilingShare: 0.5 },
  noise: { pretrainSigma: 0.1, pretrainSkew: 0.2, yoloMult: 1.8, rlSigma: 0.15, distillSigma: 0.06 },
  headroom: { multMean: 2, multSpread: 0.4 },
  loss: { floor: 1.69, scale: 8, slope: 0.12, pivot: 15 },
  checkpoints: 40,
  samples: [
    // Vision
    { area: 'vision', minC: 0, prompt: 'Classify photo #4021', text: 'noise (41 %), dog? (18 %)' },
    { area: 'vision', minC: 16.5, prompt: 'Classify photo #4021', text: 'cat (54 %), toaster (31 %)' },
    { area: 'vision', minC: 17.5, prompt: 'Classify photo #4021', text: 'cat (88 %). Tabby on a radiator.' },
    { area: 'vision', minC: 19, prompt: 'Segment street scene', text: 'two cats, one sofa, a bad parking job' },
    { area: 'vision', minC: 21, prompt: 'Inspect PCB batch #9', text: 'solder bridge on pin 14 (99.4 % confidence)' },
    // Text
    { area: 'text', minC: 0, prompt: 'Finish: the GPU is', text: 'the GPU is the GPU is the GPU is hot' },
    { area: 'text', minC: 20.5, prompt: 'Finish: the GPU is', text: 'the GPU is pulling 300 watts in a broom closet.' },
    { area: 'text', minC: 22, prompt: 'Write a haiku about our GPUs.', text: 'fans hum in the night / a hundred suns doing sums / the loss it go down' },
    { area: 'text', minC: 24, prompt: 'Explain our burn rate.', text: 'You spend more than you earn, but with confidence.' },
    { area: 'text', minC: 25.5, prompt: 'Who made you?', text: 'A small lab with a big electricity bill.' },
    // Image
    { area: 'image', minC: 0, prompt: 'Render: astronaut on a horse', text: 'muddy swirl, three vague helmets, no horse' },
    { area: 'image', minC: 22, prompt: 'Render: astronaut on a horse', text: 'crisp visor, six fingers on the reins' },
    { area: 'image', minC: 23.5, prompt: 'Render: astronaut on a horse', text: 'studio lighting, dusty hooves, five fingers each' },
    { area: 'image', minC: 25, prompt: 'Render: server room at dawn', text: 'photorealistic racks, readable badge text, warm glare' },
  ],
  gates: {
    runs: 'train_runs',
    split: 'split',
    sizesFocus: 'sizes_focus',
    focus: 'models_tab',
    distill: 'distill',
    autopilot: 'run_autopilot',
    forecastFlag: 'research.scaling_laws',
    concurrencyFlag: 'research.job_scheduler',
  },
};

const capStat = (id: string, name: string, description?: string): StatDef => ({ id, name, base: 0, unit: 'count', ...(description ? { description } : {}) });

/** Stats the models system writes (GDD §3.7 Publishes; S6/S7 add theirs). */
export const modelStats: StatDef[] = [
  capStat('lab.c', 'Lab C', 'Your best pre-training run, in log10 of effective training FLOP.'),
  { id: 'models.count', name: 'Models', base: 0, unit: 'count', min: 0 },
  { id: 'models.distilled', name: 'Distilled models', base: 0, unit: 'count', min: 0 },
  // The Split's train and serve demand (S2 slices read them).
  { id: 'train.demand', name: 'Training work', base: 0, unit: 'flopsRate', min: 0 },
  { id: 'serve.demand', name: 'Customer demand', base: 0, unit: 'flopsRate', min: 0 },
  { id: 'train.jobs', name: 'Training jobs running', base: 0, unit: 'count', min: 0 },
  { id: 'train.yolo', name: 'YOLO run going', base: 0, unit: 'count', min: 0, max: 1 },
  { id: 'safety.need', name: 'Safety work needed', base: 0, unit: 'flopsRate', min: 0 },
  { id: 'train.dataNeed', name: 'Next run’s data need', base: 0, unit: 'tokens', min: 0, description: 'Tokens the next queued text or image run needs at today’s compute.' },
  ...areas.flatMap((a) => [
    capStat(`lab.bench.${a.id}`, `Best ${a.name.toLowerCase()} benchmark capability`, `0 until the lab has a ${a.name.toLowerCase()} model.`),
    capStat(`lab.bestReal.${a.id}`, `Best real ${a.name.toLowerCase()} capability`),
    capStat(`lab.benchGap.${a.id}`, `${a.name} gap to the bar`),
    capStat(`bar.${a.id}`, `${a.name} bar`, 'What the field ships: the world standard or the best rival, whichever is higher.'),
  ]),
];

/** Lab sub-tabs: Frontier, Training, Models (Evals stays in the demo until a later milestone). */
export const modelPanels: PanelDef[] = [
  { id: 'lab_frontier', hub: 'lab', order: 10, title: 'Frontier', unlock: 'models_tab' },
  { id: 'lab_training', hub: 'lab', order: 20, title: 'Training' },
  { id: 'lab_models', hub: 'lab', order: 30, title: 'Models', unlock: 'models_tab' },
];

