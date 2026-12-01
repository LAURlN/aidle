/**
 * Finance slice (GDD §3.2). Rounds keep their own promise fields flat (no
 * nullable objects, so hydration stays simple).
 */
import type { Id } from '#engine/core/types.ts';

export type RoundKind = 'offer' | 'hype' | 'emergency';
export type PromiseStatus = '' | 'open' | 'kept' | 'missed';

export interface Round {
  kind: RoundKind;
  /** In-game day it closed. */
  day: number;
  raised: number;
  /** Post-money valuation = k × V_fair (× 0.5 for an emergency raise). */
  post: number;
  k: number;
  dilution: number;
  /** Lead investor's board-seat archetype ('' for none). */
  lead: Id;
  /** The funding report: V_fair at signing and its parts. */
  vFair: number;
  partRevenue: number;
  partPremium: number;
  partFleet: number;
  /** Hype Debt promise (k > 1): benchmark bar, due day and status ('' when none). */
  bar: number;
  dueDay: number;
  status: PromiseStatus;
}

/**
 * Flow cache (decisions D17): values computed in `tick` from other stats and
 * published through `modifiers()`. Recomputed on the first tick after load.
 */
export interface FinanceFlows {
  interest: number;
  interestRate: number;
  debt: number;
  creditLimit: number;
  creditResale: number;
  creditRevenue: number;
  vRevenue: number;
  vPremium: number;
  vFleet: number;
  /** 1, or the missed-promise penalty multiplier while it lasts. */
  vPenalty: number;
  runwayMo: number;
  overLimit: number;
  canRaise: number;
  canSell: number;
  roundReady: number;
  promiseDueDays: number;
}

export interface FinanceState {
  rounds: Round[];
  /** Founder ownership, 0–1. Each round multiplies it by (1 − dilution). */
  ownership: number;
  lastPost: number;
  /** Day the credit unlock fired, −1 before. */
  creditFromDay: number;
  /** The crisis cannot fire before this day. */
  graceUntilDay: number;
  /** A crisis card is open (finance.crisis = 1 until the player chooses). */
  crisisOpen: boolean;
  /** How many runway warnings have fired since runway was last healthy. */
  warned: number;
  /** Missed-promise valuation penalty lasts until this day. */
  penaltyUntilDay: number;
  /** Two leads offered for the next round (drawn from unseated archetypes). */
  offeredLeads: Id[];
  /** Cash at the start of each in-game month, newest last (the Finance chart), at most HISTORY_MONTHS. */
  history: number[];
  /** In-game month index (since the start) of the newest history sample, −1 before the first. */
  historyMonth: number;
  flows: FinanceFlows;
}

export const NO_RUNWAY_LIMIT = 999;
export const HISTORY_MONTHS = 36;
export const DAYS_PER_MONTH = 365 / 12;
export const NO_PROMISE_DAYS = 9999;

export const emptyFlows = (): FinanceFlows => ({
  interest: 0,
  interestRate: 0,
  debt: 0,
  creditLimit: 0,
  creditResale: 0,
  creditRevenue: 0,
  vRevenue: 0,
  vPremium: 0,
  vFleet: 0,
  vPenalty: 1,
  runwayMo: NO_RUNWAY_LIMIT,
  overLimit: 0,
  canRaise: 0,
  canSell: 0,
  roundReady: 0,
  promiseDueDays: NO_PROMISE_DAYS,
});

export const initFinance = (): FinanceState => ({
  rounds: [],
  ownership: 1,
  lastPost: 0,
  creditFromDay: -1,
  graceUntilDay: 0,
  crisisOpen: false,
  warned: 0,
  penaltyUntilDay: 0,
  offeredLeads: [],
  history: [],
  historyMonth: -1,
  flows: emptyFlows(),
});

export const ROUND_TEMPLATE: Round = {
  kind: 'offer',
  day: 0,
  raised: 0,
  post: 0,
  k: 1,
  dilution: 0,
  lead: '',
  vFair: 0,
  partRevenue: 0,
  partPremium: 0,
  partFleet: 0,
  bar: 0,
  dueDay: 0,
  status: '',
};
