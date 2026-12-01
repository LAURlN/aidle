/**
 * World slice (GDD §3.9): gauge attribution, the board, incidents, outcomes
 * waiting on a delay, timed modifiers, remark timers and the flow cache.
 * Entries stay flat ('' for an empty seat) so hydration needs only templates.
 */
import type { Id, ModOp } from '#engine/core/types.ts';

export interface Incident {
  /** In-game day it happened. */
  day: number;
  /** Severity id (content `tuning.world.incidents.severities`). */
  severity: Id;
}

/** A modifier that lasts until an in-game day (event outcomes, incidents). */
export interface TimedMod {
  stat: Id;
  op: ModOp;
  value: number;
  untilDay: number;
  label: string;
}

/** An outcome waiting for its delay (`WorldOutcomeDef.delayDays`). */
export interface PendingOutcome {
  id: Id;
  day: number;
}

/** A broken Hype Debt promise: its weight in B* fades out linearly. */
export interface BrokenPromise {
  day: number;
  weight: number;
}

/**
 * Flow cache (decisions D17): values computed in `tick` from other stats and
 * published through `modifiers()`. Recomputed on the first tick after load.
 */
export interface WorldFlows {
  coverage: number;
  /** Incidents per year after safety and `incident.mult`. */
  incidentRate: number;
  /** B* and its terms. */
  bGap: number;
  bRunway: number;
  bHeat: number;
  bPromises: number;
  /** Seat terms, one per seat (same order as `board.seats`). */
  bSeats: number[];
  /** 1 while the board could oust the founder (GDD §5.10). */
  ouster: number;
  /** Bench minus real text capability (the bench-exposé trigger). */
  inflation: number;
  /** Annual revenue and gross margin (seat terms, cash outcomes). */
  revenue: number;
  margin: number;
}

export interface WorldState {
  /** Heat and hype above their rest level, by source id. Decay with the gauge, so they sum to it. */
  heatSrc: Record<Id, number>;
  hypeSrc: Record<Id, number>;
  /** Heat at the start of each in-game month, newest last (the sparkline). */
  heatHistory: number[];
  historyMonth: number;
  /** Revenue per year at the start of each month, last 13 (the growth seat term). */
  revenueHistory: number[];
  incidents: Incident[];
  /** Board: three seats (archetype id or ''), confidence 0–100, broken promises, Moonshot rounds. */
  seats: Id[];
  confidence: number;
  promises: BrokenPromise[];
  moonshots: number;
  timed: TimedMod[];
  pending: PendingOutcome[];
  /** Remark id → in-game day it last spoke, and day its condition started holding (−1 while it doesn't). */
  remarkLast: Record<Id, number>;
  remarkSince: Record<Id, number>;
  /** The player muted staff remarks. */
  muted: boolean;
  /** Whole in-game day remarks and the notebook last looked (they check once a day). */
  talkDay: number;
  /** The hype floor was applied when hype went live. */
  hypeLive: boolean;
  flows: WorldFlows;
}

export const NO_SEAT = '';

export const emptyWorldFlows = (): WorldFlows => ({
  coverage: 0,
  incidentRate: 0,
  bGap: 0,
  bRunway: 0,
  bHeat: 0,
  bPromises: 0,
  bSeats: [],
  ouster: 0,
  inflation: 0,
  revenue: 0,
  margin: 0,
});

export const initWorld = (): WorldState => ({
  heatSrc: {},
  hypeSrc: {},
  heatHistory: [],
  historyMonth: -1,
  revenueHistory: [],
  incidents: [],
  seats: [NO_SEAT, NO_SEAT, NO_SEAT],
  confidence: 70,
  promises: [],
  moonshots: 0,
  timed: [],
  pending: [],
  remarkLast: {},
  remarkSince: {},
  muted: false,
  talkDay: -1,
  hypeLive: false,
  flows: emptyWorldFlows(),
});

export const INCIDENT_TEMPLATE: Incident = { day: 0, severity: '' };
export const TIMED_TEMPLATE: TimedMod = { stat: '', op: 'flat', value: 0, untilDay: 0, label: '' };
export const PENDING_TEMPLATE: PendingOutcome = { id: '', day: 0 };
export const PROMISE_TEMPLATE: BrokenPromise = { day: 0, weight: 0 };

export const WORLD_SHAPES = {
  heatSrc: { map: 0 },
  hypeSrc: { map: 0 },
  heatHistory: { list: 0 },
  revenueHistory: { list: 0 },
  incidents: { list: INCIDENT_TEMPLATE },
  seats: { list: NO_SEAT },
  promises: { list: PROMISE_TEMPLATE },
  timed: { list: TIMED_TEMPLATE },
  pending: { list: PENDING_TEMPLATE },
  remarkLast: { map: 0 },
  remarkSince: { map: 0 },
  'flows.bSeats': { list: 0 },
} as const;
