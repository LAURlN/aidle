/**
 * The world (GDD §3.9, §5.10): the Hype and Heat gauges, incidents, safety
 * coverage and the board. Event outcomes live in `events.ts`, seats in
 * `board.ts`. Every rate is per in-game year; half-lives are in-game days.
 *
 * [NEON] every name, label and text in this file is a placeholder.
 */
import type { PanelDef, ResourceDef, StatDef, UnlockDef, WorldDef } from '#engine/core/content.ts';
import { worldOutcomes } from './events.ts';

export const worldResources: ResourceDef[] = [
  // Gauges, 0–100, moved only by the world system. Hype shows once investors read it, Heat once the press does.
  { id: 'hype', name: 'Hype', unit: 'count', start: 30, hud: 4, reveal: { unlocked: 'hype_debt' } },
  { id: 'heat', name: 'Heat', unit: 'count', start: 0, hud: 5, reveal: { unlocked: 'heat' } },
];

const count = (id: string, name: string, description: string, max?: number): StatDef => ({ id, name, base: 0, unit: 'count', min: 0, ...(max === undefined ? {} : { max }), description });

/** Stats the world writes (GDD §7.1 stat contract). */
export const worldStats: StatDef[] = [
  { id: 'safety.coverage', name: 'Safety coverage', base: 0, unit: 'pct', min: 0, max: 1, description: 'Safety compute in use ÷ safety work needed. Cuts incidents by up to 60 %.' },
  count('board.confidence', 'Board confidence', 'Drifts toward the board’s target over a few months.', 100),
  { id: 'board.target', name: 'Where the board is heading', base: 0, unit: 'count', description: 'Benchmarks, runway, Heat, broken promises and the seats.' },
  count('board.seats', 'Investor seats', 'Lead investors on the board.', 3),
  count('board.ouster', 'The board could oust you', 'Confidence under 15, under half the company, and two investor seats.', 1),
  count('world.incidentRate', 'Incidents per year', 'Exposure from live products, cut by safety coverage.'),
  { id: 'world.utilityHit', name: 'Scandal penalty', base: 0, unit: 'count', max: 0, description: 'Product utility lost after a scandal.' },
  count('world.benchInflation', 'Benchmark inflation', 'How far your benchmark scores run above real capability.'),
  { id: 'hype.launchMult', name: 'Launch buzz ×', base: 1, unit: 'mult', min: 0, description: 'Scales the hype a launch brings.' },
];

export const worldTuning: WorldDef = {
  hype: 'hype',
  heat: 'heat',
  gauges: { max: 100, hypeRest: 30, hypeHalfLifeDays: 120, heatRest: 0, heatHalfLifeDays: 180, historyMonths: 36 },
  // Finance reads the hype gauge from `hype_debt` on (its default before is 50).
  hypeUnlock: 'hype_debt',
  hypeFloor: 50,
  coverage: { usedStat: 'split.used.safety', needStat: 'safety.need' },
  incidents: {
    exposureStat: 'risk.incidentRate',
    coverageCut: 0.6,
    multStat: 'incident.mult',
    capabilityStat: 'lab.bestReal.text',
    capFrom: 24,
    severities: [
      { id: 'embarrassment', name: 'An embarrassing answer went viral', weight: 70, heat: 4, hype: -2 },
      { id: 'scandal', name: 'Scandal', weight: 25, perCapability: 5, heat: 12, hype: -6, board: -5, utility: -0.4, utilityDays: 60, card: 'world.card.scandal' },
      { id: 'breach', name: 'Data breach', weight: 5, heat: 25, hype: 0, board: -10, morale: -5, fineShare: 0.02, card: 'world.card.breach' },
    ],
    keep: 20,
  },
  leak: { stat: 'research.leakRate', card: 'world.card.leak' },
  board: {
    unlock: 'board',
    start: 70,
    halfLifeDays: 90,
    base: 60,
    gapStat: 'lab.benchGap.text',
    gapWeight: 15,
    gapScale: 0.5,
    runwayWeight: 10,
    heatOver: 30,
    heatSlope: 0.3,
    promise: { base: 10, perLog2K: 10, max: 25, days: 730 },
    ouster: { below: 15, ownership: 0.5, seats: 2 },
    maxSeats: 3,
  },
  remarkCooldownDays: 30,
  outcomes: worldOutcomes,
  sourceNames: { other: 'Other news', launch: 'Launches', investors: 'Investor buzz' },
  cash: 'cash',
};

/**
 * Placeholder rows until S8 owns the whole schedule (GDD §4); orders follow the GDD minute × 10.
 * Phase 2 of S8 rewrites the schedule in `unlocks.ts`.
 */
export const worldUnlocks: UnlockDef[] = [
  {
    id: 'decisions',
    order: 480,
    name: 'Decisions',
    when: { all: [{ lifetime: 'cash', gte: 300_000 }, { since: 'facilities', sec: 240 }] },
    target: { system: 'decisions' },
    blurb: 'A bigger company wants a word.',
  },
  { id: 'board', order: 2350, name: 'The board', when: { all: [{ stat: 'board.seats', gte: 1 }, { since: 'hype_debt', sec: 240 }] }, target: { panel: 'world_board' }, blurb: 'Your lead investor took a board seat.' },
  { id: 'heat', order: 2680, name: 'Heat', when: { all: [{ stat: 'users.tokens', gte: 1e12 }, { since: 'board', sec: 240 }] }, target: { panel: 'world_heat' }, blurb: 'The press has noticed you.' },
  {
    id: 'safety',
    order: 2830,
    name: 'Safety',
    when: { all: [{ any: [{ flag: 'world.seen.scandal' }, { stat: 'time.year', gte: 2022.9 }] }, { since: 'heat', sec: 240 }] },
    target: { system: 'safety' },
    blurb: 'A safety researcher wants to join.',
  },
];

export const worldPanels: PanelDef[] = [
  { id: 'world_heat', hub: 'world', order: 20, title: 'Heat', unlock: 'heat' },
  { id: 'world_board', hub: 'world', order: 30, title: 'Board', unlock: 'board' },
];
