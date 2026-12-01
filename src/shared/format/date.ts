/** In-game date formatting. Input is a calendar date from `engine/core/calendar.ts`. */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

interface DateLike {
  year: number;
  month: number;
  day: number;
  quarter: number;
}

/** "2012 Q3": the HUD form. */
export const quarterLabel = (d: DateLike): string => `${d.year} Q${d.quarter}`;

/** "Mar 2012". */
export const monthLabel = (d: DateLike): string => `${MONTHS[d.month - 1] ?? '?'} ${d.year}`;

/** "14 Mar 2012": logs and reports. */
export const dayLabel = (d: DateLike): string => `${d.day} ${monthLabel(d)}`;
