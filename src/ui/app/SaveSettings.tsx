/**
 * Save management (ui-ux.md §11): status, save now, export (copy and file),
 * import (paste or file → preview → automatic backup → load) and a new game
 * behind a typed confirmation.
 */
import { useState } from 'preact/hooks';
import { DIFFICULTIES, DIFFICULTY_LABEL, type Difficulty } from '#engine/core/state.ts';
import { exportString, importString } from '#engine/save/transfer.ts';
import type { SaveRoot } from '#engine/state.ts';
import { backupCurrent, BUILD_ID, saveNow, saveStatus, unblock } from '#platform/persistence.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, refresh } from '#ui/bridge/session.ts';
import { toast } from '#ui/bridge/toasts.ts';
import k from '#ui/kit/kit.module.css';
import { startNewGame } from './new-game.ts';
import { SaveSlots } from './SaveSlots.tsx';
import css from './Settings.module.css';
import { selection } from './ui-state.ts';

const MODE_TEXT = {
  ok: 'Autosaves every 30 seconds and when you leave.',
  readonly: 'Open in another tab: this tab does not save.',
  blocked: 'Saving is off until the save problem is resolved.',
  ephemeral: 'Test or fixture session: nothing is saved.',
} as const;

function download(text: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = `aidle-save-${new Date().toISOString().slice(0, 10)}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function ImportBox() {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<{ root: SaveRoot; summary: string } | null>(null);
  const [error, setError] = useState('');

  const check = (value: string): void => {
    setText(value);
    setPreview(null);
    setError('');
    if (!value.trim()) return;
    const res = importString(value, game().content);
    if (!res.ok) {
      setError(`That is not a readable AIdle save (${res.reason}${res.detail ? `: ${res.detail}` : ''}).`);
      return;
    }
    const sim = res.root.game.time.simSec;
    const saved = new Date(res.envelope.savedAt).toLocaleString();
    setPreview({ root: res.root, summary: `${fmt.month(res.root.game.time.day, game().content)} in game · ${fmt.duration(sim)} played · saved ${saved} · build ${res.envelope.build}` });
  };

  const confirm = (): void => {
    if (!preview) return;
    backupCurrent();
    game().load(preview.root);
    selection.value = null;
    unblock();
    refresh();
    toast('Save imported. Your previous game was backed up.', { tone: 'good' });
    setText('');
    setPreview(null);
  };

  return (
    <div class={css['stack']}>
      <label class={css['field']}>
        <span>Import a save</span>
        <textarea rows={3} value={text} placeholder="Paste a string starting with AIDLE1:" onInput={(e) => check(e.currentTarget.value)} data-testid="import-text" />
      </label>
      <input
        type="file"
        accept=".txt,text/plain"
        aria-label="Import from a file"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          if (file) void file.text().then(check);
        }}
      />
      {error && <p class={css['error']}>{error}</p>}
      {preview && (
        <div class={css['preview']} data-testid="import-preview">
          <p>{preview.summary}</p>
          <button type="button" class={`${k['btn']} ${k['primary']}`} onClick={confirm} data-testid="import-confirm">
            Load this save
          </button>
        </div>
      )}
    </div>
  );
}

function NewGame() {
  const [typed, setTyped] = useState('');
  const [labName, setLabName] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  return (
    <div class={css['stack']}>
      <label class={css['field']}>
        <span>New lab name</span>
        <input value={labName} maxLength={40} placeholder="Garage Labs" onInput={(e) => setLabName(e.currentTarget.value)} autocomplete="off" />
      </label>
      <div class={css['field']}>
        <span>Difficulty</span>
        <fieldset class={k['seg']} aria-label="New game difficulty">
          {DIFFICULTIES.map((d) => (
            <button key={d} type="button" aria-pressed={d === difficulty} onClick={() => setDifficulty(d)}>
              {DIFFICULTY_LABEL[d]}
            </button>
          ))}
        </fieldset>
      </div>
      <label class={css['field']}>
        <span>Reset current slot (type NEW GAME). Settings and the Lab Notebook carry over.</span>
        <input value={typed} onInput={(e) => setTyped(e.currentTarget.value)} autocomplete="off" />
      </label>
      <button
        type="button"
        class={`${k['btn']} ${k['danger']}`}
        disabled={typed.trim().toUpperCase() !== 'NEW GAME'}
        onClick={() => {
          setTyped('');
          startNewGame({ labName: labName.trim() || 'Garage Labs', difficulty });
        }}
      >
        Start a new game
      </button>
    </div>
  );
}

export function SaveSettings() {
  const st = saveStatus.value;
  // The export string is also shown, so a blocked clipboard never fails silently.
  const [exported, setExported] = useState('');
  const exportNow = (): string => exportString(game().root(), { build: BUILD_ID, nowMs: Date.now() });
  return (
    <div class={css['stack']}>
      <SaveSlots />
      <p class={css['note']}>
        {MODE_TEXT[st.mode]}
        {st.lastSavedAt !== null && ` Last saved ${new Date(st.lastSavedAt).toLocaleTimeString()}.`}
        {st.persisted === false && ' The browser may clear storage it needs back: export now and then.'}
      </p>
      {st.error && <p class={css['error']}>{st.error}</p>}
      <div class={css['row']}>
        <button type="button" class={k['btn']} disabled={st.mode !== 'ok'} onClick={() => saveNow() && toast('Saved.', { tone: 'good' })}>
          Save now
        </button>
        <button
          type="button"
          class={k['btn']}
          data-testid="export-copy"
          onClick={() => {
            const text = exportNow();
            setExported(text);
            navigator.clipboard.writeText(text).then(
              () => toast('Save copied to the clipboard.', { tone: 'good' }),
              () => toast('Clipboard blocked: copy the export from the box below.'),
            );
          }}
        >
          Copy export
        </button>
        <button type="button" class={k['btn']} onClick={() => download(exportNow())}>
          Download
        </button>
      </div>
      {exported && (
        <label class={css['field']}>
          <span>Your save (keep it somewhere safe)</span>
          <textarea rows={3} readOnly value={exported} data-testid="export-text" onFocus={(e) => e.currentTarget.select()} />
        </label>
      )}
      <ImportBox />
      <NewGame />
    </div>
  );
}
