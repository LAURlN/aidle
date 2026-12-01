/**
 * Hub and panel visibility for the nav, from the unlock schedule (content
 * data, evaluated by the engine). Five fixed hubs in a fixed order (D2).
 */
import type { PanelDef } from '#engine/core/content.ts';
import { HUBS, type HubId } from '#engine/core/types.ts';
import { hubLock, panelLock, type LockInfo } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import type { IconName } from '#ui/kit/Icon.tsx';

export const HUB_META: Record<HubId, { name: string; icon: IconName; key: string }> = {
  lab: { name: 'Lab', icon: 'lab', key: '1' },
  research: { name: 'Research', icon: 'research', key: '2' },
  market: { name: 'Market', icon: 'market', key: '3' },
  infra: { name: 'Infra', icon: 'infra', key: '4' },
  world: { name: 'World', icon: 'world', key: '5' },
};

export { HUBS };

export const panelsOf = (g: Game, hub: HubId): PanelDef[] => g.content.panels.filter((p) => p.hub === hub).toSorted((a, b) => a.order - b.order);

export const hubLockOf = (g: Game, hub: HubId): LockInfo => hubLock(hub, g.cond());
export const panelLockOf = (g: Game, p: PanelDef): LockInfo => panelLock(p, g.cond());

/** A panel is "new" from its unlock until the player first opens it. */
export function isNewPanel(g: Game, p: PanelDef): boolean {
  return p.unlock !== undefined && g.state.unlocks[p.unlock] !== undefined && g.state.seen[p.id] === undefined;
}

/** A hub that unlocked (or holds a newly unlocked panel) shows a dot until visited. */
export function isNewHub(g: Game, hub: HubId): boolean {
  const panels = panelsOf(g, hub);
  if (panels.some((p) => isNewPanel(g, p))) return true;
  const entry = g.content.unlocks.find((u) => 'hub' in u.target && u.target.hub === hub);
  return entry !== undefined && g.state.unlocks[entry.id] !== undefined && !panels.some((p) => g.state.seen[p.id] !== undefined);
}

/** Flat view for one nav item: [status, hint, progress, isNew]. */
export function hubNav(g: Game, hub: HubId): string[] {
  const lock = hubLockOf(g, hub);
  return [lock.status, lock.hint, lock.progress.toFixed(2), String(lock.status === 'open' && isNewHub(g, hub))];
}
