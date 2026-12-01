import { num } from './number.ts';

const MIN = 60;
const HOUR = 3600;
const DAY = 86_400;
const YEAR = 365 * DAY;

const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

/**
 * Human duration with two units at most: "45s", "2m 05s", "2h 13m", "3d 04h", "1.20y".
 * Used for ETAs, offline time and cooldowns. Non-finite → "∞" (an ETA that never arrives).
 */
export function duration(sec: number): string {
  if (!Number.isFinite(sec)) return '∞';
  const s = Math.max(0, Math.floor(sec));
  if (s < 1) return '<1s';
  if (s < MIN) return `${s}s`;
  if (s < HOUR) return `${Math.floor(s / MIN)}m ${pad2(s % MIN)}s`;
  if (s < DAY) return `${Math.floor(s / HOUR)}h ${pad2(Math.floor((s % HOUR) / MIN))}m`;
  if (s < YEAR) return `${Math.floor(s / DAY)}d ${pad2(Math.floor((s % DAY) / HOUR))}h`;
  return `${num(s / YEAR)}y`;
}

/** Clock-style elapsed time for logs: "04:05", "1:02:03", "3d 1:02:03". */
export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const d = Math.floor(s / DAY);
  const h = Math.floor((s % DAY) / HOUR);
  const m = Math.floor((s % HOUR) / MIN);
  const body = h > 0 || d > 0 ? `${h}:${pad2(m)}:${pad2(s % MIN)}` : `${pad2(m)}:${pad2(s % MIN)}`;
  return d > 0 ? `${d}d ${body}` : body;
}
