/**
 * The Decision Tray (decisions.md D4): up to three open decision cards. With
 * the tray full, the oldest unpinned card shows a countdown to its default;
 * pinning a card exempts it.
 */
import { choiceBlocker } from '#engine/systems/events/resolve.ts';
import { autoResolveDue } from '#engine/systems/events/scheduler.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import { fillText } from '#ui/bridge/text.ts';
import { Icon } from './Icon.tsx';
import css from './DecisionTray.module.css';

function DecisionCard({ cardId }: { cardId: string }) {
  // One flat string list per card: [title, text, pinned, countdown, ...choice rows].
  const v = useView(
    (g) => {
      const s = g.state.events;
      const card = s.tray.find((c) => c.cardId === cardId);
      const def = card && g.content.byId.events.get(card.event);
      if (!card || !def) return [];
      const due = autoResolveDue(s, g.content);
      const defaultLabel = def.choices.find((c) => c.id === def.defaultChoice)?.label ?? '';
      const countdown = due?.card.cardId === cardId ? `Auto: “${defaultLabel}” in ${fmt.duration(due.at - g.state.time.simSec)}` : '';
      const ctx = { state: g.state, content: g.content, check: (c: Parameters<typeof g.check>[0]) => g.check(c) };
      const out = [def.title, fillText(def.text, g.state), String(card.pinned), countdown];
      for (const ch of def.choices) out.push(ch.id, ch.label, ch.detail ?? '', choiceBlocker(ctx, ch) ?? '');
      return out;
    },
    [cardId],
    shallowEq,
  ).value;
  if (v.length === 0) return null;
  const [title, text, pinned, countdown, ...rest] = v;
  const choices: { id: string; label: string; detail: string; blocker: string }[] = [];
  for (let i = 0; i + 3 < rest.length; i += 4) choices.push({ id: rest[i] ?? '', label: rest[i + 1] ?? '', detail: rest[i + 2] ?? '', blocker: rest[i + 3] ?? '' });
  const isPinned = pinned === 'true';

  return (
    <article class={css['card']} aria-label={title} data-testid="decision-card">
      <header class={css['head']}>
        <h4>{title}</h4>
        <button
          type="button"
          class={css['pin']}
          aria-pressed={isPinned}
          aria-label={isPinned ? 'Unpin: allow auto-resolve' : 'Pin: never auto-resolve'}
          onClick={() => command('events/pin', { cardId, pinned: !isPinned })}
        >
          <Icon name="pin" size={18} />
        </button>
      </header>
      <p class={css['text']}>{text}</p>
      <div class={css['choices']}>
        {choices.map((c) => (
          <button key={c.id} type="button" class={css['choice']} disabled={c.blocker !== ''} onClick={() => command('events/choose', { cardId, choiceId: c.id })}>
            <b>{c.label}</b>
            {(c.blocker || c.detail) && <span>{c.blocker || c.detail}</span>}
          </button>
        ))}
      </div>
      {countdown && <p class={css['countdown']}>{countdown}</p>}
    </article>
  );
}

/** `heading` is off inside the tray sheet, whose title already says "Decisions". */
export function DecisionTray({ heading = true }: { heading?: boolean }) {
  const ids = useView((g) => g.state.events.tray.map((c) => c.cardId), [], shallowEq).value;
  const max = game().content.pacing.decisionTrayMax;
  return (
    <section class={css['tray']} aria-label="Decisions">
      {heading && (
        <h3 class={css['title']}>
          Decisions <span>{`${ids.length}/${max}`}</span>
        </h3>
      )}
      {ids.length === 0 ? <p class={css['none']}>Nothing needs you right now.</p> : ids.map((id) => <DecisionCard key={id} cardId={id} />)}
    </section>
  );
}
