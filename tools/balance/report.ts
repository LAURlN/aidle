/**
 * Turns simulation results into a markdown table of milestone times against
 * the `content/pacing.ts` targets, plus unlock-spacing violations.
 */
import type { PacingDef } from '#engine/core/content.ts';
import { unlockSpacingViolations, type SimResult } from './sim.ts';

export interface MilestoneRow {
  id: string;
  label: string;
  target: [number, number];
  /** Minutes: median, p10, p90 across seeds (null when some seed never got there). */
  median: number | null;
  p10: number | null;
  p90: number | null;
  status: 'ok' | 'early' | 'late' | 'missed' | 'beyond';
}

function quantile(sorted: number[], q: number): number {
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return (sorted[lo] ?? 0) + ((sorted[hi] ?? 0) - (sorted[lo] ?? 0)) * (i - lo);
}

/** `horizonMin`: how long the runs were; a milestone not reached whose window opens after it is 'beyond', not 'missed'. */
export function milestoneRows(results: SimResult[], pacing: PacingDef, horizonMin = Infinity): MilestoneRow[] {
  return pacing.milestones.map((m) => {
    const times = results.map((r) => r.milestones[m.id] ?? null);
    if (times.some((t) => t === null)) return { id: m.id, label: m.label, target: m.targetMin, median: null, p10: null, p90: null, status: horizonMin < m.targetMin[1] ? 'beyond' : 'missed' };
    const mins = (times as number[]).map((t) => t / 60).toSorted((a, b) => a - b);
    const median = quantile(mins, 0.5);
    const status = median < m.targetMin[0] ? 'early' : median > m.targetMin[1] ? 'late' : 'ok';
    return { id: m.id, label: m.label, target: m.targetMin, median, p10: quantile(mins, 0.1), p90: quantile(mins, 0.9), status };
  });
}

const fmt = (x: number | null): string => (x === null ? '—' : x.toFixed(1));

export function markdownReport(results: SimResult[], pacing: PacingDef, title: string, horizonMin = Infinity, ignoreUnlocks?: ReadonlySet<string>): string {
  const rows = milestoneRows(results, pacing, horizonMin);
  const lines = [
    `### ${title}`,
    '',
    `${results.length} seeds · profile **${results[0]?.profile ?? '?'}** · strategy **${results[0]?.strategy ?? '?'}** · ${results.reduce((s, r) => s + r.wallMs, 0)} ms`,
    '',
    '| Milestone | Target (min) | Median | p10–p90 | |',
    '|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.label} | ${r.target[0]}–${r.target[1]} | ${fmt(r.median)} | ${fmt(r.p10)}–${fmt(r.p90)} | ${r.status === 'ok' ? '✅' : r.status === 'beyond' ? 'after the run' : `⚠️ ${r.status}`} |`),
    '',
  ];
  const dph = results.map((r) => r.decisionsPerHour);
  const worst = Math.max(...dph);
  lines.push(`Decisions per hour: ${dph.map((d) => d.toFixed(1)).join(', ')} (max ${pacing.decisionsPerHourMax}) ${worst > pacing.decisionsPerHourMax ? '⚠️ crowding the player' : '✅'}`, '');
  const violations = results.flatMap((r) => unlockSpacingViolations(r.unlocks, pacing.unlockMinGapSec, ignoreUnlocks).map((v) => `seed ${r.seed}: ${v}`));
  lines.push(violations.length ? `**Unlock spacing violations (min ${pacing.unlockMinGapSec}s):**\n\n${violations.map((v) => `- ${v}`).join('\n')}` : `Unlock spacing: ✅ every gap ≥ ${pacing.unlockMinGapSec}s`);
  return lines.join('\n');
}
