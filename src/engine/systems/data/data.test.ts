/** Data (GDD §2.5, §3.8, §5.8; S5 acceptance in §7.3). */
import { describe, expect, it } from 'vitest';
import { content as full } from '#content/index.ts';
import { dayAtYear, DAYS_PER_YEAR, secPerYear } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { loadEnvelopeText, seal } from '#engine/save/envelope.ts';
import { adjacentPairs, dataHave, tagOf, webStock } from './formula.ts';

/** The world system off: request flags sent to it stay in `flags`, where these tests read them (world.test.ts covers consuming them). */
const content = { ...full, tuning: { ...full.tuning, world: undefined } };

const cal = content.pacing.calendar;
const dd = content.tuning.data!;
const src = (id: string) => content.byId.dataSources.get(id)!;

/** A lab at `year` with text data open (and optionally the garden), lots of cash. */
function lab(year = 2019.5, opts: { garden?: boolean; seed?: number } = {}): Game {
  const g = Game.create(content, { seed: opts.seed ?? 1, nowMs: 0, checks: true });
  g.state.time.day = dayAtYear(year, cal);
  g.state.resources['cash'] = 1e10;
  g.state.unlocks['text_area'] = 0;
  if (opts.garden) g.state.unlocks['corpus_garden'] = 0;
  g.markDirty();
  g.step(1e-6);
  return g;
}
const mod = (g: Game, stat: string, value: number): void => {
  g.state.mods.push({ stat, op: 'flat', value, source: { kind: 'debug', id: 'test' }, expiresAt: null });
  g.markDirty();
};
/** Steps of at most `dt` sim seconds until the in-game day reaches `day`. */
function toDay(g: Game, day: number, dt = 60): void {
  while (g.state.time.day < day - 1e-9) {
    const perDay = secPerYear(g.state.time.era, cal) / DAYS_PER_YEAR;
    g.step(Math.max(1e-6, Math.min(dt, (day - g.state.time.day) * perDay)));
  }
}
const fresh = (g: Game): number => g.state.resources['data'] ?? 0;
const cells = (g: Game): string[] => g.state.data.garden.map((p) => (p.source === '' ? '.' : `${src(p.source).short}${p.weed ? '!' : ''}`));
const synth = (g: Game, tokens: number): void => {
  g.state.flags['req.data.synth'] = tokens;
  g.step(1e-6);
};
const touching = (g: Game, tag: string): boolean =>
  adjacentPairs(dd.garden.cols, dd.garden.rows).some(([a, b]) => [a, b].every((i) => {
    const s = g.state.data.garden[i]!.source;
    return s !== '' && tagOf(content, s) === tag;
  }));

describe('start', () => {
  it('starts empty: quality 1.0 (the S4 anchor), no tokens, an empty 4×4 garden', () => {
    const g = Game.create(content, { seed: 1, nowMs: 0, checks: true });
    g.step(0.05);
    expect(g.stat('data.quality')).toBe(1);
    expect(fresh(g)).toBe(0);
    expect(g.state.data.garden).toHaveLength(16);
    expect(g.dispatch('data/crawl', { share: 0.1 })).toEqual({ ok: false, reason: 'Not unlocked yet' });
  });
});

describe('web crawls', () => {
  it('a crawl takes ≤ 25 % of what is left, pays $1 per 1e9 tokens and arrives in 30 days at any dt', () => {
    for (const dt of [0.5, 7, 60]) {
      const g = lab(2018);
      const stock = webStock(content, dd, 2018);
      const cash = g.state.resources['cash']!;
      expect(g.dispatch('data/crawl', { share: 0.9 }).ok).toBe(true);
      const c = g.state.data.crawls[0]!;
      expect(c.tokens).toBeCloseTo(0.25 * stock, -3);
      expect(cash - g.state.resources['cash']!).toBeCloseTo(c.tokens * 1e-9, 3);
      toDay(g, c.arriveDay - 0.01, dt);
      expect(fresh(g), `dt ${dt}: not before day 30`).toBe(0);
      toDay(g, c.arriveDay + 0.01, dt);
      expect(fresh(g), `dt ${dt}`).toBeCloseTo(c.tokens, -3);
      expect(g.state.data.crawls).toHaveLength(0);
      expect(g.state.data.corpus['web_crawl']).toBeCloseTo(c.tokens, -3);
    }
  });

  it('crawls in flight reserve their tokens: the total never passes the web stock', () => {
    const g = lab(2018);
    const stock = webStock(content, dd, 2018);
    for (let i = 0; i < 40; i++) expect(g.dispatch('data/crawl', { share: 0.25 }).ok).toBe(true);
    const total = g.state.data.crawls.reduce((a, c) => a + c.tokens, 0);
    expect(total).toBeLessThanOrEqual(stock);
    expect(total / (stock * (1 - 0.75 ** 40))).toBeCloseTo(1, 9);
    g.step(1e-6);
    expect(g.stat('data.webRemaining') / (stock - total)).toBeCloseTo(1, 3);
  });

  it('crawl batches take at most 4 plots, so licences still find room', () => {
    const g = lab(2019.5);
    for (let i = 0; i < 12; i++) {
      g.dispatch('data/crawl', { share: 0.05 });
      toDay(g, g.state.time.day + 31);
    }
    expect(cells(g).filter((c) => c === 'W')).toHaveLength(4);
    expect(g.dispatch('data/license', { source: 'code_repos' }).ok).toBe(true);
    expect(cells(g)).toContain('C');
  });
});

describe('licences', () => {
  it('a licence yields per year and bills cost.data; cancelling stops both (dt-invariant)', () => {
    const run = (dt: number): Game => {
      const g = lab();
      expect(g.dispatch('data/license', { source: 'code_repos' })).toEqual({ ok: true });
      g.step(1e-6);
      expect(g.stat('cost.data')).toBe(1.5e7);
      toDay(g, g.state.time.day + 365, dt);
      return g;
    };
    const big = run(60);
    const small = run(3);
    expect(fresh(big)).toBeCloseTo(2e11, -6);
    expect(fresh(small)).toBeCloseTo(fresh(big), -3);
    expect(big.dispatch('data/cancel', { source: 'code_repos' }).ok).toBe(true);
    big.step(1e-6);
    expect(big.stat('cost.data')).toBe(0);
    expect(cells(big)).not.toContain('C');
    const before = fresh(big);
    toDay(big, big.state.time.day + 30);
    expect(fresh(big)).toBe(before);
  });

  it('needs the text unlock and any condition; one-offs are bought once', () => {
    const locked = lab(2014);
    delete locked.state.unlocks['text_area'];
    expect(locked.dispatch('data/license', { source: 'code_repos' })).toEqual({ ok: false, reason: 'Not unlocked yet' });
    // Data licences are available as soon as Text unlocks, even in 2014 (no arbitrary year wall).
    const early = lab(2014);
    expect(early.dispatch('data/license', { source: 'code_repos' }).ok).toBe(true);
    const g = lab(2014);
    const cash = g.state.resources['cash']!;
    expect(g.dispatch('data/license', { source: 'book_scans' }).ok).toBe(true);
    expect(cash - g.state.resources['cash']!).toBe(3e8);
    expect(fresh(g)).toBe(5e11);
    expect(g.dispatch('data/license', { source: 'book_scans' })).toEqual({ ok: false, reason: 'Already bought' });
    expect(g.dispatch('data/cancel', { source: 'book_scans' }).ok).toBe(false);
    expect(g.dispatch('data/license', { source: 'web_crawl' }).ok).toBe(false);
  });
});

describe('fresh and reused', () => {
  it('reused tokens count at ¼ toward what a run has, and the shortfall reads the next run’s need', () => {
    expect(dataHave(dd, 100, 400)).toBe(200);
    const g = lab();
    g.state.resources['data'] = 1e9;
    g.state.resources['data_seen'] = 4e9;
    mod(g, 'train.dataNeed', 3e9);
    g.step(1e-6);
    g.step(1e-6);
    expect(g.stat('data.have')).toBeCloseTo(2e9, -3);
    expect(g.stat('data.shortfall')).toBeCloseTo(1e9, -3);
  });
});

describe('the models seam', () => {
  it('when models spends fresh tokens into data_seen, have drops to ¼ of them; corpus, quality and garden stay', () => {
    const g = lab(2020.5);
    g.dispatch('data/license', { source: 'code_repos' });
    g.state.resources['data'] = 8e11;
    g.step(1e-6);
    g.step(1e-6);
    const before = { corpus: { ...g.state.data.corpus }, quality: g.stat('data.quality'), garden: cells(g), have: g.stat('data.have') };
    // What S4 does when a run starts: fresh first, moved to reused.
    g.state.resources['data'] = (g.state.resources['data'] ?? 0) - 4e11;
    g.state.resources['data_seen'] = (g.state.resources['data_seen'] ?? 0) + 4e11;
    g.step(1e-6);
    expect(g.stat('data.have')).toBeCloseTo(before.have - 4e11 * 0.75, -6);
    expect(g.state.data.corpus['code_repos']).toBeCloseTo(before.corpus['code_repos']!, -3);
    expect(g.stat('data.quality')).toBe(before.quality);
    expect(cells(g)).toEqual(before.garden);
  });
});

describe('models jobs', () => {
  const trainLab = (): Game => {
    const g = lab(2023.5);
    g.meta.settings.autoPause = 'never';
    g.state.unlocks['train_runs'] = 0;
    g.state.flags['research.synthetic_data'] = true;
    mod(g, 'compute.flops', 1e18);
    g.step(1e-6);
    return g;
  };

  it('publishes train.dataNeed for the next waiting text run, at today’s compute', () => {
    const g = trainLab();
    g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7 });
    expect(g.dispatch('models/queueRun', { kind: 'pretrain', area: 'text', days: 7 }).ok).toBe(true);
    g.step(1e-6);
    g.step(1e-6);
    const F = g.stat('compute.flops') * 7 * 86_400;
    expect(g.stat('train.dataNeed') / Math.sqrt(3.33 * F)).toBeCloseTo(1, 3);
  });

  it('a synthetic job spends tokens ÷ tokensPerFlop FLOP, then hands the tokens to data', () => {
    const g = trainLab();
    g.dispatch('models/register', { name: 'T', area: 'text', size: 'pro', focus: { reasoning: 1 }, runC: Math.max(25, g.stat('bar.text')) });
    const teacher = g.state.models.list[0]!.id;
    expect(g.dispatch('models/queueRun', { kind: 'synth', teacher, tokens: 1e12 }).ok).toBe(true);
    expect(g.state.models.queue[0]!.target).toBeCloseTo(1e22, -10);
    toDay(g, g.state.time.day + 1e22 / 1e18 / 86_400 + 1);
    g.step(1e-6); // data takes the request on its next tick
    expect(g.state.data.corpus['synthetic']).toBeCloseTo(1e12, -3);
    expect(cells(g)).toContain('Syn');
    mod(g, 'bar.text', 25);
    g.dispatch('models/register', { name: 'Weak', area: 'text', size: 'nano', focus: { reasoning: 1 }, runC: 18 });
    expect(g.dispatch('models/queueRun', { kind: 'synth', teacher: g.state.models.list[1]!.id, tokens: 1e12 })).toEqual({ ok: false, reason: 'The teacher is too far below the bar' });
  });
});

describe('quality', () => {
  it('is the token-weighted mean of the corpus, plus combos, minus weeds', () => {
    const g = lab(2018);
    g.dispatch('data/crawl', { share: 0.1 });
    toDay(g, g.state.time.day + 31);
    expect(g.stat('data.quality')).toBeCloseTo(0.9, 6);
    expect(g.stat('data.scrapedShare')).toBe(1);
  });

  it('Code next to Science: +0.05 quality and +20 % yield on both (the default layout finds it)', () => {
    const g = lab(2020.5);
    g.dispatch('data/license', { source: 'code_repos' });
    g.dispatch('data/license', { source: 'science_licence' });
    g.step(1e-6);
    expect(g.explain('data.quality').lines.map((l) => l.source.label)).toContain('Math corpus ×1');
    expect(g.stat('data.rate')).toBeCloseTo((2e11 + 1e11) * 1.2, -3);
  });

  it('synthetic above 30 % of the corpus multiplies quality by 1 − (share − 0.3)', () => {
    const g = lab(2023.5);
    g.state.flags['research.synthetic_data'] = true;
    g.state.data.corpus = { web_crawl: 6e11 };
    synth(g, 4e11);
    g.step(1e-6);
    expect(g.stat('data.synthShare')).toBeCloseTo(0.4, 9);
    expect(g.stat('data.quality')).toBeCloseTo((0.9 * 0.6 + 1 * 0.4) * 0.9, 6);
  });
});

describe('Corpus Garden', () => {
  it('the default layout never puts synthetic next to synthetic; a batch with no safe cell joins the others', () => {
    const g = lab(2023.5);
    for (let i = 0; i < 10; i++) synth(g, 1e11);
    expect(touching(g, 'synthetic')).toBe(false);
    expect(cells(g).filter((c) => c === 'Syn').length).toBeGreaterThan(1);
    expect(fresh(g)).toBeCloseTo(1e12, -3);
    // A year untouched: no weeds.
    toDay(g, g.state.time.day + 365);
    expect(g.stat('data.weeds')).toBe(0);
  });

  it('moves swap cells, and need the garden unlock', () => {
    const g = lab(2020.5);
    g.dispatch('data/license', { source: 'news_licence' });
    const from = g.state.data.garden.findIndex((p) => p.source === 'news_licence');
    expect(g.dispatch('data/move', { from, to: 15 })).toEqual({ ok: false, reason: 'Not unlocked yet' });
    g.state.unlocks['corpus_garden'] = 0;
    expect(g.dispatch('data/move', { from, to: 15 }).ok).toBe(true);
    expect(g.state.data.garden[15]!.source).toBe('news_licence');
    expect(g.dispatch('data/move', { from: 3, to: 99 }).ok).toBe(false);
  });

  it('synthetic next to synthetic breeds weeds that spread, cost quality, and come out for a fee; same seed, same garden', () => {
    const grow = (seed: number): Game => {
      const g = lab(2023.5, { garden: true, seed });
      g.dispatch('data/license', { source: 'forum_licence' });
      synth(g, 1e11);
      synth(g, 1e11);
      const [a, b] = g.state.data.garden.flatMap((p, i) => (p.source === 'synthetic' ? [i] : []));
      g.dispatch('data/move', { from: b!, to: a! + 1 === 4 ? a! + 4 : a! + 1 });
      expect(touching(g, 'synthetic')).toBe(true);
      toDay(g, g.state.time.day + 365 * 4);
      return g;
    };
    const g = grow(7);
    expect(cells(grow(7))).toEqual(cells(g));
    const weeds = g.stat('data.weeds');
    expect(weeds).toBeGreaterThan(0);
    expect(g.explain('data.quality').lines.some((l) => l.source.label === `Model Collapse weeds ×${weeds}` && l.value === -0.03 * weeds)).toBe(true);
    const cell = g.state.data.garden.findIndex((p) => p.weed);
    const cash = g.state.resources['cash']!;
    const def = src(g.state.data.garden[cell]!.source);
    expect(g.dispatch('data/weed', { cell }).ok).toBe(true);
    expect(cash - g.state.resources['cash']!).toBeCloseTo(Math.max(1e6, (def.costPerYear ?? 0) / 12), 3);
    expect(g.state.data.garden[cell]!.weed).toBe(false);
    expect(g.dispatch('data/weed', { cell: 0 }).ok).toBe(g.state.data.garden[0]!.weed);
  });

  it('a weeded licence plot yields nothing', () => {
    const g = lab(2020.5);
    g.dispatch('data/license', { source: 'news_licence' });
    g.state.data.garden.find((p) => p.source === 'news_licence')!.weed = true;
    g.markDirty();
    toDay(g, g.state.time.day + 100);
    expect(fresh(g)).toBe(0);
  });
});

describe('opt-in and synthetic requests', () => {
  it('opt-in keeps 1 % of served tokens and asks the world for Heat while on', () => {
    const g = lab(2023);
    expect(g.dispatch('data/setOptIn', { on: true }).ok).toBe(false);
    mod(g, 'users.tokens', 1e13);
    expect(g.dispatch('data/setOptIn', { on: true }).ok).toBe(true);
    toDay(g, g.state.time.day + 365);
    expect(fresh(g)).toBeCloseTo(1e11, -6);
    expect(g.state.flags['req.world.heatDelta']).toBeCloseTo(1, 3);
    expect(cells(g)).toContain('U');
    g.dispatch('data/setOptIn', { on: false });
    expect(cells(g)).not.toContain('U');
  });

  it('consumes req.data.synth into fresh tokens and the synthetic share', () => {
    const g = lab(2023.5);
    synth(g, 2e11);
    expect(g.state.flags['req.data.synth']).toBeUndefined();
    expect(fresh(g)).toBe(2e11);
    expect(g.state.data.corpus['synthetic']).toBe(2e11);
  });
});

describe('saves', () => {
  it('round-trips crawls, licences, the corpus and the garden', () => {
    const g = lab(2020.5);
    g.dispatch('data/license', { source: 'code_repos' });
    g.dispatch('data/crawl', { share: 0.1 });
    g.state.data.garden[5]!.weed = true;
    g.step(0.5);
    const opts = { build: 'test', nowMs: 0 };
    const res = loadEnvelopeText(JSON.stringify(seal(g.root(), opts)), content);
    expect(res.ok && res.root.game.data).toEqual(g.state.data);
    expect(res.ok && res.report.defaulted).toEqual([]);
  });
});
