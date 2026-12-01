/**
 * Research › Papers — Unlock Roadmap view.
 * Lists every locked and unlocked feature/milestone in the game along with
 * whether it comes from a Research Paper or an early lab milestone, its exact
 * requirement, and live completion progress.
 */
import { useState } from 'preact/hooks';
import { progress, unlockRequirement } from '#engine/core/cond.ts';
import type { Cond } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { Meter } from '#ui/kit/Meter.tsx';
import css from './roadmap.module.css';

export interface RoadmapItem {
  id: string;
  name: string;
  blurb: string;
  unlocked: boolean;
  source: 'paper' | 'milestone';
  requirement: string;
  progress: number;
}

function usesResearchPaper(c: Cond): boolean {
  if ('flag' in c) return c.flag.startsWith('research.');
  if ('all' in c) return c.all.some(usesResearchPaper);
  if ('any' in c) return c.any.some(usesResearchPaper);
  return false;
}

export function unlockRoadmapOf(g: Game): RoadmapItem[] {
  const ctx = { state: g.state, content: g.content, stat: (id: string) => g.stat(id) };
  return [...g.content.unlocks]
    .toSorted((a, b) => a.order - b.order)
    .map((u): RoadmapItem => {
      const done = isUnlocked(g.state, u.id);
      return {
        id: u.id,
        name: u.name,
        blurb: u.blurb ?? '',
        unlocked: done,
        source: usesResearchPaper(u.when) ? 'paper' : 'milestone',
        requirement: unlockRequirement(u.id, g.content),
        progress: done ? 1 : Math.round(progress(u.when, ctx) * 100) / 100,
      };
    });
}

export function Roadmap() {
  const json = useView((g) => JSON.stringify(unlockRoadmapOf(g)), []).value;
  const items = JSON.parse(json) as RoadmapItem[];
  const [showDone, setShowDone] = useState(false);
  const locked = items.filter((i) => !i.unlocked);
  const done = items.filter((i) => i.unlocked);

  return (
    <div class={css['wrap']} data-testid="unlock-roadmap">
      <p class={css['intro']}>
        {locked.length === 0
          ? 'Every system and feature is unlocked.'
          : `${locked.length} unlocks remaining (${done.length} already unlocked). Most late features unlock directly by reading Research Papers.`}
      </p>
      {locked.length > 0 && (
        <ul class={css['list']}>
          {locked.map((item) => (
            <li key={item.id} class={css['row']} data-source={item.source} data-testid={`roadmap-${item.id}`}>
              <div class={css['top']}>
                <b>{item.name}</b>
                <span class={css['badge']} data-source={item.source}>
                  {item.source === 'paper' ? 'Paper unlock' : 'Milestone'}
                </span>
              </div>
              <p class={css['req']}>Needs: {item.requirement || 'earlier progress'}</p>
              {item.blurb && <p class={css['blurb']}>{item.blurb}</p>}
              {item.progress > 0 && item.progress < 1 && <Meter value={item.progress} label={`${item.name}: progress`} />}
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <div class={css['doneWrap']}>
          <button type="button" class={`${k['btn']} ${k['small']}`} onClick={() => setShowDone((v) => !v)}>
            {showDone ? 'Hide unlocked features' : `Show ${done.length} already unlocked`}
          </button>
          {showDone && (
            <ul class={css['doneList']}>
              {done.map((item) => (
                <li key={item.id}>
                  <b>✓ {item.name}</b>
                  <small>{item.requirement}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
