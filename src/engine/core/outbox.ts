/**
 * One-way channel from the engine to the UI. The engine pushes messages during
 * steps and commands; the UI drains them once per rendered frame. The engine
 * never calls the UI. The persistent log lives in state (`pushLog`), not here.
 */
import type { Id } from './types.ts';

export type OutboxMsg =
  /** `key` lets the UI coalesce repeats into one toast with a count. */
  | { type: 'toast'; text: string; key?: string }
  | { type: 'unlock'; id: Id }
  | { type: 'decision'; cardId: string }
  /** Visual effect hint (e.g. a floating number at a target element). */
  | { type: 'fx'; name: string; target?: Id; value?: number }
  /** The game paused itself; `reason` names what needs the player. */
  | { type: 'paused'; reason: string }
  /** The playthrough ended (see core/ending.ts). */
  | { type: 'ending'; id: Id };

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
