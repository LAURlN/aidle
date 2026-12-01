/**
 * Save envelope and the load pipeline:
 *   parse → game id → checksum → version (refuse newer) → migrate → hydrate.
 * Storage, compression and wall clocks are injected by the caller, so this
 * stays pure and runs in tests and the bot.
 */
import type { Content } from '../core/content.ts';
import { fnv1a } from '../core/rng.ts';
import { SAVE_VERSION } from '../core/state.ts';
import { createState, orderedSystems, stateShapes, type GameState } from '../state.ts';
import { hydrate, type HydrateReport } from './hydrate.ts';
import { migrate } from './migrations/index.ts';

export interface Envelope {
  game: 'aidle';
  /** SAVE_VERSION the data was written with. */
  v: number;
  /** Build id (short commit) that wrote it, for bug reports. */
  build: string;
  /** Wall-clock ms at save time; offline progress is measured from here. */
  savedAt: number;
  /** FNV-1a of `data`, hex. Catches truncated or hand-edited saves. */
  sum: string;
  /** JSON of the state. */
  data: string;
}

export type LoadFailure = 'parse' | 'not-aidle' | 'checksum' | 'newer' | 'migration';

export type LoadResult =
  | { ok: true; state: GameState; envelope: Envelope; report: HydrateReport }
  | { ok: false; reason: LoadFailure; detail?: string };

const checksum = (data: string): string => fnv1a(data).toString(16).padStart(8, '0');

export function seal(state: GameState, opts: { build: string; nowMs: number }): Envelope {
  const data = JSON.stringify(state);
  return { game: 'aidle', v: SAVE_VERSION, build: opts.build, savedAt: opts.nowMs, sum: checksum(data), data };
}

export function loadEnvelopeText(text: string, content: Content): LoadResult {
  let env: Partial<Envelope>;
  try {
    env = JSON.parse(text) as Partial<Envelope>;
  } catch {
    return { ok: false, reason: 'parse' };
  }
  return loadEnvelope(env, content);
}

export function loadEnvelope(env: Partial<Envelope>, content: Content): LoadResult {
  if (env?.game !== 'aidle' || typeof env.data !== 'string' || typeof env.v !== 'number') return { ok: false, reason: 'not-aidle' };
  if (checksum(env.data) !== env.sum) return { ok: false, reason: 'checksum' };
  // A newer save means an old tab or a stale service worker: never downgrade it.
  if (env.v > SAVE_VERSION) return { ok: false, reason: 'newer', detail: `save v${env.v}, game v${SAVE_VERSION}` };

  let raw: unknown;
  try {
    raw = migrate(JSON.parse(env.data), env.v);
  } catch (e) {
    return { ok: false, reason: 'migration', detail: e instanceof Error ? e.message : String(e) };
  }
  const defaults = createState(content, { seed: 0, nowMs: 0 });
  const { value, report } = hydrate(defaults, raw, stateShapes());
  value.meta.saveVersion = SAVE_VERSION;
  const slices = value as unknown as Record<string, unknown>;
  for (const sys of orderedSystems) sys.repair?.(slices[sys.id], content);
  const envelope: Envelope = { game: 'aidle', v: env.v, build: env.build ?? '?', savedAt: Number(env.savedAt) || 0, sum: env.sum ?? '', data: env.data };
  return { ok: true, state: value, envelope, report };
}
