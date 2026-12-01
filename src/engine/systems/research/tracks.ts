/**
 * Infinite research specialization tracks: continuous XP progression and
 * 100%-normalized researcher allocation across unlocked directions.
 *
 * Pure module: level and progress are derived from stored XP (`trackXp`),
 * never stored separately (CLAUDE.md rule 3).
 */
import type { Content, ResearchTrackDef } from '#engine/core/content.ts';
import type { CoreState } from '#engine/core/state.ts';
import type { Id } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';

export interface TrackProgress {
  level: number;
  /** XP accumulated toward the next level. */
  current: number;
  /** Total XP needed for the current level step. */
  needed: number;
  /** 0..1 fraction through the current level. */
  frac: number;
}

/** Tracks open for allocation right now (requires Research hub + track's own unlock). */
export function openTracks(content: Content, state: Readonly<CoreState>): ResearchTrackDef[] {
  const hub = content.tuning.research?.hubUnlock;
  if (hub && !isUnlocked(state, hub)) return [];
  return content.researchTracks.filter((t) => isUnlocked(state, t.unlock));
}

/** Cumulative XP required to reach `level` (0 for level 0). */
export function trackCumulativeXp(level: number, def: Pick<ResearchTrackDef, 'baseCost' | 'costGrowth'>): number {
  if (!(level > 0)) return 0;
  const g = def.costGrowth;
  if (Math.abs(g - 1) < 1e-9) return def.baseCost * level;
  return (def.baseCost * (g ** level - 1)) / (g - 1);
}

/** XP required for a single level step `level -> level + 1`. */
export function trackStepXp(level: number, def: Pick<ResearchTrackDef, 'baseCost' | 'costGrowth'>): number {
  return def.baseCost * def.costGrowth ** Math.max(0, level);
}

/** Derived integer level from stored cumulative XP (exact closed-form inverse). */
export function trackLevel(xp: number, def: Pick<ResearchTrackDef, 'baseCost' | 'costGrowth'>): number {
  if (!(xp > 0) || !Number.isFinite(xp)) return 0;
  const g = def.costGrowth;
  let lvl = Math.abs(g - 1) < 1e-9 ? Math.floor(xp / def.baseCost) : Math.floor(Math.log(1 + (xp * (g - 1)) / def.baseCost) / Math.log(g));
  if (!(lvl >= 0) || !Number.isFinite(lvl)) return 0;
  // Guard against floating-point edge rounding right on a level boundary.
  while (lvl > 0 && trackCumulativeXp(lvl, def) > xp + 1e-9) lvl--;
  while (trackCumulativeXp(lvl + 1, def) <= xp + 1e-9) lvl++;
  return lvl;
}

/** Progress breakdown within the track's current level. */
export function trackProgress(xp: number, def: Pick<ResearchTrackDef, 'baseCost' | 'costGrowth'>): TrackProgress {
  const safeXp = Number.isFinite(xp) && xp > 0 ? xp : 0;
  const level = trackLevel(safeXp, def);
  const floor = trackCumulativeXp(level, def);
  const needed = trackStepXp(level, def);
  const current = Math.max(0, safeXp - floor);
  const frac = needed > 0 ? Math.min(1, current / needed) : 0;
  return { level, current, needed, frac };
}

/**
 * Normalized 0..1 shares across `openIds` summing to 1.
 * When no open track has positive weight yet, splits evenly across all open tracks.
 */
export function normalizeTrackShares(alloc: Readonly<Record<Id, number>>, openIds: readonly Id[]): Record<Id, number> {
  const out: Record<Id, number> = {};
  if (openIds.length === 0) return out;
  let sum = 0;
  for (const id of openIds) {
    const v = alloc[id] ?? 0;
    if (Number.isFinite(v) && v > 0) sum += v;
  }
  if (!(sum > 0)) {
    const even = 1 / openIds.length;
    for (const id of openIds) out[id] = even;
    return out;
  }
  for (const id of openIds) {
    const v = alloc[id] ?? 0;
    out[id] = Number.isFinite(v) && v > 0 ? v / sum : 0;
  }
  return out;
}

/**
 * Sets `targetId` to `share` (0..1) and scales every other open track
 * proportionally so the open tracks always sum to 1 (100%).
 */
export function adjustTrackAlloc(alloc: Readonly<Record<Id, number>>, openIds: readonly Id[], targetId: Id, share: number): Record<Id, number> {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0));
  const current = normalizeTrackShares(alloc, openIds);
  const next: Record<Id, number> = { ...alloc };
  const others = openIds.filter((id) => id !== targetId);
  const rest = 1 - clamped;
  next[targetId] = clamped;
  if (others.length === 0) {
    next[targetId] = 1;
    return next;
  }
  let otherSum = 0;
  for (const id of others) otherSum += current[id] ?? 0;
  if (otherSum > 1e-9) {
    for (const id of others) next[id] = ((current[id] ?? 0) / otherSum) * rest;
  } else {
    const even = rest / others.length;
    for (const id of others) next[id] = even;
  }
  return next;
}
