/**
 * Tooltips that also work on touch (architecture-proposal §7, ui-ux.md §5).
 * `<Tip label="Why: …" content={() => <StatBreakdown stat="insight.rate" />}>…</Tip>`
 * wraps a displayed value in a toggle button that opens on:
 *   - mouse hover after 300 ms, or keyboard focus;
 *   - a click or tap (toggles); a 450 ms touch long-press also opens it.
 * Inspect mode (the HUD's ⓘ) applies to action buttons instead: see BuyRow.
 * One TooltipHost renders the open tip, positioned with @floating-ui/dom.
 * Content is a function, so a breakdown is only computed while it is open.
 */
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';
import { signal } from '@preact/signals';
import type { ComponentChildren, VNode } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';
import css from './Tip.module.css';

interface OpenTip {
  owner: string;
  anchor: HTMLElement;
  render: () => VNode;
  label: string;
}

const openTip = signal<OpenTip | null>(null);
const HOVER_MS = 300;
const LONG_PRESS_MS = 450;
const TIP_ID = 'aidle-tip';

const close = (): void => {
  openTip.value = null;
};

export function Tip(props: { content: () => VNode; label: string; children: ComponentChildren; class?: string }) {
  const owner = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressRef = useRef(false);
  const isOpen = openTip.value?.owner === owner;

  const clear = (): void => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = null;
  };
  const show = (): void => {
    if (buttonRef.current) openTip.value = { owner, anchor: buttonRef.current, render: props.content, label: props.label };
  };
  const hide = (): void => {
    if (openTip.value?.owner === owner) close();
  };

  // Unmounting closes this tip if it is the open one.
  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      if (openTip.value?.owner === owner) close();
    },
    [owner],
  );

  return (
    <button
      ref={buttonRef}
      type="button"
      class={`${css['tip']} ${props.class ?? ''}`}
      aria-expanded={isOpen}
      aria-describedby={isOpen ? TIP_ID : undefined}
      data-tip={props.label}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') timerRef.current = setTimeout(show, HOVER_MS);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'mouse') return;
        clear();
        hide();
      }}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return;
        longPressRef.current = false;
        timerRef.current = setTimeout(() => {
          longPressRef.current = true;
          show();
        }, LONG_PRESS_MS);
      }}
      onPointerUp={clear}
      onPointerCancel={clear}
      onContextMenu={(e) => longPressRef.current && e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation(); // a tip inside a selectable row must not also select the row
        clear();
        if (longPressRef.current) longPressRef.current = false; // the long-press already opened it
        else if (isOpen) close();
        else show();
      }}
      onFocus={(e) => (e.currentTarget as HTMLElement).matches(':focus-visible') && show()}
      onBlur={hide}
      onKeyDown={(e) => e.key === 'Escape' && close()}
    >
      {props.children}
    </button>
  );
}

export function TooltipHost() {
  const hostRef = useRef<HTMLDivElement>(null);
  const tip = openTip.value;

  useEffect(() => {
    const el = hostRef.current;
    if (!tip || !el) return () => {};
    const place = (): void => {
      void computePosition(tip.anchor, el, { placement: 'top', middleware: [offset(8), flip(), shift({ padding: 8 })] }).then(({ x, y }) => {
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      });
    };
    const stop = autoUpdate(tip.anchor, el, place);
    // Tapping anywhere else closes it (touch has no "leave").
    const outside = (e: PointerEvent): void => {
      const t = e.target as Node;
      if (!el.contains(t) && !tip.anchor.contains(t)) close();
    };
    document.addEventListener('pointerdown', outside, true);
    return () => {
      stop();
      document.removeEventListener('pointerdown', outside, true);
    };
  }, [tip]);

  if (!tip) return null;
  return (
    <div ref={hostRef} id={TIP_ID} role="tooltip" aria-label={tip.label} class={css['host']}>
      {tip.render()}
    </div>
  );
}
