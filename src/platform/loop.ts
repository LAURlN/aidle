/**
 * The browser loop: one requestAnimationFrame callback steps the sim at a
 * fixed 20 Hz (scaled by the 1×/2×/3× speed) and refreshes views at UI_HZ.
 *
 * No offline progress (direction.md §2d): rAF does not run in hidden tabs, and
 * on return the frame clock is reset, so time spent away never counts. A long
 * frame (jank, a debugger pause) is capped instead of being replayed.
 */
import { signal } from '@preact/signals';
import { STEP } from '#engine/game.ts';
import type { Game } from '#engine/game.ts';

/** Views refresh at most this often; 10 Hz keeps ticking numbers readable (ui-ux.md §7). */
const UI_HZ = 10;
/** Longest real gap a single frame may simulate (s). */
const MAX_FRAME_SEC = 0.25;
/** Safety valve for extreme dev time warps. */
const MAX_STEPS_PER_FRAME = 4000;

/** Dev-panel time warp on top of the player's speed. Not saved. */
export const timeWarp = signal(1);

export interface LoopHooks {
  game: () => Game;
  /** Runs at UI_HZ, and right after any frame that stepped the sim and then paused. */
  onUiFrame: () => void;
}

export function startLoop(hooks: LoopHooks): () => void {
  let last = performance.now();
  let lastUi = 0;
  let acc = 0;
  let raf = 0;

  const frame = (now: number): void => {
    const g = hooks.game();
    const real = Math.min((now - last) / 1000, MAX_FRAME_SEC);
    last = now;
    const clock = g.state.clock;
    if (clock.paused) acc = 0;
    else {
      acc += real * clock.speed * timeWarp.value;
      let steps = 0;
      // A decision can pause the game mid-frame; stop stepping as soon as it does.
      while (acc >= STEP && !clock.paused && steps < MAX_STEPS_PER_FRAME) {
        g.step(STEP);
        acc -= STEP;
        steps++;
      }
      if (clock.paused || steps === MAX_STEPS_PER_FRAME) acc = 0;
    }
    if (now - lastUi >= 1000 / UI_HZ) {
      lastUi = now;
      hooks.onUiFrame();
    }
    raf = requestAnimationFrame(frame);
  };

  const onVisibility = (): void => {
    // Back from hidden: resume exactly where we were, with no credit for the gap.
    if (document.visibilityState === 'visible') {
      last = performance.now();
      acc = 0;
    }
  };

  document.addEventListener('visibilitychange', onVisibility);
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
