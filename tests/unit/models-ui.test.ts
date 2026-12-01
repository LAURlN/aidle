/** Pure UI view-model tests for Lab › Models and Lab › Training: hidden ceilings, pre-RL hiding, fuzzy RL previews and report text. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { modelStandings } from '#engine/systems/models/standing.ts';
import { portfolioView } from '#ui/panels/lab-models/index.tsx';
import { cardView } from '#ui/panels/lab-models/ModelCard.tsx';
import { reportProps } from '#ui/panels/lab-models/reports.tsx';
import { axesForArea, defaultFocusForArea, presetsForArea } from '#ui/panels/lab-training/FocusPicker.tsx';
import { rlFuzzyPreview } from '#ui/panels/lab-training/PostTrainForm.tsx';
import { pretrainPreview } from '#ui/panels/lab-training/RunConfig.tsx';
import { reviewView } from '#ui/app/ModelReadyModal.tsx';
import { frontierPriceData } from '#ui/panels/lab-frontier/price-data.ts';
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
    expect(focus.tracks.map((t) => t.id)).toEqual(['vision_craft', 'systems_ops', 'research_craft', 'token_craft']);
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

  it('classifies model standing (world_top, lab_top, outclassed) and auto-retires outclassed idle models while protecting live products', () => {
    const g = freshLab(['text_area', 'launch_table']);
    // Rival stronger than our Pro so our Pro is lab_top on General but not world_top, while our Coding Pro is world_top on Coding!
    g.state.models.rivals.text.push({
      id: 'x1',
      lab: 'pondmind',
      name: 'PondMind Text 1',
      capability: 23.5,
      bench: 23.5,
      price: 20,
      day: 0,
      gen: 1,
      straw: '',
    });
    g.dispatch('models/register', { name: 'Old Weak Pro', area: 'text', size: 'pro', focus: { reasoning: 0.5, coding: 0.5 }, runC: 21.0 });
    g.dispatch('models/register', { name: 'Better Mini', area: 'text', size: 'mini', focus: { reasoning: 0.5, coding: 0.5 }, runC: 23.0 });
    g.dispatch('models/register', { name: 'Coding Star', area: 'text', size: 'pro', focus: { coding: 0.9, reasoning: 0.1 }, runC: 23.6 });
    const [oldPro, betterMini, codingStar] = g.state.models.list;

    const st = modelStandings(g.content, g.state, g.state.models, g.stat('serve.eff') || 1);
    expect(st.get(codingStar!.id)?.tier).toBe('world_top');
    expect(st.get(betterMini!.id)?.tier).toBe('world_top');
    // Old Weak Pro is strictly outclassed by Better Mini (Mini is cheaper, faster AND higher capability on every track).
    expect(st.get(oldPro!.id)?.tier).toBe('outclassed');
    expect(st.get(oldPro!.id)?.outclassedBy).toBe('Better Mini');

    // Enabling auto-retire immediately retires idle outclassed models.
    expect(g.dispatch('models/setAutoRetire', { on: true })).toEqual({ ok: true });
    expect(oldPro!.retired).toBe(true);
    expect(betterMini!.retired).toBe(false);
    expect(codingStar!.retired).toBe(false);

    // If an outclassed model is currently live on sale as a product, auto-retire protects it.
    g.dispatch('models/register', { name: 'Live Legacy', area: 'text', size: 'pro', focus: { reasoning: 0.5, coding: 0.5 }, runC: 21.5 });
    const liveLegacy = g.state.models.list.at(-1)!;
    g.state.models.products.push({
      id: 'p1',
      name: 'Legacy API',
      model: liveLegacy.id,
      area: 'text',
      form: 'api',
      price: 'standard',
      customPrice: 0,
      personality: '',
      announce: 'quiet',
      day: 0,
      score: 7,
      bonus: 0,
      reported: true,
      penalty: 0,
      penaltyUntil: 0,
    });
    expect(g.dispatch('models/retireOutclassed', { area: 'text' })).toEqual({ ok: true });
    expect(liveLegacy.retired).toBe(false);
  });

  it('keeps newly trained models internal until deliberately released under a chosen name and price class', () => {
    const g = freshLab(['text_area']);
    g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7 });
    g.advance(days(7) + 1);
    const m = g.state.models.list[0]!;
    expect(m.internal).toBe(true);
    // Internal model stays off public leaderboard until released.
    expect(g.stat('lab.rank.vision')).toBe(0);

    // Release a Pro model cheaply in Economy class under a new name.
    expect(g.dispatch('models/release', { id: m.id, name: 'Public Apex', priceClass: 'economy' })).toEqual({ ok: true });
    expect(m.internal).toBe(false);
    expect(m.name).toBe('Public Apex');
    expect(m.releasePriceClass).toBe('economy');
    expect(m.releasePrice).toBeCloseTo(0.15, 4);

    // Can also release a small lucky Nano in Flagship class to pretend it's a flagship model.
    g.dispatch('models/register', { name: 'Lucky Nano', area: 'text', size: 'nano', focus: { reasoning: 1 }, runC: 24 });
    const nano = g.state.models.list.at(-1)!;
    expect(g.dispatch('models/release', { id: nano.id, name: 'Mega Ultra', priceClass: 'flagship' })).toEqual({ ok: true });
    expect(nano.name).toBe('Mega Ultra');
    expect(nano.releasePriceClass).toBe('flagship');
    expect(nano.releasePrice).toBeCloseTo(50, 4);
  });

  it('forecasts the exact same Artificial Intelligence Index that appears on model cards, reports, and Frontier', () => {
    const g = freshLab(['text_area', 'sizes_focus']);
    const cfg = { area: 'vision', size: 'pro', paramsB: 0, focus: { speed: 2, reasoning: 2, creative: 1 }, days: 7, yolo: false };
    const [forecastText] = pretrainPreview(g, cfg);
    const likelyMatch = forecastText?.match(/likely\s+([0-9.]+)/);
    expect(likelyMatch).not.toBeNull();
    const expectedAi = Number(likelyMatch![1]);

    expect(g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', size: 'pro', focus: cfg.focus, days: 7, yolo: false }).ok).toBe(true);
    g.state.models.queue[0]!.noise = 0;
    g.advance(days(7) + 1);
    const m = g.state.models.list.at(-1)!;
    const card = cardView(g, m.id);
    const rep = reportProps(g, g.state.models.reports.at(-1)!);
    const pt = frontierPriceData(g, 'vision').points.find((p) => p.modelId === m.id)!;

    expect(Number(card[2])).toBeCloseTo(expectedAi, 1);
    expect(Number(rep?.headline.value)).toBeCloseTo(expectedAi, 1);
    expect(pt.aiIndex).toBeCloseTo(expectedAi, 1);
  });

  it('opens a review pop-up with benchmarks, auto-pauses per settings, supports keepInternal/release/retire, and reminds after 60 days', () => {
    const g = freshLab(['text_area']);
    g.meta.settings.autoPause = 'important';
    expect(g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7 }).ok).toBe(true);
    g.advance(days(7) + 1);
    const m = g.state.models.list[0]!;
    expect(g.state.models.pendingReview).toBe(m.id);
    expect(g.state.clock.paused).toBe(true);

    const rev = reviewView(g, null);
    expect(rev).not.toBeNull();
    expect(rev!.id).toBe(m.id);
    expect(rev!.benchmarks.length).toBeGreaterThan(0);
    expect(rev!.autoPaused).toBe(true);

    // Keep internal clears the review pop-up while leaving the model unreleased.
    expect(g.dispatch('models/keepInternal', { id: m.id })).toEqual({ ok: true });
    expect(g.state.models.pendingReview).toBe('');
    expect(m.internal).toBe(true);
    expect(reviewView(g, null)).toBeNull();
    expect(portfolioView(g).unreleased.map((u) => u.id)).toContain(m.id);

    // After 60+ in-game days sitting unreleased, a one-time stale reminder fires.
    g.meta.settings.autoPause = 'never';
    g.outbox.drain();
    g.advance(days(62));
    const notices = g.outbox.drain();
    expect(notices.some((n) => n.type === 'toast' && n.key === `unreleased:${m.id}`)).toBe(true);
    expect(m.internalReminded).toBeGreaterThan(0);

    // Releasing later clears internal status cleanly.
    expect(g.dispatch('models/release', { id: m.id, priceClass: 'budget' })).toEqual({ ok: true });
    expect(m.internal).toBe(false);
    expect(portfolioView(g).unreleased).toHaveLength(0);
  });

  it('supports continuous custom parameter counts (tiny models are awful, huge models scale up time & serve cost, capped at 2T)', () => {
    const g = freshLab(['text_area', 'models_tab', 'run_lengths']);
    // Tiny 10M model (0.01B): fast training, tiny serve cost, terrible AI Index.
    expect(g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 14, paramsB: 0.01 }).ok).toBe(true);
    const tinyJob = g.state.models.queue.at(-1)!;
    expect(tinyJob.paramsB).toBeCloseTo(0.01, 4);
    expect(tinyJob.days).toBeLessThan(14);
    tinyJob.noise = 0;
    g.advance(days(tinyJob.days) + 1);
    const tiny = g.state.models.list.at(-1)!;
    expect(tiny.paramsB).toBeCloseTo(0.01, 4);

    // Huge 5000B request gets clamped to MAX_PARAMS_B (2000B = 2T) and scales up training time.
    expect(g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 14, paramsB: 5000 }).ok).toBe(true);
    const hugeJob = g.state.models.queue.at(-1)!;
    expect(hugeJob.paramsB).toBe(2000);
    expect(hugeJob.days).toBeGreaterThan(14);
    hugeJob.noise = 0;
    g.advance(days(hugeJob.days) + 1);
    const huge = g.state.models.list.at(-1)!;

    const pts = frontierPriceData(g, 'vision').points;
    const tinyPt = pts.find((p) => p.modelId === tiny.id)!;
    const hugePt = pts.find((p) => p.modelId === huge.id)!;
    expect(tinyPt.size).toBe('10M');
    expect(hugePt.size).toBe('2T');
    expect(tinyPt.aiIndex).toBeLessThan(10);
    expect(hugePt.aiIndex).toBeGreaterThan(tinyPt.aiIndex + 25);
    expect(hugePt.serveCost).toBeGreaterThan(tinyPt.serveCost * 10);
    expect(tinyPt.tps).toBeGreaterThan(hugePt.tps);
  });

  it('supports free custom $/M pricing on release, launch, and reprice, plus token efficiency lowering task price', () => {
    const g = freshLab(['text_area', 'sizes_focus', 'launch_table', 'research_hub']);
    g.dispatch('models/register', { name: 'Alpha', area: 'text', size: 'pro', focus: { reasoning: 1 }, runC: 23.5 });
    const m = g.state.models.list.at(-1)!;
    // Release at $0.05/M (below Economy preset)
    expect(g.dispatch('models/release', { id: m.id, customPrice: 0.05 })).toEqual({ ok: true });
    expect(m.releasePrice).toBeCloseTo(0.05, 4);
    expect(m.internal).toBe(false);

    // Launch product with free custom $/M price ($0.02/M), then reprice to $150/M (premium band).
    expect(g.dispatch('models/launch', { form: 'api', model: m.id, customPrice: 0.02, announce: 'quiet' })).toEqual({ ok: true });
    const prod = g.state.models.products.at(-1)!;
    expect(prod.customPrice).toBeCloseTo(0.02, 4);
    expect(g.dispatch('models/reprice', { id: prod.id, customPrice: 150 })).toEqual({ ok: true });
    expect(prod.customPrice).toBeCloseTo(150, 4);
    expect(prod.price).toBe('premium');

    // Token efficiency reduces effective task price on Frontier.
    g.advance(1);
    const before = frontierPriceData(g, 'text').points.find((p) => p.modelId === m.id)!;
    expect(before.price).toBeCloseTo(150, 2);
    g.state.research.trackXp['token_craft'] = 5000;
    expect(g.dispatch('research/setTrackAlloc', { track: 'token_craft', share: 1 })).toEqual({ ok: true });
    g.advance(1);
    const after = frontierPriceData(g, 'text').points.find((p) => p.modelId === m.id)!;
    expect(after.tokenEff).toBeGreaterThan(before.tokenEff);
    expect(after.taskPrice).toBeLessThan(before.taskPrice);
  });

  it('distilled models show their own cheaper price immediately and repricing updates views while paused', () => {
    const g = freshLab(['text_area', 'models_tab', 'launch_table', 'distill']);
    g.dispatch('models/register', { name: 'Flagship Ultra', area: 'text', size: 'ultra', focus: { reasoning: 1 }, runC: 17.5 });
    const teacher = g.state.models.list.at(-1)!;
    expect(g.dispatch('models/release', { id: teacher.id, priceClass: 'flagship' })).toEqual({ ok: true });
    expect(g.dispatch('models/launch', { form: 'api', model: teacher.id, price: 'premium', announce: 'quiet' })).toEqual({ ok: true });

    // Distil a Nano student from the Flagship Ultra.
    expect(g.dispatch('models/queueRun', { kind: 'distill', teacher: teacher.id, size: 'nano' })).toEqual({ ok: true });
    g.advance(days(5));
    const student = g.state.models.list.find((m) => m.teacher === teacher.id)!;
    expect(student).toBeDefined();

    // Student's preview and frontier price are immediately cheaper than the flagship teacher's ($50/M).
    const rev = reviewView(g, null);
    expect(rev?.id).toBe(student.id);
    expect(rev!.pricePerM).toBeLessThan(10);
    const pts = frontierPriceData(g, 'text').points;
    const teacherPt = pts.find((p) => p.modelId === teacher.id)!;
    const studentPt = pts.find((p) => p.modelId === student.id)!;
    expect(teacherPt.price).toBeCloseTo(50, 2);
    expect(studentPt.price).toBeLessThan(5);

    // Launching and repricing the student updates Frontier immediately without advancing a tick (even while paused).
    g.dispatch('clock/setPaused', { paused: true });
    expect(g.dispatch('models/launch', { form: 'api', model: student.id, customPrice: 0.25, announce: 'quiet' })).toEqual({ ok: true });
    const prod = g.state.models.products.find((p) => p.model === student.id)!;
    expect(frontierPriceData(g, 'text').points.find((p) => p.modelId === student.id)!.price).toBeCloseTo(0.25, 4);
    expect(g.dispatch('models/reprice', { id: prod.id, customPrice: 1.5 })).toEqual({ ok: true });
    expect(frontierPriceData(g, 'text').points.find((p) => p.modelId === student.id)!.price).toBeCloseTo(1.5, 4);
  });
});
