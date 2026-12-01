/**
 * Sheet: one component for every "details on demand" surface. Below 1024 px
 * it is a bottom sheet (drag the handle down to dismiss); on desktop it is a
 * centred dialog. Built on native <dialog>.showModal(): focus trap, Esc and the
 * top layer come for free, so there are no z-index fights.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './Icon.tsx';
import css from './Sheet.module.css';

const DISMISS_PX = 80;

export function Sheet(props: { open: boolean; title: string; onClose: () => void; children: ComponentChildren; wide?: boolean; testId?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ startY: number; dy: number } | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.open && !d.open) d.showModal();
    if (!props.open && d.open) d.close();
  }, [props.open]);

  const onPointerDown = (e: PointerEvent): void => {
    drag.current = { startY: e.clientY, dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent): void => {
    const d = drag.current;
    if (!d || !ref.current) return;
    d.dy = Math.max(0, e.clientY - d.startY);
    ref.current.style.transform = `translateY(${d.dy}px)`;
  };
  const onPointerUp = (): void => {
    const d = drag.current;
    drag.current = null;
    if (ref.current) ref.current.style.transform = '';
    if (d && d.dy > DISMISS_PX) props.onClose();
  };

  return (
    <dialog
      ref={ref}
      class={`${css['sheet']} ${props.wide ? css['wide'] : ''}`}
      aria-label={props.title}
      data-testid={props.testId}
      onClose={props.onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => e.target === ref.current && props.onClose()}
    >
      {props.open && (
        <div class={css['inner']}>
          <div class={css['handle']} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} aria-hidden="true" />
          <header class={css['head']}>
            <h2>{props.title}</h2>
            <button type="button" class={css['close']} onClick={props.onClose} aria-label="Close">
              <Icon name="close" />
            </button>
          </header>
          <div class={css['body']}>{props.children}</div>
        </div>
      )}
    </dialog>
  );
}
