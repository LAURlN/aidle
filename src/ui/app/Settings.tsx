/**
 * Settings: device preferences (theme, notation, effects, scale, ticker),
 * the auto-pause level (saved with the game's meta), saves, and build info.
 */
import type { ComponentChildren } from 'preact';
import type { AutoPause } from '#engine/core/state.ts';
import type { Notation } from '#shared/format/index.ts';
import { BUILD_ID } from '#platform/persistence.ts';
import { prefs, setPref, UI_SCALES, type ThemePref } from '#platform/prefs.ts';
import { command } from '#ui/bridge/command.ts';
import { useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { SaveSettings } from './SaveSettings.tsx';
import css from './Settings.module.css';

function Choice<T extends string | number | boolean>(props: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div class={css['setting']}>
      <span aria-hidden="true">{props.label}</span>
      <fieldset class={k['seg']}>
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
      <Section title="Game">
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
