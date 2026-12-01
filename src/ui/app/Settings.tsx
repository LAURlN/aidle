/**
 * Settings: device preferences (theme, notation, effects, scale, ticker,
 * audio), the auto-pause level (saved with the game's meta), saves, and build
 * info. [NEON] audio labels are placeholder.
 */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { DIFFICULTY_LABEL, type AutoPause } from '#engine/core/state.ts';
import type { Notation } from '#shared/format/index.ts';
import { BUILD_ID } from '#platform/persistence.ts';
import { prefs, setPref, UI_SCALES, type ThemePref } from '#platform/prefs.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { SaveSettings } from './SaveSettings.tsx';
import css from './Settings.module.css';

function Choice<T extends string | number | boolean>(props: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
  tap?: boolean;
  testId?: string;
}) {
  return (
    <div class={css['setting']} data-testid={props.testId}>
      <span aria-hidden="true">{props.label}</span>
      <fieldset class={`${k['seg']}${props.tap ? ` ${css['tapSeg']}` : ''}`}>
        <legend class="sr-only">{props.label}</legend>
        {props.options.map(([v, text]) => (
          <button key={String(v)} type="button" aria-pressed={props.value === v} onClick={() => props.onChange(v)}>
            {text}
          </button>
        ))}
      </fieldset>
    </div>
  );
}

function VolumeSlider(props: { id: string; label: string; value: number; muted: boolean; onChange: (v: number) => void }) {
  const pct = Math.round(props.value * 100);
  return (
    <div class={css['sliderRow']} data-muted={props.muted}>
      <div class={css['sliderHead']}>
        <label for={props.id}>{props.label}</label>
        <span class={`${k['num']} ${css['sliderVal']}`}>{`${fmt.num(pct)}%`}</span>
      </div>
      <input
        id={props.id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={pct}
        aria-valuetext={`${pct}%${props.muted ? ', muted' : ''}`}
        data-testid={props.id}
        onInput={(e) => props.onChange(Number(e.currentTarget.value) / 100)}
      />
    </div>
  );
}

function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class={css['section']}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

const THEMES = [
  ['system', 'Auto'],
  ['light', 'Light'],
  ['dark', 'Dark'],
] as const satisfies readonly (readonly [ThemePref, string])[];
const NOTATIONS = [
  ['standard', '1.23M'],
  ['scientific', '1.23e6'],
  ['engineering', '1.23e6 (eng)'],
] as const satisfies readonly (readonly [Notation, string])[];
const AUTO_PAUSE = [
  ['all', 'All decisions'],
  ['important', 'Important'],
  ['never', 'Never'],
] as const satisfies readonly (readonly [AutoPause, string])[];

export function Settings() {
  const p = prefs.value;
  const autoPause = useView((g) => g.meta.settings.autoPause).value;
  const muted = useView((g) => g.state.world.muted).value;
  const labName = useView((g) => g.state.info.labName).value;
  const difficulty = useView((g) => g.state.info.difficulty ?? 'standard').value;
  const [draftLab, setDraftLab] = useState('');
  const saveLabName = (e: Event): void => {
    e.preventDefault();
    const next = draftLab.trim();
    if (next && next !== labName && command('clock/renameLab', { name: next }).ok) setDraftLab('');
  };
  return (
    <div class={css['settings']} data-testid="settings">
      <Section title="Display">
        <Choice label="Theme" value={p.theme} options={THEMES} onChange={(v) => setPref('theme', v)} />
        <Choice label="Numbers" value={p.notation} options={NOTATIONS} onChange={(v) => setPref('notation', v)} />
        <Choice label="UI scale" value={p.uiScale} options={UI_SCALES.map((s) => [s, `${Math.round(s * 100)}%`] as const)} onChange={(v) => setPref('uiScale', v)} />
        <Choice
          label="Effects"
          value={p.reducedEffects}
          options={[
            [false, 'Full'],
            [true, 'Reduced'],
          ]}
          onChange={(v) => setPref('reducedEffects', v)}
        />
        <Choice
          label="News ticker"
          value={p.ticker}
          options={[
            [true, 'On'],
            [false, 'Off'],
          ]}
          onChange={(v) => setPref('ticker', v)}
        />
      </Section>
      <Section title="Sound">
        {/* [NEON] placeholder copy */}
        <Choice
          label="Audio"
          value={p.audioMuted}
          options={[
            [false, 'On'],
            [true, 'Muted'],
          ]}
          tap
          testId="audio-mute"
          onChange={(v) => setPref('audioMuted', v)}
        />
        <VolumeSlider id="audio-master" label="Master" value={p.masterVolume} muted={p.audioMuted} onChange={(v) => setPref('masterVolume', v)} />
        <VolumeSlider id="audio-music" label="Music" value={p.musicVolume} muted={p.audioMuted} onChange={(v) => setPref('musicVolume', v)} />
        <VolumeSlider id="audio-sfx" label="Sound effects" value={p.sfxVolume} muted={p.audioMuted} onChange={(v) => setPref('sfxVolume', v)} />
        <p class={css['note']}>Starts after your first tap and pauses with the game. Reduced effects softens sound cues.</p>
      </Section>
      <Section title="Game">
        <form class={css['labRename']} onSubmit={saveLabName}>
          <label class={css['field']}>
            <span>Lab name · Difficulty: {DIFFICULTY_LABEL[difficulty] ?? 'Standard'}</span>
            <input
              value={draftLab}
              maxLength={40}
              placeholder={labName}
              autocomplete="off"
              onInput={(e) => setDraftLab(e.currentTarget.value)}
              data-testid="lab-rename-input"
            />
          </label>
          <button type="submit" class={k['btn']} disabled={!draftLab.trim() || draftLab.trim() === labName} data-testid="lab-rename-save">
            Rename lab
          </button>
        </form>
        <Choice label="Auto-pause" value={autoPause} options={AUTO_PAUSE} onChange={(level) => command('clock/setAutoPause', { level })} />
        <Choice
          label="Staff remarks"
          value={muted}
          options={[
            [false, 'In the log'],
            [true, 'Muted'],
          ]}
          onChange={(v) => command('world/mute', { muted: v })}
        />
      </Section>
      <Section title="Save">
        <SaveSettings />
      </Section>
      <p class={css['about']}>AIdle · build {BUILD_ID}</p>
    </div>
  );
}
