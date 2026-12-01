/**
 * Tooltips that also work on touch (architecture-proposal §7, ui-ux.md §5).
 * `<Tip content={() => <StatBreakdown stat="insight.rate" />}>…</Tip>` wraps a
 * non-interactive value and opens on:
 *   - mouse hover after 300 ms, or keyboard focus;
 *   - a click or tap toggles it; a 450 ms touch long-press opens it.
 * (Inspect mode, the HUD's ⓘ, applies to action buttons: see BuyRow.)
 * One TooltipHost renders the open tip, positioned with @floating-ui/dom.
 * Content is a function, so a breakdown is only computed while it is open.
 */
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';
import { signal } from '@preact/signals';
import type { ComponentChildren, VNode } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import css from './Tip.module.css';

interface OpenTip {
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
  const ref = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  const clear = (): void => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  const show = (): void => {
    if (ref.current) openTip.value = { anchor: ref.current, render: props.content, label: props.label };
  };
  const isOpen = (): boolean => openTip.value?.anchor === ref.current;

  useEffect(() => () => {
    clear();
    if (isOpen()) close();
  }, []);

  return (
    <span
      ref={ref}
      class={`${css['tip']} ${props.class ?? ''}`}
      tabIndex={0}
      aria-describedby={isOpen() ? TIP_ID : undefined}
      data-tip={props.label}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') timer.current = setTimeout(show, HOVER_MS);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'mouse') return;
        clear();
        if (isOpen()) close();
      }}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return;
        longPressed.current = false;
        timer.current = setTimeout(() => {
          longPressed.current = true;
          show();
        }, LONG_PRESS_MS);
      }}
      onPointerUp={clear}
      onPointerCancel={clear}
      onContextMenu={(e) => longPressed.current && e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation(); // a tip inside a selectable row must not also select the row
        if (longPressed.current) {
          longPressed.current = false; // the long-press already opened it
          return;
        }
        if (isOpen()) close();
        else show();
      }}
      onFocus={show}
      onBlur={() => isOpen() && close()}
      onKeyDown={(e) => e.key === 'Escape' && close()}
    >
      {props.children}
    </span>
  );
}

export function TooltipHost() {
  const ref = useRef<HTMLDivElement>(null);
  const tip = openTip.value;

  useEffect(() => {
    const el = ref.current;
    if (!tip || !el) return;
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
    <div ref={ref} id={TIP_ID} role="tooltip" aria-label={tip.label} class={css['host']}>
      {tip.render()}
    </div>
  );
}
