/**
 * The M1 content pack (GDD docs/design/gdd-m1.md), one file per slice. S1
 * ships the calendar and money; the other slices add their files here. The
 * demo pack runs alongside until S8 deletes it.
 */
import type { ContentPack } from '#engine/core/content.ts';
import { calendarStats } from './calendar.ts';
import { dataCurves, dataPanels, dataResources, dataSources, dataStats, dataTuning, dataUnlocks } from './data.ts';
import { cash, crisisEvent, endings, financeCurves, financePanels, financeStats, financeTuning, financeUnlocks } from './finance.ts';
import { computeTuning, facilities, fleetTuning, hardware, hardwareCurves, hardwarePanels, hardwareStats, hardwareUnlocks, split } from './hardware.ts';
import { areas, focus, modelPanels, modelStats, modelsTuning, modelUnlocks, sizes } from './models.ts';
import { researchNodes, researchPanels, researchStats, researchTuning, researchUnlocks } from './research.ts';
import { staffCurves, staffPanels, staffRoles, staffStats, staffTuning, staffUnlocks } from './staff.ts';
import { benchmarks } from './benchmarks.ts';
import { rivalPanels, rivals, rivalStats, rivalsTuning, rivalUnlocks } from './rivals.ts';
import { launchOptions, marketPanels, marketStats, marketTuning, marketUnlocks, segments } from './market.ts';
import { stubStats } from './stubs.ts';
import { worldStandard } from './world-standard.ts';
import { boardSeats } from './board.ts';
import { worldEvents } from './events.ts';
import { feedPosts } from './feed.ts';
import { newsLines } from './news.ts';
import { notebook } from './notebook.ts';
import { remarks } from './remarks.ts';
import { worldPanels, worldResources, worldStats, worldTuning, worldUnlocks } from './world.ts';

export const pack: ContentPack = {
  id: 'm1',
  tuning: { finance: financeTuning, fleet: fleetTuning, compute: computeTuning, models: modelsTuning, data: dataTuning, research: researchTuning, staff: staffTuning, rivals: rivalsTuning, market: marketTuning, world: worldTuning },
  resources: [cash, ...dataResources, ...worldResources],
  stats: [...calendarStats, ...financeStats, ...hardwareStats, ...modelStats, ...dataStats, ...researchStats, ...staffStats, ...rivalStats, ...marketStats, ...worldStats, ...stubStats],
  curves: [...financeCurves, ...hardwareCurves, ...dataCurves, ...staffCurves],
  endings,
  events: [crisisEvent, ...worldEvents],
  feed: feedPosts,
  news: newsLines,
  unlocks: [...financeUnlocks, ...hardwareUnlocks, ...modelUnlocks, ...dataUnlocks, ...researchUnlocks, ...staffUnlocks, ...rivalUnlocks, ...marketUnlocks, ...worldUnlocks],
  panels: [...financePanels, ...hardwarePanels, ...modelPanels, ...dataPanels, ...researchPanels, ...staffPanels, ...rivalPanels, ...marketPanels, ...worldPanels],
  hardware,
  facilities,
  split,
  areas,
  sizes,
  focus,
  dataSources,
  research: researchNodes,
  staff: staffRoles,
  rivals,
  benchmarks,
  worldStandard,
  segments,
  launchOptions,
  boardSeats,
  remarks,
  notebook,
};
