/**
 * The UI's only write path into the engine, and the per-frame outbox drain.
 */
import type { OutboxMsg } from '#engine/core/outbox.ts';
import type { CommandResult } from '#engine/core/system.ts';
import type { CommandMap } from '#engine/registry.gen.ts';
import { floatAt } from '#ui/fx/float.ts';
import { game, refresh } from './session.ts';
import { toast } from './toasts.ts';

type Listener = (type: keyof CommandMap) => void;
type ResultListener = (type: keyof CommandMap, ok: boolean, quiet: boolean) => void;
type OutboxListener = (msg: OutboxMsg) => void;

const listeners = new Set<Listener>();
const resultListeners = new Set<ResultListener>();
const outboxListeners = new Set<OutboxListener>();

/** Called after every successful command (persistence saves after major ones). */
export function onCommand(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Called after every dispatched command with its outcome (audio cues). */
export function onCommandResult(fn: ResultListener): () => void {
  resultListeners.add(fn);
  return () => resultListeners.delete(fn);
}

/** Called for every drained engine outbox message (audio cues). */
export function onOutbox(fn: OutboxListener): () => void {
  outboxListeners.add(fn);
  return () => outboxListeners.delete(fn);
}

/**
 * Dispatches a command, refreshes views at once (no waiting for the next UI
 * frame) and turns a refusal into a toast, so a failed click is never silent.
 */
export function command<K extends keyof CommandMap>(type: K, payload: CommandMap[K], opts: { quiet?: boolean } = {}): CommandResult {
  const result = game().dispatch(type, payload);
  drainOutbox();
  refresh();
  const quiet = opts.quiet === true;
  if (!result.ok && !quiet) toast(result.reason, { tone: 'warn', key: `fail:${result.reason}` });
  if (result.ok) for (const fn of listeners) fn(type);
  for (const fn of resultListeners) fn(type, result.ok, quiet);
  return result;
}

/** Routes engine messages to toasts and effects. Runs once per UI frame. */
export function drainOutbox(): void {
  for (const msg of game().outbox.drain()) {
    for (const fn of outboxListeners) fn(msg);
    switch (msg.type) {
      case 'toast':
        toast(msg.text, msg.key === undefined ? {} : { key: msg.key });
        break;
      case 'paused':
        toast(`Paused: ${msg.reason}`, { key: 'paused' });
        break;
      case 'fx':
        if (msg.target !== undefined && msg.value !== undefined) floatAt(msg.target, msg.value);
        break;
      case 'unlock':
      case 'decision':
      case 'ending':
        // All show up through views (nav dots, the tray); nothing extra to do.
        break;
    }
  }
}
