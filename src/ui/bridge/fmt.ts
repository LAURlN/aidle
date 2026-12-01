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
  /** Per-second rate in the unit that keeps the mantissa ≥ 1 ("+1.2/min"). */
  rate: (kind: F.UnitKind, perSec: number, signed = false): string => F.rate(perSec, (v) => F.byUnit(kind, v, opts()), signed),
  duration: F.duration,
  clock: F.clock,
  pct: (x: number): string => F.pct(x, opts()),
  mult: F.mult,
  month: (simSec: number, content: Content): string => monthLabel(dateAt(simSec, content.pacing.calendar)),
  day: (simSec: number, content: Content): string => dayLabel(dateAt(simSec, content.pacing.calendar)),
};
