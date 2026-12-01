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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dragRef = useRef<{ startY: number; dy: number } | null>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (props.open && !d.open) d.showModal();
    if (!props.open && d.open) d.close();
  }, [props.open]);

  const onPointerDown = (e: PointerEvent): void => {
    dragRef.current = { startY: e.clientY, dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent): void => {
    const d = dragRef.current;
    if (!d || !dialogRef.current) return;
    d.dy = Math.max(0, e.clientY - d.startY);
    dialogRef.current.style.transform = `translateY(${d.dy}px)`;
  };
  const onPointerUp = (): void => {
    const d = dragRef.current;
    dragRef.current = null;
    if (dialogRef.current) dialogRef.current.style.transform = '';
    if (d && d.dy > DISMISS_PX) props.onClose();
  };

  // Mouse convenience: a click on the backdrop lands on the dialog itself. Esc and the close
  // button cover keyboard and touch, so the backdrop needs no key handler.
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={dialogRef}
      class={`${css['sheet']} ${props.wide ? css['wide'] : ''}`}
      aria-label={props.title}
      data-testid={props.testId}
      onClose={props.onClose}
      onClick={(e) => e.target === dialogRef.current && props.onClose()}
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
