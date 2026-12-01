/**
 * Pure view helpers for World › Heat (tested in tests/unit): where the gauge
 * comes from, by named source, and where incidents sit on the monthly sparkline.
 */
import type { Content } from '#engine/core/content.ts';
import type { Id } from '#engine/core/types.ts';
import type { Incident } from '#engine/systems/world/index.ts';

const DAYS_PER_MONTH = 365 / 12;

/** A display name for a gauge source id: a severity, an outcome, a seat, or a named source. */
export function sourceName(content: Content, id: Id): string {
  const w = content.tuning.world;
  return w?.incidents.severities.find((s) => s.id === id)?.name ?? w?.outcomes.find((o) => o.id === id)?.label ?? content.byId.boardSeats.get(id)?.name ?? w?.sourceNames[id] ?? id;
}

/** Sources by size, biggest first, dropping the ones that have faded under `min`. */
export function sources(src: Readonly<Record<Id, number>>, min = 0.5): [Id, number][] {
  return Object.entries(src)
    .filter(([, v]) => Math.abs(v) >= min)
    .toSorted((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
}

/**
 * Index of each incident on a sparkline of `points` monthly samples whose last
 * point is "now" (month `lastMonth`). Incidents before the window are dropped.
 */
export function incidentPoints(incidents: readonly Incident[], points: number, lastMonth: number): { i: number; severity: Id }[] {
  const out: { i: number; severity: Id }[] = [];
  for (const inc of incidents) {
    const i = points - 1 - (lastMonth - Math.floor(inc.day / DAYS_PER_MONTH));
    if (i >= 0 && i < points) out.push({ i, severity: inc.severity });
  }
  return out;
}

/** Gauge band for the label next to the number (never colour alone). */
export function heatBand(heat: number): 'calm' | 'noticed' | 'hot' | 'boiling' {
  if (heat >= 60) return 'boiling';
  if (heat >= 30) return 'hot';
  if (heat >= 10) return 'noticed';
  return 'calm';
}
