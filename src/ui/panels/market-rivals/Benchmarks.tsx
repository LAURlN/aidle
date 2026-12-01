/**
 * Market › Rivals — Specialization benchmark leaderboards.
 * Shows dedicated benchmark rankings for General, Coding, Creative, Fast, and
 * Economy models per open area so players immediately see where their focused
 * models beat generalists (and where a supermodel dominates).
 */
import { useState } from 'preact/hooks';
import { select } from '#ui/app/ui-state.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import k from '#ui/kit/kit.module.css';
import type { SpecAreaView, SpecId } from './benchmarks-data.ts';
import css from './benchmarks.module.css';

export function Benchmarks({ areas }: { areas: SpecAreaView[] }) {
  const [pickArea, setPickArea] = useState<string | null>(null);
  const [pickSpec, setPickSpec] = useState<SpecId>('general');
  const active = areas.find((a) => a.area === pickArea) ?? areas.find((a) => a.area === 'text') ?? areas[0];
  if (!active) return null;
  const track = active.tracks.find((t) => t.id === pickSpec) ?? active.tracks[0];
  if (!track) return null;

  return (
    <section class={k['card']} aria-label="Specialization benchmarks" data-testid="spec-benchmarks">
      <div class={css['head']}>
        <div>
          <h3>Specialization benchmarks</h3>
          <p class={k['muted']}>{track.blurb}</p>
        </div>
        {areas.length > 1 && (
          <fieldset class={k['seg']} aria-label="Benchmark model type" data-testid="spec-area">
            {areas.map((a) => (
              <button key={a.area} type="button" aria-pressed={a.area === active.area} onClick={() => setPickArea(a.area)}>
                {a.name}
              </button>
            ))}
          </fieldset>
        )}
      </div>
      <div class={css['tabs']}>
        <fieldset class={k['seg']} aria-label="Specialization" data-testid="spec-track">
          {active.tracks.map((t) => (
            <button key={t.id} type="button" aria-pressed={t.id === track.id} onClick={() => setPickSpec(t.id)}>
              {t.name}
              {t.youRank === 1 && ' ♛'}
            </button>
          ))}
        </fieldset>
      </div>
      <p class={css['benchList']}>
        Benchmarks: <b>{track.benchmarks.join(' · ')}</b>
        {track.youRank > 0 && ` · You are #${track.youRank}`}
      </p>
      {track.rows.length === 0 ? (
        <p class={k['empty']}>No qualifying models yet.</p>
      ) : (
        <table class={css['table']}>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Model</th>
              {track.id === 'cheap' && <th scope="col">Per M</th>}
              <th scope="col">Score</th>
            </tr>
          </thead>
          <tbody>
            {track.rows.map((r, i) => (
              <tr key={r.lab} data-you={r.you || undefined}>
                <td class={k['num']}>{i + 1}</td>
                <th scope="row">
                  {r.you && r.modelId ? (
                    <button type="button" class={css['modelBtn']} onClick={() => select({ kind: 'model', id: r.modelId })}>
                      <b>
                        {r.modelName}
                        {i === 0 && ' ♛'}
                      </b>
                      <small>
                        {r.labName}
                        {r.size ? ` · ${r.size}` : ''}
                      </small>
                    </button>
                  ) : (
                    <>
                      <b>
                        {r.modelName}
                        {i === 0 && ' ♛'}
                      </b>
                      <small>{r.labName}</small>
                    </>
                  )}
                </th>
                {track.id === 'cheap' && (
                  <td class={k['num']}>
                    {r.estimated ? '~' : ''}
                    {fmt.unit('money', r.price)}
                  </td>
                )}
                <td class={k['num']}>
                  <b>{r.score.toFixed(1)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
