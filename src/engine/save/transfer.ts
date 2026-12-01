/**
 * Export/import strings: `AIDLE1:` + base64 lz-string of the envelope JSON.
 * Not obfuscation (ui-ux.md §13): it only makes the string paste-safe.
 */
import LZString from 'lz-string';
import type { Content } from '../core/content.ts';
import type { GameState } from '../state.ts';
import { loadEnvelopeText, seal, type LoadResult } from './envelope.ts';

export const EXPORT_PREFIX = 'AIDLE1:';

export function exportString(state: GameState, opts: { build: string; nowMs: number }): string {
  return EXPORT_PREFIX + LZString.compressToBase64(JSON.stringify(seal(state, opts)));
}

export function importString(text: string, content: Content): LoadResult {
  const trimmed = text.trim();
  if (!trimmed.startsWith(EXPORT_PREFIX)) return { ok: false, reason: 'not-aidle', detail: `expected a string starting with ${EXPORT_PREFIX}` };
  const json = LZString.decompressFromBase64(trimmed.slice(EXPORT_PREFIX.length).replace(/\s+/g, ''));
  return json ? loadEnvelopeText(json, content) : { ok: false, reason: 'parse' };
}
