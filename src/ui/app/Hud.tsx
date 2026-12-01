/**
 * The HUD: lab and in-game date, time controls (pause, 1×/2×/3×), resources
 * with net rates (runway when burning), and the meta tools (ⓘ inspect, log,
 * settings). At most 5 resources on desktop, 3 on phones plus an "all" sheet.
 */
import { gameDays } from '#engine/core/calendar.ts';
import { SPEEDS, type Speed } from '#engine/core/state.ts';
import { netRate, runwaySec } from '#engine/systems/economy/selectors.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import { Icon } from '#ui/kit/Icon.tsx';
import k from '#ui/kit/kit.module.css';
import { StatBreakdown } from '#ui/kit/StatBreakdown.tsx';
import { Tip } from '#ui/kit/Tip.tsx';
import css from './Hud.module.css';
import { inspectMode, layout, sheet } from './ui-state.ts';

const HUD_MAX = 5;
const HUD_MAX_MOBILE = 3;

/** Resource ids shown in the HUD right now, in HUD order. */
export function hudResources(): string[] {
  const g = game();
  return g.content.resources
    .filter((r) => r.hud !== undefined && (!r.reveal || g.check(r.reveal)))
    .toSorted((a, b) => (a.hud ?? 0) - (b.hud ?? 0))
    .map((r) => r.id);
}

function runwayText(sec: number): string {
  const days = gameDays(sec, game().content.pacing.calendar);
  return days >= 60 ? `${Math.floor(days / 30.4)} mo` : `${Math.max(0, Math.floor(days))} d`;
}

export function HudResource({ id }: { id: string }) {
  const def = game().content.byId.resources.get(id);
  const v = useView(
    (g) => {
      const amount = g.state.resources[id] ?? 0;
      const net = netRate(g.content, id, (s) => g.stat(s));
      const unit = def?.unit ?? 'count';
      const runway = runwaySec(amount, net);
      const sub = Number.isFinite(runway) ? `runway ${runwayText(runway)}` : net === 0 ? '' : fmt.rate(unit, net, true);
      return [fmt.unit(unit, amount), sub, net < 0 ? 'burn' : '', amount < 0 ? 'neg' : ''];
    },
    [id],
    shallowEq,
  ).value;
  if (!def) return null;
  const [amount, sub, burn, neg] = v;
  const value = (
    <span class={css['value']} data-neg={neg === 'neg'}>
      {amount}
    </span>
  );
  return (
    <div class={css['res']} data-testid={`hud-${id}`}>
      <span class={css['label']}>{def.name}</span>
      {def.rateStat ? (
        <Tip label={`${def.name} income`} content={() => <StatBreakdown stat={def.rateStat ?? ''} />}>
          {value}
        </Tip>
      ) : (
        value
      )}
      <span class={css['rate']} data-burn={burn === 'burn'}>
        {burn === 'burn' && <span aria-hidden="true">▼ </span>}
        {sub}
      </span>
    </div>
  );
}

function TimeControls() {
  const v = useView((g) => [String(g.state.clock.paused), String(g.state.clock.speed), g.state.clock.pauseReason ?? '', fmt.month(g.state.time.simSec, g.content)], [], shallowEq).value;
  const [paused, speed, reason, date] = v;
  const isPaused = paused === 'true';
  return (
    <div class={css['time']}>
      <span class={css['date']} data-testid="hud-date">
        {date}
      </span>
      <button
        type="button"
        class={css['pause']}
        aria-pressed={isPaused}
        aria-label={isPaused ? 'Resume' : 'Pause'}
        data-testid="pause"
        onClick={() => command('clock/setPaused', { paused: !isPaused })}
      >
        <Icon name={isPaused ? 'play' : 'pause'} size={18} />
      </button>
      <fieldset class={`${k['seg']} ${css['speeds']}`}>
        <legend class="sr-only">Game speed</legend>
        {SPEEDS.map((s: Speed) => (
          <button key={s} type="button" aria-pressed={speed === String(s)} onClick={() => command('clock/setSpeed', { speed: s })}>
            {s}×
          </button>
        ))}
      </fieldset>
      {isPaused && (
        <span class={css['paused']} title={reason || 'Paused'}>
          {reason ? `Paused: ${reason}` : 'Paused'}
        </span>
      )}
    </div>
  );
}

export function Hud() {
  const ids = useView(() => hudResources(), [], shallowEq).value;
  const mobile = layout.value === 'mobile';
  const shown = ids.slice(0, mobile ? HUD_MAX_MOBILE : HUD_MAX);
  const showLogButton = layout.value === 'mobile' || layout.value === 'compact';
  return (
    <header class={css['hud']}>
      <div class={css['brand']}>
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width="24" height="24" />
        <span class={css['name']}>AIdle</span>
      </div>
      <TimeControls />
      <div class={css['resources']}>
        {shown.map((id) => (
          <HudResource key={id} id={id} />
        ))}
        {ids.length > shown.length && (
          <button type="button" class={css['more']} aria-label="All resources" onClick={() => (sheet.value = 'resources')}>
            <Icon name="chevron" size={18} />
          </button>
        )}
      </div>
      <div class={css['tools']}>
        <button
          type="button"
          class={css['tool']}
          aria-pressed={inspectMode.value}
          aria-label="Inspect mode: taps explain instead of act"
          onClick={() => (inspectMode.value = !inspectMode.value)}
        >
          <Icon name="info" />
        </button>
        {showLogButton && (
          <button type="button" class={css['tool']} aria-label="Log" onClick={() => (sheet.value = 'log')}>
            <Icon name="log" />
          </button>
        )}
        <button type="button" class={css['tool']} aria-label="Settings" data-testid="open-settings" onClick={() => (sheet.value = 'settings')}>
          <Icon name="gear" />
        </button>
      </div>
    </header>
  );
}
