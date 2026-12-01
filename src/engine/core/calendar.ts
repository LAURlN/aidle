/**
 * The in-game calendar (direction.md §2d, GDD §1, decisions D16). The calendar
 * runs unevenly: each era has its own speed in real minutes per in-game year.
 *
 * The era that sets the speed is the **field-state era** (owner answer #1):
 * the stat `field.era`, written from the state of the field (S7). Until a
 * system writes it (value < 1), the era follows the calendar year as a stub.
 * Because the speed can depend on state, the date is not a pure function of
 * sim time: `time.day` (in-game days since the start) is stored and advanced
 * each step by `stepDays`. Everything here is pure.
 *
 * Durations are authored in in-game days. Runs and deliveries store an
 * absolute day, never a sim second.
 */

export interface CalendarSegment {
  /** First calendar year of this era (used when the field-state era is unknown). */
  fromYear: number;
  /** Real minutes per in-game year at 1× speed. */
  realMinPerYear: number;
  /** Era label shown in the HUD. */
  name: string;
}

export interface CalendarDef {
  startYear: number;
  /** 1–12. */
  startMonth: number;
  /** Eras in order; era n (1-based) is `segments[n − 1]`. The first starts at or before `startYear`. */
  segments: CalendarSegment[];
}

export interface GameDate {
  year: number;
  /** 1–12. */
  month: number;
  /** 1–31. */
  day: number;
  /** 1–4. */
  quarter: number;
}

export const DAYS_PER_YEAR = 365;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

/** Days from 1 January to the first of the start month. */
const startOffsetDays = (cal: CalendarDef): number => {
  let d = 0;
  for (let m = 0; m < cal.startMonth - 1; m++) d += MONTH_DAYS[m] ?? 0;
  return d;
};

/** Fractional calendar year at an in-game day (e.g. 2017.42). */
export const yearAtDay = (day: number, cal: CalendarDef): number => cal.startYear + (startOffsetDays(cal) + Math.max(0, day)) / DAYS_PER_YEAR;

/** In-game day at a fractional calendar year (inverse of `yearAtDay`). */
export const dayAtYear = (year: number, cal: CalendarDef): number => (year - cal.startYear) * DAYS_PER_YEAR - startOffsetDays(cal);

/** The calendar's default era (1-based) for a year: the last segment that has started. */
export function calendarEra(year: number, cal: CalendarDef): number {
  let era = 1;
  for (let i = 1; i < cal.segments.length; i++) if (year >= (cal.segments[i]?.fromYear ?? Infinity)) era = i + 1;
  return era;
}

/** The era in force: the field-state era when known (≥ 1), else the calendar's. Clamped to the defined eras. */
export function effectiveEra(year: number, fieldEra: number, cal: CalendarDef): number {
  const era = Number.isFinite(fieldEra) && fieldEra >= 1 ? Math.floor(fieldEra) : calendarEra(year, cal);
  return Math.min(Math.max(1, era), Math.max(1, cal.segments.length));
}

/** Sim seconds per in-game year during an era (at 1×). */
export const secPerYear = (era: number, cal: CalendarDef): number => (cal.segments[era - 1] ?? cal.segments.at(-1) ?? { realMinPerYear: 50 }).realMinPerYear * 60;

/** Sim seconds an in-game duration takes at the given era's speed (estimates and ETAs only). */
export const simSecForDays = (days: number, era: number, cal: CalendarDef): number => (days / DAYS_PER_YEAR) * secPerYear(era, cal);

/**
 * In-game days that pass in `dt` sim seconds starting at `day`.
 * - With a field-state era (≥ 1) the speed is constant for the step.
 * - Without one, the speed follows the calendar year and is integrated
 *   piecewise, so one big step equals many small ones across era edges.
 */
export function stepDays(day: number, dt: number, fieldEra: number, cal: CalendarDef): number {
  if (!(dt > 0)) return 0;
  if (Number.isFinite(fieldEra) && fieldEra >= 1) return (dt / secPerYear(effectiveEra(0, fieldEra, cal), cal)) * DAYS_PER_YEAR;
  let d = day;
  let left = dt;
  for (let guard = 0; left > 0 && guard < 64; guard++) {
    const era = calendarEra(yearAtDay(d, cal), cal);
    const daysPerSec = DAYS_PER_YEAR / secPerYear(era, cal);
    const next = cal.segments[era]?.fromYear;
    const edge = next === undefined ? Infinity : dayAtYear(next, cal) - d;
    const need = edge / daysPerSec;
    if (left <= need) return d + left * daysPerSec - day;
    d += edge;
    left -= need;
  }
  return d - day;
}

/** Calendar date at an in-game day. Uses a 365-day year (no leap days: it's a game). */
export function dateAt(day: number, cal: CalendarDef): GameDate {
  let dayOfYear = Math.floor(Math.max(0, day) + 1e-6) + startOffsetDays(cal);
  const year = cal.startYear + Math.floor(dayOfYear / DAYS_PER_YEAR);
  dayOfYear %= DAYS_PER_YEAR;
  let month = 0;
  while (dayOfYear >= (MONTH_DAYS[month] ?? 31)) dayOfYear -= MONTH_DAYS[month++] ?? 31;
  return { year, month: month + 1, day: dayOfYear + 1, quarter: Math.floor(month / 3) + 1 };
}

/** Stat holding the field-state era (owner answer #1). Written by S7; < 1 means "follow the calendar". */
export const FIELD_ERA_STAT = 'field.era';
