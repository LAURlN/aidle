/**
 * The M1 content pack (GDD docs/design/gdd-m1.md), one file per slice. S1
 * ships the calendar and money; the other slices add their files here. The
 * demo pack runs alongside until S8 deletes it.
 */
import type { ContentPack } from '#engine/core/content.ts';
import { calendarStats } from './calendar.ts';
import { cash, crisisEvent, endings, financeCurves, financePanels, financeStats, financeTuning, financeUnlocks } from './finance.ts';
import { computeTuning, facilities, fleetTuning, hardware, hardwareCurves, hardwarePanels, hardwareStats, hardwareUnlocks, split } from './hardware.ts';
import { areas, focus, modelPanels, modelStats, modelsTuning, modelUnlocks, sizes } from './models.ts';
import { stubStats } from './stubs.ts';

export const pack: ContentPack = {
  id: 'm1',
  tuning: { finance: financeTuning, fleet: fleetTuning, compute: computeTuning, models: modelsTuning },
  resources: [cash],
  stats: [...calendarStats, ...financeStats, ...hardwareStats, ...modelStats, ...stubStats],
  curves: [...financeCurves, ...hardwareCurves],
  endings,
  events: [crisisEvent],
  unlocks: [...financeUnlocks, ...hardwareUnlocks, ...modelUnlocks],
  panels: [...financePanels, ...hardwarePanels, ...modelPanels],
  hardware,
  facilities,
  split,
  areas,
  sizes,
  focus,
};
