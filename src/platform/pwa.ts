/**
 * Service worker registration with an update prompt (registerType "prompt").
 * A new version never swaps in mid-session: the player gets a toast, and
 * "Reload" saves first. Idle tabs stay open for days, so we also poll hourly.
 */
import { registerSW } from 'virtual:pwa-register';
import { toast } from '#ui/bridge/toasts.ts';
import { saveNow } from './persistence.ts';

const UPDATE_POLL_MS = 60 * 60 * 1000;

export function startPwa(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const updateSW = registerSW({
    onNeedRefresh() {
      toast('A new version of AIdle is ready.', {
        key: 'pwa-update',
        action: {
          label: 'Reload',
          run: () => {
            saveNow();
            void updateSW(true);
          },
        },
      });
    },
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => void registration.update(), UPDATE_POLL_MS);
    },
  });
}
