/**
 * First-run lab setup dialog: shown on a fresh browser launch (when the active
 * save slot is empty) so the game waits paused until the player names their
 * lab, selects a difficulty, and picks a save slot — matching the "New save"
 * flow in Settings.
 */
import { useState } from 'preact/hooks';
import { DIFFICULTIES, DIFFICULTY_LABEL, type Difficulty } from '#engine/core/state.ts';
import { activeProfile, getProfiles } from '#platform/persistence.ts';
import { game } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { Sheet } from '#ui/kit/Sheet.tsx';
import { loadProfileSlot, startNewGame } from './new-game.ts';
import { needsSetup } from './ui-state.ts';
import css from './NewLabModal.module.css';

const DIFF_HINT: Readonly<Record<Difficulty, string>> = {
  chill: 'Rival AIs mostly roll debuffs (slower research, higher burn).',
  standard: 'Balanced mix of random individual buffs and debuffs per rival lab.',
  hard: 'Rival AIs tend to roll strong buffs (faster research, deeper pockets).',
  brutal: 'Rival AIs roll heavy buffs across the board.',
};

export function NewLabModal() {
  const open = needsSetup.value;
  const [labName, setLabName] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [slot, setSlot] = useState(() => activeProfile.value);

  const g = game();
  const profiles = open ? getProfiles(g.content) : [];
  const occupiedOthers = profiles.filter((p) => p.occupied);

  const begin = (): void => {
    startNewGame({ labName: labName.trim() || 'Garage Labs', difficulty, profile: slot });
  };

  const onSubmit = (e: Event): void => {
    e.preventDefault();
    begin();
  };

  return (
    <Sheet open={open} title="Start your AI lab" onClose={begin} testId="new-lab-modal">
      <form class={css['form']} onSubmit={onSubmit}>
        <p class={css['intro']}>
          2012. One gaming GPU in a garage. Name your lab and choose a difficulty — competitor AI labs roll random individual buffs and debuffs based on your pick.
        </p>

        <label class={css['field']}>
          <span>Lab name</span>
          <input
            class={k['input']}
            value={labName}
            maxLength={40}
            placeholder="Garage Labs"
            autocomplete="off"
            spellcheck={false}
            onInput={(e) => setLabName(e.currentTarget.value)}
            data-testid="setup-lab-name"
          />
          <small>You can rename your lab anytime in Settings.</small>
        </label>

        <div class={css['field']}>
          <span>Difficulty</span>
          <fieldset class={k['seg']} aria-label="Difficulty" data-testid="setup-difficulty">
            {DIFFICULTIES.map((d) => (
              <button key={d} type="button" aria-pressed={d === difficulty} onClick={() => setDifficulty(d)}>
                {DIFFICULTY_LABEL[d]}
              </button>
            ))}
          </fieldset>
          <small>{DIFF_HINT[difficulty]}</small>
        </div>

        {profiles.length > 1 && (
          <div class={css['field']}>
            <span>Save slot</span>
            <fieldset class={k['seg']} aria-label="Save slot" data-testid="setup-slot">
              {profiles.map((p) => (
                <button key={p.profile} type="button" aria-pressed={p.profile === slot} onClick={() => setSlot(p.profile)}>
                  Slot {p.profile + 1}
                  {p.occupied ? ` (${p.labName})` : ''}
                </button>
              ))}
            </fieldset>
          </div>
        )}

        <div class={css['actions']}>
          <button type="submit" class={`${k['btn']} ${k['primary']}`} data-testid="setup-start">
            Start lab in Slot {slot + 1}
          </button>
        </div>

        {occupiedOthers.length > 0 && (
          <div class={css['resume']}>
            <span>Or continue an existing save:</span>
            <div class={css['resumeList']}>
              {occupiedOthers.map((p) => (
                <button key={p.profile} type="button" class={`${k['btn']} ${k['small']}`} onClick={() => loadProfileSlot(p.profile)}>
                  Load Slot {p.profile + 1}: {p.labName}
                </button>
              ))}
            </div>
          </div>
        )}
      </form>
    </Sheet>
  );
}
