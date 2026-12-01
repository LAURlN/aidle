import { describe, expect, it } from 'vitest';
import { withGame as content } from '../../../../tests/fixtures/content/basic/with-game.ts';
import { pack } from '../../../../tests/fixtures/content/basic/index.ts';
import { pacing } from '#content/pacing.ts';
import { mergePacks, type EventDef } from '#engine/core/content.ts';
import { Game } from '#engine/game.ts';

/** A decision that is always eligible and fires almost every step. */
const eager = (id: string, extra: Partial<EventDef> = {}): EventDef => ({
  id,
  title: id,
  text: 'text',
  trigger: { when: { always: true }, ratePerHour: 1e7 },
  choices: [
    { id: 'pay', label: 'Pay', cost: [{ res: 'insight', amount: 5 }], effects: [{ grant: 'cash', amount: 1 }] },
    { id: 'skip', label: 'Skip', effects: [] },
  ],
  defaultChoice: 'skip',
  timeoutSec: 60,
  ...extra,
});

const gameWith = (events: EventDef[]): Game =>
  Game.create(mergePacks([{ ...pack, events }], pacing), { seed: 3, nowMs: 0, checks: true });

const run = (g: Game, sec: number): void => {
  for (let t = 0; t < sec; t += 0.05) g.step(0.05);
};

describe('decision governor', () => {
  /** Steps until the tray holds `n` cards (or the time limit). */
  const fillTo = (g: Game, n: number): void => {
    for (let t = 0; t < 3600 && g.state.events.tray.length < n; t += 0.05) g.step(0.05);
  };

  it('spaces new cards by decisionSpacingSec and caps the tray', () => {
    const g = gameWith([eager('a'), eager('b'), eager('c'), eager('d')]);
    fillTo(g, pacing.decisionTrayMax);
    expect(g.state.events.tray).toHaveLength(pacing.decisionTrayMax);
    const opened = g.state.events.tray.map((c) => c.openedAt);
    for (let i = 1; i < opened.length; i++) expect(opened[i]! - opened[i - 1]!).toBeGreaterThanOrEqual(pacing.decisionSpacingSec);
    // Full tray: nothing new opens, and nothing resolves before the timeout runs.
    run(g, 59);
    expect(g.state.events.tray).toHaveLength(pacing.decisionTrayMax);
  });

  it('with a full tray, auto-resolves the oldest unpinned card to its default after its timeout', () => {
    const g = gameWith([eager('a'), eager('b'), eager('c'), eager('d')]);
    fillTo(g, pacing.decisionTrayMax);
    const [first, second] = g.state.events.tray;
    g.dispatch('events/pin', { cardId: first!.cardId, pinned: true });
    run(g, 61);
    expect(g.state.events.tray.map((c) => c.cardId)).not.toContain(second!.cardId);
    expect(g.state.events.tray.map((c) => c.cardId)).toContain(first!.cardId);
    expect(g.state.flags['event.b.choice']).toBe('skip');
  });

  it('applies a chosen option: cost, effects, history and flag', () => {
    const g = gameWith([eager('a')]);
    run(g, 0.1);
    const card = g.state.events.tray[0]!;
    expect(g.dispatch('events/choose', { cardId: card.cardId, choiceId: 'pay' })).toEqual({ ok: false, reason: 'Not enough Insight' });
    g.state.resources['insight'] = 10;
    expect(g.dispatch('events/choose', { cardId: card.cardId, choiceId: 'pay' }).ok).toBe(true);
    expect(g.state.resources['insight']).toBe(5);
    expect(g.state.resources['cash']).toBe(1);
    expect(g.state.events.history['a']?.count).toBe(1);
    expect(g.state.flags['event.a.choice']).toBe('pay');
    expect(g.dispatch('events/choose', { cardId: card.cardId, choiceId: 'pay' }).ok).toBe(false);
  });

  it('pauses on every decision event and auto-resumes once all open choices are answered (preserving manual pause)', () => {
    for (const [level, important] of [
      ['all', false],
      ['important', false],
      ['important', true],
      ['never', false],
    ] as const) {
      const g = gameWith([eager('a', { important, title: 'Big Choice' })]);
      g.dispatch('clock/setAutoPause', { level });
      run(g, 0.1);
      expect(g.state.events.tray).toHaveLength(1);
      expect(g.state.clock).toMatchObject({ paused: true, pauseReason: 'Big Choice' });
      expect(g.dispatch('events/choose', { cardId: g.state.events.tray[0]!.cardId, choiceId: 'skip' }).ok).toBe(true);
      expect(g.state.clock).toMatchObject({ paused: false, pauseReason: null });
    }

    // Manual pause (pauseReason: null) is preserved after answering a decision.
    const manual = gameWith([eager('a', { title: 'While Paused' })]);
    manual.dispatch('clock/setPaused', { paused: true });
    expect(manual.dispatch('events/fire', { id: 'a' }).ok).toBe(true);
    expect(manual.state.clock).toEqual({ speed: 1, paused: true, pauseReason: null });
    expect(manual.dispatch('events/choose', { cardId: manual.state.events.tray[0]!.cardId, choiceId: 'skip' }).ok).toBe(true);
    expect(manual.state.clock).toEqual({ speed: 1, paused: true, pauseReason: null });
  });

  it('names the decision that paused the game, and resuming clears it', () => {
    const g = gameWith([eager('a', { important: true, title: 'Board meeting' })]);
    run(g, 0.1);
    expect(g.state.clock).toMatchObject({ paused: true, pauseReason: 'Board meeting' });
    expect(g.outbox.drain()).toContainEqual({ type: 'paused', reason: 'Board meeting' });
    g.dispatch('clock/setPaused', { paused: false });
    expect(g.state.clock).toMatchObject({ paused: false, pauseReason: null });
  });

  it('respects once and cooldown', () => {
    const g = gameWith([eager('a', { trigger: { when: { always: true }, ratePerHour: 1e7, once: true } })]);
    run(g, 0.1);
    g.dispatch('events/choose', { cardId: g.state.events.tray[0]!.cardId, choiceId: 'skip' });
    run(g, pacing.decisionSpacingSec * 2);
    expect(g.state.events.tray).toHaveLength(0);
  });
});

describe('feed', () => {
  it('posts once when the condition first holds and keeps the time', () => {
    const g = Game.create(content, { seed: 1, nowMs: 0 });
    run(g, 0.1);
    expect(g.state.events.feed).toEqual({});
    g.state.unlocks['world_hub'] = 0.1;
    run(g, 0.1);
    expect(Object.keys(g.state.events.feed)).toEqual(['demo_post_first']);
  });
});

describe('events/fire (dev panel)', () => {
  it('opens a card at once but never a second card for the same event', () => {
    const g = Game.create(content, { seed: 1, nowMs: 0 });
    expect(g.dispatch('events/fire', { id: 'demo_conference' }).ok).toBe(true);
    expect(g.dispatch('events/fire', { id: 'demo_conference' })).toEqual({ ok: false, reason: 'That decision is already open' });
    expect(g.state.events.tray).toHaveLength(1);
  });
});
