/**
 * The Corpus Garden (GDD §3.8, direction §7): an optional 4×4 grid of data
 * plots. Tap (or click, or press Enter on) a plot to pick it up, then a cell to
 * move it there; with a mouse, dragging works too. A picked weed can be pulled.
 * The default layout already works, so nothing here is required.
 * [NEON] copy is placeholder.
 */
import { useState } from 'preact/hooks';
import { isUnlocked } from '#engine/core/unlocks.ts';
import { pullCost } from '#engine/systems/data/formula.ts';
import { select } from '#ui/app/ui-state.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import css from './data.module.css';
import { cellLabel, decodeGarden, encodeGarden, tapCell } from './garden.ts';

/** Combo rules as one line each, for the legend. [NEON] */
function comboLines(): string[] {
  const dd = game().content.tuning.data;
  if (!dd) return [];
  const name = (tag: string): string => (tag === '*' ? 'anything' : (game().content.dataSources.find((s) => (s.tag ?? s.id) === tag)?.name ?? tag));
  const lines = dd.garden.combos.map((c) => {
    const gains = [c.quality ? `+${c.quality.toFixed(2)} quality` : '', c.yieldBonus ? `+${fmt.pct(c.yieldBonus)} yield` : '', ...Object.entries(c.fit ?? {}).map(([k2, v]) => `+${v} ${k2} fit`)].filter(Boolean);
    return `＋ ${c.name}: ${name(c.tags[0])} next to ${name(c.tags[1])} → ${gains.join(', ')}`;
  });
  return [...lines, `✗ ${name(dd.garden.weedTag)} next to ${name(dd.garden.weedTag)} breeds Model Collapse, which spreads`];
}

export function Garden() {
  const g = game();
  const dd = g.content.tuning.data;
  const open = useView((gm) => dd !== undefined && isUnlocked(gm.state, dd.gardenUnlock), []).value;
  const flat = useView((gm) => (dd ? encodeGarden(gm.state.data.garden, gm.content, dd) : []), [], shallowEq).value;
  const [picked, setPicked] = useState<number | null>(null);
  if (!dd || !open) return null;
  const cols = dd.garden.cols;
  const cells = decodeGarden(flat);
  const pick = picked !== null && cells[picked]?.source ? picked : null;
  const chosen = pick === null ? undefined : cells[pick];

  const tap = (i: number): void => {
    const t = tapCell(pick, i, cells[i]?.source === '');
    if (t.kind === 'pick') setPicked(t.cell);
    else if (t.kind === 'drop') setPicked(null);
    else if (t.kind === 'move') {
      command('data/move', { from: t.from, to: t.to });
      setPicked(null);
    }
  };
  const pull = (): void => {
    if (pick === null) return;
    command('data/weed', { cell: pick });
  };
  const cost = chosen?.weed ? pullCost(g.content.byId.dataSources.get(chosen.source), dd) : 0;

  return (
    <section class={k['card']} aria-label="Corpus Garden">
      <div class={k['cardHead']}>
        <h3>Corpus Garden</h3>
        <button type="button" class={`${k['btn']} ${k['small']}`} onClick={() => select({ kind: 'stat', id: 'data.quality' })}>
          ⓘ Quality
        </button>
      </div>
      <div class={css['gardenWrap']}>
        <p class={css['hint']}>{chosen ? `${chosen.name} picked up: tap where it should go.` : 'Optional. Tap a plot, then a cell, to move it.'}</p>
        <fieldset class={css['garden']} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          <legend class="sr-only">Garden plots</legend>
          {cells.map((c, i) => (
            <button
              key={i}
              type="button"
              class={css['plot']}
              data-tag={c.tag || undefined}
              data-weed={c.weed || undefined}
              data-combo={c.combos !== '' || undefined}
              aria-pressed={pick === i}
              aria-label={cellLabel(c, i, cols, pick)}
              data-testid={`plot-${i}`}
              draggable={c.source !== ''}
              onDragStart={(e) => {
                e.dataTransfer?.setData('text/plain', String(i));
                setPicked(i);
              }}
              onDragEnd={() => setPicked(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const from = Number(e.dataTransfer?.getData('text/plain'));
                if (Number.isInteger(from) && from !== i) command('data/move', { from, to: i });
                setPicked(null);
              }}
              onClick={() => tap(i)}
            >
              {c.source !== '' && (
                <>
                  <b class={css['short']}>{c.short}</b>
                  <span class={css['plotName']}>{c.name}</span>
                  <span class={css['marks']} aria-hidden="true">
                    {c.weed ? '✗ weed' : c.combos ? '＋' : ''}
                  </span>
                </>
              )}
            </button>
          ))}
        </fieldset>
        {chosen?.weed && (
          <button type="button" class={`${k['btn']} ${k['danger']}`} onClick={pull} data-testid="pull-weed">
            ✗ Pull weed {fmt.moneyShort(cost)}
          </button>
        )}
        <ul class={css['rules']}>
          {comboLines().map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
