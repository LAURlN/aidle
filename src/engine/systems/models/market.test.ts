/** The market and launches (GDD §2.7, §5.5; S6 acceptance in §7.3). */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { content as m1 } from '#content/index.ts';
import { dayAtYear, simSecForDays } from '#engine/core/calendar.ts';
import { Game } from '#engine/game.ts';
import { realCap } from './formula.ts';
import { flopPerToken, logitShares, marketFlows, yearAtW, type MarketEnv } from './market.ts';
import { launchPreview } from './products.ts';
import { initModels, MODEL, PRODUCT, type ModelEntry, type ModelsState, type Product, type RivalModel } from './state.ts';

/** The world system off: request flags sent to it stay in `flags`, where these tests read them (world.test.ts covers consuming them). */
const content = { ...m1, tuning: { ...m1.tuning, world: undefined } };

const t = content.tuning.market!;
const cal = content.pacing.calendar;
const FOCUS = { reasoning: 0.2, coding: 0.2, creative: 0.2, agentic: 0.2, speed: 0.2 };

function model(id: string, cap: number, rlhf = false): ModelEntry {
  return {
    ...MODEL,
    id,
    name: id,
    area: 'text',
    size: 'pro',
    focus: { ...FOCUS },
    base: { runC: cap, ceiling: cap + 1, dataTokens: 0, cap, headroom: 1, headroomMult: 1, noise: 0 },
    post: rlhf ? [{ method: 'rlhf', compute: 0, environments: 0, gain: 0, rewardHack: 0, noise: 1, at: 0, day: 0 }] : [],
    traits: { risk: 1, syco: 0 },
  };
}
const product = (id: string, m: string, form: string, extra: Partial<Product> = {}): Product => ({ ...PRODUCT, id, name: id, model: m, area: 'text', form, price: 'standard', personality: form === 'chat' ? 'balanced' : '', announce: 'quiet', ...extra });

/** A hand-built market env: everything open, the year and serving set by the test. */
function env(slice: ModelsState, o: Partial<MarketEnv> = {}): MarketEnv {
  const year = o.year ?? 2021;
  return {
    content,
    t,
    slice,
    day: dayAtYear(year, cal),
    year,
    hype: t.hype.neutral,
    bar: { text: 22, vision: 18, image: 22 },
    check: () => true,
    unlocked: () => true,
    serveAlloc: 1e30,
    internal: 0,
    staff: 10,
    serveEff: 1,
    costPerFlops: 0,
    safety: 0,
    incidentMult: 1,
    ...o,
  };
}
function sliceWith(models: ModelEntry[], rivals: RivalModel[] = []): ModelsState {
  const s = initModels();
  s.list = models;
  s.rivals.text = rivals;
  return s;
}

describe('logit shares', () => {
  it('sum to at most 1 against the outside option, for any utilities', () => {
    fc.assert(
      fc.property(fc.array(fc.double({ min: -50, max: 50, noNaN: true }), { maxLength: 12 }), (us) => {
        const shares = logitShares(us);
        const total = shares.reduce((a, b) => a + b, 0);
        expect(total).toBeLessThanOrEqual(1 + 1e-12);
        for (const x of shares) expect(x).toBeGreaterThanOrEqual(0);
      }),
    );
  });

  it('every segment’s shares stay ≤ 1, rivals included', () => {
    const rivals: RivalModel[] = ['pondmind', 'ajar', 'para', 'caveat'].map((id, i) => ({ id: `x${i}`, lab: id, name: id, capability: 23 + i * 0.3, bench: 23, price: 10, day: dayAtYear(2022, cal), gen: 1, straw: '' }));
    const s = sliceWith([model('a', 24, true), model('b', 23.5)], rivals);
    const f = marketFlows(env(s, { year: 2024 }), [product('p1', 'a', 'chat'), product('p2', 'b', 'api')]);
    for (const seg of f.segs) expect(seg.mine).toBeLessThanOrEqual(seg.all * (1 + 1e-9));
    expect(f.share).toBeGreaterThan(0);
    expect(f.share).toBeLessThanOrEqual(1);
  });
});

describe('serving and revenue', () => {
  const s = sliceWith([model('a', 23), model('b', 22.5)]);
  const ps = [product('p1', 'a', 'api'), product('p2', 'b', 'api', { price: 'budget' })];

  it('revenue = served × price, and a licence earns without serving', () => {
    const f = marketFlows(env(s), ps);
    for (const p of f.products) {
      expect(p.tokens).toBeGreaterThan(0);
      expect(p.revenue).toBeCloseTo((p.served * p.price) / 1e6, 6);
    }
    expect(f.market).toBeCloseTo(f.products.reduce((a, p) => a + p.revenue, 0), 6);
    const lic = marketFlows(env(sliceWith([{ ...model('v', 18), area: 'vision' }])), [{ ...product('l', '', 'licence'), area: 'vision', price: '', announce: '' }]);
    expect(lic.licensing).toBeGreaterThan(0);
    expect(lic.users).toBe(0);
    expect(lic.flops).toBe(0);
  });

  it('a short Serve slice fills every product by the same share of its demand', () => {
    const full = marketFlows(env(s), ps);
    const half = marketFlows(env(s, { serveAlloc: full.flops / 2 }), ps);
    expect(half.fill).toBeCloseTo(0.5, 9);
    half.products.forEach((p, i) => {
      expect(p.served).toBeCloseTo(p.tokens * 0.5, 0);
      expect(p.revenue).toBeCloseTo((full.products[i]?.revenue ?? 0) / 2, 0);
    });
    // Engineers' internal use takes its share of the same fill.
    const shared = marketFlows(env(s, { serveAlloc: full.flops, internal: full.flops }), ps);
    expect(shared.fill).toBeCloseTo(0.5, 9);
  });

  it('serving cost per token follows GDD §2.7', () => {
    expect(flopPerToken(24, 1, 0)).toBeCloseTo(2 * Math.sqrt(1e24 / 120), -6);
    expect(flopPerToken(24, 1, 1, 0.5)).toBeCloseTo(0.25 * flopPerToken(24, 1, 0), -6);
  });
});

describe('the chat boom is emergent', () => {
  const chat = (f: ReturnType<typeof marketFlows>): number => f.segs.find((x) => x.id === 'text_chat')?.adoption ?? -1;

  it('stays at zero with no chat seller and near zero below 24.5, then takes off', () => {
    // 2021: no rival sells chat yet. An API alone opens nothing in chat.
    const api = sliceWith([model('a', 26)]);
    expect(chat(marketFlows(env(api), [product('p', 'a', 'api')]))).toBe(0);
    const weak = sliceWith([model('a', 23, true)]);
    expect(realCap(weak.list[0]!)).toBe(23);
    expect(chat(marketFlows(env(weak), [product('p', 'a', 'chat')]))).toBeLessThan(0.05);
    const strong = sliceWith([model('a', 25.5, true)]);
    expect(chat(marketFlows(env(strong), [product('p', 'a', 'chat')]))).toBeGreaterThan(0.8);
  });

  it('a rival’s chat model starts it too, once that lab sells chat', () => {
    const r: RivalModel = { id: 'x', lab: 'ajar', name: 'Ajar', capability: 25, bench: 25, price: 10, day: dayAtYear(2022, cal), gen: 1, straw: '' };
    const s = sliceWith([], [r]);
    expect(chat(marketFlows(env(s, { year: 2022.5 }), []))).toBe(0);
    expect(chat(marketFlows(env(s, { year: 2023 }), []))).toBeGreaterThan(0.5);
  });

  it('segment sizes follow the field, not the date (owner answer #1)', () => {
    const pts = content.byId.worldStandard.get('text')!.points;
    expect(yearAtW(pts, pts[0]![1] - 1)).toBe(pts[0]![0]);
    const ahead = sliceWith([model('a', 25.5, true)]);
    const early = marketFlows(env(ahead, { year: 2019 }), [product('p', 'a', 'chat')]);
    const plain = marketFlows(env(ahead, { year: 2019, t: { ...t, fieldYear: false } }), [product('p', 'a', 'chat')]);
    const sizeOf = (f: ReturnType<typeof marketFlows>): number => f.segs.find((x) => x.id === 'text_chat')?.size ?? 0;
    expect(sizeOf(early)).toBeGreaterThan(sizeOf(plain));
  });

  it('allows signing Text and Image licensing contracts as soon as those areas unlock', () => {
    const g = Game.create(content, { seed: 4, nowMs: 0, checks: true });
    g.meta.settings.autoPause = 'never';
    g.state.unlocks['market_hub'] = 0;
    g.state.unlocks['text_area'] = 0;
    g.state.unlocks['image_area'] = 0;
    g.dispatch('models/register', { name: 'Text 1', area: 'text', size: 'pro', focus: { reasoning: 1 }, runC: 20 });
    g.dispatch('models/register', { name: 'Image 1', area: 'image', size: 'pro', focus: { creative: 1 }, runC: 22 });
    expect(g.dispatch('models/launch', { form: 'text_licence' }).ok).toBe(true);
    expect(g.dispatch('models/launch', { form: 'image_licence' }).ok).toBe(true);
    g.step(1e-6);
    g.step(1e-6);
    expect(g.stat('income.licensing')).toBeGreaterThan(0);
  });
});

// ── through the game ─────────────────────────────────────────────────────────

function lab(year = 2021): Game {
  const g = Game.create(content, { seed: 3, nowMs: 0, checks: true });
  g.meta.settings.autoPause = 'never';
  g.state.time.day = dayAtYear(year, cal);
  for (const id of ['market_hub', 'split', 'launch_table']) g.state.unlocks[id] = 0;
  g.state.resources['cash'] = 1e7;
  g.markDirty();
  g.step(1e-6);
  expect(g.dispatch('models/register', { name: 'T', area: 'text', size: 'pro', focus: FOCUS, runC: 23 }).ok).toBe(true);
  g.step(1e-6);
  return g;
}
const days = (g: Game, n: number, step = 1): void => {
  const end = g.state.time.day + n;
  while (g.state.time.day < end - 1e-9) g.step(Math.min(60, simSecForDays(Math.min(step, end - g.state.time.day), g.state.time.era || 1, cal)));
};

describe('launching', () => {
  it('the Launch Table preview matches the steady state after launch within 5 %', () => {
    const g = lab();
    const m = g.state.models.list[0]!.id;
    const pv = launchPreview({ state: g.state, content: g.content, stat: (id) => g.stat(id), check: (c) => g.check(c), slice: g.state.models }, { form: 'api', model: m });
    if (typeof pv === 'string') throw new Error(pv);
    expect(g.dispatch('models/launch', { form: 'api', model: m }).ok).toBe(true);
    expect(g.state.flags['req.models.playerLaunch']).toBe('text');
    g.step(1e-3);
    g.step(1e-3);
    const live = g.state.models.flows.market.products[0]!;
    for (const k of ['tokens', 'served', 'revenue', 'flops'] as const) expect(live[k]).toBeGreaterThan(0);
    for (const k of ['tokens', 'served', 'revenue', 'flops', 'margin'] as const) expect(Math.abs(live[k] - pv.flow[k])).toBeLessThanOrEqual(0.05 * Math.abs(pv.flow[k]));
    expect(g.stat('income.market')).toBeCloseTo(live.revenue, 0);
    expect(g.stat('users.tokens') / live.served).toBeCloseTo(1, 9);
  });

  it('checks the form, the model and the product cap', () => {
    const g = lab();
    const m = g.state.models.list[0]!.id;
    expect(g.dispatch('models/launch', { form: 'chat', model: m }).ok).toBe(false); // needs RLHF
    expect(g.dispatch('models/launch', { form: 'api', model: 'nope' }).ok).toBe(false);
    expect(g.dispatch('models/launch', { form: 'api', model: m }).ok).toBe(true);
    expect(g.dispatch('models/launch', { form: 'api', model: m }).ok).toBe(false); // already on sale
    expect(g.dispatch('models/reprice', { id: g.state.models.products[0]!.id, price: 'premium' }).ok).toBe(true);
    expect(g.dispatch('models/unlaunch', { id: g.state.models.products[0]!.id }).ok).toBe(true);
    expect(g.state.models.products).toEqual([]);
  });

  it('signs a vision licence that earns licensing with no serving', () => {
    const g = lab(2013);
    expect(g.dispatch('models/launch', { form: 'licence' }).ok).toBe(false); // no vision model yet
    expect(g.dispatch('models/register', { name: 'V', area: 'vision', size: 'pro', focus: FOCUS, runC: 17.3 }).ok).toBe(true);
    expect(g.dispatch('models/launch', { form: 'licence' }).ok).toBe(true);
    g.step(1e-3);
    expect(g.stat('income.licensing')).toBeGreaterThan(0);
    expect(g.stat('serve.demand')).toBe(0);
  });

  it('files a launch report after 30 days', () => {
    const g = lab();
    expect(g.dispatch('models/launch', { form: 'api', model: g.state.models.list[0]!.id }).ok).toBe(true);
    days(g, t.reportDays + 10, 5);
    const r = g.state.models.reports.find((x) => x.kind === 'launch');
    expect(r?.nums['score']).toBeGreaterThan(0);
    expect(r?.nums['demand']).toBeGreaterThan(0);
  });

  it('unserved demand drains hype at the same rate for any step size', () => {
    const run = (step: number): number => {
      const g = lab();
      expect(g.dispatch('compute/setSplit', { shares: { train: 1, serve: 0.0001, research: 0, safety: 0 } }).ok).toBe(true);
      expect(g.dispatch('models/launch', { form: 'api', model: g.state.models.list[0]!.id }).ok).toBe(true);
      delete g.state.flags['req.world.hypeDelta'];
      g.step(1e-3);
      delete g.state.flags['req.world.hypeDelta'];
      days(g, 60, step);
      return Number(g.state.flags['req.world.hypeDelta'] ?? 0);
    };
    const fine = run(0.5);
    expect(fine).toBeLessThan(0);
    expect(run(10)).toBeCloseTo(fine, 1);
  });

  it('small efficient Mini/Nano models at Economy pricing capture High-volume API demand with far lower serving FLOP/s than Ultra', () => {
    const fastMini: ModelEntry = {
      ...model('mini', 23.0),
      size: 'mini',
      focus: { reasoning: 0.2, coding: 0.1, creative: 0.1, agentic: 0.1, speed: 0.5 },
      base: { runC: 23.45, ceiling: 24.5, dataTokens: 0, cap: 23.0, headroom: 1.5, headroomMult: 1, noise: 0 },
    };
    const tinyNano: ModelEntry = {
      ...model('nano', 22.45),
      size: 'nano',
      focus: { reasoning: 0.2, coding: 0.1, creative: 0.1, agentic: 0.1, speed: 0.5 },
      base: { runC: 23.45, ceiling: 24.0, dataTokens: 0, cap: 22.45, headroom: 1.5, headroomMult: 1, noise: 0 },
    };
    const bigUltra: ModelEntry = {
      ...model('ultra', 23.7),
      size: 'ultra',
      focus: { reasoning: 0.5, coding: 0.2, creative: 0.1, agentic: 0.1, speed: 0.1 },
      base: { runC: 23.45, ceiling: 24.7, dataTokens: 0, cap: 23.7, headroom: 1.0, headroomMult: 1, noise: 0 },
    };
    const s = sliceWith([fastMini, tinyNano, bigUltra]);
    const e = env(s, { year: 2024, bar: { text: 23.7, vision: 19, image: 23 } });
    const eco = marketFlows(e, [product('p-eco', 'mini', 'api', { price: 'economy' })]);
    const nano = marketFlows(e, [product('p-nano', 'nano', 'api', { price: 'economy' })]);
    const prem = marketFlows(e, [product('p-prem', 'ultra', 'api', { price: 'premium' })]);
    const both = marketFlows(e, [product('p-prem', 'ultra', 'api', { price: 'premium' }), product('p-eco', 'mini', 'api', { price: 'economy' })]);
    const ecoBulk = eco.segs.find((x) => x.id === 'text_bulk')!;
    const premBulk = prem.segs.find((x) => x.id === 'text_bulk')!;
    expect(ecoBulk.mine).toBeGreaterThan(premBulk.mine * 5);
    // Even at 14× lower price per token, Mini beats Ultra on revenue per FLOP/s and Nano beats it by >3×.
    expect(eco.market / eco.flops).toBeGreaterThan(prem.market / prem.flops);
    expect(nano.market / nano.flops).toBeGreaterThan((prem.market / prem.flops) * 3);
    // Pairing a cheap efficient Mini alongside a flagship Ultra meaningfully grows total market revenue.
    expect(both.market).toBeGreaterThan(prem.market * 1.15);
  });

  it('dedicated specialization forms (Coding API, Creative Studio, Fast/Economy API) reward matching focus over unfocused models and expand markets', () => {
    const coder: ModelEntry = { ...model('coder', 23.2), focus: { coding: 0.8, reasoning: 0.2, creative: 0, agentic: 0, speed: 0 } };
    const poet: ModelEntry = { ...model('poet', 23.2), focus: { creative: 0.8, reasoning: 0.2, coding: 0, agentic: 0, speed: 0 } };
    const rival: RivalModel = { id: 'x1', lab: 'pondmind', name: 'PondMind Text 1', capability: 23.2, bench: 23.2, price: 20, day: dayAtYear(2023, cal), gen: 1, straw: '' };
    const s = sliceWith([coder, poet], [rival]);
    const e = env(s, { year: 2023, bar: { text: 23.0, vision: 19, image: 23 } });
    const codeGood = marketFlows(e, [product('c1', 'coder', 'coding_api')]);
    const codeWrong = marketFlows(e, [product('c2', 'poet', 'coding_api')]);
    expect(codeGood.market).toBeGreaterThan(codeWrong.market * 2);

    const creativeGood = marketFlows(e, [product('r1', 'poet', 'creative_api')]);
    const creativeWrong = marketFlows(e, [product('r2', 'coder', 'creative_api')]);
    expect(creativeGood.market).toBeGreaterThan(creativeWrong.market * 2);
    // Breakthrough & price efficiency expand total addressable market size.
    const segCreative = creativeGood.segs.find((x) => x.id === 'text_creative')!;
    expect(segCreative.expansion ?? 1).toBeGreaterThan(1.2);
  });
});
