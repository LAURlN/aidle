/** Pure UI view-model tests for Lab › Models and Lab › Training: hidden ceilings, pre-RL hiding, fuzzy RL previews and report text. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { portfolioView } from '#ui/panels/lab-models/index.tsx';
import { cardView } from '#ui/panels/lab-models/ModelCard.tsx';
import { reportProps } from '#ui/panels/lab-models/reports.tsx';
import { axesForArea, defaultFocusForArea, presetsForArea } from '#ui/panels/lab-training/FocusPicker.tsx';
import { rlFuzzyPreview } from '#ui/panels/lab-training/PostTrainForm.tsx';
import { researchFocusView } from '#ui/panels/research-focus/index.tsx';
import { unlockRoadmapOf } from '#ui/panels/research-papers/Roadmap.tsx';
import { paperUnlockLabels } from '#ui/panels/research-papers/tree.ts';

const days = (d: number): number => simSecForDays(d, 1, content.pacing.calendar);

function freshLab(unlocks: string[] = []): Game {
  const g = Game.create(content, { seed: 5, nowMs: 0, checks: true });
  g.meta.settings.autoPause = 'never';
  for (const id of ['train_runs', 'models_tab', ...unlocks]) g.state.unlocks[id] = 0;
  g.markDirty();
  g.step(1e-6);
  return g;
}

describe('hidden ceilings & pre-RL UI', () => {
  it('hides RL bar/chips before rlhf unlocks and never returns ceiling or % closed in cardView', () => {
    const g = freshLab();
    g.dispatch('models/register', { name: 'Vision 1', area: 'vision', size: 'pro', focus: { speed: 1 }, runC: 17.5 });
    const m = g.state.models.list[0]!;
    const before = cardView(g, m.id);
    // showRl flag (index 10) is 0 before rlhf unlocks.
    expect(before[10]).toBe(0);
    expect(before.join(' ')).not.toMatch(/ceiling|closed/i);

    g.state.unlocks['rlhf'] = 0;
    const after = cardView(g, m.id);
    expect(after[10]).toBe(1);
    expect(after.join(' ')).not.toMatch(/ceiling|closed/i);
  });

  it('rlFuzzyPreview never leaks the hidden ceiling: identical prior range for high vs low hidden headroom', () => {
    const g = freshLab(['rlhf']);
    g.dispatch('models/register', { name: 'LowH', area: 'text', size: 'pro', focus: { reasoning: 1 }, runC: 20 });
    g.dispatch('models/register', { name: 'HighH', area: 'text', size: 'pro', focus: { reasoning: 1 }, runC: 20 });
    const [a, b] = g.state.models.list;
    a!.base.headroom = 0.5;
    a!.base.ceiling = a!.base.cap + 0.5;
    b!.base.headroom = 3.0;
    b!.base.ceiling = b!.base.cap + 3.0;
    expect(rlFuzzyPreview(g, a!.id, 'rlhf', 'standard')).toEqual(rlFuzzyPreview(g, b!.id, 'rlhf', 'standard'));
  });

  it('run, RL and distillation reports never expose ceiling or % closed and describe forecast variance', () => {
    const g = freshLab(['rlhf', 'distill']);
    g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7 });
    g.state.models.queue[0]!.noise = 0.08;
    g.advance(days(7) + 1);
    const runRep = reportProps(g, g.state.models.reports.at(-1)!);
    const fcRow = runRep?.rows.find((r) => r.label === 'Forecast');
    expect(fcRow?.note).toContain('lucky seed');

    const m = g.state.models.list[0]!;
    g.dispatch('models/queueRun', { kind: 'rl', model: m.id, method: 'rlhf', intensity: 'heavy' });
    for (let i = 0; i < 40 && g.state.models.queue.length > 0; i++) g.advance(days(2));
    const rlRep = reportProps(g, g.state.models.reports.at(-1)!);
    const rlText = JSON.stringify(rlRep);
    expect(rlText).not.toMatch(/ceiling|headroom closed/i);
  });

  it('groups Lab › Models into separate sections by model area', () => {
    const g = freshLab(['text_area', 'image_area']);
    g.dispatch('models/register', { name: 'Vision 1', area: 'vision', size: 'pro', focus: { speed: 1 }, runC: 18 });
    g.dispatch('models/register', { name: 'Text 1', area: 'text', size: 'mini', focus: { reasoning: 1 }, runC: 21 });
    const view = portfolioView(g);
    expect(view.buckets.map((b) => [b.area, b.ids.length])).toEqual([
      ['vision', 1],
      ['text', 1],
      ['image', 0],
    ]);
    expect(view.latestArea).toBe('text');
  });

  it('builds Research › Focus view with open vs locked tracks and area-tailored training focus presets', () => {
    const g = freshLab(['research_hub']);
    g.state.research.trackXp['vision_craft'] = 200;
    const focus = researchFocusView(g);
    expect(focus.tracks.map((t) => t.id)).toEqual(['vision_craft', 'systems_ops', 'research_craft']);
    expect(focus.locked.map((t) => t.id)).toContain('text_craft');
    expect(focus.tracks[0]!.level).toBe(1);
    expect(focus.tracks[0]!.bonus).toContain('Vision algorithms');

    expect(axesForArea('vision', content).map((a) => a.id)).toEqual(['speed', 'reasoning', 'creative']);
    expect(axesForArea('text', content)).toHaveLength(5);
    expect(axesForArea('image', content).map((a) => a.id)).toEqual(['creative', 'reasoning', 'speed']);
    expect(presetsForArea('text').length).toBeGreaterThanOrEqual(4);
    expect(defaultFocusForArea('vision', content)['coding']).toBe(0);
    expect(defaultFocusForArea('vision', content)['speed']).toBeGreaterThan(0);
  });

  it('unlocks Distillation immediately from the Knowledge distillation paper and exposes paper unlocks on the roadmap', () => {
    const g = freshLab(['research_hub']);
    g.state.research.done['relu_dropout'] = 0;
    g.state.research.done['adam'] = 0;
    g.state.research.done['batchnorm'] = 0;
    g.state.research.done['resnet'] = 0;
    g.state.resources['insight'] = 1e6;
    expect(g.state.unlocks['distill']).toBeUndefined();
    expect(g.dispatch('research/buy', { node: 'knowledge_distill' })).toEqual({ ok: true });
    expect(g.state.unlocks['distill']).toBeDefined();

    expect(paperUnlockLabels('knowledge_distill', content)).toContain('Distillation');
    expect(paperUnlockLabels('few_shot', content)).toContain('Launch Table');
    const roadmap = unlockRoadmapOf(g);
    const distillItem = roadmap.find((x) => x.id === 'distill');
    expect(distillItem?.unlocked).toBe(true);
    expect(distillItem?.source).toBe('paper');
    const launchItem = roadmap.find((x) => x.id === 'launch_table');
    expect(launchItem?.source).toBe('paper');
    expect(launchItem?.requirement).toContain('Few-shot learners');
  });
});
