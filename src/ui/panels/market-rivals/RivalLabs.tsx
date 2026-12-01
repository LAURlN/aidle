/**
 * Market › Rivals — Simulated Competitor AI Labs overview.
 * Shows each active, struggling, bankrupt, or exited competitor lab's playstyle,
 * seeded individual traits (buffs/debuffs biased by difficulty), research
 * progress, estimated cash, current training run progress, and last run luck.
 */
import { yearAtDay } from '#engine/core/calendar.ts';
import { DIFFICULTY_LABEL } from '#engine/core/state.ts';
import type { Game } from '#engine/game.ts';
import { PLAYSTYLE_LABEL } from '#engine/systems/models/rival-sim.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import { Meter } from '#ui/kit/Meter.tsx';
import css from './rival-labs.module.css';

interface RivalLabView {
  id: string;
  name: string;
  playstyle: string;
  status: string;
  traitLabel: string;
  cash: number;
  researchLvl: number;
  algoEff: number;
  serveEff: number;
  runProgress: number;
  runArea: string;
  runKind: string;
  lastLuck: number;
  runsDone: number;
  academic: boolean;
}

function rivalLabsView(g: Game): { difficulty: string; labs: RivalLabView[] } {
  const year = yearAtDay(g.state.time.day, g.content.pacing.calendar);
  const diff = DIFFICULTY_LABEL[g.state.info.difficulty ?? 'standard'] ?? 'Standard';
  const labs: RivalLabView[] = [];
  for (const def of g.content.rivals) {
    const founded = Math.min(...def.areas.map((a) => a.from));
    const st = g.state.models.rivalLabs[def.id];
    if (!st || (year < founded && st.runsDone === 0)) continue;
    labs.push({
      id: def.id,
      name: def.name,
      playstyle: PLAYSTYLE_LABEL[st.playstyle] ?? st.playstyle,
      status: st.status,
      traitLabel: st.traitLabel,
      cash: Math.round(st.cash),
      researchLvl: Math.round(st.researchLvl * 10) / 10,
      algoEff: st.algoEff,
      serveEff: st.serveEff,
      runProgress: st.runProgress,
      runArea: g.content.byId.areas.get(st.runArea)?.name ?? st.runArea,
      runKind: st.runKind === 'yolo' ? 'YOLO run' : st.runKind === 'distill' ? 'Distil / efficient run' : 'Pre-training',
      lastLuck: st.lastLuck,
      runsDone: st.runsDone,
      academic: st.playstyle === 'academic',
    });
  }
  return { difficulty: diff, labs };
}

export function RivalLabs() {
  const json = useView((g) => JSON.stringify(rivalLabsView(g)), []).value;
  const { difficulty, labs } = JSON.parse(json) as { difficulty: string; labs: RivalLabView[] };
  if (labs.length === 0) return null;

  return (
    <section class={k['card']} aria-label="Competitor labs" data-testid="rival-labs">
      <div class={css['head']}>
        <div>
          <h3>Competitor labs</h3>
          <p class={k['muted']}>
            Each rival runs its own research, compute budget, and training runs. Difficulty: <b>{difficulty}</b>.
          </p>
        </div>
      </div>
      <ul class={css['list']}>
        {labs.map((lab) => (
          <li key={lab.id} class={css['row']} data-status={lab.status} data-testid={`rival-lab-${lab.id}`}>
            <div class={css['top']}>
              <div class={css['nameWrap']}>
                <b>{lab.name}</b>
                <span class={css['pill']}>{lab.playstyle}</span>
                <span class={css['status']} data-status={lab.status}>
                  {lab.status}
                </span>
              </div>
              {lab.runsDone > 0 && Math.abs(lab.lastLuck) >= 0.08 && (
                <span class={css['luck']} data-tone={lab.lastLuck > 0 ? 'good' : 'bad'}>
                  {lab.lastLuck > 0 ? `Lucky run +${lab.lastLuck.toFixed(2)} C` : `Unlucky run ${lab.lastLuck.toFixed(2)} C`}
                </span>
              )}
            </div>
            {lab.traitLabel && <p class={css['traits']}>Traits: {lab.traitLabel}</p>}
            <dl class={css['stats']}>
              {!lab.academic && (
                <div>
                  <dt>Est. cash</dt>
                  <dd class={k['num']} data-tone={lab.cash < 0 ? 'bad' : undefined}>
                    {fmt.unit('money', lab.cash)}
                  </dd>
                </div>
              )}
              <div>
                <dt>Research</dt>
                <dd class={k['num']}>
                  Lv {lab.researchLvl.toFixed(1)} · algo {fmt.mult(lab.algoEff)}
                </dd>
              </div>
              <div>
                <dt>Serving eff.</dt>
                <dd class={k['num']}>{fmt.mult(lab.serveEff)}</dd>
              </div>
            </dl>
            {(lab.status === 'active' || lab.status === 'struggling') && (
              <div class={css['run']}>
                <span class={k['muted']}>
                  {lab.runKind} ({lab.runArea})
                </span>
                <Meter value={lab.runProgress} label={`${lab.name} training progress`} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
