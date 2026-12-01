/**
 * The right column on desktop (≥1024 px): Decision Tray, then the inspector.
 * At ≥1440 px the log sits under the inspector; at 1024–1439 px the log is a
 * tab next to it (decisions.md D3).
 */
import { useState } from 'preact/hooks';
import { LogList } from '#ui/kit/LogList.tsx';
import { Inspector } from './Inspector.tsx';
import css from './Side.module.css';
import { layout } from './ui-state.ts';

export function Side() {
  const [tab, setTab] = useState<'inspector' | 'log'>('inspector');
  const wide = layout.value === 'wide';
  return (
    <aside class={css['side']} aria-label="Details">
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
