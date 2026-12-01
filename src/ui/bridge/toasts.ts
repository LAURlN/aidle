/**
 * Toast queue (ui-ux.md §6): at most 3 on screen, repeats coalesce into one
 * toast with a count, each lives ~5 s. The list logic is pure and tested; the
 * signal is what the Toasts component renders.
 */
import { signal } from '@preact/signals';

export type ToastTone = 'info' | 'good' | 'warn';

export interface Toast {
  id: number;
  /** Coalescing key; repeats with the same key bump `count`. */
  key: string;
  text: string;
  tone: ToastTone;
  count: number;
  /** Wall ms of the last (re)post; drives expiry. */
  at: number;
  action?: { label: string; run: () => void };
}

export const TOAST_MAX = 3;
export const TOAST_TTL_MS = 5000;

let nextId = 1;

export function addToast(list: readonly Toast[], t: Omit<Toast, 'id' | 'count' | 'at'>, now: number): Toast[] {
  const same = list.find((x) => x.key === t.key);
  if (same) return list.map((x) => (x === same ? { ...x, text: t.text, count: x.count + 1, at: now } : x));
  const next = [...list, { ...t, id: nextId++, count: 1, at: now }];
  // Oldest first out; the persistent log in state keeps the full history.
  return next.length > TOAST_MAX ? next.slice(next.length - TOAST_MAX) : next;
}

/** Drops toasts older than the TTL. Toasts with an action stay until used or dismissed. */
export function pruneToasts(list: readonly Toast[], now: number): Toast[] {
  const kept = list.filter((t) => t.action !== undefined || now - t.at < TOAST_TTL_MS);
  return kept.length === list.length ? (list as Toast[]) : kept;
}

export const toasts = signal<Toast[]>([]);

export function toast(text: string, opts: { tone?: ToastTone; key?: string; action?: Toast['action'] } = {}): void {
  const base = { key: opts.key ?? text, text, tone: opts.tone ?? 'info' };
  toasts.value = addToast(toasts.value, opts.action ? { ...base, action: opts.action } : base, Date.now());
}

export function dismissToast(id: number): void {
  toasts.value = toasts.value.filter((t) => t.id !== id);
}
