/** World hub panels (demo content). */
import { Feed } from '#ui/kit/Feed.tsx';
import k from '#ui/kit/kit.module.css';
import type { PanelComponents } from '../types.ts';

function FeedPanel() {
  return (
    <section class={k['card']} aria-label="Feed">
      <Feed />
    </section>
  );
}

export const panels: PanelComponents = { world_feed: FeedPanel };
