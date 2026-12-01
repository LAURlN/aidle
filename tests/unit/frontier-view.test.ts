/** Lab › Frontier view data: unified Artificial Intelligence Index y-scale, rival history, thinning and bounds. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { dayAtYear, simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { modelAiIndex } from '#engine/systems/models/bench.ts';
import { chartBounds, frontierData, labVisual, stepPath, thinRivalReleases, type RivalReleaseView } from '#ui/panels/lab-frontier/data.ts';
import { frontierPriceData, priceFrontierOf } from '#ui/panels/lab-frontier/price-data.ts';

const cal = content.pacing.calendar;

function runDays(g: Game, days: number): void {
  const end = g.state.time.day + days;
  while (g.state.time.day < end) g.step(Math.min(60, simSecForDays(Math.min(20, end - g.state.time.day + 1e-6), g.state.time.era || 1, cal)));
}

describe('Lab › Frontier view', () => {
  it('plots player runs, rivals and projections on the unified Artificial Intelligence Index scale', () => {
    const g = Game.create(content, { seed: 42, nowMs: 0 });
    g.meta.settings.autoPause = 'never';
    for (const id of ['train_runs', 'models_tab', 'text_area', 'sizes_focus', 'rlhf']) g.state.unlocks[id] = 0;
    g.markDirty();
    runDays(g, 365 * 4);

    // Register an Ultra model and verify Over time uses the exact same AI Index as the live Index view.
    expect(g.dispatch('models/register', { name: 'Ultra-1', area: 'vision', size: 'ultra', focus: { reasoning: 1 }, runC: 20 }).ok).toBe(true);
    const m = g.state.models.list.at(-1)!;
    const d = frontierData(g, 'vision');
    const pd = frontierPriceData(g, 'vision');
    const run = d.runs.find((r) => r.id === m.id)!;
    const pt = pd.points.find((p) => p.modelId === m.id)!;
    expect(run.aiIndex).toBeCloseTo(modelAiIndex(content, g.state.models.bench, m), 1);
    expect(run.aiIndex).toBe(pt.aiIndex);
    expect(d.bestAi).toBe(run.aiIndex);

    // Rivals appear in history and labs list, sorted stably, and survive JSON round-trip.
    expect(d.rivals.length).toBeGreaterThan(2);
    expect(d.labs.length).toBeGreaterThan(0);
    expect(JSON.parse(JSON.stringify(d))).toEqual(d);
  });

  it('includes rival releases in x-range and y-range computation', () => {
    const g = Game.create(content, { seed: 7, nowMs: 0 });
    g.meta.settings.autoPause = 'never';
    g.state.time.day = dayAtYear(2016, cal);
    g.markDirty();
    runDays(g, 10);
    // Inject a high and early rival release to verify bounds expand to contain it.
    g.state.models.rivalHistory.push({ lab: 'pondmind', area: 'vision', day: dayAtYear(2012.2, cal), cap: 24.5, bench: 24.5, name: 'PondMind Vision 99' });
    const d = frontierData(g);
    const b = chartBounds(d);
    expect(b.start).toBeLessThanOrEqual(2012);
    expect(b.hi).toBe(100);
    expect(b.lo).toBeGreaterThanOrEqual(0);
  });

  it('thins dense rival releases to each lab’s records plus latest', () => {
    const make = (lab: string, year: number, aiIndex: number, i: number): RivalReleaseView => ({
      id: `${lab}-${i}`,
      lab,
      labName: lab,
      area: 'vision',
      areaName: 'Vision',
      name: `${lab} ${i}`,
      year,
      date: `Jan ${Math.floor(year)}`,
      aiIndex,
      realAiIndex: aiIndex,
      tone: 'research',
      shape: 'diamond',
    });
    const list: RivalReleaseView[] = [];
    // 25 releases for one lab: rising then dipping then final.
    for (let i = 0; i < 25; i++) {
      const aiIndex = i % 5 === 0 ? 30 + i * 2 : 25;
      list.push(make('pondmind', 2012 + i * 0.25, aiIndex, i));
    }
    expect(thinRivalReleases(list, 30).thinned).toBe(false);
    const { shown, thinned } = thinRivalReleases(list, 10);
    expect(thinned).toBe(true);
    // 5 record highs (i=0,5,10,15,20) + latest (i=24) = 6 points.
    expect(shown.map((r) => r.id)).toEqual(['pondmind-0', 'pondmind-5', 'pondmind-10', 'pondmind-15', 'pondmind-20', 'pondmind-24']);
  });

  it('assigns every content rival lab a unique shape and builds monotonic step paths', () => {
    const shapes = content.rivals.map((r, i) => labVisual(r.id, i).shape);
    expect(new Set(shapes).size).toBe(content.rivals.length);

    const { path, best } = stepPath(
      [
        { year: 2013, aiIndex: 50 },
        { year: 2012, aiIndex: 40 },
        { year: 2014, aiIndex: 45 },
        { year: 2015, aiIndex: 60 },
      ],
      2016,
      (yr) => (yr - 2012) * 100,
      (s) => (80 - s) * 5,
    );
    expect(best).toBe(60);
    expect(path).toBe('M0.0,200.0 H100.0 V150.0 H300.0 V100.0 H400.0');
  });

  it('filters runs, rivals, world standard and best-shipped board cleanly by area', () => {
    const g = Game.create(content, { seed: 11, nowMs: 0 });
    g.meta.settings.autoPause = 'never';
    g.state.time.day = dayAtYear(2020, cal);
    for (const id of ['train_runs', 'models_tab', 'text_area']) g.state.unlocks[id] = 0;
    g.markDirty();
    runDays(g, 365);
    g.dispatch('models/register', { name: 'Vision 1', area: 'vision', size: 'pro', focus: { speed: 1 }, runC: 19 });
    g.dispatch('models/register', { name: 'Text 1', area: 'text', size: 'pro', focus: { reasoning: 1 }, runC: 22 });

    const vis = frontierData(g, 'vision');
    const txt = frontierData(g, 'text');
    expect(vis.area).toBe('vision');
    expect(vis.runs.every((r) => r.area === 'vision')).toBe(true);
    expect(vis.rivals.every((r) => r.area === 'vision')).toBe(true);
    expect(vis.world.map((w) => w.area)).toEqual(['vision']);

    expect(txt.area).toBe('text');
    expect(txt.runs.every((r) => r.area === 'text')).toBe(true);
    expect(txt.rivals.every((r) => r.area === 'text')).toBe(true);
    expect(txt.world.map((w) => w.area)).toEqual(['text']);
    expect(txt.areas.map((a) => a.id)).toEqual(['vision', 'text']);
  });

  it('orders models by dynamic cumulative price classes and Pareto frontier, excluding retired models', () => {
    const g = Game.create(content, { seed: 19, nowMs: 0 });
    g.meta.settings.autoPause = 'never';
    for (const id of ['train_runs', 'models_tab', 'text_area']) g.state.unlocks[id] = 0;
    g.markDirty();
    g.dispatch('models/register', { name: 'Retired Legacy', area: 'text', size: 'pro', focus: { reasoning: 1 }, runC: 20.5 });
    g.dispatch('models/retire', { id: g.state.models.list[0]!.id });
    g.dispatch('models/register', { name: 'Dominated Standard', area: 'text', size: 'pro', focus: { reasoning: 1 }, runC: 21.0 });
    g.dispatch('models/register', { name: 'Better Economy Mini', area: 'text', size: 'mini', focus: { speed: 0.6, reasoning: 0.4 }, runC: 22.8 });
    g.dispatch('models/register', { name: 'Flagship Ultra', area: 'text', size: 'ultra', focus: { reasoning: 1 }, runC: 23.6 });

    const pd = frontierPriceData(g, 'text');
    // Retired models stay off the live Artificial Analysis Index.
    expect(pd.points.some((p) => p.name === 'Retired Legacy')).toBe(false);
    const stdModel = pd.points.find((p) => p.name === 'Dominated Standard')!;
    const ecoMini = pd.points.find((p) => p.name === 'Better Economy Mini')!;
    const ultra = pd.points.find((p) => p.name === 'Flagship Ultra')!;
    expect(ecoMini.price).toBeLessThan(stdModel.price);
    expect(ecoMini.aiIndex).toBeGreaterThan(stdModel.aiIndex);
    expect(ecoMini.tps).toBeGreaterThan(ultra.tps);
    expect(ecoMini.ttft).toBeLessThan(ultra.ttft);

    const { front, bestByClass } = priceFrontierOf(pd.points, 'price', pd.refPrice);
    const frontIds = front.map((i) => pd.points[i]!.id);
    expect(frontIds).toContain(ecoMini.id);
    expect(frontIds).toContain(ultra.id);
    expect(frontIds).not.toContain(stdModel.id);
    // Cumulative price classes: Better Economy Mini dominates Standard too, so it wins Economy, Budget AND Standard!
    expect(bestByClass.economy).toBe(ecoMini.id);
    expect(bestByClass.budget).toBe(ecoMini.id);
    expect(bestByClass.standard).toBe(ecoMini.id);
    expect(bestByClass.flagship).toBe(ultra.id);
  });
});
