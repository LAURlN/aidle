/**
 * Boot: prefs → load the newest good save (or a dev fixture) → render → start
 * the loop, persistence and the PWA. The game resumes exactly where the save
 * left off; time away earns nothing (direction.md §2d).
 */
import './ui/theme/tokens.css';
import './ui/theme/base.css';
import { render } from 'preact';
import { Game } from '#engine/game.ts';
import { readActiveProfile, readBestSave } from '#engine/save/slots.ts';
import { content } from '#content/index.ts';
import { startLoop } from '#platform/loop.ts';
import { queueSave, startPersistence, type SaveMode } from '#platform/persistence.ts';
import { initPrefs } from '#platform/prefs.ts';
import { startPwa } from '#platform/pwa.ts';
import { localStore } from '#platform/storage.ts';
import { App } from '#ui/app/App.tsx';
import type { BootNotice } from '#ui/app/BootProblem.tsx';
import { needsSetup, watchLayout } from '#ui/app/ui-state.ts';
import { startAudioBridge } from '#ui/audio/index.ts';
import { drainOutbox, onCommand } from '#ui/bridge/command.ts';
import { game, refresh, setGame } from '#ui/bridge/session.ts';

const params = new URLSearchParams(location.search);
const debug = import.meta.env.DEV || params.get('debug') === '1';
const checks = import.meta.env.DEV;
const newSeed = (): number => Math.floor(Math.random() * 2 ** 32);

async function boot(): Promise<void> {
  initPrefs();
  watchLayout();

  let mode: SaveMode = 'ok';
  let notice: BootNotice | null = null;
  let g: Game | null = null;

  const fixture = debug ? params.get('fixture') : null;
  if (fixture) {
    const { buildFixture } = await import('#ui/dev/fixtures.ts');
    g = buildFixture(fixture, content, Date.now());
    mode = 'ephemeral';
  }
  const profile = fixture ? 0 : readActiveProfile(localStore);
  let firstRun = false;
  if (!g) {
    const saved = readBestSave(localStore, content, Date.now(), profile);
    if (saved.kind === 'ok') g = new Game({ content, state: saved.root.game, meta: saved.root.meta, checks });
    else if (saved.kind === 'empty') firstRun = true;
    else if (saved.kind === 'newer') {
      mode = 'blocked';
      notice = { kind: 'newer', detail: saved.detail };
    } else if (saved.kind === 'corrupt') {
      mode = 'blocked';
      notice = { kind: 'corrupt', quarantineKey: saved.quarantineKey };
    }
  }
  const initial = g ?? Game.create(content, { seed: newSeed(), nowMs: Date.now(), checks });
  if (firstRun) {
    initial.state.clock.paused = true;
    initial.state.clock.pauseReason = 'New lab setup';
    needsSetup.value = true;
  }
  setGame(initial);

  startAudioBridge();
  startPersistence({ store: localStore, game, mode, profile });
  onCommand(queueSave);
  render(<App notice={notice} debug={debug} />, document.getElementById('app') as HTMLElement);
  startLoop({
    game,
    onUiFrame: () => {
      drainOutbox();
      refresh();
    },
  });
  startPwa();
}

void boot();
