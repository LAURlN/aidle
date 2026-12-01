/**
 * PLACEHOLDER narrative content: one decision, ticker lines, feed posts.
 * Plain wording on purpose; the writers' room replaces all of it in M1.
 */
import type { EventDef, FeedPostDef, NewsDef } from '#engine/core/content.ts';

export const events: EventDef[] = [
  {
    id: 'demo_conference',
    title: 'Conference invitation',
    text: '{lab} is invited to present at a small workshop. Presenting costs some insight but speeds up your students for a while.',
    trigger: { when: { unlocked: 'research_hub' }, ratePerHour: 60 },
    cooldownSec: 300,
    important: true,
    choices: [
      {
        id: 'present',
        label: 'Present the results',
        detail: '−25 Insight · +50% Insight per second for 5 minutes',
        cost: [{ res: 'insight', amount: 25 }],
        effects: [{ mod: { stat: 'insight.rate', op: 'inc', value: 0.5, durationSec: 300 } }],
        result: 'The talk went fine.',
      },
      { id: 'decline', label: 'Stay in the lab', detail: 'Nothing changes', effects: [], result: 'You keep working.' },
    ],
    defaultChoice: 'decline',
    timeoutSec: 120,
  },
];

export const news: NewsDef[] = [
  { id: 'demo_news_garage', text: 'Placeholder ticker: {lab} opens in a garage. Neighbours report humming.' },
  { id: 'demo_news_students', text: 'Placeholder ticker: {lab} now employs more grad students than chairs.', when: { owned: 'grad_student', gte: 6 } },
];

export const feed: FeedPostDef[] = [
  {
    id: 'demo_post_first',
    author: { name: 'Placeholder Pundit', handle: 'pundit' },
    text: 'Placeholder post: has anyone else heard of {lab}? They seem busy.',
    when: { unlocked: 'world_hub' },
    reactions: { replies: 3, reposts: 1, likes: 12 },
  },
  {
    id: 'demo_post_second',
    author: { name: 'Placeholder Leaker', handle: 'leaks' },
    text: 'Placeholder post: something big is coming from {lab}. Or something medium.',
    when: { lifetime: 'cash', gte: 4000 },
    reactions: { replies: 40, reposts: 25, likes: 310 },
  },
];
