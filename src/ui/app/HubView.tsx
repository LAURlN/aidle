/**
 * One hub: its sub-tabs (panels from content, gated by the unlock schedule)
 * and the active panel. A locked hub shows a full-page silhouette; a teased
 * panel shows its requirement and progress. Opening a panel marks it seen.
 */
import { useEffect } from 'preact/hooks';
import type { HubId } from '#engine/core/types.ts';
import { command } from '#ui/bridge/command.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import { Icon } from '#ui/kit/Icon.tsx';
import { Teaser } from '#ui/kit/Teaser.tsx';
import { panelComponents } from '#ui/panels.gen.ts';
import { HUB_META, hubLockOf, isNewPanel, panelLockOf, panelsOf } from './hubs.ts';
import css from './HubView.module.css';
import { subtab } from './ui-state.ts';

/** [id, status, isNew] per visible sub-tab. Locked panels beyond the next unlock stay hidden. */
function useTabs(hubId: HubId): { id: string; status: string; isNew: boolean }[] {
  const flat = useView((g) => panelsOf(g, hubId).flatMap((p) => [p.id, panelLockOf(g, p).status, String(isNewPanel(g, p))]), [hubId], shallowEq).value;
  const out: { id: string; status: string; isNew: boolean }[] = [];
  for (let i = 0; i + 2 < flat.length; i += 3) if (flat[i + 1] !== 'locked') out.push({ id: flat[i] ?? '', status: flat[i + 1] ?? '', isNew: flat[i + 2] === 'true' });
  return out;
}

function PanelBody({ id }: { id: string }) {
  const g = game();
  const def = g.content.byId.panels.get(id);
  const lock = useView((gm) => (def ? panelLockOf(gm, def) : null), [id], (a, b) => a?.status === b?.status && a?.progress.toFixed(2) === b?.progress.toFixed(2)).value;
  const open = lock?.status === 'open';
  useEffect(() => {
    if (open && game().state.seen[id] === undefined) command('seen/mark', { panel: id }, { quiet: true });
  }, [id, open]);
  if (!def || !lock) return null;
  if (!open) return <Teaser title={def.title} lock={lock} size="page" />;
  const Body = panelComponents[id];
  return Body ? <Body /> : <p class={css['missing']}>This panel has no component yet ({id}).</p>;
}

export function HubView({ hubId }: { hubId: HubId }) {
  const hubStatus = useView((g) => hubLockOf(g, hubId).status, [hubId]).value;
  const tabs = useTabs(hubId);
  const meta = HUB_META[hubId];

  if (hubStatus !== 'open') {
    const lock = hubLockOf(game(), hubId);
    return (
      <section class={css['hub']} aria-label={meta.name}>
        <h1 class={css['title']}>{meta.name}</h1>
        <Teaser title={meta.name} lock={lock} size="page" />
      </section>
    );
  }

  const chosen = subtab.value[hubId];
  const active = tabs.find((t) => t.id === chosen && t.status === 'open') ?? tabs.find((t) => t.status === 'open') ?? tabs[0];
  const titles = game().content.byId.panels;

  return (
    <section class={css['hub']} aria-label={meta.name}>
      <div class={css['top']}>
        <h1 class={css['title']}>{meta.name}</h1>
        {tabs.length > 1 && (
          <div class={css['tabs']} role="tablist" aria-label={`${meta.name} sections`}>
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={t.id === active?.id}
                data-locked={t.status !== 'open'}
                data-testid={`tab-${t.id}`}
                onClick={() => (subtab.value = { ...subtab.value, [hubId]: t.id })}
              >
                {t.status !== 'open' && <Icon name="lock" size={14} />}
                {titles.get(t.id)?.title ?? t.id}
                {t.isNew && <span class={css['dot']} aria-label="new" />}
              </button>
            ))}
          </div>
        )}
      </div>
      {active && (
        <div role="tabpanel" class={css['panel']} key={active.id}>
          <PanelBody id={active.id} />
        </div>
      )}
    </section>
  );
}
