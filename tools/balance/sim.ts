/**
 * Headless simulation: the real engine and content, driven by a strategy and a
 * play profile. Active stretches step at 1 s and tap; away stretches go
 * through the real offline `advance()`, so catch-up code is exercised too.
 */
import type { Content } from '#engine/core/content.ts';
import { Game } from '#engine/game.ts';
import type { Strategy } from './strategy.ts';

export interface Profile {
  name: string;
  tapsPerSec: number;
  /** The strategy acts this often while present. */
  actEverySec: number;
  /** Present for this long, then away for `awayMin` (0 = always present). */
  sessionMin: number;
  awayMin: number;
}

export const PROFILES: Record<string, Profile> = {
  active: { name: 'active', tapsPerSec: 2, actEverySec: 5, sessionMin: 60, awayMin: 0 },
  casual: { name: 'casual', tapsPerSec: 1, actEverySec: 15, sessionMin: 10, awayMin: 50 },
};

export interface SimResult {
  seed: number;
  profile: string;
  strategy: string;
  /** Milestone id → first sim second it held, or null if never. */
  milestones: Record<string, number | null>;
  /** Unlock id → sim second it fired. */
  unlocks: Record<string, number>;
  /** Decision cards opened per simulated hour (the calm-pace check, §2b). */
  decisionsPerHour: number;
  /** Final resources, for sanity. */
  resources: Record<string, number>;
  wallMs: number;
}

const DT = 1;

export function runSim(content: Content, strategy: Strategy, profile: Profile, seconds: number, seed: number): SimResult {
  const started = Date.now();
  const game = Game.newRun(content, { seed, nowMs: 0, checks: true });
  const milestones: Record<string, number | null> = Object.fromEntries(content.pacing.milestones.map((m) => [m.id, null]));
  const record = (): void => {
    for (const m of content.pacing.milestones) {
      if (milestones[m.id] !== null || !game.check(m.when)) continue;
      // Unlock milestones use the exact fire time, which may fall inside an offline stretch.
      milestones[m.id] = 'unlocked' in m.when ? (game.state.unlocks[m.when.unlocked] ?? game.state.time.simSec) : game.state.time.simSec;
    }
  };

  const cycle = (profile.sessionMin + profile.awayMin) * 60;
  let sinceAct = Infinity;
  let tapDebt = 0;
  // Tolerance: chunked advance() sums float steps, so it can land a hair short of `seconds`.
  while (seconds - game.state.time.simSec > 1e-6) {
    const t = game.state.time.simSec;
    const present = profile.awayMin === 0 || t % cycle < profile.sessionMin * 60;
    if (!present) {
      // Jump to the next session through the real offline path.
      const away = Math.min(cycle - (t % cycle), seconds - t);
      game.advance(away, { offline: true });
      record();
      sinceAct = Infinity;
      continue;
    }
    tapDebt += profile.tapsPerSec * DT;
    for (; tapDebt >= 1; tapDebt--) for (const a of content.actions) game.dispatch('economy/tap', { id: a.id });
    if (sinceAct >= profile.actEverySec) {
      strategy.act(game);
      sinceAct = 0;
    }
    game.step(DT);
    sinceAct += DT;
    record();
  }
  game.outbox.drain();
  return {
    seed,
    profile: profile.name,
    strategy: strategy.name,
    milestones,
    unlocks: { ...game.state.unlocks },
    decisionsPerHour: game.state.events.seq / (seconds / 3600),
    resources: { ...game.state.resources },
    wallMs: Date.now() - started,
  };
}

/** Pairs of consecutive unlocks closer than `minGapSec` (the "one new system at a time" rule). */
export function unlockSpacingViolations(unlocks: Record<string, number>, minGapSec: number): string[] {
  const fired = Object.entries(unlocks).toSorted((a, b) => a[1] - b[1]);
  const out: string[] = [];
  for (let i = 1; i < fired.length; i++) {
    const [prevId, prevT] = fired[i - 1]!;
    const [id, t] = fired[i]!;
    if (t - prevT < minGapSec) out.push(`${prevId} → ${id}: ${(t - prevT).toFixed(0)}s apart (min ${minGapSec}s)`);
  }
  return out;
}
