/**
 * The M1 calendar (GDD §1, owner answers #1–#2): the early years are thin, so
 * they pass fast. The speed follows the era in force, which is the
 * field-state era (`field.era`, written by S7) and, until then, the calendar
 * year. Eras 4–5 are listed so the calendar stays defined past M1.
 *
 * [NEON] era names are placeholders.
 */
import type { CalendarDef, StatDef } from '#engine/core/content.ts';

export const calendar: CalendarDef = {
  startYear: 2012,
  startMonth: 1,
  segments: [
    { fromYear: 2012, realMinPerYear: 18, name: 'Garage' },
    { fromYear: 2017, realMinPerYear: 30, name: 'Attention' },
    { fromYear: 2021, realMinPerYear: 45, name: 'Chat Window' },
    { fromYear: 2026, realMinPerYear: 80, name: 'Era 4' },
    { fromYear: 2030, realMinPerYear: 90, name: 'Era 5' },
  ],
};

export const calendarStats: StatDef[] = [
  { id: 'time.year', name: 'Year', base: 0, unit: 'count', description: 'The calendar year, with the fraction of the year passed.' },
  { id: 'time.era', name: 'Era', base: 0, unit: 'count', min: 0 },
  {
    id: 'field.era',
    name: 'State of the field',
    base: 0,
    unit: 'count',
    min: 0,
    description: 'Which era the field has reached. Sets the calendar speed and the era label. 0 means the calendar decides.',
  },
];
