/**
 * Single-table mapping from game signals (engine outbox messages, command
 * results, and observed state transitions) to synthesized sound effects, plus
 * per-cue rate-limit windows so rapid actions never spam the player.
 *
 * Pure module (no DOM or Web Audio globals) so unit tests verify every mapping.
 */
import type { OutboxMsg } from '#engine/core/outbox.ts';
import type { CommandMap } from '#engine/registry.gen.ts';

export type SfxId =
  | 'trainingDone'
  | 'paperBought'
  | 'purchase'
  | 'modelLaunched'
  | 'decision'
  | 'incident'
  | 'eraChange'
  | 'unlock'
  | 'error'
  | 'ending';

/**
 * Editable mapping table:
 * - `outbox`: exact outbox message types (plus toast key prefixes below)
 * - `toastKeys`: exact toast keys or prefix match (keys ending in `:`)
 * - `commands`: successful commands that earn a tactile cue (routine clicks stay silent)
 * - `minGapMs`: minimum real milliseconds between two plays of the same cue
 */
export const SOUND_MAP = {
  outbox: {
    unlock: 'unlock',
    decision: 'decision',
    ending: 'ending',
  } as Readonly<Partial<Record<OutboxMsg['type'], SfxId>>>,

  toastKeys: [
    ['era', 'eraChange'],
    ['run:', 'trainingDone'],
  ] as readonly (readonly [string, SfxId])[],

  commands: {
    'research/buy': 'paperBought',
    'models/launch': 'modelLaunched',
    'fleet/buy': 'purchase',
    'fleet/lease': 'purchase',
    'staff/hire': 'purchase',
    'economy/buy': 'purchase',
    'data/crawl': 'purchase',
    'data/license': 'purchase',
    'finance/acceptOffer': 'purchase',
    'finance/raise': 'purchase',
  } as Readonly<Partial<Record<keyof CommandMap, SfxId>>>,

  minGapMs: {
    trainingDone: 450,
    paperBought: 160,
    purchase: 120,
    modelLaunched: 500,
    decision: 600,
    incident: 800,
    eraChange: 1500,
    unlock: 350,
    error: 240,
    ending: 1500,
  } as Readonly<Record<SfxId, number>>,
} as const;

/** Resolves an engine outbox message to a sound cue, or null if it should stay silent. */
export function soundForOutbox(msg: OutboxMsg): SfxId | null {
  const direct = SOUND_MAP.outbox[msg.type];
  if (direct) return direct;
  if (msg.type === 'toast' && msg.key !== undefined) {
    for (const [pattern, sfx] of SOUND_MAP.toastKeys) {
      if (pattern.endsWith(':') ? msg.key.startsWith(pattern) : msg.key === pattern) return sfx;
    }
  }
  return null;
}

/** Resolves a dispatched command + outcome to a sound cue, or null for silent interactions. */
export function soundForCommand(type: keyof CommandMap, ok: boolean, quiet = false): SfxId | null {
  if (!ok) return quiet ? null : 'error';
  return SOUND_MAP.commands[type] ?? null;
}

/** Pure rate-limit gate: returns true if enough time has passed since the cue last fired. */
export function allowSfx(lastPlayedMs: ReadonlyMap<SfxId, number>, id: SfxId, nowMs: number): boolean {
  const prev = lastPlayedMs.get(id);
  if (prev === undefined) return true;
  return nowMs - prev >= SOUND_MAP.minGapMs[id];
}
