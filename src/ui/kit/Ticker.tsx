/**
 * The news ticker (decisions.md D6): one state-reactive line. Lines rotate on
 * sim time, so the ticker holds still while the game is paused. New lines
 * slide in; under reduced effects they simply swap. Tap to read a long line
 * in full. Toggleable in Settings.
 */
import { useState } from 'preact/hooks';
import { useView } from '#ui/bridge/session.ts';
import { fillText } from '#ui/bridge/text.ts';
import css from './Ticker.module.css';

const LINE_SEC = 20;

export function Ticker() {
  const [expanded, setExpanded] = useState(false);
  const line = useView((g) => {
    const lines = g.content.news.filter((n) => !n.when || g.check(n.when));
    if (lines.length === 0) return '';
    const pick = lines[Math.floor(g.state.time.simSec / LINE_SEC) % lines.length];
    return pick ? fillText(pick.text, g.state) : '';
  }).value;
  if (!line) return null;
  return (
    <button type="button" class={`${css['ticker']} ${expanded ? css['expanded'] : ''}`} onClick={() => setExpanded(!expanded)} aria-expanded={expanded} data-testid="ticker">
      <span class={css['tag']}>News</span>
      <span key={line} class={css['line']}>
        {line}
      </span>
    </button>
  );
}
