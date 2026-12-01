/**
 * Rotating save slots over an injected key-value store (localStorage in the
 * browser, a Map in tests). Three slots: a write that dies halfway can only
 * damage the slot being written, never the last good one.
 */
import LZString from 'lz-string';
import type { Content } from '../core/content.ts';
import type { GameState } from '../state.ts';
import { loadEnvelopeText, seal, type Envelope, type LoadFailure } from './envelope.ts';

export interface KeyValueStore {
  get(key: string): string | null;
  /** Throws when the store is full or unavailable. */
  set(key: string, value: string): void;
  remove(key: string): void;
}

export const SLOT_COUNT = 3;
export const slotKey = (i: number): string => `aidle.save.${i}`;
/** Index of the newest slot, so a save doesn't need to decode all three. */
const HEAD_KEY = 'aidle.save.head';
const CORRUPT_PREFIX = 'aidle.corrupt.';

export function writeSave(store: KeyValueStore, state: GameState, opts: { build: string; nowMs: number }): Envelope {
  const env = seal(state, opts);
  const raw = store.get(HEAD_KEY);
  const head = raw === null ? -1 : Number(raw);
  const next = Number.isInteger(head) && head >= 0 ? (head + 1) % SLOT_COUNT : 0;
  store.set(slotKey(next), LZString.compressToUTF16(JSON.stringify(env)));
  store.set(HEAD_KEY, String(next));
  return env;
}

export type ReadResult =
  | { kind: 'ok'; state: GameState; envelope: Envelope; slot: number }
  | { kind: 'empty' }
  /** A slot was written by a newer build. Autosave must stay off. */
  | { kind: 'newer'; detail: string }
  /** Every slot failed. Raw data was copied to `quarantineKey`; autosave must stay off. */
  | { kind: 'corrupt'; quarantineKey: string; reasons: LoadFailure[] };

/** Loads the newest slot that verifies. */
export function readBestSave(store: KeyValueStore, content: Content, nowMs: number): ReadResult {
  const good: Extract<ReadResult, { kind: 'ok' }>[] = [];
  const reasons: LoadFailure[] = [];
  const raws: Record<string, string> = {};
  let newer: string | null = null;

  for (let i = 0; i < SLOT_COUNT; i++) {
    const packed = store.get(slotKey(i));
    if (packed === null) continue;
    raws[slotKey(i)] = packed;
    const text = LZString.decompressFromUTF16(packed);
    const res = text ? loadEnvelopeText(text, content) : ({ ok: false, reason: 'parse' } as const);
    if (res.ok) good.push({ kind: 'ok', state: res.state, envelope: res.envelope, slot: i });
    else {
      reasons.push(res.reason);
      if (res.reason === 'newer') newer = res.detail ?? 'newer save';
    }
  }

  if (newer !== null) return { kind: 'newer', detail: newer };
  if (good.length > 0) return good.reduce((a, b) => (b.envelope.savedAt > a.envelope.savedAt ? b : a));
  if (reasons.length === 0) return { kind: 'empty' };

  // Nothing loads: keep the evidence and never overwrite it silently.
  const quarantineKey = `${CORRUPT_PREFIX}${nowMs}`;
  store.set(quarantineKey, JSON.stringify(raws));
  return { kind: 'corrupt', quarantineKey, reasons };
}

export function clearSaves(store: KeyValueStore): void {
  for (let i = 0; i < SLOT_COUNT; i++) store.remove(slotKey(i));
  store.remove(HEAD_KEY);
}
