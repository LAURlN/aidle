/**
 * Shared RL post-training and distillation run forms, reused by both Lab ›
 * Training (Plan a run) and Lab › Models (ModelDetail shortcut).
 *
 * RL previews are intentionally fuzzy and NEVER read a model's hidden ceiling
 * or headroom: before the first RL run on a base they use the prior headroom
 * spread; after one or more runs they infer from observed past gains only.
 * [NEON] copy is placeholder.
 */
import { useState } from 'preact/hooks';
import type { RlMethod, SizeTier } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { capToAiIndex, modelAiIndex, modelContender } from '#engine/systems/models/bench.ts';
import { benchCap, distillBase, headroomQuantiles, SEC_PER_DAY, smallerThan } from '#engine/systems/models/formula.ts';
import { MAX_MODEL_NAME } from '#engine/systems/models/index.ts';
import { ratePerJob, trainCompute } from '#engine/systems/models/training.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import css from './training.module.css';

/** In-game days a job of `flop` FLOP takes at today's train compute ('—' with none). */
export function daysForFlop(g: Game, flop: number): string {
  const t = g.content.tuning.models;
  if (!t) return '—';
  const rate = ratePerJob(trainCompute({ stat: (s) => g.stat(s), state: g.state, content: g.content }, t), 1);
  const d = Math.max(1, Math.round(flop / (rate * SEC_PER_DAY)));
  return rate > 0 ? `${d} ${d === 1 ? 'day' : 'days'}` : 'no compute';
}

const fmtGainRange = (lo: number, hi: number): string => (hi < 0.1 ? '< +0.1 pts' : `${fmt.aiDelta(Math.max(0, lo))}–${fmt.aiDelta(Math.max(lo, hi))} pts`);

/**
 * Fuzzy RL preview derived strictly from observable state (past RL runs and
 * research stats — never `m.base.headroom` or `m.base.ceiling`).
 * Returns [gainRange, hackEst, days, note, tone].
 */
export function rlFuzzyPreview(g: Game, id: string, method: string, intensity: string): string[] {
  const t = g.content.tuning.models;
  const m = g.state.models.list.find((x) => x.id === id);
  const def = t?.rlMethods.find((x) => x.id === method);
  const share = t?.intensities.find((i) => i.id === intensity)?.share ?? 0;
  if (!t || !m || !def) return [];
  const F = share * 10 ** m.base.runC;
  const days = daysForFlop(g, F);
  const cover = Math.min(1, Math.max(0, g.stat('safety.coverage') || 0));
  const hackMult = Math.max(0, g.stat('rl.hackMult') || 1);
  const same = m.post.filter((p) => p.method === def.id);
  const kNext = 1 - Math.exp(-def.eff * share);
  const curCap = benchCap(m);
  const curExtra = modelContender(m, t.rlMethods).extra;
  const nextExtra: Record<string, number> = { ...curExtra };
  if (same.length === 0) {
    for (const [axis, v] of Object.entries(def.benchAdj ?? {})) nextExtra[axis] = (nextExtra[axis] ?? 0) + v;
  }
  const curIdx = capToAiIndex(g.content, g.state.models.bench, m.area, curCap, m.focus, curExtra);
  const idxGain = (dc: number): number => Math.max(0, capToAiIndex(g.content, g.state.models.bench, m.area, curCap + dc, m.focus, nextExtra) - curIdx);
  if (same.length === 0) {
    const baseH = Math.max(0, g.stat('ceiling.headroom') || 0.8);
    const scale = m.teacher !== null ? t.distill.ceilingShare : 1;
    const q = headroomQuantiles(t);
    const already = Math.max(0, curCap - m.base.cap);
    const lo = Math.max(0, baseH * q.low * scale * def.methodShare - already) * kNext;
    const hi = Math.max(0, baseH * q.high * scale * def.methodShare - already) * kNext;
    const hackEst = Math.min(1, def.hackiness * (1 - 0.5 * cover) * hackMult);
    return [fmtGainRange(idxGain(lo), idxGain(hi)), `~${fmt.pct(hackEst)}`, days, 'Headroom on this base is unknown until you run RL.', ''];
  }
  const last = same.at(-1)!;
  const lastShare = last.compute > 0 ? last.compute / 10 ** m.base.runC : share;
  const kLast = 1 - Math.exp(-def.eff * lastShare);
  const remGap = kLast > 1e-6 ? Math.max(0, (last.gain * (1 - kLast)) / kLast) : 0;
  const mid = remGap * kNext;
  const hackEst = last.gain > 0 ? Math.min(1, last.rewardHack / last.gain) : def.hackiness * (1 - 0.5 * cover) * hackMult;
  const lastPts = Math.max(0, curIdx - capToAiIndex(g.content, g.state.models.bench, m.area, curCap - last.gain, m.focus, curExtra));
  let note = `Estimated from last run (${fmt.aiDelta(lastPts)} pts).`;
  let tone = '';
  if (last.gain < 0.05 || mid < 0.04) {
    note = `The last run gained ${fmt.aiDelta(lastPts)} pts; returns are fading. Consider a new base.`;
    tone = 'bad';
  } else if (same.length >= 2 && last.gain < same.at(-2)!.gain * 0.75) {
    note = `Last run gained ${fmt.aiDelta(lastPts)} pts; gains are shrinking.`;
  }
  return [fmtGainRange(idxGain(mid * 0.7), idxGain(mid * 1.3)), `~${fmt.pct(hackEst)}`, days, note, tone];
}

export function RlRunForm({ modelId, showModelPicker = false }: { modelId?: string; showModelPicker?: boolean }) {
  const g0 = game();
  const t = g0.content.tuning.models;
  const open: string[] = useView((g) => (t?.rlMethods ?? []).filter((m) => isUnlocked(g.state, m.unlock)).map((m) => m.id), [], shallowEq).value;
  const full = useView((g) => (t ? g.state.models.queue.length >= t.maxQueue : true), []).value;
  const models = useView(
    (g) =>
      showModelPicker
        ? g.state.models.list
            .filter((m) => !m.retired)
            .toReversed()
            .flatMap((m) => [m.id, `${m.name} (${g.content.byId.areas.get(m.area)?.name ?? m.area} · AI Index ${fmt.ai(modelAiIndex(g.content, g.state.models.bench, m))})`])
        : [],
    [showModelPicker],
    shallowEq,
  ).value;
  const choices: [string, string][] = [];
  for (let i = 0; i + 1 < models.length; i += 2) choices.push([models[i]!, models[i + 1]!]);

  const [pickedModel, setPickedModel] = useState('');
  const [method, setMethod] = useState('');
  const [intensity, setIntensity] = useState('standard');

  const id = showModelPicker ? (choices.some(([mid]) => mid === pickedModel) ? pickedModel : (choices[0]?.[0] ?? '')) : (modelId ?? '');
  const pickMethod = open.includes(method) ? method : (open[0] ?? '');
  const [gainRange, hackEst, days, note, tone] = useView((g) => (id && pickMethod ? rlFuzzyPreview(g, id, pickMethod, intensity) : []), [id, pickMethod, intensity], shallowEq).value;

  if (!t || open.length === 0) return null;
  const canQueue = !full && Boolean(id) && Boolean(pickMethod);

  return (
    <div class={css['subForm']}>
      {showModelPicker && (
        <label class={css['field']}>
          <span class={css['fieldLabel']}>Base model</span>
          {choices.length > 0 ? (
            <select class={`${k['input']} ${css['nameInput']}`} value={id} onChange={(e) => setPickedModel(e.currentTarget.value)} data-testid="rl-model">
              {choices.map(([mid, label]) => (
                <option key={mid} value={mid}>
                  {label}
                </option>
              ))}
            </select>
          ) : (
            <span class={k['muted']}>Finish a pre-training run first.</span>
          )}
        </label>
      )}
      <div class={css['field']}>
        <span class={css['fieldLabel']}>Method</span>
        <fieldset class={k['seg']} aria-label="Method">
          {open.map((m) => (
            <button key={m} type="button" aria-pressed={m === pickMethod} onClick={() => setMethod(m)}>
              {t.rlMethods.find((x) => x.id === m)?.name}
            </button>
          ))}
        </fieldset>
      </div>
      <div class={css['field']}>
        <span class={css['fieldLabel']}>Intensity</span>
        <fieldset class={k['seg']} aria-label="Intensity">
          {t.intensities.map((i) => (
            <button key={i.id} type="button" aria-pressed={i.id === intensity} onClick={() => setIntensity(i.id)}>
              {i.name}
            </button>
          ))}
        </fieldset>
      </div>
      {gainRange !== undefined && (
        <dl class={`${css['preview']} ${css['previewCompact']}`} data-testid="rl-preview">
          <div>
            <dt>Expected gain</dt>
            <dd class={k['num']}>{gainRange}</dd>
          </div>
          <div>
            <dt>Est. reward hacking</dt>
            <dd class={k['num']}>{hackEst}</dd>
          </div>
          <div>
            <dt>Done in</dt>
            <dd class={k['num']}>{days}</dd>
          </div>
        </dl>
      )}
      {note && (
        <p class={css['previewNote']} data-tone={tone || undefined}>
          {tone === 'bad' && <span aria-hidden="true">▼ </span>}
          {note}
        </p>
      )}
      <div class={css['actions']}>
        <button type="button" class={`${k['btn']} ${k['primary']}`} disabled={!canQueue} onClick={() => command('models/queueRun', { kind: 'rl', model: id, method: pickMethod as RlMethod, intensity })} data-testid="queue-rl">
          Queue RL run
        </button>
      </div>
    </div>
  );
}

export function DistillRunForm({ teacherId, showModelPicker = false }: { teacherId?: string; showModelPicker?: boolean }) {
  const g0 = game();
  const t = g0.content.tuning.models;
  const unlocked = useView((g) => (t ? isUnlocked(g.state, t.gates.distill) : false), []).value;
  const full = useView((g) => (t ? g.state.models.queue.length >= t.maxQueue : true), []).value;
  const teachers = useView(
    (g) =>
      showModelPicker
        ? g.state.models.list
            .filter((m) => !m.retired && g.content.sizes.some((s) => s.distillGap !== undefined && smallerThan(s.id, m.size)))
            .toReversed()
            .flatMap((m) => [m.id, `${m.name} (${g.content.byId.sizes.get(m.size)?.name ?? m.size} · AI Index ${fmt.ai(modelAiIndex(g.content, g.state.models.bench, m))})`])
        : [],
    [showModelPicker],
    shallowEq,
  ).value;
  const teacherChoices: [string, string][] = [];
  for (let i = 0; i + 1 < teachers.length; i += 2) teacherChoices.push([teachers[i]!, teachers[i + 1]!]);

  const [pickedTeacher, setPickedTeacher] = useState('');
  const [size, setSize] = useState('');
  const [name, setName] = useState('');

  const tid = showModelPicker ? (teacherChoices.some(([mid]) => mid === pickedTeacher) ? pickedTeacher : (teacherChoices[0]?.[0] ?? '')) : (teacherId ?? '');
  const v = useView(
    (g) => {
      const m = g.state.models.list.find((x) => x.id === tid);
      if (!t || !m || !isUnlocked(g.state, t.gates.distill)) return [];
      const half = t.noise.distillSigma * 1.2816;
      return g.content.sizes
        .filter((s) => s.distillGap !== undefined && smallerThan(s.id, m.size))
        .flatMap((s) => {
          const base = distillBase(m, s.id, g.content.byId.sizes) ?? 0;
          const loIdx = capToAiIndex(g.content, g.state.models.bench, m.area, base - half, m.focus);
          const midIdx = capToAiIndex(g.content, g.state.models.bench, m.area, base, m.focus);
          const hiIdx = capToAiIndex(g.content, g.state.models.bench, m.area, base + half, m.focus);
          const range = half > 0 ? `${fmt.ai(loIdx)}–${fmt.ai(hiIdx)}, likely ${fmt.ai(midIdx)}` : fmt.ai(midIdx);
          return [s.id, s.name, range, `${m.name} ${s.name}`];
        });
    },
    [tid],
    shallowEq,
  ).value;
  const options: [string, string, string, string][] = [];
  for (let i = 0; i + 3 < v.length; i += 4) options.push([v[i]!, v[i + 1]!, v[i + 2]!, v[i + 3]!]);
  const days = useView(
    (g) => {
      const m = g.state.models.list.find((x) => x.id === tid);
      return m && t ? daysForFlop(g, t.distill.costShare * 10 ** m.base.runC) : '';
    },
    [tid],
  ).value;

  if (!t || !unlocked) return null;
  if (!showModelPicker && options.length === 0) return null;
  const pick = options.find((o) => o[0] === size) ?? options[0];
  const canQueue = !full && Boolean(tid) && Boolean(pick);
  const queue = (): void => {
    if (!pick) return;
    if (command('models/queueRun', { kind: 'distill', teacher: tid, size: pick[0] as SizeTier, ...(name.trim() ? { name: name.trim() } : {}) }).ok) setName('');
  };

  return (
    <div class={css['subForm']}>
      {showModelPicker && (
        <>
          <label class={css['field']}>
            <span class={css['fieldLabel']}>Teacher</span>
            {teacherChoices.length > 0 ? (
              <select class={`${k['input']} ${css['nameInput']}`} value={tid} onChange={(e) => setPickedTeacher(e.currentTarget.value)} data-testid="distill-teacher">
                {teacherChoices.map(([mid, label]) => (
                  <option key={mid} value={mid}>
                    {label}
                  </option>
                ))}
              </select>
            ) : (
              <span class={k['muted']}>Train a Mini or larger model first.</span>
            )}
          </label>
          <label class={css['field']}>
            <span class={css['fieldLabel']}>Name</span>
            <input
              class={`${k['input']} ${css['nameInput']}`}
              value={name}
              maxLength={MAX_MODEL_NAME}
              placeholder={pick?.[3] ?? 'Student name'}
              autocomplete="off"
              spellcheck={false}
              onInput={(e) => setName(e.currentTarget.value)}
              data-testid="distill-name"
            />
          </label>
        </>
      )}
      {pick && (
        <>
          <div class={css['field']}>
            <span class={css['fieldLabel']}>Student size</span>
            <fieldset class={k['seg']} aria-label="Student size">
              {options.map(([sid, label]) => (
                <button key={sid} type="button" aria-pressed={sid === pick[0]} onClick={() => setSize(sid)}>
                  {label}
                </button>
              ))}
            </fieldset>
          </div>
          <dl class={css['preview']} data-testid="distill-preview">
            <div>
              <dt>Student AI Index</dt>
              <dd class={k['num']}>{pick[2]}</dd>
            </div>
            <div>
              <dt>Done in</dt>
              <dd class={k['num']}>{days}</dd>
            </div>
          </dl>
          <p class={css['previewNote']}>Cheaper and faster to serve than the teacher.</p>
        </>
      )}
      <div class={css['actions']}>
        <button type="button" class={`${k['btn']} ${showModelPicker ? k['primary'] : ''}`} disabled={!canQueue} onClick={queue} data-testid="queue-distill">
          Queue distillation
        </button>
      </div>
    </div>
  );
}
