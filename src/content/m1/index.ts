/**
 * The M1 content pack (GDD docs/design/gdd-m1.md), one file per slice. S1
 * ships the calendar and money; the other slices add their files here.
 */
import type { ContentPack } from '#engine/core/content.ts';
import { calendarStats } from './calendar.ts';
import { dataCurves, dataPanels, dataResources, dataSources, dataStats, dataTuning } from './data.ts';
import { cash, crisisEvent, endings, financeCurves, financePanels, financeStats, financeTuning } from './finance.ts';
import { computeTuning, facilities, fleetTuning, hardware, hardwareCurves, hardwarePanels, hardwareStats, split } from './hardware.ts';
import { areas, focus, modelPanels, modelStats, modelsTuning, sizes } from './models.ts';
import { insight, researchActions, researchExperiments, researchNodes, researchPanels, researchStats, researchTuning } from './research.ts';
import { staffCurves, staffPanels, staffRoles, staffStats, staffTuning } from './staff.ts';
import { benchmarks } from './benchmarks.ts';
import { rivalPanels, rivals, rivalStats, rivalsTuning } from './rivals.ts';
import { launchOptions, marketPanels, marketStats, marketTuning, segments } from './market.ts';
import { worldStandard } from './world-standard.ts';
import { boardSeats } from './board.ts';
import { worldEvents } from './events.ts';
import { feedPosts } from './feed.ts';
import { newsLines } from './news.ts';
import { notebook } from './notebook.ts';
import { remarks } from './remarks.ts';
import { unlocks } from './unlocks.ts';
import { worldPanels, worldResources, worldStats, worldTuning } from './world.ts';

export const pack: ContentPack = {
  id: 'm1',
  tuning: { finance: financeTuning, fleet: fleetTuning, compute: computeTuning, models: modelsTuning, data: dataTuning, research: researchTuning, staff: staffTuning, rivals: rivalsTuning, market: marketTuning, world: worldTuning },
  resources: [insight, cash, ...dataResources, ...worldResources],
  actions: researchActions,
  stats: [...calendarStats, ...financeStats, ...hardwareStats, ...modelStats, ...dataStats, ...researchStats, ...staffStats, ...rivalStats, ...marketStats, ...worldStats],
  curves: [...financeCurves, ...hardwareCurves, ...dataCurves, ...staffCurves],
  endings,
  events: [crisisEvent, ...worldEvents],
  feed: feedPosts,
  news: newsLines,
  unlocks,
  panels: [...financePanels, ...hardwarePanels, ...modelPanels, ...dataPanels, ...researchPanels, ...staffPanels, ...rivalPanels, ...marketPanels, ...worldPanels],
  hardware,
  facilities,
  split,
  areas,
  sizes,
  focus,
  dataSources,
  research: researchNodes,
  experiments: researchExperiments,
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
