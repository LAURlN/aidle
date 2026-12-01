/**
 * The Feed (decisions.md D6): a parody social timeline reacting to the lab.
 * Posts appear when their condition first holds (events system) and stay.
 */
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import { fillText } from '#ui/bridge/text.ts';
import css from './Feed.module.css';

export function Feed() {
  const ids = useView(
    (g) =>
      Object.entries(g.state.events.feed)
        .toSorted((a, b) => b[1] - a[1])
        .map(([id]) => id),
    [],
    shallowEq,
  ).value;
  const g = game();
  if (ids.length === 0) return <p class={css['none']}>No one is talking about you yet.</p>;
  return (
    <ol class={css['feed']} aria-label="Feed">
      {ids.map((id) => {
        const post = g.content.byId.feed.get(id);
        if (!post) return null;
        const at = g.state.events.feed[id] ?? 0;
        return (
          <li key={id} class={css['post']} data-testid="feed-post">
            <span class={css['avatar']} aria-hidden="true">
              {post.author.name.slice(0, 1)}
            </span>
            <div class={css['main']}>
              <p class={css['who']}>
                <b>{post.author.name}</b> <span>@{post.author.handle}</span> <time>· {fmt.day(at, g.content)}</time>
              </p>
              <p class={css['text']}>{fillText(post.text, g.state)}</p>
              {post.reactions && (
                <p class={css['reactions']}>
                  <span>{fmt.num(post.reactions.replies)} replies</span>
                  <span>{fmt.num(post.reactions.reposts)} reposts</span>
                  <span>{fmt.num(post.reactions.likes)} likes</span>
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
