/**
 * Rotating save slots over an injected key-value store (localStorage in the
 * browser, a Map in tests). Three slots: a write that dies halfway can only
 * damage the slot being written, never the last good one.
 */
import LZString from 'lz-string';
import type { Content } from '../core/content.ts';
import type { Difficulty } from '../core/state.ts';
import type { SaveRoot } from '../state.ts';
import { loadEnvelopeText, seal, type Envelope, type LoadFailure } from './envelope.ts';

export interface KeyValueStore {
  get(key: string): string | null;
  /** Throws when the store is full or unavailable. */
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** Independent player save slots (Slot 1..4). Each profile uses SLOT_COUNT rotating crash-safe slots. */
export const PROFILE_COUNT = 4;
export const ACTIVE_PROFILE_KEY = 'aidle.profile';

export const SLOT_COUNT = 3;
export const slotKey = (i: number, profile = 0): string => (profile === 0 ? `aidle.save.${i}` : `aidle.p${profile}.save.${i}`);
/** Index of the newest rotating slot for a profile, so a save doesn't need to decode all three. */
const headKey = (profile = 0): string => (profile === 0 ? 'aidle.save.head' : `aidle.p${profile}.head`);
const CORRUPT_PREFIX = 'aidle.corrupt.';

export function readActiveProfile(store: KeyValueStore): number {
  const raw = store.get(ACTIVE_PROFILE_KEY);
  const n = raw === null ? 0 : Number(raw);
  return Number.isInteger(n) && n >= 0 && n < PROFILE_COUNT ? n : 0;
}

export function writeActiveProfile(store: KeyValueStore, profile: number): void {
  const clamped = Math.max(0, Math.min(PROFILE_COUNT - 1, Math.floor(profile)));
  store.set(ACTIVE_PROFILE_KEY, String(clamped));
}

export function writeSave(store: KeyValueStore, root: SaveRoot, opts: { build: string; nowMs: number }, profile = 0): Envelope {
  const env = seal(root, opts);
  const hk = headKey(profile);
  const raw = store.get(hk);
  const head = raw === null ? -1 : Number(raw);
  const next = Number.isInteger(head) && head >= 0 ? (head + 1) % SLOT_COUNT : 0;
  store.set(slotKey(next, profile), LZString.compressToUTF16(JSON.stringify(env)));
  store.set(hk, String(next));
  return env;
}

export type ReadResult =
  | { kind: 'ok'; root: SaveRoot; envelope: Envelope; slot: number }
  | { kind: 'empty' }
  /** A slot was written by a newer build. Autosave must stay off. */
  | { kind: 'newer'; detail: string }
  /** Every slot failed. Raw data was copied to `quarantineKey`; autosave must stay off. */
  | { kind: 'corrupt'; quarantineKey: string; reasons: LoadFailure[] };

/** Loads the newest slot that verifies for `profile`. */
export function readBestSave(store: KeyValueStore, content: Content, nowMs: number, profile = 0): ReadResult {
  const good: Extract<ReadResult, { kind: 'ok' }>[] = [];
  const reasons: LoadFailure[] = [];
  const raws: Record<string, string> = {};
  let newer: string | null = null;

  for (let i = 0; i < SLOT_COUNT; i++) {
    const key = slotKey(i, profile);
    const packed = store.get(key);
    if (packed === null) continue;
    raws[key] = packed;
    const text = LZString.decompressFromUTF16(packed);
    const res = text ? loadEnvelopeText(text, content) : ({ ok: false, reason: 'parse' } as const);
    if (res.ok) good.push({ kind: 'ok', root: res.root, envelope: res.envelope, slot: i });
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

export function clearSaves(store: KeyValueStore, profile = 0): void {
  for (let i = 0; i < SLOT_COUNT; i++) store.remove(slotKey(i, profile));
  store.remove(headKey(profile));
}

export interface ProfileSummary {
  profile: number;
  occupied: boolean;
  labName: string;
  difficulty: Difficulty;
  day: number;
  simSec: number;
  savedAt: number;
}

/** Summarises all player save profiles (Slot 1..4) without mutating storage. */
export function listProfiles(store: KeyValueStore, content: Content, nowMs: number): ProfileSummary[] {
  const out: ProfileSummary[] = [];
  for (let p = 0; p < PROFILE_COUNT; p++) {
    const res = readBestSave(store, content, nowMs, p);
    if (res.kind === 'ok') {
      out.push({
        profile: p,
        occupied: true,
        labName: res.root.game.info.labName || 'Garage Labs',
        difficulty: res.root.game.info.difficulty ?? 'standard',
        day: res.root.game.time.day,
        simSec: res.root.game.time.simSec,
        savedAt: res.envelope.savedAt,
      });
    } else {
      out.push({ profile: p, occupied: false, labName: '', difficulty: 'standard', day: 0, simSec: 0, savedAt: 0 });
    }
  }
  return out;
}
