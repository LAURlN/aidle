/**
 * Forced decision pop-up: whenever an event requires a choice, the game pauses
 * and this modal opens in the top layer with no dismiss/Esc bypass so the
 * player must pick an option. Choosing an option resolves the event and
 * auto-resumes the clock once the decision queue is empty.
 */
import { useEffect, useRef } from 'preact/hooks';
import { choiceBlocker } from '#engine/systems/events/resolve.ts';
import { command } from '#ui/bridge/command.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import { fillText } from '#ui/bridge/text.ts';
import { needsSetup } from './ui-state.ts';
import css from './DecisionModal.module.css';

export function DecisionModal() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const setupOpen = needsSetup.value;

  // Flat primitive list: [cardId, title, text, urgent (0/1), queueLen, autoPaused (0/1), ...choice tuples (id, label, detail, blocker)].
  const v = useView(
    (g) => {
      if (g.state.events.tray.length === 0) return [];
      const card = g.state.events.tray[0]!;
      const def = g.content.byId.events.get(card.event);
      if (!def) return [];
      const ctx = { state: g.state, content: g.content, check: (c: Parameters<typeof g.check>[0]) => g.check(c) };
      const autoPaused = g.state.clock.paused && g.state.clock.pauseReason !== null ? '1' : '0';
      const out = [card.cardId, def.title, fillText(def.text, g.state), def.urgent ? '1' : '0', String(g.state.events.tray.length), autoPaused];
      for (const ch of def.choices) out.push(ch.id, ch.label, ch.detail ?? '', choiceBlocker(ctx, ch) ?? '');
      return out;
    },
    [],
    shallowEq,
  ).value;

  const open = !setupOpen && v.length > 0;

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const [cardId = '', title = '', text = '', urgent = '0', queueLen = '1', autoPaused = '0', ...rest] = v;
  const choices: { id: string; label: string; detail: string; blocker: string }[] = [];
  for (let i = 0; i + 3 < rest.length; i += 4) {
    choices.push({ id: rest[i] ?? '', label: rest[i + 1] ?? '', detail: rest[i + 2] ?? '', blocker: rest[i + 3] ?? '' });
  }
  const total = Number(queueLen) || 1;

  return (
    <dialog
      ref={dialogRef}
      class={css['dialog']}
      aria-label={title || 'Decision'}
      data-testid="decision-modal"
      onCancel={(e) => e.preventDefault()}
    >
      {open && (
        <article class={css['card']} aria-label={title} data-testid="decision-card">
          <header class={css['head']}>
            <span class={css['kicker']} data-urgent={urgent === '1' || undefined}>
              {urgent === '1' ? 'Urgent decision' : 'Decision required'}
            </span>
            <div class={css['pills']}>
              {total > 1 && <span class={css['pill']}>1 of {total}</span>}
              <span class={css['pill']}>Paused</span>
            </div>
          </header>
          <h2 class={css['title']}>{title}</h2>
          <p class={css['text']}>{text}</p>
          <div class={css['choices']}>
            {choices.map((c) => (
              <button
                key={c.id}
                type="button"
                class={css['choice']}
                disabled={c.blocker !== ''}
                onClick={() => command('events/choose', { cardId, choiceId: c.id })}
              >
                <b>{c.label}</b>
                {(c.blocker || c.detail) && <span>{c.blocker || c.detail}</span>}
              </button>
            ))}
          </div>
          <p class={css['foot']}>
            {autoPaused === '1'
              ? total > 1
                ? 'Choose an option to continue to the next decision.'
                : 'Game will resume automatically once you choose.'
              : 'Choose an option to continue.'}
          </p>
        </article>
      )}
    </dialog>
  );
}
