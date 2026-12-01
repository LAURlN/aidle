/**
 * One-way channel from the engine to the UI. The engine pushes messages during
 * steps and commands; the UI drains them once per rendered frame. The engine
 * never calls the UI. The persistent log lives in state (`pushLog`), not here.
 */
import type { Id } from './types.ts';

export interface AwaySummary {
  /** Seconds the player was gone, before the cap. */
  awaySec: number;
  /** Seconds actually simulated (≤ the offline cap). */
  simulatedSec: number;
  capped: boolean;
  /** Resource id → net change while away. */
  gains: Record<Id, number>;
  unlocks: Id[];
}

export type OutboxMsg =
  /** `key` lets the UI coalesce repeats into one toast with a count. */
  | { type: 'toast'; text: string; key?: string }
  | { type: 'unlock'; id: Id }
  | { type: 'decision'; cardId: string }
  /** Visual effect hint (e.g. a floating number at a target element). */
  | { type: 'fx'; name: string; target?: Id; value?: number }
  | { type: 'away'; summary: AwaySummary };

export class Outbox {
  private queue: OutboxMsg[] = [];
  /** Caps memory if the UI is not draining (headless runs, hidden tabs). */
  private static readonly LIMIT = 200;

  push(msg: OutboxMsg): void {
    this.queue.push(msg);
    if (this.queue.length > Outbox.LIMIT) this.queue.shift();
  }

  drain(): OutboxMsg[] {
    const out = this.queue;
    this.queue = [];
    return out;
  }
}
