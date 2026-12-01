/**
 * Progressive reveal: a locked thing shows as a dim silhouette in its final
 * place, with its requirement and (for the next unlock) a progress bar.
 * Only the next entry of the unlock schedule shows progress; later ones show
 * a hint only, so the whole tree is never laid out on day one.
 */
import type { LockInfo } from '#engine/core/unlocks.ts';
import { Icon } from './Icon.tsx';
import { Meter } from './Meter.tsx';
import css from './Teaser.module.css';

export function Teaser({ title, lock, size = 'row' }: { title: string; lock: LockInfo; size?: 'row' | 'page' }) {
  const teased = lock.status === 'teased';
  return (
    <div class={`${css['teaser']} ${css[size]}`} data-testid="teaser">
      <span class={css['lock']}>
        <Icon name="lock" size={size === 'page' ? 28 : 18} />
      </span>
      <div class={css['text']}>
        <b>{teased ? title : 'Locked'}</b>
        <span>{teased ? `Requires: ${lock.hint}` : 'Comes later'}</span>
        {teased && <Meter value={lock.progress} label={`${title} progress`} />}
      </div>
    </div>
  );
}
