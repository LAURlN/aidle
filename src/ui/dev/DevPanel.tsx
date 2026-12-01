/**
 * Dev panel (`?debug=1`, lazy-loaded so production pays nothing): time warp,
 * skip time, give resources, unlock all, fire an event, stat explainer and
 * fixtures. Every engine-side change marks the game as debug-touched.
 */
import { useState } from 'preact/hooks';
import { timeWarp } from '#platform/loop.ts';
import { command } from '#ui/bridge/command.ts';
import { game, refresh } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { StatBreakdown } from '#ui/kit/StatBreakdown.tsx';
import css from './DevPanel.module.css';
import { FIXTURES } from './fixtures.ts';

const WARPS = [1, 10, 100, 1000] as const;
const SKIPS: [string, number][] = [
  ['+1 min', 60],
  ['+10 min', 600],
  ['+1 h', 3600],
];

export function DevPanel() {
  const g = game();
  const [stat, setStat] = useState(g.content.stats[0]?.id ?? '');
  const [event, setEvent] = useState(g.content.events[0]?.id ?? '');

  return (
    <div class={css['dev']}>
      <section>
        <h3>Time</h3>
        <fieldset class={k['seg']}>
          <legend class="sr-only">Time warp</legend>
          {WARPS.map((w) => (
            <button key={w} type="button" aria-pressed={timeWarp.value === w} onClick={() => (timeWarp.value = w)}>
              ×{w}
            </button>
          ))}
        </fieldset>
        <div class={css['row']}>
          {SKIPS.map(([label, sec]) => (
            <button
              key={label}
              type="button"
              class={`${k['btn']} ${k['small']}`}
              onClick={() => {
                command('debug/touch', {});
                game().advance(sec);
                refresh();
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3>Resources</h3>
        <div class={css['grid']}>
          {g.content.resources.map((r) => (
            <div key={r.id} class={css['row']}>
              <span class={css['label']}>{r.name}</span>
              {[10, 1000, 1e6].map((n) => (
                <button key={n} type="button" class={`${k['btn']} ${k['small']}`} onClick={() => command('debug/grant', { res: r.id, amount: n })}>
                  +{n.toLocaleString('en')}
                </button>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3>Unlocks and events</h3>
        <div class={css['row']}>
          <button type="button" class={`${k['btn']} ${k['small']}`} onClick={() => command('debug/unlockAll', {})}>
            Unlock all
          </button>
          <select value={event} onChange={(e) => setEvent(e.currentTarget.value)} aria-label="Event">
            {g.content.events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
          <button type="button" class={`${k['btn']} ${k['small']}`} onClick={() => command('events/fire', { id: event })}>
            Fire event
          </button>
        </div>
      </section>

      <section>
        <h3>Stat explainer</h3>
        <select value={stat} onChange={(e) => setStat(e.currentTarget.value)} aria-label="Stat">
          {g.content.stats.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id}
            </option>
          ))}
        </select>
        {stat && <StatBreakdown stat={stat} />}
      </section>

      <section>
        <h3>Fixtures</h3>
        <p class={css['note']}>Reloads into a named state. Fixture sessions never save.</p>
        <div class={css['row']}>
          {Object.keys(FIXTURES).map((name) => (
            <a key={name} class={`${k['btn']} ${k['small']}`} href={`?debug=1&fixture=${name}`}>
              {name}
            </a>
          ))}
        </div>
        <p class={css['note']}>
          Seed {g.state.info.seed} · debug-touched {String(g.state.info.debugTouched)}
        </p>
      </section>
    </div>
  );
}
