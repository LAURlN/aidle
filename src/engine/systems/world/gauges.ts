/**
 * The Hype and Heat gauges (GDD §3.9). Each is a resource in 0–max that
 * drifts toward its rest level. Every change goes through `bump` with a source
 * id, and sources decay with the gauge, so they always add up to the gauge
 * minus its rest level (the Heat panel's "where it comes from").
 */
import type { WorldDef } from '#engine/core/content.ts';
import type { CoreState } from '#engine/core/state.ts';
import type { Id } from '#engine/core/types.ts';
import { driftFactor } from './formula.ts';
import type { WorldState } from './state.ts';

export type Gauge = 'heat' | 'hype';

/** Sources below this are dropped (they have faded out). */
const FADED = 0.01;

const resOf = (w: WorldDef, g: Gauge): Id => (g === 'heat' ? w.heat : w.hype);
const restOf = (w: WorldDef, g: Gauge): number => (g === 'heat' ? w.gauges.heatRest : w.gauges.hypeRest);
const srcOf = (s: WorldState, g: Gauge): Record<Id, number> => (g === 'heat' ? s.heatSrc : s.hypeSrc);

/** Current gauge value (the rest level before the resource exists). */
export const gaugeOf = (state: Readonly<CoreState>, w: WorldDef, g: Gauge): number => state.resources[resOf(w, g)] ?? restOf(w, g);

/** Moves a gauge by `delta`, clamped to 0–max, and books what actually moved to `source`. Returns the applied change. */
export function bump(state: CoreState, s: WorldState, w: WorldDef, g: Gauge, source: Id, delta: number): number {
  if (!Number.isFinite(delta) || delta === 0) return 0;
  const before = gaugeOf(state, w, g);
  const after = Math.min(w.gauges.max, Math.max(0, before + delta));
  const applied = after - before;
  state.resources[resOf(w, g)] = after;
  const src = srcOf(s, g);
  src[source] = (src[source] ?? 0) + applied;
  return applied;
}

/** Drifts both gauges (and their sources) toward rest over `dtDays`. */
export function driftGauges(state: CoreState, s: WorldState, w: WorldDef, dtDays: number): void {
  for (const g of ['heat', 'hype'] as const) {
    const k = driftFactor(dtDays, g === 'heat' ? w.gauges.heatHalfLifeDays : w.gauges.hypeHalfLifeDays);
    const rest = restOf(w, g);
    state.resources[resOf(w, g)] = rest + (gaugeOf(state, w, g) - rest) * k;
    const src = srcOf(s, g);
    for (const id of Object.keys(src)) {
      const v = (src[id] ?? 0) * k;
      if (Math.abs(v) < FADED) delete src[id];
      else src[id] = v;
    }
  }
}
