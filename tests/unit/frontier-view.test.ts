/** Lab › Frontier view data: unified benchmark capability y-scale, rival history, thinning and bounds. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { dayAtYear, simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { benchCap } from '#engine/systems/models/formula.ts';
import { chartBounds, frontierData, labVisual, stepPath, thinRivalReleases, type RivalReleaseView } from '#ui/panels/lab-frontier/data.ts';
import { frontierPriceData, priceFrontierOf } from '#ui/panels/lab-frontier/price-data.ts';

const cal = content.pacing.calendar;

function runDays(g: Game, days: number): void {
  const end = g.state.time.day + days;
  while (g.state.time.day < end) g.step(Math.min(60, simSecForDays(Math.min(20, end - g.state.time.day + 1e-6), g.state.time.era || 1, cal)));
}

describe('Lab › Frontier view', () => {
  it('plots player runs, rivals and projections on the unified benchmark capability scale', () => {
    const g = Game.create(content, { seed: 42, nowMs: 0 });
    g.meta.settings.autoPause = 'never';
    for (const id of ['train_runs', 'models_tab', 'text_area', 'sizes_focus', 'rlhf']) g.state.unlocks[id] = 0;
    g.markDirty();
    runDays(g, 365 * 4);

    // Register an Ultra model (size offset +0.25) so benchCap != runC.
    expect(g.dispatch('models/register', { name: 'Ultra-1', area: 'vision', size: 'ultra', focus: { reasoning: 1 }, runC: 20 }).ok).toBe(true);
    const m = g.state.models.list.at(-1)!;
    const d = frontierData(g);
    const run = d.runs.find((r) => r.id === m.id)!;
    expect(run.runC).toBeCloseTo(20, 2);
    expect(run.bench).toBeCloseTo(benchCap(m), 2);
    expect(run.bench).toBeGreaterThan(run.runC);

    // Rivals appear in history and labs list, sorted stably, and survive JSON round-trip.
    expect(d.rivals.length).toBeGreaterThan(4);
    expect(d.labs.length).toBeGreaterThan(1);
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
    expect(b.hi).toBeGreaterThanOrEqual(25);
  });

  it('thins dense rival releases to each lab’s records plus latest', () => {
    const make = (lab: string, year: number, bench: number, i: number): RivalReleaseView => ({
      id: `${lab}-${i}`,
      lab,
      labName: lab,
      area: 'vision',
      areaName: 'Vision',
      name: `${lab} ${i}`,
      year,
      date: `Jan ${Math.floor(year)}`,
      bench,
      cap: bench,
      tone: 'research',
      shape: 'diamond',
    });
    const list: RivalReleaseView[] = [];
    // 25 releases for one lab: rising then dipping then final.
    for (let i = 0; i < 25; i++) {
      const bench = i % 5 === 0 ? 18 + i * 0.2 : 17.5;
      list.push(make('pondmind', 2012 + i * 0.25, bench, i));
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
        { year: 2013, bench: 19 },
        { year: 2012, bench: 18 },
        { year: 2014, bench: 18.5 },
        { year: 2015, bench: 20 },
      ],
      2016,
      (yr) => (yr - 2012) * 100,
      (c) => (22 - c) * 50,
    );
    expect(best).toBe(20);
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

  it('orders models by price class and Pareto frontier in frontierPriceData (a newer Mini beats an older Pro cheaper)', () => {
    const g = Game.create(content, { seed: 19, nowMs: 0 });
    g.meta.settings.autoPause = 'never';
    for (const id of ['train_runs', 'models_tab', 'text_area']) g.state.unlocks[id] = 0;
    g.markDirty();
    g.dispatch('models/register', { name: 'Old Pro', area: 'text', size: 'pro', focus: { reasoning: 1 }, runC: 21.0 });
    g.dispatch('models/register', { name: 'New Mini', area: 'text', size: 'mini', focus: { speed: 0.6, reasoning: 0.4 }, runC: 22.0 });
    g.dispatch('models/register', { name: 'Flagship Ultra', area: 'text', size: 'ultra', focus: { reasoning: 1 }, runC: 22.5 });

    const pd = frontierPriceData(g, 'text');
    const oldPro = pd.points.find((p) => p.name === 'Old Pro')!;
    const newMini = pd.points.find((p) => p.name === 'New Mini')!;
    const ultra = pd.points.find((p) => p.name === 'Flagship Ultra')!;
    expect(newMini.price).toBeLessThan(oldPro.price);
    expect(newMini.bench).toBeGreaterThan(oldPro.bench);
    expect(newMini.priceClass).toBe('economy');
    expect(ultra.priceClass).toBe('flagship');

    const { front, bestByClass } = priceFrontierOf(pd.points, 'price');
    const frontIds = front.map((i) => pd.points[i]!.id);
    expect(frontIds).toContain(newMini.id);
    expect(frontIds).toContain(ultra.id);
    // Old Pro is dominated by New Mini (higher price, lower capability).
    expect(frontIds).not.toContain(oldPro.id);
    expect(bestByClass.economy).toBe(newMini.id);
    expect(bestByClass.flagship).toBe(ultra.id);
  });
});
