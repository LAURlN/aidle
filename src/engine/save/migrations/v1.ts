/**
 * v1 → v2 (S1, decisions D16): the calendar became stateful.
 * - `game.time` gains `day` (in-game days) and `era`. v1 dated everything from
 *   sim seconds at 50 real minutes per year, so day = simSec × 365 / 3000.
 * - Log entries gain `day`; feed stamps change from sim seconds to in-game days.
 * - Rates became per in-game year; nothing stored held a rate, so no other change.
 */
import type { Migration } from './index.ts';

const V1_DAYS_PER_SEC = 365 / (50 * 60);

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const toDay = (sec: unknown): number => (typeof sec === 'number' && Number.isFinite(sec) ? sec * V1_DAYS_PER_SEC : 0);

export const v1: Migration = (raw) => {
  const game = raw['game'];
  if (!isObj(game)) return raw;
  const time = isObj(game['time']) ? game['time'] : {};
  const next: Obj = { ...game, time: { ...time, day: toDay(time['simSec']), era: 1 } };
  if (Array.isArray(game['log'])) next['log'] = game['log'].map((e: unknown) => (isObj(e) ? { ...e, day: toDay(e['t']) } : e));
  const events = game['events'];
  if (isObj(events) && isObj(events['feed'])) {
    next['events'] = { ...events, feed: Object.fromEntries(Object.entries(events['feed']).map(([k, v]) => [k, toDay(v)])) };
  }
  return { ...raw, game: next };
};
