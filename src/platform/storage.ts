/**
 * localStorage as the engine's KeyValueStore. Reads never throw (private
 * windows and blocked storage just behave as empty); writes throw so the
 * saver can report a full or unavailable store.
 */
import type { KeyValueStore } from '#engine/save/slots.ts';

export const localStore: KeyValueStore = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    localStorage.setItem(key, value);
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing to remove if storage is unavailable.
    }
  },
};
