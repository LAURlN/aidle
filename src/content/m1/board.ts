/**
 * Board-seat archetypes (GDD §5.10). From Series A, finance offers two of the
 * unseated ones as round leads; the world seats the pick and adds its upside
 * and its term in the board's target. The vulture only comes with a down round.
 *
 * Upsides without a hook yet (round size, product staff) are text only until
 * their systems read a stat.
 *
 * [NEON] every name and line in this file is a placeholder.
 */
import type { BoardSeatDef } from '#engine/core/content.ts';

export const boardSeats: BoardSeatDef[] = [
  {
    id: 'growth_hawk',
    name: 'Growth Hawk',
    upside: 'Valuation ×1.15.',
    wants: 'Revenue up 50 % a year.',
    mods: [{ stat: 'finance.valuation', op: 'mul', value: 1.15 }],
    term: { kind: 'growth', growth: 0.5, good: 5, bad: -5 },
  },
  {
    id: 'safety_hawk',
    name: 'Safety Hawk',
    upside: 'Incident risk ×0.8.',
    wants: 'Heat under 30.',
    mods: [{ stat: 'incident.mult', op: 'mul', value: 0.8 }],
    term: { kind: 'heat', over: 30, slope: 0.2 },
  },
  {
    id: 'bigtech_partner',
    name: 'Big Tech Partner',
    upside: 'Facility leases ×0.85.',
    wants: 'No renting out compute.',
    mods: [{ stat: 'cost.facilities', op: 'mul', value: 0.85 }],
    term: { kind: 'flat', value: 3 },
  },
  { id: 'sovereign_fund', name: 'Sovereign Fund', upside: 'Bigger rounds.', wants: 'Brings Heat when it signs.', heatOnSigning: 5, term: { kind: 'flat', value: 0 } },
  {
    id: 'academic',
    name: 'Academic',
    upside: 'Research +10 %.',
    wants: 'No Moonshot rounds.',
    mods: [{ stat: 'research.mult', op: 'mul', value: 1.1 }],
    term: { kind: 'moonshot', value: -8 },
  },
  { id: 'operator', name: 'Operator', upside: 'Product staff polish more.', wants: 'Gross margin of 50 %.', term: { kind: 'margin', min: 0.5, value: 5 } },
  {
    id: 'hype_merchant',
    name: 'Hype Merchant',
    upside: 'Launch buzz ×1.25.',
    wants: 'Hype over 60. Broken promises count double.',
    mods: [{ stat: 'hype.launchMult', op: 'mul', value: 1.25 }],
    term: { kind: 'hype', min: 60, value: 5 },
    promiseWeight: 2,
  },
  { id: 'vulture', name: 'Vulture', emergencyOnly: true, upside: 'Kept the lights on.', wants: 'Stop burning cash.', term: { kind: 'burn', value: -10 } },
];
