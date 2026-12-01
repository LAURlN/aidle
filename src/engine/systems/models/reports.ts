/**
 * Report cards (GDD §3.7 Reports): what a finished job did and why, as
 * numbers. The UI words them (`ui/panels/lab-models/reports.tsx`); S6 adds
 * the launch report with kind 'launch'.
 */
import type { ModelsDef } from '#engine/core/content.ts';
import { benchCap, closedShare, launchScore, realCap, runC, type RlResult } from './formula.ts';
import { REPORT_LIMIT, type Job, type ModelEntry, type ModelsState, type Report } from './state.ts';

/** Below this next gain, the RL report suggests a new base (GDD §3.7). */
export const RL_FLAT_GAIN = 0.05;

/** Appends a report (newest last, capped) and marks it unread. */
export function pushReport(s: ModelsState, r: Omit<Report, 'id'>): Report {
  s.idSeq += 1;
  const report: Report = { ...r, id: `r${s.idSeq}` };
  s.reports.push(report);
  if (s.reports.length > REPORT_LIMIT) s.reports.splice(0, s.reports.length - REPORT_LIMIT);
  s.unread = report.id;
  return report;
}

/** Run report: runC; FLOP and average utilization; algo ×; data; size offset; forecast Δ; score vs bar; rank. */
export function runReport(t: ModelsDef, j: Job, m: ModelEntry, bar: number, rank: number, sizeOffset: number, day: number): Omit<Report, 'id'> {
  const keep = j.yolo ? 1 : 1 - t.ablationShare;
  // The forecast the player saw at the start: the start rate held for the whole run.
  const forecast = runC(j.target, keep, j.algo, j.quality, j.penalty);
  return {
    kind: 'run',
    day,
    model: m.id,
    tag: '',
    nums: {
      runC: m.base.runC,
      flop: j.F,
      util: j.offered > 0 ? j.F / j.offered : 0,
      algo: j.algo,
      quality: j.quality,
      keep,
      need: j.need,
      fresh: j.fresh,
      reused: j.reused,
      penalty: j.penalty,
      spike: j.spike,
      noise: j.noise,
      sizeOffset,
      forecast,
      delta: m.base.runC - forecast,
      cap: m.base.cap,
      bar,
      score: bar > 0 ? launchScore(m.base.cap, bar) : 0,
      rank,
      days: j.days,
    },
  };
}

/** RL report: gain; hack share; previous gain (for shrinking-returns UX); internal ceiling/closed kept for tests. */
export function rlReport(j: Job, m: ModelEntry, r: RlResult, closedBefore: number, nextGain: number, prevGain: number, day: number): Omit<Report, 'id'> {
  return {
    kind: 'rl',
    day,
    model: m.id,
    tag: j.method,
    nums: {
      gain: r.gain,
      hack: r.hack,
      hackShare: r.gain > 0 ? r.hack / r.gain : 0,
      prevGain,
      closedBefore,
      closed: closedShare(m),
      nextGain,
      flat: nextGain < RL_FLAT_GAIN ? 1 : 0,
      bench: benchCap(m),
      real: realCap(m),
      ceiling: r.methodCeiling,
      flop: j.F,
    },
  };
}

/** Distillation report: the student's base against its teacher's real capability. */
export function distillReport(j: Job, m: ModelEntry, teacher: ModelEntry, day: number): Omit<Report, 'id'> {
  return {
    kind: 'distill',
    day,
    model: m.id,
    tag: teacher.id,
    nums: { cap: m.base.cap, teacherReal: realCap(teacher), gap: m.base.cap - realCap(teacher), noise: j.noise, ceiling: m.base.ceiling, flop: j.F },
  };
}
