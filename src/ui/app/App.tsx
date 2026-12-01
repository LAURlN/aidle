/**
 * The app shell (decisions.md D2/D3): HUD, five-hub nav, the active hub, the
 * details column or sheets, ticker, toasts and the tooltip host. Layout is
 * CSS grid driven by media queries; the `layout` signal only decides which
 * components exist (inspector column vs sheet, rail vs tab bar).
 */
import { lazy, Suspense } from 'preact/compat';
import { useEffect, useRef } from 'preact/hooks';
import { HUBS } from '#engine/core/types.ts';
import { prefs } from '#platform/prefs.ts';
import { saveStatus, takeOver } from '#platform/persistence.ts';
import { DecisionTray } from '#ui/kit/DecisionTray.tsx';
import k from '#ui/kit/kit.module.css';
import { LogList } from '#ui/kit/LogList.tsx';
import { Sheet } from '#ui/kit/Sheet.tsx';
import { Ticker } from '#ui/kit/Ticker.tsx';
import { Toasts } from '#ui/kit/Toasts.tsx';
import { TooltipHost } from '#ui/kit/Tip.tsx';
import css from './App.module.css';
import { BootProblem, type BootNotice } from './BootProblem.tsx';
import { Ending } from './Ending.tsx';
import { Hud, HudResource, hudResources } from './Hud.tsx';
import { HubView } from './HubView.tsx';
import { Inspector } from './Inspector.tsx';
import { ModelReadyModal } from './ModelReadyModal.tsx';
import { NewLabModal } from './NewLabModal.tsx';
import { Notebook } from './Notebook.tsx';
import { Rail, TabBar } from './Nav.tsx';
import { Settings } from './Settings.tsx';
import { Side, TrayPeek } from './Side.tsx';
import { hub, inspectorIsColumn, layout, needsSetup, sheet } from './ui-state.ts';

const DevPanel = lazy(() => import('#ui/dev/DevPanel.tsx').then((m) => ({ default: m.DevPanel })));

const close = (): void => {
  sheet.value = null;
};

function useHotkeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]') || sheet.value || needsSetup.value) return;
      const i = Number(e.key) - 1;
      const id = HUBS[i];
      if (id) hub.value = id;
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}

export function App({ notice, debug }: { notice: BootNotice | null; debug: boolean }) {
  useHotkeys();
  const l = layout.value;
  const column = inspectorIsColumn(l);
  const s = sheet.value;
  const paneRef = useRef<HTMLElement>(null);
  const activeHub = hub.value;
  useEffect(() => {
    if (paneRef.current) paneRef.current.scrollTop = 0;
  }, [activeHub]);

  return (
    <div class={css['app']} data-layout={l}>
      <a class={css['skip']} href="#main">
        Skip to game
      </a>
      <Hud />
      {l !== 'mobile' && <Rail />}
      <main id="main" ref={paneRef} class={css['pane']}>
        {saveStatus.value.mode === 'readonly' && (
          <div class={css['banner']} role="alert">
            AIdle is open in another tab, so this tab will not save.
            <button type="button" class={`${k['btn']} ${k['small']}`} onClick={takeOver}>
              Play here instead
            </button>
          </div>
        )}
        <HubView key={hub.value} hubId={hub.value} />
      </main>
      {column && <Side />}
      {l !== 'mobile' && prefs.value.ticker && (
        <div class={css['ticker']}>
          <Ticker />
        </div>
      )}
      {l === 'mobile' && <TabBar />}
      {!column && <TrayPeek />}
      {debug && (
        <button type="button" class={css['devButton']} onClick={() => (sheet.value = 'dev')}>
          Dev
        </button>
      )}

      <Sheet open={s === 'settings'} title="Settings" onClose={close} testId="settings-sheet">
        <Settings />
      </Sheet>
      <Sheet open={s === 'log'} title="Log" onClose={close}>
        <LogList />
      </Sheet>
      <Sheet open={s === 'tray'} title="Decisions" onClose={close}>
        <DecisionTray heading={false} />
      </Sheet>
      <Sheet open={s === 'resources'} title="Resources" onClose={close}>
        <div class={css['allRes']}>
          {hudResources().map((id) => (
            <HudResource key={id} id={id} />
          ))}
        </div>
      </Sheet>
      <Sheet open={s === 'inspector' && !column} title="Details" onClose={close} testId="inspector-sheet">
        <Inspector />
      </Sheet>
      {debug && (
        <Sheet open={s === 'dev'} title="Dev panel" onClose={close} wide>
          <Suspense fallback={<p>Loading…</p>}>{s === 'dev' && <DevPanel />}</Suspense>
        </Sheet>
      )}
      {notice && <BootProblem notice={notice} />}
      <NewLabModal />
      <ModelReadyModal />
      <Notebook />
      <Ending />
      <Toasts />
      <TooltipHost />
    </div>
  );
}
