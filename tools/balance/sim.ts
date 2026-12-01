/**
 * Headless simulation: the real engine and content, driven by a strategy and a
 * play profile. It fast-forwards active play at 1 s steps. That is a simulation
 * of a present player, not offline progress (the game has none, §2d). When the
 * game auto-pauses for a decision, the bot answers it and resumes, as a player would.
 */
import type { Content } from '#engine/core/content.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { Game } from '#engine/game.ts';
import type { Strategy } from './strategy.ts';

export interface Profile {
  name: string;
  tapsPerSec: number;
  /** The strategy looks at the lab this often (sim seconds at 1×). */
  actEverySec: number;
}

export const PROFILES: Record<string, Profile> = {
  // GDD §4.1 pacing assumes a tap every few seconds at most (8 ✦ by 0:40), not a frantic clicker.
  attentive: { name: 'attentive', tapsPerSec: 0.2, actEverySec: 5 },
  relaxed: { name: 'relaxed', tapsPerSec: 0.05, actEverySec: 60 },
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
  /** Times the game paused itself for a decision. */
  autoPauses: number;
  /** Final resources, for sanity. */
  resources: Record<string, number>;
  wallMs: number;
}

const DT = 1;

export function runSim(content: Content, strategy: Strategy, profile: Profile, seconds: number, seed: number): SimResult {
  const started = Date.now();
  const game = Game.create(content, { seed, nowMs: 0, checks: true });
  const milestones: Record<string, number | null> = Object.fromEntries(content.pacing.milestones.map((m) => [m.id, null]));
  const record = (): void => {
    for (const m of content.pacing.milestones) {
      if (milestones[m.id] !== null || !game.check(m.when)) continue;
      milestones[m.id] = 'unlocked' in m.when ? (game.state.unlocks[m.when.unlocked] ?? game.state.time.simSec) : game.state.time.simSec;
    }
  };

  let sinceAct = Infinity;
  let tapDebt = 0;
  let autoPauses = 0;
  while (game.state.time.simSec < seconds) {
    if (game.state.clock.paused) {
      // Auto-paused: the player reads the decision, answers, and resumes. No time passes.
      autoPauses++;
      strategy.act(game);
      game.dispatch('clock/setPaused', { paused: false });
      continue;
    }
    // The tap retires when the Split arrives (GDD §2.8): the player stops tapping.
    const tapping = !isUnlocked(game.state, content.tuning.compute?.splitUnlock);
    tapDebt += tapping ? profile.tapsPerSec * DT : 0;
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
    autoPauses,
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
