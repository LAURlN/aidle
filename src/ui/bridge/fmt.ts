/**
 * The shared formatter bound to the player's notation pref. Reading `prefs`
 * inside a computed view makes every number re-render when notation changes.
 */
import { dateAt } from '#engine/core/calendar.ts';
import type { Content } from '#engine/core/content.ts';
import { prefs } from '#platform/prefs.ts';
import { dayLabel, monthLabel } from '#shared/format/date.ts';
import * as F from '#shared/format/index.ts';

const opts = (): F.NumOptions => ({ notation: prefs.value.notation });

export const fmt = {
  num: (x: number): string => F.num(x, opts()),
  signed: (x: number): string => F.signed(x, opts()),
  unit: (kind: F.UnitKind, x: number): string => F.byUnit(kind, x, opts()),
  /** Money in at most ~6 characters for dense grids: "$225k", "$1.05M". */
  moneyShort: (x: number): string => (Math.abs(x) >= 1e6 || Math.abs(x) < 1e3 ? F.money(x, opts()) : `${x < 0 ? F.MINUS : ''}$${F.toSig(Math.abs(x) / 1e3, 3)}k`),
  /** A per-in-game-year rate (every rate in the sim, decisions D16) shown per month: "+$1.2k/mo". */
  rate: (kind: F.UnitKind, perYear: number, signed = false): string => F.perMonth(perYear, (v) => F.byUnit(kind, v, opts()), signed),
  duration: F.duration,
  clock: F.clock,
  pct: (x: number): string => F.pct(x, opts()),
  /** C and capability (log10 space, ~15–35): always two decimals, "17.23". */
  c: (x: number): string => (Number.isFinite(x) ? x.toFixed(2) : '—'),
  /** A signed C difference: "+0.08", "−0.30". */
  cDelta: (x: number): string => (Number.isFinite(x) ? `${x < 0 ? F.MINUS : '+'}${Math.abs(x).toFixed(2)}` : '—'),
  mult: F.mult,
  /** "Mar 2012" for an in-game day (`time.day`, log and feed stamps). */
  month: (day: number, content: Content): string => monthLabel(dateAt(day, content.pacing.calendar)),
  /** "14 Mar 2012" for an in-game day. */
  day: (day: number, content: Content): string => dayLabel(dateAt(day, content.pacing.calendar)),
};
