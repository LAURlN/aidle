/**
 * The Game: owns the game state, the cross-playthrough meta, the stat cache and
 * the outbox, and runs the step pipeline. Identical in the browser, in tests
 * and in the balance bot.
 *
 * Time only passes when something calls `step`/`advance`: the browser loop does
 * so while the page is visible and unpaused, the bot fast-forwards headlessly.
 * There is no offline progress (direction.md §2d).
 *
 * Step pipeline (fixed order):
 *   1. expire timed modifiers   2. rebuild dirty stats
 *   3. system ticks by `order` (given this step's in-game `dtYears`)
 *   4. advance time and the calendar day   5. settle a requested ending
 *   6. fire due unlocks         7. (checks) assert every resource is finite
 */
import { DAYS_PER_YEAR, FIELD_ERA_STAT, stepDays } from './core/calendar.ts';
import { describe, evaluate, progress, type CondCtx } from './core/cond.ts';
import type { Content } from './core/content.ts';
import { applyEffects, expireMods } from './core/effects.ts';
import { END_REQUEST, ENDED_FLAG, endingOf } from './core/ending.ts';
import { Outbox } from './core/outbox.ts';
import { rngFrom, seedStream } from './core/rng.ts';
import { createMeta, pushLog, type MetaState, type NewGameOptions } from './core/state.ts';
import { StatTable, type Explanation } from './core/stats.ts';
import type { AnySystem, CommandResult, SystemCtx } from './core/system.ts';
import type { Cond, Modifier } from './core/types.ts';
import { detectUnlocks } from './core/unlocks.ts';
import type { CommandMap } from './registry.gen.ts';
import { createState, orderedSystems, type GameState, type SaveRoot } from './state.ts';

/** Fixed step: 20 Hz of sim time. At 3× the loop simply runs three times as many. */
export const STEP = 0.05;
const DEFAULT_MAX_DT = 60;
/** `advance` aims for about this many steps, whatever the span (bot fast-forward). */
const ADVANCE_STEPS = 2000;

export interface GameOptions {
  content: Content;
  state: GameState;
  meta?: MetaState;
  /** Assert finite resources after every step (dev builds and tests). */
  checks?: boolean;
}

export class Game {
  readonly content: Content;
  readonly outbox = new Outbox();
  state: GameState;
  meta: MetaState;
  private readonly stats: StatTable;
  private readonly checks: boolean;
  private dirty = true;
  private readonly maxDt: number;

  static create(content: Content, opts: NewGameOptions & { checks?: boolean; meta?: MetaState }): Game {
    return new Game({ content, state: createState(content, opts), meta: opts.meta, checks: opts.checks });
  }

  constructor(opts: GameOptions) {
    this.content = opts.content;
    this.state = opts.state;
    this.meta = opts.meta ?? createMeta();
    this.checks = opts.checks ?? false;
    this.stats = new StatTable(opts.content.byId.stats);
    this.maxDt = Math.min(DEFAULT_MAX_DT, ...orderedSystems.map((s) => s.maxDt ?? DEFAULT_MAX_DT));
  }

  /** Swaps in a loaded or imported save. */
  load(root: SaveRoot): void {
    this.state = root.game;
    this.meta = root.meta;
    this.dirty = true;
  }

  /** The save root for this game (live references, not a copy). */
  root(): SaveRoot {
    return { meta: this.meta, game: this.state };
  }

  // ── reading ──────────────────────────────────────────────────────────────

  stat(id: string): number {
    this.ensureStats();
    return this.stats.get(id);
  }

  explain(id: string): Explanation {
    this.ensureStats();
    return this.stats.explain(id);
  }

  check(cond: Cond): boolean {
    return evaluate(cond, this.cond());
  }

  progress(cond: Cond): number {
    return progress(cond, this.cond());
  }

  describe(cond: Cond): string {
    return describe(cond, this.content);
  }

  /** A condition context bound to the current state. */
  cond(): CondCtx {
    return { content: this.content, state: this.state, stat: (id) => this.stat(id) };
  }

  markDirty(): void {
    this.dirty = true;
  }

  // ── simulating ───────────────────────────────────────────────────────────

  /** The playthrough's ending id once it has ended (time then stops for good), else null. */
  ending(): string | null {
    return endingOf(this.state);
  }

  step(dt: number): void {
    if (endingOf(this.state) !== null) return;
    if (expireMods(this.state)) this.dirty = true;
    const time = this.state.time;
    // The calendar speed follows the field-state era (decisions D16); the stat is read once per step.
    const days = stepDays(time.day, dt, this.stat(FIELD_ERA_STAT), this.content.pacing.calendar);
    const span = { dtDays: days, dtYears: days / DAYS_PER_YEAR };
    for (const sys of orderedSystems) sys.tick?.(this.ctxFor(sys, span), dt);
    time.simSec += dt;
    time.day += days;
    this.settleEnding();
    this.settleUnlocks(false);
    if (this.checks) this.assertFinite();
  }

  private settleUnlocks(immediateOnly: boolean): void {
    for (const id of detectUnlocks({ ...this.cond(), state: this.state }, immediateOnly)) {
      const def = this.content.byId.unlocks.get(id);
      this.outbox.push({ type: 'unlock', id });
      if (def) {
        this.outbox.push({ type: 'toast', text: `Unlocked: ${def.name}`, key: `unlock:${id}` });
        pushLog(this.state, def.blurb ? `Unlocked: ${def.name} — ${def.blurb}` : `Unlocked: ${def.name}`);
      }
      this.dirty = true;
    }
  }

  /**
   * Fast-forwards `seconds` of sim time in large chunks (bot, tests, dev time
   * warp). Not offline progress: the player is notionally present throughout.
   * Ignores the pause state; callers decide whether time should pass.
   */
  advance(seconds: number): void {
    // Negative spans and NaN clamp to zero.
    const span = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    const dt = Math.min(this.maxDt, Math.max(STEP, span / ADVANCE_STEPS));
    const target = this.state.time.simSec + span;
    for (let left = span; left > 1e-9 && endingOf(this.state) === null; ) {
      // End a chunk where a timed modifier expires, so long chunks don't stretch buffs.
      const d = Math.min(dt, left, this.untilNextExpiry());
      this.step(d);
      left -= d;
    }
    // Summing thousands of float steps drifts by ~1e-10 s; land exactly on the target so
    // callers that loop "until time T" always terminate.
    if (endingOf(this.state) === null) this.state.time.simSec = target;
  }

  // ── commands ─────────────────────────────────────────────────────────────

  dispatch<K extends keyof CommandMap>(type: K, payload: CommandMap[K]): CommandResult {
    const [sysId, name] = (type as string).split('/');
    const sys = orderedSystems.find((s) => s.id === sysId);
    const handler = name === undefined ? undefined : sys?.commands?.[name];
    if (!sys || !handler) return { ok: false, reason: `Unknown command ${type as string}` };
    const result = (handler as (ctx: SystemCtx<unknown>, p: unknown) => CommandResult)(this.ctxFor(sys), payload);
    this.settleEnding();
    if (result.ok) this.settleUnlocks(true);
    return result;
  }

  // ── internals ────────────────────────────────────────────────────────────

  private ensureStats(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const mods: Modifier[] = this.state.mods.map((m) => ({ stat: m.stat, op: m.op, value: m.value, source: m.source }));
    const state = this.state as unknown as Record<string, unknown>;
    for (const sys of orderedSystems) if (sys.modifiers) mods.push(...sys.modifiers(this.state, state[sys.id] as Readonly<unknown>, this.content));
    this.stats.rebuild(mods);
  }

  private ctxFor(sys: AnySystem, span = { dtDays: 0, dtYears: 0 }): SystemCtx<unknown> {
    const rngState = (this.state.rng[sys.id] ??= seedStream(this.state.info.seed, sys.id));
    const markDirty = (): void => {
      this.dirty = true;
    };
    return {
      state: this.state,
      meta: this.meta,
      content: this.content,
      outbox: this.outbox,
      dtDays: span.dtDays,
      dtYears: span.dtYears,
      rng: rngFrom(rngState),
      slice: (this.state as unknown as Record<string, unknown>)[sys.id],
      stat: (id) => this.stat(id),
      check: (c) => this.check(c),
      markDirty,
      applyEffects: (effects, source) => applyEffects({ state: this.state, markDirty }, effects, source),
      log: (text) => pushLog(this.state, text),
      requestPause: (reason, important) => this.requestPause(reason, important),
    };
  }

  /** Applies a requested ending once (core/ending.ts): record it, pause, tell the UI. */
  private settleEnding(): void {
    const flags = this.state.flags;
    const id = flags[END_REQUEST];
    if (id === undefined) return;
    delete flags[END_REQUEST];
    if (typeof id !== 'string' || endingOf(this.state) !== null) return;
    flags[ENDED_FLAG] = id;
    this.meta.endings[id] = (this.meta.endings[id] ?? 0) + 1;
    this.meta.playthroughs += 1;
    const name = this.content.byId.endings.get(id)?.name ?? id;
    Object.assign(this.state.clock, { paused: true, pauseReason: name });
    pushLog(this.state, `The end: ${name}`);
    this.outbox.push({ type: 'ending', id });
    this.dirty = true;
  }

  private requestPause(reason: string, important: boolean): void {
    const level = this.meta.settings.autoPause;
    if (level === 'never' || (level === 'important' && !important)) return;
    const clock = this.state.clock;
    if (!clock.paused) {
      clock.paused = true;
      clock.pauseReason = reason;
    }
    this.outbox.push({ type: 'paused', reason });
  }

  private untilNextExpiry(): number {
    let soonest = Infinity;
    for (const m of this.state.mods) if (m.expiresAt !== null) soonest = Math.min(soonest, m.expiresAt - this.state.time.simSec);
    // Already-due mods expire at the start of the next step; never return a zero-length chunk.
    return soonest > 1e-9 ? soonest : Infinity;
  }

  private assertFinite(): void {
    for (const [id, v] of Object.entries(this.state.resources)) {
      if (!Number.isFinite(v)) throw new Error(`Resource ${id} became ${v} at sim ${this.state.time.simSec.toFixed(2)}s`);
    }
  }
}
