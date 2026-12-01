/** Market › Rivals view data (GDD §2.6–2.7): leaderboards, the Pareto points and the frontier. */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { dayAtYear, simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { frontierOf, rivalsView, type DotView } from '#ui/panels/market-rivals/data.ts';
import { specBenchmarksOf } from '#ui/panels/market-rivals/benchmarks-data.ts';

const cal = content.pacing.calendar;

function field(year: number, unlock: string[]): Game {
  const g = Game.create(content, { seed: 3, nowMs: 0 });
  g.meta.settings.autoPause = 'never';
  g.state.time.day = dayAtYear(year, cal);
  for (const id of unlock) g.state.unlocks[id] = 0;
  g.markDirty();
  g.step(1e-6);
  // A year and a half of rival releases.
  const end = g.state.time.day + 550;
  while (g.state.time.day < end) g.step(simSecForDays(5, g.state.time.era || 1, cal));
  return g;
}

const dot = (id: string, price: number, speed: number, ii: number): DotView => ({
  id,
  name: id,
  labName: id,
  price,
  priceClass: 'standard',
  priceClassLabel: 'Standard',
  speed,
  ii,
  straw: '',
  you: false,
  share: 0,
});

describe('Market › Rivals view', () => {
  it('lists one row per lab, best first, with rival display names and arena scores', () => {
    const g = field(2012, ['text_area']);
    const v = rivalsView(g);
    const vision = v.boards.find((b) => b.area === 'vision');
    expect(vision?.rows.length).toBeGreaterThan(0);
    const rows = vision?.rows ?? [];
    expect(new Set(rows.map((r) => r.lab)).size).toBe(rows.length);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1]!.arena).toBeGreaterThanOrEqual(rows[i]!.arena);
    expect(rows.map((r) => r.labName)).toContain('PondMind');
    expect(v.pareto).toBeNull();
    // The view is plain JSON: it survives a round trip unchanged.
    expect(JSON.parse(JSON.stringify(v))).toEqual(v);
  });

  it('builds Pareto views for every open model area (vision, text, image) as soon as rivals_vision unlocks, including estimated prices for unlaunched models', () => {
    const g = field(2022, ['text_area', 'image_area', 'rivals_vision', 'models_tab']);
    g.dispatch('models/register', { name: 'Mini-1', area: 'text', size: 'mini', focus: { speed: 0.6, reasoning: 0.4 }, runC: 23 });
    const view = rivalsView(g);
    const dots = view.pareto ?? [];
    expect(dots.length).toBeGreaterThan(0);
    for (const d of dots) {
      expect(d.price).toBeGreaterThan(0);
      expect(d.priceClassLabel.length).toBeGreaterThan(0);
      expect(d.ii).toBeGreaterThanOrEqual(0);
      expect(d.speed).toBeGreaterThan(0);
      expect(d.speed).toBeLessThanOrEqual(1);
    }
    const areas = view.paretoAreas ?? [];
    expect(areas.map((a) => a.area)).toEqual(['vision', 'text', 'image']);
    for (const a of areas) {
      expect(a.dots.length).toBeGreaterThan(0);
      expect(a.dots.some((d) => d.price > 0)).toBe(true);
    }
    const miniDot = areas.find((a) => a.area === 'text')?.dots.find((d) => d.name === 'Mini-1');
    expect(miniDot?.you).toBe(true);
    expect(miniDot?.estimated).toBe(true);
    expect(miniDot?.priceClass).toBe('economy');
  });

  it('the frontier keeps the smartest at or under each price, and the fastest by speed', () => {
    const dots = [dot('cheap', 1, 0.2, 40), dot('dear', 10, 1, 70), dot('beaten', 5, 0.5, 30), dot('mid', 3, 0.1, 55)];
    const byPrice = frontierOf(dots, 'price');
    expect(byPrice.front.map((i) => dots[i]!.id)).toEqual(['cheap', 'mid', 'dear']);
    expect(byPrice.delta[2]).toBeCloseTo(30 - 55, 9);
    const bySpeed = frontierOf(dots, 'speed');
    // Fastest first: 'dear' is fastest and smartest, so it alone is the frontier.
    expect(bySpeed.front.map((i) => dots[i]!.id)).toEqual(['dear']);
  });

  it('scores specialization benchmarks per focus (Coding, Creative, Fast, General, Economy) while allowing a supermodel to dominate all', () => {
    const g = field(2022, ['text_area', 'rivals_vision', 'models_tab']);
    g.dispatch('models/register', { name: 'Coder-Pro', area: 'text', size: 'pro', focus: { coding: 0.85, reasoning: 0.15 }, runC: 23.0 });
    g.dispatch('models/register', { name: 'Poet-Pro', area: 'text', size: 'pro', focus: { creative: 0.85, reasoning: 0.15 }, runC: 23.0 });
    g.dispatch('models/register', { name: 'Zippy-Nano', area: 'text', size: 'nano', focus: { speed: 0.85, reasoning: 0.15 }, runC: 23.2 });

    const textSpec = specBenchmarksOf(g).find((a) => a.area === 'text')!;
    expect(textSpec.tracks.map((t) => t.id)).toEqual(['general', 'coding', 'creative', 'fast', 'cheap']);
    expect(textSpec.tracks.find((t) => t.id === 'coding')?.rows.find((r) => r.you)?.modelName).toBe('Coder-Pro');
    expect(textSpec.tracks.find((t) => t.id === 'creative')?.rows.find((r) => r.you)?.modelName).toBe('Poet-Pro');
    expect(textSpec.tracks.find((t) => t.id === 'cheap')?.rows.find((r) => r.you)?.modelName).toBe('Zippy-Nano');

    // A much stronger supermodel takes over across general, coding, and creative tracks.
    g.dispatch('models/register', { name: 'Super-Ultra', area: 'text', size: 'ultra', focus: { reasoning: 0.25, coding: 0.25, creative: 0.25, speed: 0.25 }, runC: 25.5 });
    const after = specBenchmarksOf(g).find((a) => a.area === 'text')!;
    for (const id of ['general', 'coding', 'creative'] as const) {
      expect(after.tracks.find((t) => t.id === id)?.rows.find((r) => r.you)?.modelName).toBe('Super-Ultra');
    }
  });
});
