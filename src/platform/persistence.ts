/**
 * Saving in the browser: autosave every 30 s, a debounced save after commands,
 * and a final save when the page is hidden or unloaded (`pagehide` is the only
 * reliable unload signal on mobile). Only the tab holding the `aidle-main` Web
 * Lock writes; a second tab is read-only until the player takes over.
 *
 * The slot logic (3 rotating slots, checksums, quarantine) is pure and lives
 * in `engine/save/slots.ts`; this module only wires it to the browser.
 */
import { signal } from '@preact/signals';
import type { Game } from '#engine/game.ts';
import { clearSaves, writeSave, type KeyValueStore } from '#engine/save/slots.ts';
import { exportString } from '#engine/save/transfer.ts';
import type { SaveRoot } from '#engine/state.ts';

/**
 * ok        this tab saves
 * readonly  another tab holds the lock
 * blocked   the stored save is newer or corrupt; never overwrite it silently
 * ephemeral fixtures and tests: never touch real storage
 */
export type SaveMode = 'ok' | 'readonly' | 'blocked' | 'ephemeral';

export interface SaveStatus {
  mode: SaveMode;
  lastSavedAt: number | null;
  error: string | null;
  /** navigator.storage.persist() result; null while unknown or unsupported. */
  persisted: boolean | null;
}

export const saveStatus = signal<SaveStatus>({ mode: 'ok', lastSavedAt: null, error: null, persisted: null });

export const BUILD_ID: string = import.meta.env['VITE_BUILD_ID'] ?? 'dev';
const AUTOSAVE_MS = 30_000;
const AFTER_COMMAND_MS = 2_000;
const LOCK = 'aidle-main';
const STEAL_FLAG = 'aidle.steal';
export const BACKUP_KEY = 'aidle.backup';

let store: KeyValueStore;
let getGame: () => Game;
let pending: ReturnType<typeof setTimeout> | null = null;

const patch = (p: Partial<SaveStatus>): void => {
  saveStatus.value = { ...saveStatus.value, ...p };
};

export function saveNow(): boolean {
  if (saveStatus.value.mode !== 'ok') return false;
  try {
    writeSave(store, getGame().root(), { build: BUILD_ID, nowMs: Date.now() });
    patch({ lastSavedAt: Date.now(), error: null });
    return true;
  } catch {
    patch({ error: 'Saving failed: browser storage is full or blocked. Export your save to keep it.' });
    return false;
  }
}

/** Coalesces bursts of commands (rapid taps) into one save. */
export function queueSave(): void {
  if (pending !== null) return;
  pending = setTimeout(() => {
    pending = null;
    saveNow();
  }, AFTER_COMMAND_MS);
}

function acquireLock(): void {
  const locks = navigator.locks as LockManager | undefined;
  if (!locks) return; // No Web Locks: assume a single tab.
  let steal = false;
  try {
    steal = sessionStorage.getItem(STEAL_FLAG) === '1';
    sessionStorage.removeItem(STEAL_FLAG);
  } catch {
    // sessionStorage blocked: fall back to a polite request.
  }
  const options: LockOptions = steal ? { steal: true } : { ifAvailable: true };
  locks
    .request(LOCK, options, (lock) => {
      if (!lock) {
        patch({ mode: 'readonly' });
        return undefined;
      }
      // Hold the lock for the life of the page.
      return new Promise<never>(() => {});
    })
    .catch(() => {
      // Another tab stole the lock: stop writing, its state is now the newer one.
      patch({ mode: 'readonly' });
    });
}

/** Steals the save lock from the other tab and reloads, so this tab starts from its latest save. */
export function takeOver(): void {
  try {
    sessionStorage.setItem(STEAL_FLAG, '1');
  } catch {
    // Without the flag the reload asks politely and stays read-only; the banner remains.
  }
  location.reload();
}

async function requestPersistence(): Promise<void> {
  if (!navigator.storage?.persist) return;
  try {
    const persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
    patch({ persisted });
  } catch {
    patch({ persisted: false });
  }
}

export function startPersistence(opts: { store: KeyValueStore; game: () => Game; mode: SaveMode }): void {
  store = opts.store;
  getGame = opts.game;
  patch({ mode: opts.mode });
  if (opts.mode === 'ephemeral') return;
  acquireLock();
  void requestPersistence();
  setInterval(saveNow, AUTOSAVE_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveNow();
  });
  addEventListener('pagehide', () => saveNow());
}

/** Writes the current game as an export string into the backup key (before imports and resets). */
export function backupCurrent(): void {
  if (saveStatus.value.mode === 'ephemeral') return;
  try {
    store.set(BACKUP_KEY, exportString(getGame().root(), { build: BUILD_ID, nowMs: Date.now() }));
  } catch {
    // A failed backup must not block the import; the player was offered an export first.
  }
}

/** Starts writing again after the player resolved a blocked (newer/corrupt) save. */
export function unblock(): void {
  if (saveStatus.value.mode === 'blocked') patch({ mode: 'ok' });
  saveNow();
}

/** Deletes every slot and swaps in a fresh game root. */
export function resetSaves(fresh: SaveRoot): void {
  backupCurrent();
  if (saveStatus.value.mode !== 'ephemeral') clearSaves(store);
  getGame().load(fresh);
  unblock();
}
