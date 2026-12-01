/**
 * The Game: owns the state, the stat cache and the outbox, and runs the step
 * pipeline. Identical in the browser, in tests and in the balance bot.
 *
 * Step pipeline (fixed order):
 *   1. expire timed modifiers   2. rebuild dirty stats
 *   3. system ticks by `order`  4. advance time
 *   5. fire due unlocks         6. (checks) assert every resource is finite
 */
import { describe, evaluate, progress, type CondCtx } from './core/cond.ts';
import type { Content } from './core/content.ts';
import { applyEffects, expireMods } from './core/effects.ts';
import { Outbox, type AwaySummary } from './core/outbox.ts';
import { rngFrom, seedStream } from './core/rng.ts';
import { pushLog, type NewRunOptions } from './core/state.ts';
import { StatTable, type Explanation } from './core/stats.ts';
import type { AnySystem, CommandResult, SystemCtx } from './core/system.ts';
import type { Cond, Modifier } from './core/types.ts';
import { detectUnlocks } from './core/unlocks.ts';
import type { CommandMap } from './registry.gen.ts';
import { createState, orderedSystems, type GameState } from './state.ts';

/** Fixed online step: 20 Hz. */
export const STEP = 0.05;
const DEFAULT_MAX_DT = 60;
/** Offline catch-up aims for about this many steps, whatever the gap. */
const CATCH_UP_STEPS = 2000;
/** advanceIter yields every this many steps so the UI can slice work across frames. */
const STEPS_PER_YIELD = 50;

export interface AdvanceOptions {
  /** Player was away: decisions queue instead of opening, and the offline cap applies. */
  offline?: boolean;
}

export interface GameOptions {
  content: Content;
  state: GameState;
  /** Assert finite resources after every step (dev builds and tests). */
  checks?: boolean;
}

export class Game {
  readonly content: Content;
  readonly outbox = new Outbox();
  state: GameState;
  private readonly stats: StatTable;
  private readonly checks: boolean;
  private dirty = true;
  private readonly maxDt: number;

  static newRun(content: Content, opts: NewRunOptions & { checks?: boolean }): Game {
    return new Game({ content, state: createState(content, opts), checks: opts.checks });
  }

  constructor(opts: GameOptions) {
    this.content = opts.content;
    this.state = opts.state;
    this.checks = opts.checks ?? false;
    this.stats = new StatTable(opts.content.byId.stats);
    this.maxDt = Math.min(DEFAULT_MAX_DT, ...orderedSystems.map((s) => s.maxDt ?? DEFAULT_MAX_DT));
  }

  /** Swaps in a loaded or imported state. */
  replaceState(state: GameState): void {
    this.state = state;
    this.dirty = true;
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

  step(dt: number, offline = false): void {
    if (expireMods(this.state)) this.dirty = true;
    for (const sys of orderedSystems) sys.tick?.(this.ctxFor(sys, offline), dt);

    const t = this.state.time;
    t.simSec += dt;
    if (offline) t.offlineSec += dt;
    else t.playSec += dt;

    for (const id of detectUnlocks({ ...this.cond(), state: this.state })) {
      const def = this.content.byId.unlocks.get(id);
      this.outbox.push({ type: 'unlock', id });
      if (def) {
        this.outbox.push({ type: 'toast', text: `Unlocked: ${def.name}`, key: `unlock:${id}` });
        pushLog(this.state, `Unlocked: ${def.name}`);
      }
      this.dirty = true;
    }
    if (this.checks) this.assertFinite();
  }

  /**
   * Simulates `seconds` in chunks, yielding progress (0..1) every few dozen
   * steps so a UI can spread the work across frames. Returns the summary.
   */
  *advanceIter(seconds: number, opts: AdvanceOptions = {}): Generator<number, AwaySummary> {
    const offline = opts.offline ?? false;
    const cap = offline ? this.stat('offline.capSec') : Infinity;
    // Negative gaps (clock rollback) and NaN both clamp to zero.
    const span = Math.max(0, Math.min(Number.isFinite(seconds) ? seconds : 0, cap));
    const dt = Math.min(this.maxDt, Math.max(STEP, span / CATCH_UP_STEPS));
    const before = { ...this.state.resources };
    const unlocksBefore = new Set(Object.keys(this.state.unlocks));
    const t = this.state.time;
    const target = { sim: t.simSec + span, away: (offline ? t.offlineSec : t.playSec) + span };

    let left = span;
    for (let i = 1; left > 1e-9; i++) {
      // End a chunk where a timed modifier expires, so long chunks don't stretch buffs.
      const d = Math.min(dt, left, this.untilNextExpiry());
      this.step(d, offline);
      left -= d;
      if (i % STEPS_PER_YIELD === 0) yield 1 - left / span;
    }
    // Summing thousands of float steps drifts by ~1e-10 s; land exactly on the target so
    // callers that loop "until time T" always terminate.
    t.simSec = target.sim;
    if (offline) t.offlineSec = target.away;
    else t.playSec = target.away;
    if (offline) for (const sys of orderedSystems) sys.onReturn?.(this.ctxFor(sys, false));

    const gains: Record<string, number> = {};
    for (const [id, v] of Object.entries(this.state.resources)) gains[id] = v - (before[id] ?? 0);
    const summary: AwaySummary = {
      awaySec: Math.max(0, seconds),
      simulatedSec: span,
      capped: seconds > cap,
      gains,
      unlocks: Object.keys(this.state.unlocks).filter((id) => !unlocksBefore.has(id)),
    };
    if (offline) this.outbox.push({ type: 'away', summary });
    return summary;
  }

  /** Synchronous `advanceIter`, for tests, the bot and short gaps. */
  advance(seconds: number, opts: AdvanceOptions = {}): AwaySummary {
    const it = this.advanceIter(seconds, opts);
    for (;;) {
      const r = it.next();
      if (r.done) return r.value;
    }
  }

  // ── commands ─────────────────────────────────────────────────────────────

  dispatch<K extends keyof CommandMap>(type: K, payload: CommandMap[K]): CommandResult {
    const [sysId, name] = (type as string).split('/');
    const sys = orderedSystems.find((s) => s.id === sysId);
    const handler = name === undefined ? undefined : sys?.commands?.[name];
    if (!sys || !handler) return { ok: false, reason: `Unknown command ${type as string}` };
    return (handler as (ctx: SystemCtx<unknown>, p: unknown) => CommandResult)(this.ctxFor(sys, false), payload);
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

  private ctxFor(sys: AnySystem, offline: boolean): SystemCtx<unknown> {
    const rngState = (this.state.rng[sys.id] ??= seedStream(this.state.meta.seed, sys.id));
    const markDirty = (): void => {
      this.dirty = true;
    };
    return {
      state: this.state,
      content: this.content,
      outbox: this.outbox,
      rng: rngFrom(rngState),
      offline,
      slice: (this.state as unknown as Record<string, unknown>)[sys.id],
      stat: (id) => this.stat(id),
      check: (c) => this.check(c),
      markDirty,
      applyEffects: (effects, source) => applyEffects({ state: this.state, markDirty }, effects, source),
      log: (text) => pushLog(this.state, text),
    };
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
