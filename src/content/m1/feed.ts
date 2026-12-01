/**
 * Feed posts about the lab (GDD §3.9 World hub). Names follow the placeholder
 * parodies (direction.md §10).
 *
 * [NEON] every author and post in this file is a placeholder.
 */
import type { FeedPostDef } from '#engine/core/content.ts';

export const feedPosts: FeedPostDef[] = [
  { id: 'fd_first_board', author: { name: 'Startup Watcher', handle: 'startupwatch' }, text: '{lab} has a real board now. Suits in the garage.', when: { unlocked: 'board' }, reactions: { replies: 12, reposts: 4, likes: 90 } },
  { id: 'fd_heat', author: { name: 'Tech Desk', handle: 'techdesk' }, text: 'Everyone is talking about {lab}. Not all of it is nice.', when: { unlocked: 'heat' }, reactions: { replies: 140, reposts: 60, likes: 800 } },
  { id: 'fd_scandal', author: { name: 'Ram Altman', handle: 'ram' }, text: 'Tough week for {lab}. We have all been there. (We have not.)', when: { flag: 'world.seen.scandal' }, reactions: { replies: 900, reposts: 400, likes: 9000 } },
];
