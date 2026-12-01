/**
 * UI-only state: which hub and sub-tab are showing, what is selected in the
 * inspector, which sheet is open. Lives in signals, not in the save (except
 * the "seen" marks, which go through the `seen/mark` command).
 */
import { signal } from '@preact/signals';
import type { Qty } from '#engine/core/types.ts';
import type { HubId } from '#engine/core/types.ts';

export type Layout = 'mobile' | 'compact' | 'desktop' | 'wide';

/** Breakpoints from decisions.md D3. Mirrored by the media queries in app CSS. */
export function layoutFor(width: number): Layout {
  if (width < 600) return 'mobile';
  if (width < 1024) return 'compact';
  if (width < 1440) return 'desktop';
  return 'wide';
}

export const layout = signal<Layout>(typeof innerWidth === 'number' ? layoutFor(innerWidth) : 'desktop');

export function watchLayout(): void {
  const update = (): void => {
    layout.value = layoutFor(innerWidth);
  };
  addEventListener('resize', update);
  update();
}

/** True when the inspector is a column (desktop) rather than a bottom sheet. */
export const inspectorIsColumn = (l: Layout): boolean => l === 'desktop' || l === 'wide';

export const hub = signal<HubId>('lab');
/** Last open sub-tab per hub. */
export const subtab = signal<Partial<Record<HubId, string>>>({});

export type Selection = { kind: 'buyable' | 'experiment' | 'stat' | 'role' | 'model'; id: string } | null;
export const selection = signal<Selection>(null);

export type SheetId = 'inspector' | 'log' | 'settings' | 'resources' | 'tray' | 'dev';
export const sheet = signal<SheetId | null>(null);

/** The Lab Notebook entry open in its sheet (any `<Term id>` opens one), or null. */
export const notebookEntry = signal<string | null>(null);

/** Inspect mode: taps open explanations instead of acting (the ⓘ toggle in the HUD). */
export const inspectMode = signal(false);

/** The one buy-quantity toggle per list (ui-ux.md §5). */
export const QTYS: readonly Qty[] = [1, 10, 100, 'max'];
export const qty = signal<Qty>(1);

/** Last user-chosen horizontal scroll offset of Research › Papers (UI-only, not saved). */
export const papersScrollLeft = signal<number | null>(null);

/** True on first-time launch (no save in active slot yet) until the player names their lab & picks difficulty. */
export const needsSetup = signal(false);

/** Selecting a row: the desktop inspector shows it, smaller layouts open the sheet. */
export function select(sel: NonNullable<Selection>): void {
  selection.value = sel;
  if (!inspectorIsColumn(layout.value)) sheet.value = 'inspector';
}
