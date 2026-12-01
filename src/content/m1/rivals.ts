/**
 * Rival labs (GDD §5.7; owner answer #1; S7). Rivals are not full AIs: each
 * releases a model per area about every `cadence` days at
 * `reference + offset + N(0, σ)`, where the reference is the world standard
 * W(t), pulled up toward a player who is ahead of it. A player who leads also
 * makes them release sooner and aim higher. History is free, so they enter an
 * area on its historical year or soon after the player first ships there.
 *
 * `products` (S6) says what each lab sells and from when: Para's price cuts,
 * Caveat's enterprise fit, PondMind's and Ajar's chat dates. A dated form
 * also opens `followDays` after the player first launches that form.
 *
 * [NEON] every name, kind and label in this file is a placeholder.
 */
import type { PanelDef, RivalDef, RivalsDef, StatDef, UnlockDef } from '#engine/core/content.ts';
import { fieldEras } from './world-standard.ts';

export const rivals: RivalDef[] = [
  { id: 'uni_team', name: 'Uni Lab', kind: 'academic', areas: [{ area: 'vision', from: 2012 }], offset: 0, sigma: 0.2, cadence: 365, priceMult: 0, aggr: 0.5, leaveYear: 2016, products: { forms: [{ form: 'licence' }] } },
  {
    id: 'pondmind',
    name: 'PondMind',
    kind: 'big tech',
    areas: [
      { area: 'vision', from: 2012 },
      { area: 'text', from: 2018 },
      { area: 'image', from: 2022 },
    ],
    offset: -0.1,
    sigma: 0.15,
    cadence: 240,
    priceMult: 1,
    aggr: 0.3,
    poach: 0.1,
    focus: { reasoning: 0.3, coding: 0.2, creative: 0.15, agentic: 0.15, speed: 0.2 },
    personality: 'cautious',
    products: { forms: [{ form: 'licence' }, { form: 'api' }, { form: 'image_api' }, { form: 'chat', from: 2023 }, { form: 'enterprise', from: 2023.5 }] },
  },
  {
    id: 'ajar',
    name: 'Ajar',
    kind: 'product-first',
    areas: [
      { area: 'text', from: 2018 },
      { area: 'image', from: 2021 },
    ],
    offset: 0.1,
    sigma: 0.15,
    cadence: 180,
    priceMult: 1.2,
    aggr: 0.8,
    poach: 0.1,
    focus: { reasoning: 0.25, coding: 0.2, creative: 0.25, agentic: 0.15, speed: 0.15 },
    answersLaunch: { chance: 0.4, days: 14 },
    personality: 'balanced',
    products: { forms: [{ form: 'api' }, { form: 'image_api' }, { form: 'chat', from: 2022.8 }, { form: 'enterprise', from: 2023.5 }] },
  },
  {
    id: 'para',
    name: 'Para Platforms',
    kind: 'open weights',
    areas: [
      { area: 'vision', from: 2013 },
      { area: 'text', from: 2023 },
    ],
    offset: -0.4,
    sigma: 0.2,
    cadence: 200,
    priceMult: 0.2,
    aggr: 0.4,
    focus: { reasoning: 0.2, coding: 0.2, creative: 0.15, agentic: 0.1, speed: 0.35 },
    products: { forms: [{ form: 'licence' }, { form: 'api' }], prefCut: { mult: 0.85, days: 180 } },
  },
  {
    id: 'caveat',
    name: 'Caveat Labs',
    kind: 'safety-branded',
    areas: [{ area: 'text', from: 2022 }],
    offset: 0,
    sigma: 0.1,
    cadence: 240,
    priceMult: 1.3,
    aggr: 0.5,
    focus: { reasoning: 0.3, coding: 0.25, creative: 0.15, agentic: 0.15, speed: 0.15 },
    personality: 'cautious',
    products: { forms: [{ form: 'api' }, { form: 'chat', from: 2023.2 }, { form: 'enterprise', from: 2023.5 }], segFit: { text_ent: 0.3 } },
  },
  {
    id: 'deepseep',
    name: 'DeepSeep',
    kind: 'lean distiller',
    areas: [{ area: 'text', from: 2023 }],
    offset: -0.3,
    sigma: 0.2,
    cadence: 150,
    priceMult: 0.15,
    aggr: 0.6,
    focus: { reasoning: 0.25, coding: 0.25, creative: 0.1, agentic: 0.1, speed: 0.3 },
    distills: { bonus: 0.3, when: { not: { flag: 'research.weight_security' } } },
    products: { forms: [{ form: 'api' }] },
  },
  {
    id: 'xenon',
    name: 'Xenon',
    kind: 'maximalist',
    areas: [
      { area: 'text', from: 2023 },
      { area: 'image', from: 2024 },
    ],
    offset: -0.1,
    sigma: 0.3,
    cadence: 200,
    priceMult: 1,
    aggr: 0.9,
    benchBias: 0.1,
    poach: 0.15,
    personality: 'edgy',
    products: { forms: [{ form: 'api' }, { form: 'image_api' }, { form: 'chat', from: 2023.9 }] },
  },
];

export const rivalsTuning: RivalsDef = {
  cadenceJitter: 0.2,
  firstRelease: [0.3, 1],
  keep: 3,
  leadMargin: 0.2,
  cadenceCut: 0.3,
  offsetAdd: 0.15,
  catchUp: 0.6,
  followDays: 180,
  refPrice: { text: 20, image: 40 },
  priceDecay: 0.3,
  poachDays: 365,
  poachCap: 0.5,
  focusSlope: 0.6,
  focusPivot: 0.2,
  retireAt: 95,
  indexSize: 4,
  indexArea: 'text',
  speedRefFlops: 1e15,
  arena: { base: 1000, slope: 120, pivot: 20 },
  eras: fieldEras,
  gates: { board: 'rivals_vision', pareto: 'pareto' },
};

const AREA_NAMES = [
  ['vision', 'Vision'],
  ['text', 'Text'],
  ['image', 'Image'],
] as const;

export const rivalStats: StatDef[] = [
  { id: 'talent.pressure', name: 'Talent pressure', base: 0, unit: 'pct', min: 0, max: 0.5, description: 'Rivals poaching staff. Raises every salary.' },
  { id: 'lab.leadAreas', name: 'Areas where you are #1', base: 0, unit: 'count', min: 0 },
  { id: 'lab.ii', name: 'Intelligence Index', base: 0, unit: 'count', min: 0, max: 100, description: 'Your best text model: its mean score on the newest benchmarks.' },
  { id: 'bench.version', name: 'Index version', base: 0, unit: 'count', min: 0 },
  ...AREA_NAMES.flatMap(([id, name]): StatDef[] => [
    { id: `rival.best.${id}`, name: `Best rival ${name.toLowerCase()} capability`, base: 0, unit: 'count', min: 0 },
    { id: `lab.rank.${id}`, name: `${name} rank`, base: 0, unit: 'count', min: 0, description: '0 until you have a model in this area.' },
    { id: `lab.no1Days.${id}`, name: `Days at #1 in ${name.toLowerCase()}`, base: 0, unit: 'count', min: 0 },
  ]),
];

export const rivalPanels: PanelDef[] = [{ id: 'market_rivals', hub: 'market', order: 30, title: 'Rivals', unlock: 'rivals_vision' }];

/** Placeholder rows until S8 owns the whole schedule (GDD §4). Orders follow the GDD minute × 10. */
export const rivalUnlocks: UnlockDef[] = [
  {
    id: 'rivals_vision',
    order: 250,
    name: 'Rivals',
    when: { all: [{ since: 'market_hub', sec: 40 }, { any: [{ stat: 'lab.rank.vision', gte: 2 }, { stat: 'time.year', gte: 2013.3 }] }] },
    target: { panel: 'market_rivals' },
    blurb: 'Someone just beat your score. Check the leaderboard.',
  },
  {
    id: 'pareto',
    order: 1950,
    name: 'Price and smarts',
    when: { all: [{ since: 'funding', sec: 240 }, { stat: 'rival.best.text', gte: 1 }] },
    target: { system: 'pareto' },
    blurb: 'Rivals sell text models now. See who is cheap and who is smart.',
  },
];
