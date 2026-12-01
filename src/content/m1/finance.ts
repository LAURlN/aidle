/**
 * Money (GDD §2.1–2.3, §3.2): cash and its P&L lines, credit, valuation,
 * rounds, Hype Debt and the cash crisis. Every rate is per in-game year.
 *
 * The P&L line stats live here because the cash resource names them; their
 * writers (models, fleet, staff, data) only add modifiers.
 *
 * [NEON] every name, label and text in this file is a placeholder.
 */
import type { CurveDef, EndingDef, EventDef, FinanceDef, PanelDef, ResourceDef, StatDef, UnlockDef } from '#engine/core/content.ts';

export const INCOME_LINES = ['income.market', 'income.licensing', 'income.rental'];
export const COST_LINES = ['cost.payroll', 'cost.hardware', 'cost.facilities', 'cost.data', 'cost.interest'];

export const cash: ResourceDef = {
  id: 'cash',
  name: 'Cash',
  unit: 'money',
  incomeStats: INCOME_LINES,
  upkeepStats: COST_LINES,
  allowNegative: true,
  start: 40_000,
  hud: 2,
};

const line = (id: string, name: string, description?: string): StatDef => ({ id, name, base: 0, unit: 'money', min: 0, ...(description ? { description } : {}) });

export const financeStats: StatDef[] = [
  line('income.market', 'Product revenue', 'Tokens served times price, per year.'),
  line('income.licensing', 'Licensing', 'Licence fees, per year.'),
  line('income.rental', 'Compute rental', 'Idle compute rented out, per year.'),
  line('cost.payroll', 'Payroll', 'Salaries, per year.'),
  line('cost.hardware', 'Hardware upkeep', 'Power and maintenance, per year. Paid whether the hardware is busy or idle.'),
  line('cost.facilities', 'Facilities', 'Leases, per year.'),
  line('cost.data', 'Data licences', 'Recurring data licences, per year.'),
  line('cost.interest', 'Interest', 'Interest on negative cash, per year.'),
  { id: 'finance.creditLimit', name: 'Credit limit', base: 0, unit: 'money', min: 0, description: 'How far below zero cash may go before the crisis.' },
  { id: 'finance.valuation', name: 'Fair valuation', base: 0, unit: 'money', min: 0 },
  { id: 'finance.runwayMo', name: 'Runway (months)', base: 0, unit: 'count', min: 0 },
  { id: 'finance.overLimit', name: 'Past the credit limit', base: 0, unit: 'count', min: 0, max: 1 },
  { id: 'finance.crisis', name: 'Cash crisis', base: 0, unit: 'count', min: 0, max: 1 },
  { id: 'finance.canRaise', name: 'Emergency raise possible', base: 0, unit: 'count', min: 0, max: 1 },
  { id: 'finance.canSell', name: 'A buyer exists', base: 0, unit: 'count', min: 0, max: 1 },
  { id: 'finance.roundReady', name: 'Round available', base: 0, unit: 'count', min: 0, max: 1 },
  { id: 'finance.promiseDueDays', name: 'Days to the next promise', base: 0, unit: 'count', min: 0 },
  { id: 'finance.ownership', name: 'Founder stake', base: 0, unit: 'pct', min: 0, max: 1 },
  { id: 'finance.rounds', name: 'Rounds closed', base: 0, unit: 'count', min: 0 },
];

export const financeCurves: CurveDef[] = [
  // Annual rate on negative cash: 9 % to 2021, 12 % from 2022 (GDD §2.1).
  { id: 'finance_interest', interp: 'step', points: [[2012, 0.09], [2022, 0.12]] },
  // Frontier premium P(t) in $, log-interpolated (GDD §2.3).
  { id: 'frontier_premium', interp: 'log', points: [[2014, 2e7], [2016, 1e8], [2018, 5e8], [2020, 3e9], [2022, 1.5e10], [2023, 4e10], [2025, 2e11]] },
];

export const financeTuning: FinanceDef = {
  cash: 'cash',
  creditUnlock: 'funding',
  hypeDebtUnlock: 'hype_debt',
  hypeUnlock: 'hype_debt',
  hypeResource: 'hype',
  defaultHype: 50,
  interestCurve: 'finance_interest',
  premiumCurve: 'frontier_premium',
  credit: { resaleShare: 0.5, revenueShare: 0.5 },
  valuation: { revenueMultiple: 12, resaleShare: 0.5, rankSlope: 1.2, rankMin: -2, rankMax: 0.5, hypeBase: 0.6, hypeSlope: 0.8, noTextShare: 0.1 },
  rounds: {
    offerDilution: 0.15,
    minGapDays: 270,
    multiples: [
      { id: 'conservative', name: 'Conservative', k: 0.8 },
      { id: 'fair', name: 'Fair', k: 1 },
      { id: 'stretch', name: 'Stretch', k: 1.5 },
      { id: 'moonshot', name: 'Moonshot', k: 2.5 },
    ],
    dilutions: [0.1, 0.15, 0.2, 0.25],
    leadFromRound: 1,
    maxSeats: 3,
    downRound: { morale: -10, board: -10 },
  },
  promise: {
    days: 365,
    barPerLog2K: 0.3,
    kept: { board: 10, hype: 10 },
    missedBoardPerLog2K: 15,
    missedBoardBase: 5,
    missedHype: 20,
    penaltyMult: 0.7,
    penaltyDays: 365,
    extensionDays: 90,
    extensionBoard: 5,
  },
  crisis: {
    firstGraceDays: 90,
    graceDays: 30,
    layoffGraceDays: 60,
    warnDays: [60, 30],
    emergencyCover: 2,
    emergencyShare: 0.5,
    emergencyDilution: 0.3,
    emergencyLead: 'vulture',
    event: 'ev_cash_crisis',
  },
};

/** GDD §2.2. Urgent: skips the decision spacing and never auto-resolves. Choices act through request flags (D18). */
export const crisisEvent: EventDef = {
  id: 'ev_cash_crisis',
  title: 'Cash crisis',
  text: 'We are past our credit line. The bank wants a plan today.',
  trigger: { when: { stat: 'finance.crisis', gte: 1 }, ratePerHour: 36_000 },
  important: true,
  urgent: true,
  timeoutSec: 600,
  defaultChoice: 'fire_sale_25',
  choices: [
    {
      id: 'emergency_raise',
      label: 'Emergency raise',
      detail: 'A down round at half our value: 30 % dilution and a new board seat.',
      requires: { stat: 'finance.canRaise', gte: 1 },
      effects: [{ setFlag: 'req.finance.emergencyRaise' }],
    },
    { id: 'fire_sale_25', label: 'Sell a quarter of the fleet', detail: 'At 60 % of resale.', effects: [{ setFlag: 'req.fleet.fireSale', value: 0.25 }] },
    {
      id: 'fire_sale_50',
      label: 'Sell half of the fleet',
      detail: 'At 60 % of resale.',
      requires: { stat: 'compute.accelerators', gte: 1 },
      effects: [{ setFlag: 'req.fleet.fireSale', value: 0.5 }],
    },
    {
      id: 'layoff_20',
      label: 'Lay off a fifth of the staff',
      requires: { stat: 'staff.total', gte: 3 },
      effects: [{ setFlag: 'req.staff.layoff', value: 0.2 }, { setFlag: 'req.finance.graceDays', value: 60 }],
    },
    {
      id: 'layoff_40',
      label: 'Lay off two fifths of the staff',
      requires: { stat: 'staff.total', gte: 3 },
      effects: [{ setFlag: 'req.staff.layoff', value: 0.4 }, { setFlag: 'req.finance.graceDays', value: 60 }],
    },
    {
      id: 'sell_company',
      label: 'Accept the acquisition',
      detail: 'The lab becomes part of a bigger company. This ends the game.',
      requires: { stat: 'finance.canSell', gte: 1 },
      effects: [{ setFlag: 'req.game.end', value: 'acquired' }],
    },
  ],
};

export const endings: EndingDef[] = [
  { id: 'bankrupt', name: 'Bankrupt', text: 'The money ran out and nobody would cover the debt.' },
  { id: 'acquired', name: 'Acquired', text: 'You sold the lab to keep the lights on.' },
  { id: 'ousted', name: 'Ousted', text: 'The board replaced you.' },
];

/** Placeholder rows until S8 owns the whole schedule (GDD §4.2); orders follow the GDD minute × 10. */
export const financeUnlocks: UnlockDef[] = [
  {
    id: 'funding',
    order: 1650,
    name: 'Investors',
    when: { any: [{ stat: 'finance.runwayMo', lte: 18 }, { all: [{ stat: 'lab.bench.text', gte: 1 }, { stat: 'lab.benchGap.text', gte: 0 }] }] },
    target: { system: 'funding' },
    blurb: 'An investor is on the phone.',
  },
  {
    id: 'hype_debt',
    order: 2200,
    name: 'Hype Debt',
    when: { all: [{ stat: 'finance.rounds', gte: 1 }, { stat: 'finance.roundReady', gte: 1 }] },
    target: { system: 'hype_debt' },
    blurb: 'Lead investors are pitching. Pick a valuation.',
  },
];

export const financePanels: PanelDef[] = [{ id: 'market_finance', hub: 'market', order: 40, title: 'Finance' }];
