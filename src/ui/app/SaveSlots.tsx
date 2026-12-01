/**
 * Multi-slot save manager (4 independent save slots) with Lab Name & Difficulty
 * picker when starting a new playthrough in any slot.
 */
import { useState } from 'preact/hooks';
import { DIFFICULTIES, DIFFICULTY_LABEL, type Difficulty } from '#engine/core/state.ts';
import { activeProfile, deleteProfile, getProfiles, saveStatus } from '#platform/persistence.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, useView } from '#ui/bridge/session.ts';
import { toast } from '#ui/bridge/toasts.ts';
import k from '#ui/kit/kit.module.css';
import { loadProfileSlot, startNewGame } from './new-game.ts';
import css from './Settings.module.css';

const DIFF_HINT: Readonly<Record<Difficulty, string>> = {
  chill: 'Rival AIs mostly roll debuffs (slower research, higher burn).',
  standard: 'Balanced mix of random individual buffs and debuffs per rival lab.',
  hard: 'Rival AIs tend to roll strong buffs (faster research, deeper pockets).',
  brutal: 'Rival AIs roll heavy buffs across the board.',
};

export function SaveSlots() {
  const g = game();
  const [, setRev] = useState(0);
  const [creatingSlot, setCreatingSlot] = useState<number | null>(null);
  const [labName, setLabName] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const current = activeProfile.value;
  const st = saveStatus.value;
  const currentInfo = useView((gm) => `${gm.state.info.labName}|${gm.state.info.difficulty}|${Math.floor(gm.state.time.day)}|${Math.floor(gm.state.time.simSec)}`).value;
  const [curName = 'Garage Labs', curDiff = 'standard', curDay = '0', curSim = '0'] = currentInfo.split('|');

  const profiles = getProfiles(g.content);
  const ephemeral = st.mode === 'ephemeral';

  const openCreate = (slot: number): void => {
    setCreatingSlot(slot);
    setLabName('');
    setDifficulty('standard');
  };

  const confirmCreate = (e: Event): void => {
    e.preventDefault();
    if (creatingSlot === null) return;
    startNewGame({ labName: labName.trim() || 'Garage Labs', difficulty, profile: creatingSlot });
    setCreatingSlot(null);
    setRev((r) => r + 1);
  };

  const loadSlot = (slot: number): void => {
    if (loadProfileSlot(slot)) setRev((r) => r + 1);
  };

  const removeSlot = (slot: number): void => {
    if (deleteProfile(slot)) {
      setRev((r) => r + 1);
      toast(`Cleared Slot ${slot + 1}.`);
    }
  };

  return (
    <div class={css['slots']} data-testid="save-slots">
      {profiles.map((p) => {
        const isCurrent = p.profile === current;
        const name = isCurrent ? curName : p.labName;
        const diff = (isCurrent ? curDiff : p.difficulty) as Difficulty;
        const day = isCurrent ? Number(curDay) : p.day;
        const simSec = isCurrent ? Number(curSim) : p.simSec;
        const occupied = isCurrent || p.occupied;
        const editing = creatingSlot === p.profile;

        return (
          <div key={p.profile} class={css['slot']} data-active={isCurrent || undefined} data-testid={`save-slot-${p.profile}`}>
            <div class={css['slotTop']}>
              <div>
                <b>
                  Slot {p.profile + 1}
                  {occupied ? ` · ${name}` : ' · Empty'}
                </b>
                {occupied && (
                  <small class={css['slotMeta']}>
                    {DIFFICULTY_LABEL[diff] ?? 'Standard'} · {fmt.month(day, g.content)} · {fmt.duration(simSec)} played
                  </small>
                )}
              </div>
              {isCurrent && <span class={css['slotActive']}>Active</span>}
            </div>
            {editing ? (
              <form class={css['slotForm']} onSubmit={confirmCreate} data-testid={`slot-new-form-${p.profile}`}>
                <label class={css['field']}>
                  <span>Lab name</span>
                  <input
                    value={labName}
                    maxLength={40}
                    placeholder="Garage Labs"
                    autocomplete="off"
                    onInput={(e) => setLabName(e.currentTarget.value)}
                    data-testid="new-save-lab-name"
                  />
                </label>
                <div class={css['field']}>
                  <span>Difficulty</span>
                  <fieldset class={k['seg']} aria-label="Difficulty" data-testid="new-save-difficulty">
                    {DIFFICULTIES.map((d) => (
                      <button key={d} type="button" aria-pressed={d === difficulty} onClick={() => setDifficulty(d)}>
                        {DIFFICULTY_LABEL[d]}
                      </button>
                    ))}
                  </fieldset>
                  <small>{DIFF_HINT[difficulty]}</small>
                </div>
                <div class={css['row']}>
                  <button type="submit" class={`${k['btn']} ${k['primary']}`} data-testid="confirm-new-save">
                    Start in Slot {p.profile + 1}
                  </button>
                  <button type="button" class={k['btn']} onClick={() => setCreatingSlot(null)}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div class={css['row']}>
                {!isCurrent && p.occupied && (
                  <button type="button" class={`${k['btn']} ${k['small']} ${k['primary']}`} disabled={ephemeral} onClick={() => loadSlot(p.profile)} data-testid={`load-slot-${p.profile}`}>
                    Load
                  </button>
                )}
                <button type="button" class={`${k['btn']} ${k['small']}`} disabled={ephemeral} onClick={() => openCreate(p.profile)} data-testid={`new-slot-${p.profile}`}>
                  {occupied ? 'New save here' : 'Start new save'}
                </button>
                {!isCurrent && p.occupied && (
                  <button type="button" class={`${k['btn']} ${k['small']}`} disabled={ephemeral} onClick={() => removeSlot(p.profile)}>
                    Delete
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
