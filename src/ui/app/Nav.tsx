/**
 * Hub navigation: a rail (labelled on desktop, icons on compact) or a bottom
 * tab bar on phones. All five hubs always hold their slot; locked hubs are dim
 * silhouettes with their hint, so the nav never shifts (D2).
 */
import type { HubId } from '#engine/core/types.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import { Icon } from '#ui/kit/Icon.tsx';
import { HUB_META, HUBS, hubNav } from './hubs.ts';
import css from './Nav.module.css';
import { hub } from './ui-state.ts';

function NavItem({ id, variant }: { id: HubId; variant: 'rail' | 'tab' }) {
  const [status, hint, , isNew] = useView((g) => hubNav(g, id), [id], shallowEq).value;
  const meta = HUB_META[id];
  const locked = status !== 'open';
  const current = hub.value === id;
  const label = locked ? `${meta.name} (locked${status === 'teased' ? `: ${hint}` : ''})` : `${meta.name}${isNew === 'true' ? ' (new)' : ''}`;
  return (
    <button
      type="button"
      class={css[variant]}
      data-locked={locked}
      aria-current={current ? 'page' : undefined}
      aria-label={label}
      aria-keyshortcuts={meta.key}
      title={locked ? `Locked${status === 'teased' ? `: ${hint}` : ''}` : `${meta.name} (${meta.key})`}
      data-testid={`hub-${id}`}
      onClick={() => (hub.value = id)}
    >
      <Icon name={locked ? 'lock' : meta.icon} size={22} />
      <span class={css['label']}>{meta.name}</span>
      {isNew === 'true' && <span class={css['dot']} aria-hidden="true" />}
    </button>
  );
}

export function Rail() {
  return (
    <nav class={css['railNav']} aria-label="Hubs">
      {HUBS.map((id) => (
        <NavItem key={id} id={id} variant="rail" />
      ))}
    </nav>
  );
}

export function TabBar() {
  return (
    <nav class={css['tabbar']} aria-label="Hubs">
      {HUBS.map((id) => (
        <NavItem key={id} id={id} variant="tab" />
      ))}
    </nav>
  );
}
