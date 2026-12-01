/**
 * Named starting states for playtests, screenshots and e2e tests:
 * `?debug=1&fixture=<name>`. Built by running real commands on a fresh game
 * (not stored JSON), so they keep working as content changes. A fixture
 * session never writes to real storage.
 */
import type { Content } from '#engine/core/content.ts';
import { Game } from '#engine/game.ts';

type Build = (g: Game) => void;

/** Small steps so unlock-schedule entries fire one at a time, in order. */
function settle(g: Game, seconds = 1): void {
  g.advance(seconds);
}

const early: Build = (g) => {
  g.dispatch('debug/grant', { res: 'insight', amount: 400 });
  settle(g);
  g.dispatch('economy/buy', { id: 'grad_student', qty: 5 });
  g.dispatch('economy/buy', { id: 'coffee_machine', qty: 1 });
  settle(g, 30);
};

const research: Build = (g) => {
  g.dispatch('debug/grant', { res: 'insight', amount: 6000 });
  settle(g);
  g.dispatch('economy/buy', { id: 'grad_student', qty: 12 });
  settle(g);
  settle(g);
  g.dispatch('economy/buy', { id: 'grant_writer', qty: 6 });
  g.dispatch('debug/grant', { res: 'cash', amount: 2000 });
  settle(g);
  g.dispatch('economy/buy', { id: 'gpu_rig', qty: 3 });
  g.dispatch('staff/hire', { role: 'research', count: 2 });
  settle(g, 120);
  g.dispatch('models/register', { name: 'Garage-1', area: 'vision', size: 'mini', focus: { reasoning: 1, speed: 1 }, runC: 17.7, dataTokens: 1.2e9 });
};

const decision: Build = (g) => {
  research(g);
  g.dispatch('events/fire', { id: 'demo_conference' });
};

const late: Build = (g) => {
  research(g);
  g.dispatch('debug/unlockAll', {});
  g.dispatch('debug/grant', { res: 'cash', amount: 2e5 });
  g.dispatch('debug/grant', { res: 'insight', amount: 5e7 });
  settle(g, 60);
};

export const FIXTURES: Record<string, Build> = { fresh: () => {}, early, research, decision, late };

export function buildFixture(name: string, content: Content, nowMs: number): Game | null {
  const build = FIXTURES[name];
  if (!build) return null;
  const g = Game.create(content, { seed: 42, nowMs });
  build(g);
  g.outbox.drain();
  return g;
}
