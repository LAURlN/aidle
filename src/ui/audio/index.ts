/**
 * UI→Audio bridge: subscribes to engine state through `view` (era, pause,
 * playthrough seed, new incidents), command outcomes, outbox messages, and
 * device preferences, routing them into the browser Web Audio engine.
 */
import { effect } from '@preact/signals';
import { effectiveEra, FIELD_ERA_STAT, yearAtDay } from '#engine/core/calendar.ts';
import { audio, type SfxId } from '#platform/audio/index.ts';
import { prefs, reducedMotion } from '#platform/prefs.ts';
import { onCommandResult, onOutbox } from '#ui/bridge/command.ts';
import { view } from '#ui/bridge/session.ts';
import { SOUND_MAP, soundForCommand, soundForOutbox } from './mapping.ts';

export { allowSfx, SOUND_MAP, soundForCommand, soundForOutbox, type SfxId } from './mapping.ts';

let stopBridge: (() => void) | null = null;

/** Starts the reactive audio bridge once at app boot. Returns a cleanup function. */
export function startAudioBridge(): () => void {
  if (stopBridge) return stopBridge;

  audio.start();

  const eraView = view((g) => {
    const cal = g.content.pacing.calendar;
    const fieldEra = g.content.byId.stats.has(FIELD_ERA_STAT) ? g.stat(FIELD_ERA_STAT) : 0;
    const year = g.content.byId.stats.has('time.year') ? g.stat('time.year') : yearAtDay(g.state.time.day, cal);
    return effectiveEra(year, fieldEra, cal);
  });
  const pausedView = view((g) => g.state.clock.paused);
  const seedView = view((g) => g.state.info.seed);
  const incidentView = view((g) => {
    const list = g.state.world.incidents;
    const last = list[list.length - 1];
    return last ? `${g.state.info.seed}:${list.length}:${last.day}:${last.severity}` : `${g.state.info.seed}:0`;
  });

  const syncPrefs = (): void => {
    const p = prefs.value;
    audio.applyPrefs({
      audioMuted: p.audioMuted,
      masterVolume: p.masterVolume,
      musicVolume: p.musicVolume,
      sfxVolume: p.sfxVolume,
      reducedEffects: reducedMotion(),
    });
  };

  const stopPrefs = effect(syncPrefs);
  const stopEra = effect(() => {
    audio.setEra(eraView.value);
  });
  const stopPaused = effect(() => {
    audio.setPaused(pausedView.value);
  });
  const stopSeed = effect(() => {
    audio.setSeed(seedView.value);
  });

  // Track incidents per playthrough so loading a save or fixture never fires stale cues.
  let seenSeed: number | null = null;
  let seenIncidentKey: string | null = null;
  const stopIncidents = effect(() => {
    const seed = seedView.value;
    const key = incidentView.value;
    if (seenSeed !== seed) {
      seenSeed = seed;
      seenIncidentKey = key;
      return;
    }
    if (key !== seenIncidentKey) {
      seenIncidentKey = key;
      if (!key.endsWith(':0')) audio.playSfx('incident', SOUND_MAP.minGapMs.incident);
    }
  });

  const offOutbox = onOutbox((msg) => {
    const id = soundForOutbox(msg);
    if (id) audio.playSfx(id, SOUND_MAP.minGapMs[id]);
  });

  const offCmd = onCommandResult((type, ok, quiet) => {
    const id = soundForCommand(type, ok, quiet);
    if (id) audio.playSfx(id, SOUND_MAP.minGapMs[id]);
  });

  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const onMotionChange = (): void => syncPrefs();
  mq?.addEventListener('change', onMotionChange);

  stopBridge = () => {
    stopPrefs();
    stopEra();
    stopPaused();
    stopSeed();
    stopIncidents();
    offOutbox();
    offCmd();
    mq?.removeEventListener('change', onMotionChange);
    audio.dispose();
    stopBridge = null;
  };
  return stopBridge;
}

/** Lightweight hook for UI components that want to read audio levels or trigger a cue. */
export function useAudio(): {
  muted: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  play: (id: SfxId) => boolean;
} {
  const p = prefs.value;
  return {
    muted: p.audioMuted,
    masterVolume: p.masterVolume,
    musicVolume: p.musicVolume,
    sfxVolume: p.sfxVolume,
    play: (id) => audio.playSfx(id, SOUND_MAP.minGapMs[id]),
  };
}
