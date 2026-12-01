import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import LZString from 'lz-string';
import { describe, expect, it } from 'vitest';
import { content } from '#content/index.ts';
import { SAVE_VERSION } from '#engine/core/state.ts';
import { Game } from '#engine/game.ts';
import { createRoot, rootShapes } from '#engine/state.ts';
import { loadEnvelopeText, seal, type LoadResult } from './envelope.ts';
import { hydrate } from './hydrate.ts';
import { migrate, type Migration } from './migrations/index.ts';
import { clearSaves, listProfiles, readBestSave, slotKey, writeSave, type KeyValueStore } from './slots.ts';
import { EXPORT_PREFIX, exportString, importString } from './transfer.ts';

const FIXTURES = join(import.meta.dirname, '../../../tests/fixtures/saves');
const opts = { build: 'test', nowMs: 1000 };

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k) };
}

/** Unwraps a successful load (failing the test otherwise), so expectations stay unconditional. */
function loaded(res: LoadResult): Extract<LoadResult, { ok: true }> {
  if (!res.ok) throw new Error(`load failed: ${res.reason} ${res.detail ?? ''}`);
  return res;
}

/** A game driven by a random but reproducible list of actions. */
function playedGame(actions: number[]): Game {
  const g = Game.create(content, { seed: actions.length, nowMs: 0 });
  for (const a of actions) {
    if (a % 4 === 0) {
      const id = g.state.research.offered[a % Math.max(1, g.state.research.offered.length)];
      if (id) g.dispatch('research/startExperiment', { id });
    } else if (a % 4 === 1) g.dispatch('economy/buy', { id: 'grad_student', qty: 'max' });
    else if (a % 4 === 2) g.advance(a);
    else g.dispatch('models/register', { name: `M${a}`, area: 'text', size: 'mini', focus: { coding: a }, runC: a / 10 });
  }
  return g;
}

describe('save round-trip', () => {
  it('seal → load reproduces the exact state', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 400 }), { maxLength: 40 }), (actions) => {
        const g = playedGame(actions);
        const res = loaded(loadEnvelopeText(JSON.stringify(seal(g.root(), opts)), content));
        expect(res.root).toEqual(g.root());
        expect(res.report.defaulted).toEqual([]);
      }),
      { numRuns: 40 },
    );
    // Plays 40 games (~2 s alone); the full parallel suite can push it past the 5 s default.
  }, 20_000);

  it('export → import round-trips through the AIDLE1 string', () => {
    const g = playedGame([0, 0, 1, 2, 3, 3]);
    const text = exportString(g.root(), opts);
    expect(text.startsWith(EXPORT_PREFIX)).toBe(true);
    const res = importString(`  ${text}\n`, content);
    expect(res.ok && res.root).toEqual(g.root());
    expect(importString('hello', content)).toMatchObject({ ok: false, reason: 'not-aidle' });
    expect(importString(`${EXPORT_PREFIX}!!!`, content).ok).toBe(false);
  });
});

describe('load pipeline', () => {
  const good = (): string => JSON.stringify(seal(Game.create(content, { seed: 1, nowMs: 0 }).root(), opts));

  it('rejects garbage, foreign data, bad checksums and newer versions', () => {
    expect(loadEnvelopeText('{', content)).toMatchObject({ ok: false, reason: 'parse' });
    expect(loadEnvelopeText('{"game":"other"}', content)).toMatchObject({ ok: false, reason: 'not-aidle' });
    const env = JSON.parse(good()) as { data: string; v: number };
    expect(loadEnvelopeText(JSON.stringify({ ...env, data: env.data.replace('Garage', 'Garbage') }), content)).toMatchObject({ ok: false, reason: 'checksum' });
    expect(loadEnvelopeText(JSON.stringify({ ...env, v: SAVE_VERSION + 1 }), content)).toMatchObject({ ok: false, reason: 'newer' });
  });

  it('hydrates missing keys from defaults, drops unknown keys and replaces non-finite numbers', () => {
    const defaults = createRoot(content, { seed: 0, nowMs: 0 });
    const raw = JSON.parse(JSON.stringify(defaults)) as { meta: Record<string, unknown>; game: Record<string, Record<string, unknown>> };
    delete raw.game['models'];
    raw.game['resources']!['insight'] = 'lots';
    raw.game['resources']!['removed_resource'] = 5;
    raw.game['flags'] = { a: true, b: { nested: 1 } };
    raw.meta['notebook'] = { first_run: 0 };
    const { value, report } = hydrate(defaults, raw, rootShapes());
    expect(value.game.models).toEqual(defaults.game.models);
    expect(value.game.resources['insight']).toBe(0);
    expect(value.game.resources).not.toHaveProperty('removed_resource');
    expect(value.game.flags).toEqual({ a: true, b: null });
    expect(value.meta.notebook).toEqual({ first_run: 0 });
    expect(report.dropped).toContain('game.resources.removed_resource');
    expect(report.defaulted).toContain('game.resources.insight');
  });

  it('keeps meta when a new game starts', () => {
    const g = Game.create(content, { seed: 1, nowMs: 0 });
    g.meta.endings['the_pause'] = 1;
    g.dispatch('clock/setAutoPause', { level: 'never' });
    const next = Game.create(content, { seed: 2, nowMs: 0, meta: g.meta });
    expect(next.meta.endings).toEqual({ the_pause: 1 });
    expect(next.meta.settings.autoPause).toBe('never');
    expect(next.state.time.simSec).toBe(0);
  });

  it('runs the migration chain in order and fails loudly on a gap', () => {
    const chain: Record<number, Migration> = {
      1: (s) => ({ ...s, renamed: s['old'], old: undefined }),
      2: (s) => ({ ...s, v3: true }),
    };
    expect(migrate({ old: 1 }, 1, 3, chain)).toEqual({ renamed: 1, old: undefined, v3: true });
    expect(() => migrate({}, 1, 4, chain)).toThrow('no migration from v3');
    expect(() => migrate([], 1)).toThrow('save data is not an object');
  });

  it('loads every committed fixture through the current chain', () => {
    const files = readdirSync(FIXTURES).filter((f) => /^v\d+\.json$/.test(f));
    expect(files).toContain(`v${SAVE_VERSION}.json`);
    for (const f of files) {
      const res = loaded(loadEnvelopeText(readFileSync(join(FIXTURES, f), 'utf8'), content));
      expect(res.root.game.models.list[0]?.post).toHaveLength(1);
      expect(res.root.game.flags['fixture']).toBe(true);
      expect(res.root.meta.settings.autoPause).toBe('all');
      // The loaded state must keep running, from exactly where it was saved.
      const g = new Game({ content, state: res.root.game, meta: res.root.meta, checks: true });
      const before = g.state.time.simSec;
      g.advance(60);
      expect(g.state.time.simSec).toBe(before + 60);
    }
  });
});

describe('slots', () => {
  it('rotates through three slots and loads the newest', () => {
    const store = memoryStore();
    const g = Game.create(content, { seed: 1, nowMs: 0 });
    for (let i = 0; i < 4; i++) {
      g.dispatch('research/startExperiment', { id: g.state.research.offered[0] ?? 'lr_sweep' });
      g.advance(25);
      writeSave(store, g.root(), { build: 't', nowMs: 1000 + i });
    }
    expect([0, 1, 2].every((i) => store.data.has(slotKey(i)))).toBe(true);
    const res = readBestSave(store, content, 9999);
    expect(res.kind === 'ok' && res.root.game.research.completed).toBe(4);
    expect(res.kind === 'ok' && res.slot).toBe(0);
  });

  it('falls back to an older slot when the newest is damaged', () => {
    const store = memoryStore();
    const g = Game.create(content, { seed: 1, nowMs: 0 });
    writeSave(store, g.root(), { build: 't', nowMs: 1 });
    g.dispatch('research/startExperiment', { id: 'lr_sweep' });
    writeSave(store, g.root(), { build: 't', nowMs: 2 });
    store.set(slotKey(1), 'garbage');
    const res = readBestSave(store, content, 9999);
    expect(res.kind === 'ok' && res.envelope.savedAt).toBe(1);
  });

  it('keeps four independent save profiles with custom lab names, rename support and difficulty', () => {
    const store = memoryStore();
    const g0 = Game.create(content, { seed: 10, nowMs: 0, labName: 'Alpha Garage', difficulty: 'chill' });
    const g1 = Game.create(content, { seed: 20, nowMs: 0, labName: 'Brutal Lab', difficulty: 'brutal' });
    expect(g0.dispatch('clock/renameLab', { name: 'Alpha Prime' })).toEqual({ ok: true });
    expect(g0.state.info.labName).toBe('Alpha Prime');
    writeSave(store, g0.root(), { build: 't', nowMs: 100 }, 0);
    writeSave(store, g1.root(), { build: 't', nowMs: 200 }, 1);
    const profiles = listProfiles(store, content, 999);
    expect(profiles).toHaveLength(4);
    expect(profiles[0]?.occupied).toBe(true);
    expect(profiles[0]?.labName).toBe('Alpha Prime');
    expect(profiles[0]?.difficulty).toBe('chill');
    expect(profiles[1]?.occupied).toBe(true);
    expect(profiles[1]?.labName).toBe('Brutal Lab');
    expect(profiles[1]?.difficulty).toBe('brutal');
    expect(profiles[2]?.occupied).toBe(false);
    // Brutal difficulty rolls stronger average rival traits than Chill.
    g0.step(1);
    g1.step(1);
    const avgBonus = (gm: Game): number => {
      const vals = Object.values(gm.state.models.rivalLabs).map((l) => l.capBonus);
      return vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
    };
    expect(avgBonus(g1)).toBeGreaterThan(avgBonus(g0));
  });

  it('quarantines when every slot is damaged and refuses newer saves', () => {
    const store = memoryStore();
    store.set(slotKey(0), 'garbage');
    const res = readBestSave(store, content, 42);
    expect(res).toMatchObject({ kind: 'corrupt', quarantineKey: 'aidle.corrupt.42' });
    expect(store.data.get('aidle.corrupt.42')).toContain('garbage');

    const env = seal(Game.create(content, { seed: 1, nowMs: 0 }).root(), opts);
    store.set(slotKey(1), LZString.compressToUTF16(JSON.stringify({ ...env, v: SAVE_VERSION + 1 })));
    expect(readBestSave(store, content, 43).kind).toBe('newer');

    clearSaves(store);
    expect(readBestSave(store, content, 44).kind).toBe('empty');
  });
});
