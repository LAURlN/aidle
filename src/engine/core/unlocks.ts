/**
 * The unlock schedule (direction.md §5c). Content lists entries in `order`;
 * the engine fires them strictly in sequence, recording the sim second, and the
 * UI derives hub and panel visibility from the result.
 */
import { describe, evaluate, progress, type CondCtx } from './cond.ts';
import type { Content, PanelDef, UnlockDef } from './content.ts';
import type { CoreState } from './state.ts';
import type { HubId, Id } from './types.ts';

/** The first sequential schedule entry that has not fired yet, or undefined when all have. */
export function nextUnlock(state: Readonly<CoreState>, content: Content): UnlockDef | undefined {
  return content.unlocks.find((u) => !u.immediate && state.unlocks[u.id] === undefined);
}

/**
 * Fires every entry whose turn has come and whose condition holds. Returns the
 * ids fired. Immediate entries (player-purchased paper unlocks) fire whenever
 * their condition holds; scheduled entries never skip ahead of an earlier
 * unfired scheduled entry. Pass `immediateOnly` after player commands so
 * paper purchases unlock right away even while paused.
 */
export function detectUnlocks(ctx: CondCtx & { state: CoreState }, immediateOnly = false): Id[] {
  const fired: Id[] = [];
  let progressed = true;
  while (progressed) {
    progressed = false;
    for (const u of ctx.content.unlocks) {
      if (u.immediate && ctx.state.unlocks[u.id] === undefined && evaluate(u.when, ctx)) {
        ctx.state.unlocks[u.id] = ctx.state.time.simSec;
        fired.push(u.id);
        progressed = true;
      }
    }
    if (immediateOnly) break;
    for (let next = nextUnlock(ctx.state, ctx.content); next && evaluate(next.when, ctx); next = nextUnlock(ctx.state, ctx.content)) {
      ctx.state.unlocks[next.id] = ctx.state.time.simSec;
      fired.push(next.id);
      progressed = true;
    }
  }
  return fired;
}

export type Visibility = 'open' | 'teased' | 'locked';

export interface LockInfo {
  status: Visibility;
  /** Requirement text for locked and teased items. */
  hint: string;
  /** 0..1 progress toward the unlock. */
  progress: number;
}

const OPEN: LockInfo = { status: 'open', hint: '', progress: 1 };

function lockInfo(entry: UnlockDef, ctx: CondCtx): LockInfo {
  if (ctx.state.unlocks[entry.id] !== undefined) return OPEN;
  const teased = nextUnlock(ctx.state, ctx.content)?.id === entry.id;
  return { status: teased ? 'teased' : 'locked', hint: describe(entry.when, ctx.content), progress: teased ? progress(entry.when, ctx) : 0 };
}

/** A hub is open unless a schedule entry targets it and has not fired. */
export function hubLock(hub: HubId, ctx: CondCtx): LockInfo {
  const entry = ctx.content.unlocks.find((u) => 'hub' in u.target && u.target.hub === hub);
  return entry ? lockInfo(entry, ctx) : OPEN;
}

/** Visibility of anything gated by an unlock-schedule entry (panels, buyables). No entry: open. */
export function entryLock(id: Id | undefined, ctx: CondCtx): LockInfo {
  const entry = id === undefined ? undefined : ctx.content.byId.unlocks.get(id);
  return entry ? lockInfo(entry, ctx) : OPEN;
}

export const panelLock = (panel: PanelDef, ctx: CondCtx): LockInfo => entryLock(panel.unlock, ctx);

export function isUnlocked(state: Readonly<CoreState>, id: Id | undefined): boolean {
  return id === undefined || state.unlocks[id] !== undefined;
}
