/**
 * Shown when the stored save could not be used: written by a newer version
 * (an old tab or a stale service worker), or unreadable in every slot (the raw
 * data was quarantined). Autosave stays off until the player decides, so a
 * bad load never silently overwrites the real save.
 */
import { useState } from 'preact/hooks';
import { unblock } from '#platform/persistence.ts';
import k from '#ui/kit/kit.module.css';
import { Sheet } from '#ui/kit/Sheet.tsx';
import css from './App.module.css';
import { sheet } from './ui-state.ts';

export type BootNotice = { kind: 'newer'; detail: string } | { kind: 'corrupt'; quarantineKey: string };

export function BootProblem({ notice }: { notice: BootNotice }) {
  const [open, setOpen] = useState(true);
  const dismiss = (): void => setOpen(false);
  return (
    <Sheet open={open} title={notice.kind === 'newer' ? 'A newer version saved this game' : 'Your save could not be read'} onClose={dismiss} testId="boot-problem">
      <div class={css['problem']}>
        {notice.kind === 'newer' ? (
          <>
            <p>Your save was written by a newer version of AIdle ({notice.detail}). Reload to get the update. Until then this tab will not save, so nothing is lost.</p>
            <button type="button" class={`${k['btn']} ${k['primary']}`} onClick={() => location.reload()}>
              Reload
            </button>
          </>
        ) : (
          <>
            <p>
              None of the save slots could be read. A copy of the damaged data was kept in browser storage under <code>{notice.quarantineKey}</code>. Saving is off for now.
            </p>
            <p>You can import an exported save, or start fresh. Starting fresh keeps the damaged copy.</p>
            <div class={css['problemActions']}>
              <button
                type="button"
                class={k['btn']}
                onClick={() => {
                  dismiss();
                  sheet.value = 'settings';
                }}
              >
                Import a save
              </button>
              <button
                type="button"
                class={`${k['btn']} ${k['primary']}`}
                onClick={() => {
                  unblock();
                  dismiss();
                }}
              >
                Start fresh
              </button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
