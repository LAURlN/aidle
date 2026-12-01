/**
 * Market and launch (GDD §2.7, §5.5; owner answers #1 and #5; slice S6):
 * segments, Launch Table options, market tuning, the stats the market
 * publishes and the Market › Products and Contracts tabs.
 *
 * - The consumer-chat boom is emergent: adoption in `text_chat` stays near
 *   zero until someone sells an RLHF'd chat model above about 24.5.
 * - Open-weights and internal-only launch forms come in M2.
 * - Gates name unlock ids (`launch_table`, `enterprise`, `image_area`) and
 *   research flags (`research.code_models`, `research.tool_use`). An id
 *   without a row yet simply stays locked.
 *
 * [NEON] every name, label and blurb in this file is a placeholder.
 */
import type { LaunchOptionDef, MarketDef, PanelDef, SegmentDef, StatDef } from '#engine/core/content.ts';

export const segments: SegmentDef[] = [
  {
    id: 'vision_lic',
    name: 'Photo-app licences',
    area: 'vision',
    size: [[2012, 1e6], [2014, 8e6], [2016, 4e7], [2018, 7e7], [2020, 1e8], [2025, 1.5e8]],
    pref: 1,
    q0: 16.5,
    a: 3,
    b: 0,
    focus: [{ axis: 'speed' }],
    unlock: 'market_hub',
    incident: 0,
  },
  {
    id: 'text_lic',
    name: 'Enterprise NLP licences',
    area: 'text',
    size: [[2012, 1.5e7], [2016, 4e7], [2018, 1.2e8], [2020, 2.5e8], [2025, 5e8]],
    pref: 1,
    q0: 19.0,
    a: 3,
    b: 0,
    focus: [{ axis: 'reasoning' }],
    unlock: 'text_area',
    incident: 0,
  },
  {
    id: 'image_lic',
    name: 'Design tool licences',
    area: 'image',
    size: [[2012, 2e7], [2018, 6e7], [2022, 2e8], [2025, 6e8]],
    pref: 1,
    q0: 21.5,
    a: 3,
    b: 0,
    focus: [{ axis: 'creative' }],
    unlock: 'image_area',
    incident: 0,
  },
  {
    id: 'vision_edge',
    name: 'Edge vision API',
    area: 'vision',
    size: [[2014, 5e6], [2017, 3e7], [2020, 1.2e8], [2025, 4e8]],
    pref: 1.5,
    q0: 17.5,
    a: 1.8,
    b: 5.0,
    focus: [{ axis: 'speed' }],
    unlock: 'launch_table',
    incident: 0.1,
  },
  {
    id: 'text_api',
    name: 'Developer API',
    area: 'text',
    size: [[2019, 5e6], [2020, 5e7], [2021, 3e8], [2023, 1.5e9], [2025, 8e9]],
    pref: 20,
    q0: 21.5,
    a: 3,
    b: 3,
    focus: [{ axis: 'reasoning' }],
    unlock: 'launch_table',
    incident: 0.5,
  },
  {
    id: 'text_bulk',
    name: 'High-volume API',
    area: 'text',
    size: [[2019, 8e6], [2020, 8e7], [2021, 5e8], [2023, 2.5e9], [2025, 1.4e10]],
    pref: 4,
    q0: 20.5,
    a: 1.6,
    b: 5.5,
    focus: [{ axis: 'speed' }],
    unlock: 'launch_table',
    incident: 0.2,
  },
  {
    id: 'text_chat',
    name: 'Consumer chat',
    area: 'text',
    size: [[2021, 5e8], [2023, 2e9], [2025, 1.5e10]],
    pref: 10,
    q0: 24.5,
    a: 2.5,
    b: 2.5,
    focus: [{ axis: 'creative' }],
    unlock: 'launch_table',
    incident: 1.5,
  },
  {
    id: 'text_code',
    name: 'Coding tools',
    area: 'text',
    size: [[2021, 5e7], [2023, 5e8], [2025, 6e9]],
    pref: 15,
    q0: 24,
    a: 4,
    b: 2,
    focus: [{ axis: 'coding' }, { axis: 'agentic', when: { flag: 'research.tool_use' } }],
    unlock: 'launch_table',
    when: { flag: 'research.code_models' },
    incident: 0.5,
  },
  {
    id: 'text_ent',
    name: 'Enterprise',
    area: 'text',
    size: [[2023, 5e8], [2025, 8e9]],
    pref: 30,
    q0: 24.8,
    a: 2.5,
    b: 1.5,
    focus: [{ axis: 'reasoning' }],
    unlock: 'enterprise',
    incident: 0.3,
  },
  {
    id: 'image_app',
    name: 'Image apps',
    area: 'image',
    size: [[2022, 2e8], [2023, 1e9], [2025, 3e9]],
    pref: 40,
    q0: 23,
    a: 3,
    b: 2.5,
    focus: [{ axis: 'creative' }],
    unlock: 'image_area',
    when: { unlocked: 'launch_table' },
    incident: 1.2,
  },
];

/** Launch Table options (GDD §5.5). Rival rows name the form and personality ids. */
export const launchOptions: LaunchOptionDef[] = [
  // Forms. The first fit entry sets the price base.
  { id: 'licence', name: 'Licence', kind: 'form', fit: { vision_lic: 0 }, licence: true, unlock: 'market_hub' },
  { id: 'text_licence', name: 'Text licence', kind: 'form', fit: { text_lic: 0 }, licence: true, unlock: 'text_area' },
  { id: 'image_licence', name: 'Image licence', kind: 'form', fit: { image_lic: 0 }, licence: true, unlock: 'image_area' },
  { id: 'vision_api', name: 'Vision API', kind: 'form', fit: { vision_edge: 0 }, unlock: 'launch_table' },
  { id: 'api', name: 'API', kind: 'form', fit: { text_api: 0, text_code: 0, text_bulk: 0 }, unlock: 'launch_table' },
  { id: 'image_api', name: 'Image API', kind: 'form', fit: { image_app: 0 }, unlock: 'image_area', when: { unlocked: 'launch_table' } },
  { id: 'chat', name: 'Chat', kind: 'form', fit: { text_chat: 0.3, text_code: -0.2 }, needsRl: 'rlhf', personality: true, unlock: 'launch_table' },
  { id: 'enterprise', name: 'Enterprise', kind: 'form', fit: { text_ent: 0.3 }, needsRl: 'rlhf', unlock: 'enterprise' },
  // Price bands.
  { id: 'economy', name: 'Economy', kind: 'price', mult: 0.15, score: 0.8 },
  { id: 'budget', name: 'Budget', kind: 'price', mult: 0.4, score: 0.5 },
  { id: 'standard', name: 'Standard', kind: 'price', mult: 1, score: 0 },
  { id: 'premium', name: 'Premium', kind: 'price', mult: 2.5, score: -0.5 },
  // Personality (Chat).
  { id: 'cautious', name: 'Cautious', kind: 'personality', utility: -0.2, risk: 0.6, segFit: { text_ent: 0.2 } },
  { id: 'balanced', name: 'Balanced', kind: 'personality', utility: 0, risk: 1 },
  { id: 'edgy', name: 'Edgy', kind: 'personality', utility: 0.3, risk: 1.6, heat: 3 },
  // Announcement.
  { id: 'quiet', name: 'Quiet', kind: 'announce', bonus: 0.5, costShare: 0 },
  { id: 'event', name: 'Launch event', kind: 'announce', bonus: 1, costShare: 0.01 },
  { id: 'tour', name: 'World tour', kind: 'announce', bonus: 1.8, costShare: 0.04, flop: { below: 7, hype: -15, board: -5 } },
];

export const marketTuning: MarketDef = {
  hype: { resource: 'hype', unlock: 'hype_debt', neutral: 50 },
  adoptWidth: 0.4,
  qualityWidth: 0.6,
  hypeWeight: 0.6,
  fitSlope: 1.5,
  fitPivot: 0.25,
  polish: { penalty: 0.5, perProduct: 2, staffStat: 'staff.product' },
  launch: { perScore: 4, pivot: 6, halfLifeDays: 90, labShare: 0.5 },
  unserved: { step: 0.1, hypePerMonth: -0.5, heatPerMonth: 0.3, heatForms: ['chat'] },
  priceFloor: 0.01,
  incident: { ref: 1e13, safetyCut: 0.6 },
  scandal: { utility: -0.4, days: 60 },
  reportDays: 30,
  fieldYear: true,
  shareArea: 'text',
  gates: { launch: 'launch_table' },
};

export const marketStats: StatDef[] = [
  // S5's data system reads it (opt-in data). Moved here from stubs.ts; the id stays.
  { id: 'users.tokens', name: 'Tokens served per year', base: 0, unit: 'tokens', min: 0 },
  { id: 'market.share.text', name: 'Text market share', base: 0, unit: 'pct', min: 0, max: 1, description: 'Your text revenue as a share of all text revenue.' },
  { id: 'risk.incidentRate', name: 'Incidents per year', base: 0, unit: 'count', min: 0, description: 'Expected incidents a year across your products.' },
  { id: 'hype.launchDelta', name: 'Last launch’s hype', base: 0, unit: 'count', description: 'Hype the latest launch added or cost the lab. For display: the change itself goes through a request.' },
  { id: 'market.products', name: 'Live products', base: 0, unit: 'count', min: 0 },
  ...launchOptions.filter((o) => o.kind === 'form').map((o): StatDef => ({ id: `market.live.${o.id}`, name: `Live: ${o.name}`, base: 0, unit: 'count', min: 0 })),
  { id: 'market.fill', name: 'Demand served', base: 1, unit: 'pct', min: 0, max: 1, description: 'Share of product demand the Serve slice can handle.' },
];

export const marketPanels: PanelDef[] = [
  { id: 'market_products', hub: 'market', order: 20, title: 'Products', unlock: 'launch_table' },
  { id: 'market_contracts', hub: 'market', order: 50, title: 'Contracts' },
];

