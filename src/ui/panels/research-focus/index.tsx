/**
 * Research › Focus (owner, 2026-12-01): split 100% of the lab's ongoing
 * research effort across infinite specialization tracks. Focusing fewer tracks
 * compounds them much faster than spreading thin.
 */
import { simSecForDays } from '#engine/core/calendar.ts';
import { unlockRequirement } from '#engine/core/cond.ts';
import type { Content, ResearchTrackDef } from '#engine/core/content.ts';
import { resolveMod } from '#engine/core/stats.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { normalizeTrackShares, openTracks, trackProgress } from '#engine/systems/research/tracks.ts';
import { select } from '#ui/app/ui-state.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { useView } from '#ui/bridge/session.ts';
import { Icon } from '#ui/kit/Icon.tsx';
import k from '#ui/kit/kit.module.css';
import { StatTile, ValueTile } from '#ui/kit/StatTile.tsx';
import type { PanelComponents } from '../types.ts';
import css from './focus.module.css';

export interface TrackRowView {
  id: string;
  name: string;
  summary: string;
  statId: string;
  level: number;
  current: number;
  needed: number;
  frac: number;
  share: number;
  bonus: string;
  nextBonus: string;
  eta: string;
}

export interface LockedTrackView {
  id: string;
  name: string;
  summary: string;
  req: string;
}

export interface ResearchFocusView {
  tracks: TrackRowView[];
  locked: LockedTrackView[];
  totalLevels: number;
  effortPerYear: number;
}

function formatTrackBonus(def: ResearchTrackDef, level: number, content: Content): string {
  if (level <= 0) return 'No bonus yet';
  const dummy = { kind: 'system', id: 'research', label: def.name } as const;
  return def.mods
    .map((spec) => {
      const m = resolveMod({ ...spec, perLevel: true }, dummy, level);
      const stat = content.byId.stats.get(spec.stat);
      const label = stat?.name ?? spec.stat;
      if (m.op === 'mul') return `${label} ${fmt.mult(m.value)}`;
      if (stat?.unit === 'pct') return `${label} +${fmt.pct(m.value)}`;
      return `${label} ${fmt.signed(m.value)}`;
    })
    .join(' · ');
}

export function researchFocusView(g: Game): ResearchFocusView {
  const open = openTracks(g.content, g.state);
  const openIds = open.map((t) => t.id);
  const shares = normalizeTrackShares(g.state.research.trackAlloc, openIds);
  const effortPerYear = g.stat('insight.rate');
  const speed = g.state.clock.speed || 1;
  const era = g.state.time.era || 1;

  let totalLevels = 0;
  const tracks: TrackRowView[] = open.map((def) => {
    const xp = g.state.research.trackXp[def.id] ?? 0;
    const prog = trackProgress(xp, def);
    totalLevels += prog.level;
    const share = shares[def.id] ?? 0;
    const rateYr = effortPerYear * share;
    let eta = 'paused (0 %)';
    if (share > 0) {
      if (rateYr > 0) {
        const daysLeft = ((prog.needed - prog.current) / rateYr) * 365;
        const sec = simSecForDays(daysLeft, era, g.content.pacing.calendar) / speed;
        eta = `next in ${fmt.duration(Math.ceil(sec))}`;
      } else {
        eta = 'waiting for research';
      }
    }
    return {
      id: def.id,
      name: def.name,
      summary: def.summary,
      statId: def.mods[0]?.stat ?? '',
      level: prog.level,
      current: Math.round(prog.current),
      needed: Math.round(prog.needed),
      frac: Math.round(prog.frac * 1000) / 1000,
      share: Math.round(share * 1000) / 1000,
      bonus: formatTrackBonus(def, prog.level, g.content),
      nextBonus: formatTrackBonus(def, prog.level + 1, g.content),
      eta,
    };
  });

  const locked: LockedTrackView[] = g.content.researchTracks
    .filter((def) => !isUnlocked(g.state, def.unlock))
    .map((def) => ({
      id: def.id,
      name: def.name,
      summary: def.summary,
      req: unlockRequirement(def.unlock, g.content),
    }));

  return { tracks, locked, totalLevels, effortPerYear };
}

function TrackCard({ t }: { t: TrackRowView }) {
  const pct = Math.round(t.share * 100);
  const full = pct >= 100;
  const setShare = (v: number): void => {
    command('research/setTrackAlloc', { track: t.id, share: v / 100 });
  };
  return (
    <article class={`${k['card']} ${css['track']}`} data-active={pct > 0 || undefined} data-testid={`track-${t.id}`}>
      <div class={css['trackHead']}>
        <div class={css['trackTitle']}>
          {t.statId ? (
            <button type="button" class={css['nameBtn']} onClick={() => select({ kind: 'stat', id: t.statId })}>
              {t.name}
            </button>
          ) : (
            <h4>{t.name}</h4>
          )}
          <span class={`${css['lvl']} ${k['num']}`}>Lv {t.level}</span>
        </div>
        <span class={`${css['eta']} ${k['muted']}`}>{t.eta}</span>
      </div>
      <p class={css['summary']}>{t.summary}</p>
      <div class={css['bonusRow']}>
        <span class={css['bonusNow']}>{t.bonus}</span>
        <span class={css['bonusNext']}>Next: {t.nextBonus}</span>
      </div>
      <div class={css['meterWrap']}>
        <progress class={css['meter']} value={Math.round(t.frac * 100)} max={100} aria-label={`${t.name} progress to level ${t.level + 1}`} />
        <span class={`${css['xp']} ${k['num']}`}>
          {fmt.num(t.current)} / {fmt.num(t.needed)}
        </span>
      </div>
      <div class={css['controls']}>
        <label class={css['sliderWrap']}>
          <span class={css['sliderLabel']}>Allocation</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={pct}
            aria-label={`${t.name} research allocation percent`}
            onInput={(e) => setShare(Number(e.currentTarget.value))}
            data-testid={`track-slider-${t.id}`}
          />
        </label>
        <span class={`${css['pct']} ${k['num']}`}>{pct} %</span>
        <button
          type="button"
          class={`${k['btn']} ${full ? k['primary'] : ''}`}
          aria-pressed={full}
          disabled={full}
          onClick={() => command('research/setTrackAlloc', { alloc: { [t.id]: 1 } })}
          data-testid={`track-focus-${t.id}`}
        >
          100 %
        </button>
      </div>
    </article>
  );
}

function ResearchFocus() {
  const json = useView((g) => JSON.stringify(researchFocusView(g)), []).value;
  const d = JSON.parse(json) as ResearchFocusView;

  return (
    <div class={css['stack']}>
      <section class={`${k['card']} ${css['hero']}`} aria-label="Research focus overview">
        <div class={css['heroHead']}>
          <div>
            <h2>Research directions</h2>
            <p class={k['muted']}>Split 100 % of your lab’s ongoing research across infinite tracks. Specializing compounds far faster than spreading thin.</p>
          </div>
          {d.tracks.length > 1 && (
            <button type="button" class={k['btn']} onClick={() => command('research/setTrackAlloc', { alloc: {} })} data-testid="tracks-balance">
              Split evenly
            </button>
          )}
        </div>
        <div class={css['tiles']}>
          <StatTile stat="insight.rate" label="Research effort" rate />
          <ValueTile label="Specialization levels" value={fmt.num(d.totalLevels)} />
          <ValueTile label="Open tracks" value={fmt.num(d.tracks.length)} />
        </div>
      </section>

      <section class={css['grid']} aria-label="Active research tracks">
        {d.tracks.map((t) => (
          <TrackCard key={t.id} t={t} />
        ))}
      </section>

      {d.locked.length > 0 && (
        <section class={`${k['card']} ${css['lockedCard']}`} aria-label="Locked research tracks">
          <div class={k['cardHead']}>
            <h3>Future directions</h3>
            <span class={k['muted']}>Unlock as your lab expands</span>
          </div>
          <ul class={css['lockedList']}>
            {d.locked.map((t) => (
              <li key={t.id}>
                <span class={css['lockedName']}>
                  <Icon name="lock" size={13} />
                  <b>{t.name}</b>
                  <span class={k['muted']}>— {t.summary}</span>
                </span>
                <span class={css['lockedReq']}>Needs {t.req || 'later unlock'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export const panels: PanelComponents = { research_focus: ResearchFocus };
