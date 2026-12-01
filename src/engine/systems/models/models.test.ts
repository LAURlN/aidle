/** Portfolio, RL post-training and distillation (GDD §2.5, S4 acceptance in §7.3). */
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { simSecForDays } from '#engine/core/calendar.ts';
import { rngFrom, seedStream } from '#engine/core/rng.ts';
import { Game } from '#engine/game.ts';
import { benchCap, closedShare, defaultHeadroomMult, labC, realCap, rlOutcome, sampleDistillNoise, sampleHeadroomMult, sampleRlMult } from './formula.ts';
import { MODEL, type ModelEntry } from './state.ts';
import { repairModels } from './training.ts';

const t = content.tuning.models!;
const rlhf = t.rlMethods.find((m) => m.id === 'rlhf')!;
const rlvr = t.rlMethods.find((m) => m.id === 'rlvr')!;
const days = (d: number): number => simSecForDays(d, 1, content.pacing.calendar);

function lab(unlocks: string[] = []): Game {
  const g = Game.create(content, { seed: 3, nowMs: 0, checks: true });
  g.meta.settings.autoPause = 'never';
  for (const id of ['train_runs', ...unlocks]) g.state.unlocks[id] = 0;
  g.markDirty();
  return g;
}
const base = (g: Game, extra: object = {}): ModelEntry => {
  expect(g.dispatch('models/register', { name: 'Base', area: 'text', size: 'pro', focus: { coding: 1 }, runC: 16, ...extra }).ok).toBe(true);
  return g.state.models.list.at(-1)!;
};
/** Runs queued jobs to completion. */
const drain = (g: Game): void => {
  for (let i = 0; i < 200 && g.state.models.queue.length > 0; i++) g.advance(days(5));
};

describe('portfolio', () => {
  it('registers a model with a normalised focus, a base and a random headroom multiplier scaled by ceiling.headroom', () => {
    const g = lab();
    const m = base(g, { area: 'vision', size: 'mini', focus: { reasoning: 1, speed: 3 }, runC: 17.7 });
    expect(m.focus).toEqual({ reasoning: 0.25, speed: 0.75 });
    expect(m.base.cap).toBeCloseTo(17.7 - 0.45, 9);
    expect(m.base.headroomMult).toBeGreaterThan(0);
    expect(m.base.headroom).toBeCloseTo(0.8 * m.base.headroomMult, 9);
    expect(m.base.ceiling).toBeCloseTo(m.base.cap + m.base.headroom, 9);
    expect(g.stat('lab.bench.vision')).toBeCloseTo(m.base.cap, 9);
  });

  it('draws per-model random headroom multipliers with mean ≈ 2× H and scales with ceiling.headroom', () => {
    const rng = rngFrom(seedStream(42, 'headroom-dist'));
    const draws: number[] = [];
    for (let i = 0; i < 4000; i++) draws.push(sampleHeadroomMult(rng, t));
    const mean = draws.reduce((a, b) => a + b, 0) / draws.length;
    const sd = Math.sqrt(draws.reduce((a, b) => a + (b - mean) ** 2, 0) / draws.length);
    expect(mean).toBeCloseTo(t.headroom.multMean, 1);
    expect(sd / mean).toBeGreaterThan(0.25);
    expect(sd / mean).toBeLessThan(0.55);

    const g = lab();
    g.state.mods.push({ stat: 'ceiling.headroom', op: 'flat', value: 0.2, source: { kind: 'debug', id: 'test' }, expiresAt: null });
    g.markDirty();
    const m = base(g);
    expect(m.base.headroom).toBeCloseTo(1.0 * m.base.headroomMult, 9);
  });

  it('repairs legacy models lacking headroomMult deterministically from model id', () => {
    const g = lab();
    const m = base(g);
    m.base.headroomMult = 0;
    m.base.headroom = 0;
    repairModels(g.state.models, content);
    const expected = defaultHeadroomMult(m.id, t);
    expect(m.base.headroomMult).toBeCloseTo(expected, 12);
    expect(m.base.headroom).toBeCloseTo(0.8 * expected, 9);
  });

  it('rejects bad areas, sizes, focus and teachers', () => {
    const g = lab();
    const p = { name: 'x', area: 'text', size: 'mini', focus: { coding: 1 }, runC: 20 } as const;
    expect(g.dispatch('models/register', { ...p, area: 'smell' as 'text' }).ok).toBe(false);
    expect(g.dispatch('models/register', { ...p, size: 'mega' as 'mini' }).ok).toBe(false);
    expect(g.dispatch('models/register', { ...p, focus: { vibes: 1 } }).ok).toBe(false);
    expect(g.dispatch('models/register', { ...p, focus: { coding: 0 } }).ok).toBe(false);
    expect(g.dispatch('models/register', { ...p, teacher: 'm99' }).ok).toBe(false);
  });

  it("a pre-training run takes the player's name, or the area and number when left empty", () => {
    const g = lab();
    expect(g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7, name: '  Eyeball  ' }).ok).toBe(true);
    expect(g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7, name: '   ' }).ok).toBe(true);
    expect(g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7, name: 'x'.repeat(41) }).ok).toBe(false);
    drain(g);
    const vision = content.byId.areas.get('vision')!.name;
    expect(g.state.models.list.map((m) => m.name)).toEqual(['Eyeball', `${vision} 2`]);
    expect(g.dispatch('models/rename', { id: g.state.models.list[0]!.id, name: 'y'.repeat(41) }).ok).toBe(false);
  });

  it('renames and retires; retired models leave the published stats', () => {
    const g = lab();
    const m = base(g);
    expect(g.dispatch('models/rename', { id: m.id, name: '  Chatterbox  ' }).ok).toBe(true);
    expect(m.name).toBe('Chatterbox');
    expect(g.dispatch('models/rename', { id: m.id, name: '' }).ok).toBe(false);
    expect(g.stat('models.count')).toBe(1);
    expect(g.dispatch('models/retire', { id: m.id }).ok).toBe(true);
    expect(g.stat('models.count')).toBe(0);
    expect(g.stat('lab.bench.text')).toBe(0);
    // Lab C still remembers the run.
    expect(g.stat('lab.c')).toBe(16);
  });

  it('unlocks custom model focus at models_tab while keeping sizes gated on sizes_focus', () => {
    const g = lab(['models_tab']);
    expect(g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7, size: 'ultra', focus: { speed: 4, reasoning: 1 } })).toEqual({ ok: true });
    drain(g);
    const m = g.state.models.list[0]!;
    expect(m.size).toBe('pro');
    expect(m.focus['speed']).toBeCloseTo(0.8, 9);
    expect(m.focus['reasoning']).toBeCloseTo(0.2, 9);
  });
});

describe('RL post-training', () => {
  it('gains diminish over repeated runs, never pass the method ceiling, and beat comparable pre-train cost on the first run', () => {
    const g = lab(['rlhf']);
    const m = base(g);
    for (let i = 0; i < 6; i++) {
      expect(g.dispatch('models/queueRun', { kind: 'rl', model: m.id, method: 'rlhf', intensity: 'heavy' }).ok).toBe(true);
      drain(g);
    }
    const gains = m.post.map((r) => r.gain);
    expect(gains).toHaveLength(6);
    // With multiplicative noise (±15%), late gains are clearly smaller than early gains.
    expect(gains.at(-1)!).toBeLessThan(gains[0]! * 0.25);
    expect(benchCap(m)).toBeLessThanOrEqual(m.base.cap + m.base.headroom * rlhf.methodShare + 1e-12);
    expect(realCap(m)).toBeLessThan(benchCap(m));
    // On an average model (H = 0.8 × 2 = 1.6), a 6 % standard RLHF run beats adding 6 % compute to a pre-train (+0.025 C).
    const avg: ModelEntry = { ...MODEL, base: { runC: 22, ceiling: 23.6, dataTokens: 0, cap: 22, headroom: 1.6, headroomMult: 2, noise: 0 }, post: [] };
    const first = rlOutcome(avg, rlhf, 0.06 * 1e22, 0.5, 1);
    expect(first.gain - first.hack).toBeGreaterThan(0.15);
  });

  it('RL noise has mean ≈ 1 and RL runs are dt-invariant', () => {
    const rng = rngFrom(seedStream(77, 'rl-noise'));
    let sum = 0;
    const n = 3000;
    for (let i = 0; i < n; i++) {
      const x = sampleRlMult(rng, t);
      expect(x).toBeGreaterThan(0);
      sum += x;
    }
    expect(sum / n).toBeCloseTo(1, 1);

    const a = lab(['rlhf']);
    const b = lab(['rlhf']);
    const [ma, mb] = [base(a), base(b)];
    a.dispatch('models/queueRun', { kind: 'rl', model: ma.id, method: 'rlhf', intensity: 'standard' });
    b.dispatch('models/queueRun', { kind: 'rl', model: mb.id, method: 'rlhf', intensity: 'standard' });
    a.advance(days(5));
    for (let i = 0; i < Math.ceil(days(5) / 0.05); i++) b.step(0.05);
    expect(ma.post[0]!.gain).toBeCloseTo(mb.post[0]!.gain, 9);
    expect(ma.post[0]!.noise).toBeCloseTo(mb.post[0]!.noise, 9);
  });

  it('the hack share grows with the headroom already closed', () => {
    const m: ModelEntry = { ...MODEL, base: { runC: 22, ceiling: 22.8, dataTokens: 0, cap: 22, headroom: 0.8, headroomMult: 1, noise: 0 }, post: [] };
    const shares: number[] = [];
    for (let i = 0; i < 5; i++) {
      const r = rlOutcome(m, rlvr, 0.15 * 1e22, 0, 1);
      shares.push(r.hack / r.gain);
      m.post.push({ method: 'rlvr', compute: 0, environments: 0, gain: r.gain, rewardHack: r.hack, noise: 1, at: 0, day: 0 });
    }
    for (let i = 1; i < shares.length; i++) expect(shares[i]!).toBeGreaterThan(shares[i - 1]!);
    expect(closedShare(m)).toBeLessThan(1);
    // Safety coverage halves hacking at full coverage; rl.hackMult scales it.
    const fresh = { base: m.base, post: [] };
    expect(rlOutcome(fresh, rlvr, 1e21, 1, 1).hack).toBeCloseTo(rlOutcome(fresh, rlvr, 1e21, 0, 1).hack / 2, 12);
    expect(rlOutcome(fresh, rlvr, 0, 0, 1).gain).toBe(0);
  });

  it('RLHF lowers risk on its first layer and adds sycophancy per layer; the report tracks prevGain and flat gains', () => {
    const g = lab(['rlhf']);
    const m = base(g);
    for (let i = 0; i < 10; i++) {
      g.dispatch('models/queueRun', { kind: 'rl', model: m.id, method: 'rlhf', intensity: 'heavy' });
      drain(g);
    }
    expect(m.traits.risk).toBeCloseTo(0.6, 9);
    expect(m.traits.syco).toBe(10);
    const last = g.state.models.reports.at(-1)!;
    expect(last.kind).toBe('rl');
    expect(last.tag).toBe('rlhf');
    expect(last.nums['prevGain']!).toBeGreaterThan(0);
    expect(last.nums['flat']).toBe(1);
  });

  it('needs the method unlocked and a live model', () => {
    const g = lab();
    const m = base(g);
    expect(g.dispatch('models/queueRun', { kind: 'rl', model: m.id, method: 'rlhf', intensity: 'light' }).ok).toBe(false);
    g.state.unlocks['rlhf'] = 0;
    expect(g.dispatch('models/queueRun', { kind: 'rl', model: 'm99', method: 'rlhf', intensity: 'light' }).ok).toBe(false);
    expect(g.dispatch('models/queueRun', { kind: 'rl', model: m.id, method: 'rlvr', intensity: 'light' }).ok).toBe(false);
    expect(g.dispatch('models/queueRun', { kind: 'rl', model: m.id, method: 'rlhf', intensity: 'max' }).ok).toBe(false);
  });
});

describe('distillation', () => {
  it('student base = teacher real capability + size gap + seeded noise, at half the headroom; lab C unchanged', () => {
    const g = lab(['distill']);
    const teacher = base(g, { size: 'ultra' });
    for (const [size, gap] of [['pro', -0.15], ['mini', -0.35], ['nano', -0.8]] as const) {
      expect(g.dispatch('models/queueRun', { kind: 'distill', teacher: teacher.id, size }).ok).toBe(true);
      drain(g);
      const s = g.state.models.list.at(-1)!;
      expect(s.teacher).toBe(teacher.id);
      expect(s.base.cap - s.base.noise).toBeCloseTo(realCap(teacher) + gap, 9);
      expect(s.base.ceiling).toBeCloseTo(s.base.cap + 0.5 * teacher.base.headroom, 9);
    }
    expect(labC(g.state.models.list)).toBe(16);
    expect(g.state.models.reports.at(-1)!.kind).toBe('distill');
    // Distillation noise is zero-mean over many draws.
    const rng = rngFrom(seedStream(99, 'distill-noise'));
    let sum = 0;
    for (let i = 0; i < 2000; i++) sum += sampleDistillNoise(rng, t);
    expect(Math.abs(sum / 2000)).toBeLessThan(0.01);
  });

  it('costs 3 % of the teacher compute and needs a smaller student', () => {
    const g = lab(['distill']);
    const teacher = base(g, { size: 'mini', runC: 19 });
    expect(g.dispatch('models/queueRun', { kind: 'distill', teacher: teacher.id, size: 'pro' }).ok).toBe(false);
    expect(g.dispatch('models/queueRun', { kind: 'distill', teacher: teacher.id, size: 'mini' }).ok).toBe(false);
    expect(g.dispatch('models/queueRun', { kind: 'distill', teacher: teacher.id, size: 'nano' }).ok).toBe(true);
    g.step(0.05);
    expect(g.state.models.queue[0]!.target / (0.03 * 1e19)).toBeCloseTo(1, 9);
  });
});

describe('autopilot', () => {
  it('repeats the last run when the queue empties', () => {
    const g = lab(['run_autopilot']);
    g.dispatch('models/queueRun', { kind: 'pretrain', area: 'vision', days: 7 });
    expect(g.dispatch('models/setAutopilot', { repeat: true }).ok).toBe(true);
    g.advance(days(7) + 1);
    expect(g.state.models.list).toHaveLength(1);
    expect(g.state.models.queue).toHaveLength(1);
  });
});
