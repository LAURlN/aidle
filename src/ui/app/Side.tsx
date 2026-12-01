/**
 * The right column on desktop (≥1024 px): Decision Tray, then the inspector.
 * At ≥1440 px the log sits under the inspector; at 1024–1439 px the log is a
 * tab next to it (decisions.md D3).
 */
import { useState } from 'preact/hooks';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import { DecisionTray } from '#ui/kit/DecisionTray.tsx';
import { Icon } from '#ui/kit/Icon.tsx';
import { LogList } from '#ui/kit/LogList.tsx';
import { Inspector } from './Inspector.tsx';
import css from './Side.module.css';
import { layout, sheet } from './ui-state.ts';

export function Side() {
  const [tab, setTab] = useState<'inspector' | 'log'>('inspector');
  const wide = layout.value === 'wide';
  return (
    <aside class={css['side']} aria-label="Details">
      <DecisionTray />
      {wide ? (
        <>
          <h3 class={css['h']}>Inspector</h3>
          <Inspector />
          <h3 class={css['h']}>Log</h3>
          <LogList />
        </>
      ) : (
        <>
          <div class={css['tabs']} role="tablist" aria-label="Details">
            <button type="button" role="tab" aria-selected={tab === 'inspector'} onClick={() => setTab('inspector')}>
              Inspector
            </button>
            <button type="button" role="tab" aria-selected={tab === 'log'} onClick={() => setTab('log')}>
              Log
            </button>
          </div>
          <div role="tabpanel">{tab === 'inspector' ? <Inspector /> : <LogList />}</div>
        </>
      )}
    </aside>
  );
}

/** Below 1024 px: a docked bar above the nav that opens the tray as a sheet. */
export function TrayPeek() {
  const titles = useView((g) => g.state.events.tray.map((c) => g.content.byId.events.get(c.event)?.title ?? ''), [], shallowEq).value;
  if (titles.length === 0) return null;
  return (
    <button type="button" class={css['peek']} onClick={() => (sheet.value = 'tray')} data-testid="tray-peek">
      <span class={css['badge']}>{titles.length}</span>
      <span class={css['peekText']}>
        <b>{titles.length === 1 ? 'Decision' : 'Decisions'}</b> {titles[0]}
      </span>
      <Icon name="chevron" size={18} />
    </button>
  );
}
