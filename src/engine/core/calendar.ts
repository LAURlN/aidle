/**
 * The in-game calendar (direction.md §2d). The date is a pure function of sim
 * time and the calendar tuning in `content/pacing.ts`; nothing is stored.
 * Durations of runs and projects are authored in in-game days and converted
 * with `simSecForDays`, so retuning the calendar rescales them all.
 */

export interface CalendarDef {
  startYear: number;
  /** 1–12. */
  startMonth: number;
  /** Real minutes per in-game year at 1× speed. */
  realMinPerYear: number;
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

const DAYS_PER_YEAR = 365;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export const daysPerSimSec = (cal: CalendarDef): number => DAYS_PER_YEAR / (cal.realMinPerYear * 60);

/** In-game days elapsed since the career started. */
export const gameDays = (simSec: number, cal: CalendarDef): number => simSec * daysPerSimSec(cal);

/** Sim seconds an in-game duration takes (at 1×). */
export const simSecForDays = (days: number, cal: CalendarDef): number => days / daysPerSimSec(cal);

/** Calendar date at a sim time. Uses a 365-day year (no leap days: it's a game). */
export function dateAt(simSec: number, cal: CalendarDef): GameDate {
  let dayOfYear = Math.floor(gameDays(Math.max(0, simSec), cal));
  // Offset by the days before the start month so the year rolls over in January.
  for (let m = 0; m < cal.startMonth - 1; m++) dayOfYear += MONTH_DAYS[m] ?? 0;
  const year = cal.startYear + Math.floor(dayOfYear / DAYS_PER_YEAR);
  let rest = dayOfYear % DAYS_PER_YEAR;
  let month = 0;
  while (rest >= (MONTH_DAYS[month] ?? 31)) rest -= MONTH_DAYS[month++] ?? 31;
  return { year, month: month + 1, day: rest + 1, quarter: Math.floor(month / 3) + 1 };
}
