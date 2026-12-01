/**
 * Area-tailored model training focus controls (owner, 2026-12-01): 1-tap
 * specialization presets, custom sliders, normalized % shares, and live
 * benchmark/market effect previews.
 */
import type { Content } from '#engine/core/content.ts';
import { normaliseFocus } from '#engine/systems/models/formula.ts';
import k from '#ui/kit/kit.module.css';
import css from './focus-picker.module.css';

export interface AxisInfo {
  id: string;
  label: string;
  effect: string;
}

export interface FocusPreset {
  id: string;
  name: string;
  weights: Record<string, number>;
}

const AREA_AXES: Readonly<Record<string, readonly AxisInfo[]>> = {
  vision: [
    { id: 'speed', label: 'Latency & speed', effect: 'PictureNet, photo licences & serving speed' },
    { id: 'reasoning', label: 'Recognition accuracy', effect: 'ObjectBench & fine-grained detection' },
    { id: 'creative', label: 'Visual features', effect: 'Varied scenes & generalisation' },
  ],
  text: [
    { id: 'reasoning', label: 'Reasoning', effect: 'Developer API, Enterprise, math & science' },
    { id: 'coding', label: 'Coding', effect: 'Coding tools & CodeEval' },
    { id: 'creative', label: 'Creative', effect: 'Consumer chat & writing' },
    { id: 'agentic', label: 'Agentic', effect: 'Tool-use & Ticket Closer' },
    { id: 'speed', label: 'Speed', effect: 'Serving throughput on Pareto Speed' },
  ],
  image: [
    { id: 'creative', label: 'Aesthetics & style', effect: 'Pixel Arena & Image apps' },
    { id: 'reasoning', label: 'Prompt adherence', effect: 'PromptGrid & complex scenes' },
    { id: 'speed', label: 'Render speed', effect: 'Faster generation on Pareto Speed' },
  ],
};

const AREA_PRESETS: Readonly<Record<string, readonly FocusPreset[]>> = {
  vision: [
    { id: 'balanced', name: 'Balanced', weights: { speed: 2, reasoning: 2, creative: 1 } },
    { id: 'fast', name: 'Fast classifier', weights: { speed: 4, reasoning: 1, creative: 0 } },
    { id: 'accurate', name: 'Precision vision', weights: { speed: 1, reasoning: 4, creative: 1 } },
  ],
  text: [
    { id: 'balanced', name: 'Balanced', weights: { reasoning: 2, coding: 2, creative: 2, agentic: 1, speed: 1 } },
    { id: 'api', name: 'API & reasoning', weights: { reasoning: 4, coding: 1, creative: 0, agentic: 1, speed: 1 } },
    { id: 'coder', name: 'Coder & agent', weights: { reasoning: 2, coding: 4, creative: 0, agentic: 3, speed: 1 } },
    { id: 'chat', name: 'Chat & creative', weights: { reasoning: 1, coding: 0, creative: 4, agentic: 0, speed: 2 } },
    { id: 'speed', name: 'Speed demon', weights: { reasoning: 1, coding: 1, creative: 1, agentic: 0, speed: 4 } },
  ],
  image: [
    { id: 'balanced', name: 'Balanced', weights: { creative: 2, reasoning: 2, speed: 1 } },
    { id: 'studio', name: 'Studio art', weights: { creative: 4, reasoning: 1, speed: 0 } },
    { id: 'prompt', name: 'Prompt faithful', weights: { creative: 1, reasoning: 4, speed: 0 } },
    { id: 'fast', name: 'Fast render', weights: { creative: 1, reasoning: 0, speed: 4 } },
  ],
};

export function axesForArea(area: string, content: Content): readonly AxisInfo[] {
  return AREA_AXES[area] ?? content.focus.map((f) => ({ id: f.id, label: f.name, effect: '' }));
}

export function presetsForArea(area: string): readonly FocusPreset[] {
  return AREA_PRESETS[area] ?? [];
}

/** Full focus map over all canonical axes with only this area's active axes seeded. */
export function defaultFocusForArea(area: string, content: Content): Record<string, number> {
  const base = Object.fromEntries(content.focus.map((f) => [f.id, 0]));
  const preset = presetsForArea(area)[0];
  if (preset) return { ...base, ...preset.weights };
  for (const ax of axesForArea(area, content)) base[ax.id] = 1;
  return base;
}

function sameWeights(a: Record<string, number>, b: Record<string, number>, axes: readonly AxisInfo[]): boolean {
  return axes.every((ax) => (a[ax.id] ?? 0) === (b[ax.id] ?? 0));
}

export function FocusPicker({
  area,
  content,
  focus,
  onChange,
}: {
  area: string;
  content: Content;
  focus: Record<string, number>;
  onChange: (next: Record<string, number>) => void;
}) {
  const axes = axesForArea(area, content);
  const presets = presetsForArea(area);
  const norm = normaliseFocus(focus) ?? {};
  const slope = content.tuning.rivals?.focusSlope ?? 0.6;
  const pivot = content.tuning.rivals?.focusPivot ?? 0.2;

  const applyPreset = (weights: Record<string, number>): void => {
    const clean = Object.fromEntries(content.focus.map((f) => [f.id, 0]));
    onChange({ ...clean, ...weights });
  };

  return (
    <fieldset class={css['box']} data-testid="focus-picker">
      <div class={css['head']}>
        <legend class={css['legend']}>Model focus</legend>
        {presets.length > 0 && (
          <fieldset class={css['presets']} aria-label="Focus presets">
            {presets.map((p) => {
              const active = sameWeights(focus, p.weights, axes);
              return (
                <button key={p.id} type="button" class={`${css['preset']} ${active ? css['presetOn'] : ''}`} aria-pressed={active} onClick={() => applyPreset(p.weights)} data-testid={`focus-preset-${p.id}`}>
                  {p.name}
                </button>
              );
            })}
          </fieldset>
        )}
      </div>
      <div class={css['rows']}>
        {axes.map((ax) => {
          const raw = focus[ax.id] ?? 0;
          const share = norm[ax.id] ?? 0;
          const adj = slope * (share - pivot);
          const sign = adj > 0.005 ? '+' : adj < -0.005 ? '−' : '';
          const adjText = Math.abs(adj) < 0.005 ? 'neutral' : `${sign}${Math.abs(adj).toFixed(2)} bench`;
          const tone = adj > 0.02 ? 'good' : adj < -0.02 ? 'muted' : undefined;
          return (
            <label key={ax.id} class={css['row']}>
              <span class={css['meta']}>
                <b>{ax.label}</b>
                {ax.effect && <small>{ax.effect}</small>}
              </span>
              <input
                type="range"
                min={0}
                max={4}
                step={1}
                value={raw}
                aria-label={`${ax.label} focus weight`}
                onInput={(e) => onChange({ ...focus, [ax.id]: Number(e.currentTarget.value) })}
              />
              <span class={`${css['readout']} ${k['num']}`}>
                <b>{Math.round(share * 100)} %</b>
                <small data-tone={tone}>{adjText}</small>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
