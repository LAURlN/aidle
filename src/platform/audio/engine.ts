/**
 * Browser Web Audio engine: lazy gesture-gated AudioContext, lookahead music
 * scheduler on the AudioContext clock, smooth era crossfades, visibility &
 * pause suspension (decision D10), and rate-limited musical SFX.
 *
 * Safely no-ops without throwing when AudioContext is unavailable (Node/Vitest)
 * or during automated browser runs (`navigator.webdriver === true`).
 */
import { eraProfileId, GenerativeComposer, type MusicEra } from './composer.ts';
import { createNoiseBuffer } from './fx.ts';
import { createMixer, type AudioMixer } from './mixer.ts';
import { playSfxVoice, type SfxId } from './sfx.ts';
import { scheduleMusicNote } from './voices.ts';

export interface AudioPrefsState {
  audioMuted: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  reducedEffects: boolean;
}

export interface AudioEngineOptions {
  seed?: number;
  /** Forces silent no-op mode (used in unit tests or headless runs). */
  disabled?: boolean;
  nowMs?: () => number;
}

const SCHEDULER_INTERVAL_MS = 50;
const LOOKAHEAD_SEC = 0.16;
const CROSSFADE_SEC = 4.0;
const GESTURE_EVENTS = ['pointerdown', 'keydown', 'touchstart'] as const;

type AudioCtxCtor = new () => AudioContext;

function resolveAudioContextCtor(): AudioCtxCtor | null {
  if (typeof window === 'undefined') return null;
  if (typeof navigator !== 'undefined' && navigator.webdriver) return null;
  const w = window as unknown as { AudioContext?: AudioCtxCtor; webkitAudioContext?: AudioCtxCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export class AudioEngine {
  private readonly disabled: boolean;
  private readonly nowMs: () => number;
  private composer: GenerativeComposer;
  private ctx: AudioContext | null = null;
  private mixer: AudioMixer | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private unlocked = false;
  private paused = false;
  private hidden = false;
  private era: MusicEra = 1;
  private prefs: AudioPrefsState = {
    audioMuted: false,
    masterVolume: 1,
    musicVolume: 0.35,
    sfxVolume: 0.55,
    reducedEffects: false,
  };

  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private readonly lastSfxMs = new Map<SfxId, number>();
  private removeGestures: (() => void) | null = null;
  private cleanupLifecycle: (() => void) | null = null;

  constructor(opts: AudioEngineOptions = {}) {
    this.disabled = opts.disabled ?? resolveAudioContextCtor() === null;
    this.nowMs = opts.nowMs ?? (() => Date.now());
    this.composer = new GenerativeComposer(opts.seed ?? 2012, 1);
  }

  /** True once a user gesture has created a live AudioContext. */
  get isUnlocked(): boolean {
    return this.unlocked;
  }

  /** True when the engine is actively running in a supported non-automated browser. */
  get isAvailable(): boolean {
    return !this.disabled;
  }

  /** Installs gesture unlock and tab visibility listeners. Safe to call once at boot. */
  start(): void {
    if (this.disabled || this.cleanupLifecycle || typeof document === 'undefined') return;
    this.hidden = document.visibilityState !== 'visible';

    const onGesture = (): void => {
      this.unlockFromGesture();
    };
    const onVisibility = (): void => {
      this.hidden = document.visibilityState !== 'visible';
      this.syncRunState();
    };

    for (const ev of GESTURE_EVENTS) window.addEventListener(ev, onGesture, { capture: true, passive: true });
    this.removeGestures = () => {
      for (const ev of GESTURE_EVENTS) window.removeEventListener(ev, onGesture, { capture: true });
      this.removeGestures = null;
    };
    document.addEventListener('visibilitychange', onVisibility);

    this.cleanupLifecycle = () => {
      this.removeGestures?.();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }

  /** Resets the generative composer seed (e.g. on new game or save load) without restarting audio. */
  setSeed(seed: number): void {
    this.composer = new GenerativeComposer(seed, this.era);
  }

  /** Applies volume, mute, and reduced-effects preferences. */
  applyPrefs(next: AudioPrefsState): void {
    this.prefs = { ...next };
    this.mixer?.applyLevels({
      muted: next.audioMuted,
      master: next.masterVolume,
      music: next.musicVolume,
      sfx: next.sfxVolume,
    });
    this.syncSchedulerTimer();
  }

  /** Suspends audio while the game is paused and resumes on unpause (decision D10). */
  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.syncRunState();
  }

  /** Transitions the generative soundtrack smoothly to a new era. */
  setEra(era: number): void {
    const next = eraProfileId(era);
    if (next === this.era) return;
    this.era = next;
    this.composer.setEra(next);
    this.mixer?.crossfadeTo(next, CROSSFADE_SEC);
  }

  /** Plays a short, rate-limited, key-tuned sound effect when audio is live. */
  playSfx(id: SfxId, minGapMs = 150): boolean {
    const now = this.nowMs();
    const prev = this.lastSfxMs.get(id);
    if (prev !== undefined && now - prev < minGapMs) return false;
    this.lastSfxMs.set(id, now);

    if (this.disabled || this.prefs.audioMuted || this.prefs.masterVolume <= 0 || this.prefs.sfxVolume <= 0) return false;
    if (!this.ctx || !this.mixer || !this.noiseBuf || this.ctx.state !== 'running') return false;

    playSfxVoice(this.ctx, this.mixer.sfxBus, id, this.composer.keyContext(), this.noiseBuf, this.prefs.reducedEffects);
    return true;
  }

  /** Stops timers, removes listeners, and closes the AudioContext. */
  dispose(): void {
    this.stopScheduler();
    this.cleanupLifecycle?.();
    this.cleanupLifecycle = null;
    this.mixer?.dispose();
    this.mixer = null;
    this.noiseBuf = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.unlocked = false;
  }

  private unlockFromGesture(): void {
    if (this.disabled) return;
    if (!this.ctx) {
      const Ctor = resolveAudioContextCtor();
      if (!Ctor) return;
      try {
        const ctx = new Ctor();
        const mixer = createMixer(ctx, this.era);
        mixer.applyLevels({
          muted: this.prefs.audioMuted,
          master: this.prefs.masterVolume,
          music: this.prefs.musicVolume,
          sfx: this.prefs.sfxVolume,
        });
        this.ctx = ctx;
        this.mixer = mixer;
        this.noiseBuf = createNoiseBuffer(ctx);
        this.nextStepTime = ctx.currentTime + 0.08;
      } catch {
        return;
      }
    }
    this.unlocked = true;
    this.removeGestures?.();
    this.syncRunState();
  }

  private shouldRun(): boolean {
    return !this.disabled && this.unlocked && !this.paused && !this.hidden;
  }

  private shouldScheduleMusic(): boolean {
    return this.shouldRun() && !this.prefs.audioMuted && this.prefs.masterVolume > 0 && this.prefs.musicVolume > 0;
  }

  private syncRunState(): void {
    if (!this.ctx) return;
    if (this.shouldRun()) {
      if (this.ctx.state !== 'running') {
        void this.ctx.resume().then(
          () => {
            if (this.ctx && this.shouldRun()) {
              this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.06);
              this.syncSchedulerTimer();
            }
          },
          () => {},
        );
      }
      this.syncSchedulerTimer();
    } else {
      this.stopScheduler();
      if (this.ctx.state === 'running') void this.ctx.suspend().catch(() => {});
    }
  }

  private syncSchedulerTimer(): void {
    if (this.shouldScheduleMusic() && this.ctx?.state === 'running') {
      if (this.schedulerTimer === null) {
        this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.05);
        this.scheduleAhead();
        this.schedulerTimer = setInterval(() => this.scheduleAhead(), SCHEDULER_INTERVAL_MS);
      }
    } else {
      this.stopScheduler();
    }
  }

  private stopScheduler(): void {
    if (this.schedulerTimer !== null) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  /** Lookahead scheduler: schedules exact AudioContext timestamps ahead of currentTime. */
  private scheduleAhead(): void {
    const ctx = this.ctx;
    const mixer = this.mixer;
    const noiseBuf = this.noiseBuf;
    if (!ctx || !mixer || !noiseBuf || ctx.state !== 'running' || !this.shouldScheduleMusic()) return;

    // If the clock fell far behind (e.g. system sleep), jump cleanly ahead without burst-playing.
    if (this.nextStepTime < ctx.currentTime - 0.5) {
      this.nextStepTime = ctx.currentTime + 0.06;
    }

    const horizon = ctx.currentTime + LOOKAHEAD_SEC;
    while (this.nextStepTime < horizon) {
      const step = this.composer.nextStep();
      const dest = mixer.eraBuses[step.era];
      for (const note of step.notes) {
        scheduleMusicNote(ctx, dest, note, this.nextStepTime, step.stepSec, noiseBuf);
      }
      this.nextStepTime += step.stepSec;
    }
  }
}
