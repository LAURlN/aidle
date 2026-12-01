/**
 * Plan the next training run (GDD §3.7 Training config): Pre-train, plus
 * Post-train (RL) and Distil once unlocked. Always shows every area (with
 * lock glyphs and data-driven requirements on locked ones) and shows a fuzzy
 * C range on the pre-train preview. [NEON] copy is placeholder.
 */
import { useState } from 'preact/hooks';
import { simSecForDays, yearAtDay } from '#engine/core/calendar.ts';
import { unlockRequirement } from '#engine/core/cond.ts';
import type { AreaId, SizeTier } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { capToAiIndex } from '#engine/systems/models/bench.ts';
import { ablationKeep, baseCapability, dataHave, dataNeed, dataPenalty, normaliseFocus, pretrainBand, runC, SEC_PER_DAY, worldAt } from '#engine/systems/models/formula.ts';
import { defaultModelName, MAX_MODEL_NAME, nextModelNumber, openAreas, openLengths, type QueueRun } from '#engine/systems/models/index.ts';
import { clampParamsB, formatParamsB, MAX_PARAMS_B, MIN_PARAMS_B, modelTokenEfficiency, PRESET_PARAMS_B, sizeProfile } from '#engine/systems/models/params.ts';
import { areaRefPrice, estimatedModelPrice, PRICE_CLASS_LABEL, priceClassOf } from '#engine/systems/models/pricing.ts';
import { ratePerJob, trainCompute } from '#engine/systems/models/training.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import { Icon } from '#ui/kit/Icon.tsx';
import k from '#ui/kit/kit.module.css';
import { defaultFocusForArea, FocusPicker } from './FocusPicker.tsx';
import { DistillRunForm, RlRunForm } from './PostTrainForm.tsx';
import css from './training.module.css';

type RunKind = 'pretrain' | 'rl' | 'distill';

interface Cfg {
  area: string;
  size: string;
  paramsB: number;
  focus: Record<string, number>;
  days: number;
  yolo: boolean;
}

const rangeAi = (lo: number, mid: number, hi: number): string => `${lo.toFixed(1)}–${hi.toFixed(1)}, likely ${mid.toFixed(1)}`;

/** [forecast AI Index range, data text, data short (0/1), ETA, bar text, compute text, est. price text, serve/tok eff text]. */
export function pretrainPreview(g: Game, cfg: Cfg): string[] {
  const t = g.content.tuning.models;
  if (!t) return [];
  const area = g.content.byId.areas.get(cfg.area);
  const tc = trainCompute({ stat: (s) => g.stat(s), state: g.state, content: g.content }, t);
  const rate = ratePerJob(tc, 1);
  const sp = sizeProfile(cfg.size, cfg.paramsB, g.content.byId.sizes);
  const effDays = Math.max(1, Math.round(cfg.days * sp.timeMult));
  const F = rate * effDays * SEC_PER_DAY;
  const algo = g.stat(`algo.eff.${cfg.area}`) || 1;
  const quality = area?.data ? g.stat('data.quality') || 1 : 1;
  const need = area?.data ? dataNeed(t, F, sp.dataMult) : 0;
  const fresh = g.state.resources[t.freshData] ?? 0;
  const reused = g.state.resources[t.reusedData] ?? 0;
  const have = dataHave(t, fresh, reused);
  const c = runC(F, ablationKeep(t, cfg.yolo), algo, quality, dataPenalty(t, need, have));
  const band = pretrainBand(t, cfg.yolo);
  // The job starts after whatever is queued ahead of it.
  const wait = g.state.models.queue.reduce((d, j) => d + Math.max(0, j.startDay >= 0 ? j.endDay - g.state.time.day : j.days), 0);
  const endDay = g.state.time.day + wait + effDays;
  const sec = simSecForDays(wait + effDays, g.state.time.era, g.content.pacing.calendar) / g.state.clock.speed;
  const w = g.content.byId.worldStandard.get(cfg.area);
  const bar = w ? worldAt(w.points, yearAtDay(endDay, g.content.pacing.calendar)) : 0;
  const cap = baseCapability(c, cfg.size, g.content.byId.sizes, cfg.paramsB);
  const focusOpen = isUnlocked(g.state, t.gates.focus ?? t.gates.sizesFocus);
  const normFocus = focusOpen ? (normaliseFocus(cfg.focus) ?? undefined) : undefined;
  const areaId = cfg.area as AreaId;
  const loIdx = capToAiIndex(g.content, g.state.models.bench, areaId, cap + band.low, normFocus);
  const midIdx = capToAiIndex(g.content, g.state.models.bench, areaId, cap, normFocus);
  const hiIdx = capToAiIndex(g.content, g.state.models.bench, areaId, cap + band.high, normFocus);
  const barIdx = bar > 0 ? capToAiIndex(g.content, g.state.models.bench, areaId, bar) : 0;
  const refPrice = areaRefPrice(g.content, cfg.area);
  const estPrice = estimatedModelPrice(g.content, cfg.area, cfg.size, cfg.focus, g.stat('serve.eff') || 1, cfg.paramsB);
  const tokEff = modelTokenEfficiency(cfg.size, cfg.paramsB, normFocus?.['speed'] ?? 0, g.stat('token.eff') || 1, g.content.byId.sizes);
  const taskPrice = estPrice / tokEff;
  const tier = PRICE_CLASS_LABEL[priceClassOf(taskPrice, refPrice)];
  const etaText = effDays !== cfg.days ? `${fmt.duration(Math.ceil(sec))} (${effDays} d)` : fmt.duration(Math.ceil(sec));
  return [
    F > 0 ? rangeAi(loIdx, midIdx, hiIdx) : '—',
    area?.data ? `${fmt.unit('tokens', have)} of ${fmt.unit('tokens', need)}` : 'public sets',
    need > have ? '1' : '',
    etaText,
    bar > 0 ? `${fmt.ai(barIdx)} (${fmt.aiDelta(midIdx - barIdx)})` : '—',
    fmt.unit('flopsRate', rate),
    `~${fmt.unit('money', taskPrice)}/task · ${tier}`,
    `${fmt.mult(sp.serveCost)} serve · ${fmt.mult(tokEff)} tok eff`,
  ];
}

function Seg<T extends string | number>({ label, options, value, onPick, testId }: { label: string; options: { id: T; name: string; disabled?: boolean; locked?: boolean; ariaLabel?: string }[]; value: T; onPick: (v: T) => void; testId?: string }) {
  return (
    <div class={css['field']}>
      <span class={css['fieldLabel']} id={`seg-${label}`}>
        {label}
      </span>
      <fieldset class={k['seg']} aria-labelledby={`seg-${label}`} data-testid={testId}>
        {options.map((o) => (
          <button key={String(o.id)} type="button" disabled={o.disabled} aria-pressed={!o.disabled && o.id === value} aria-label={o.ariaLabel} onClick={() => !o.disabled && onPick(o.id)}>
            {o.locked && <Icon name="lock" size={13} />}
            {o.name}
          </button>
        ))}
      </fieldset>
    </div>
  );
}

export function RunConfig() {
  const g0 = game();
  const t = g0.content.tuning.models;
  const open = useView(
    (g) => {
      if (!t) return [];
      const rl = t.rlMethods.some((m) => isUnlocked(g.state, m.unlock)) ? '1' : '';
      const dist = isUnlocked(g.state, t.gates.distill) ? '1' : '';
      const focus = isUnlocked(g.state, t.gates.focus ?? t.gates.sizesFocus) ? '1' : '';
      return [isUnlocked(g.state, t.gates.sizesFocus) ? '1' : '', focus, String(g.state.models.queue.length), String(t.maxQueue), g.state.models.hasLast ? '1' : '', rl, dist, ...openAreas(g), '|', ...openLengths(g, t).map(String)];
    },
    [],
    shallowEq,
  ).value;
  const [free, focusOpen, queued, max, hasLast, rlOpen, distillOpen, ...rest] = open;
  const bar = rest.indexOf('|');
  const areas = rest.slice(0, bar);
  const lengths = rest.slice(bar + 1).map(Number);

  const [kind, setKind] = useState<RunKind>('pretrain');
  const [cfg, setCfg] = useState<Cfg>(() => ({ area: 'vision', size: 'pro', paramsB: 0, focus: defaultFocusForArea('vision', g0.content), days: 7, yolo: false }));
  const [paramsInput, setParamsInput] = useState('');
  const [name, setName] = useState('');

  const availableKinds: { id: RunKind; name: string }[] = [{ id: 'pretrain', name: 'Pre-train' }];
  if (rlOpen) availableKinds.push({ id: 'rl', name: 'Post-train (RL)' });
  if (distillOpen) availableKinds.push({ id: 'distill', name: 'Distil' });
  const activeKind: RunKind = availableKinds.some((x) => x.id === kind) ? kind : 'pretrain';

  const area = areas.includes(cfg.area) ? cfg.area : (areas[0] ?? 'vision');
  const days = lengths.includes(cfg.days) ? cfg.days : (lengths[0] ?? 7);
  const live: Cfg = { ...cfg, area, days, size: free ? cfg.size : 'pro', paramsB: free ? cfg.paramsB : 0 };
  const [aiForecast, data, short, eta, barText, rate, estPriceText, serveCostText] = useView((g) => pretrainPreview(g, live), [JSON.stringify(live)], shallowEq).value;
  const fallback = useView((g) => defaultModelName(g.content.byId.areas.get(area)?.name ?? area, nextModelNumber(g.state.models, area)), [area]).value;
  if (!t) return null;

  const set = (patch: Partial<Cfg>): void => setCfg({ ...live, ...patch });
  const pickArea = (nextArea: string): void => set({ area: nextArea, focus: defaultFocusForArea(nextArea, g0.content) });
  const full = Number(queued) >= Number(max);
  const queue = (): void => {
    const p: QueueRun = {
      kind: 'pretrain',
      area: live.area as AreaId,
      days: live.days,
      yolo: live.yolo,
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(free ? { size: live.size as SizeTier } : {}),
      ...(free && live.paramsB > 0 ? { paramsB: live.paramsB } : {}),
      ...(focusOpen ? { focus: live.focus } : {}),
    };
    if (command('models/queueRun', p).ok) setName('');
  };

  const areaOptions: { id: string; name: string; disabled: boolean; locked: boolean; ariaLabel?: string }[] = g0.content.areas.map((a) => {
    const locked = !areas.includes(a.id);
    const req = locked ? unlockRequirement(a.unlock, g0.content) : '';
    return { id: a.id, name: a.name, disabled: locked, locked, ariaLabel: locked ? `${a.name}: needs ${req || 'unlock'}` : undefined };
  });
  const lockedAreas = g0.content.areas
    .filter((a) => !areas.includes(a.id))
    .map((a) => ({ id: a.id, name: a.name, req: unlockRequirement(a.unlock, g0.content) }));

  return (
    <section class={`${k['card']} ${css['config']}`} aria-label="Plan a run">
      <div class={k['cardHead']}>
        <h3>Plan a run</h3>
        <span class={k['muted']}>
          {queued} / {max} queued
        </span>
      </div>
      <div class={css['configBody']}>
        {availableKinds.length > 1 && <Seg label="Run type" options={availableKinds} value={activeKind} onPick={setKind} testId="run-kind" />}
        {activeKind === 'rl' && <RlRunForm showModelPicker />}
        {activeKind === 'distill' && <DistillRunForm showModelPicker />}
        {activeKind === 'pretrain' && (
          <>
            <label class={css['field']}>
              <span class={css['fieldLabel']}>Name</span>
              <input
                class={`${k['input']} ${css['nameInput']}`}
                value={name}
                maxLength={MAX_MODEL_NAME}
                placeholder={fallback}
                autocomplete="off"
                spellcheck={false}
                onInput={(e) => setName(e.currentTarget.value)}
                data-testid="run-name"
              />
            </label>
            <div class={css['areaGroup']}>
              <Seg label="Area" options={areaOptions} value={area} onPick={pickArea} testId="run-area" />
              {lockedAreas.length > 0 && (
                <ul class={css['lockHints']} data-testid="area-locks">
                  {lockedAreas.map((a) => (
                    <li key={a.id}>
                      <Icon name="lock" size={12} />
                      <span>
                        {a.name}: needs {a.req}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {free && (
              <>
                <Seg
                  label="Size"
                  options={g0.content.sizes.map((s) => ({ id: s.id as string, name: `${s.name} ${formatParamsB(PRESET_PARAMS_B[s.id] ?? 70)}` }))}
                  value={live.paramsB > 0 ? '' : live.size}
                  onPick={(s) => {
                    setParamsInput('');
                    set({ size: s, paramsB: 0 });
                  }}
                  testId="run-size"
                />
                <label class={css['field']}>
                  <span class={css['fieldLabel']}>Params (B)</span>
                  <input
                    class={`${k['input']} ${css['paramInput']}`}
                    type="number"
                    min={MIN_PARAMS_B}
                    max={MAX_PARAMS_B}
                    step="any"
                    value={paramsInput}
                    placeholder={`Preset (${formatParamsB(PRESET_PARAMS_B[live.size as SizeTier] ?? 70)})`}
                    onInput={(e) => {
                      const raw = e.currentTarget.value;
                      setParamsInput(raw);
                      const num = Number(raw);
                      set({ paramsB: raw.trim() !== '' && num > 0 ? clampParamsB(num) : 0 });
                    }}
                    data-testid="run-params"
                  />
                  <span class={k['muted']}>
                    {live.paramsB > 0
                      ? `${formatParamsB(live.paramsB)} · ${fmt.mult(sizeProfile(live.size, live.paramsB, g0.content.byId.sizes).timeMult)} time (max 2T)`
                      : 'Optional custom count (0.001B = 1M up to 2000B = 2T)'}
                  </span>
                </label>
              </>
            )}
            <Seg label="Length" options={lengths.map((d) => ({ id: d, name: `${d} d` }))} value={days} onPick={(d) => set({ days: d })} />
            {focusOpen && <FocusPicker area={area} content={g0.content} focus={live.focus} onChange={(nextFocus) => set({ focus: nextFocus })} />}
            <label class={css['yolo']}>
              <input type="checkbox" checked={live.yolo} onChange={(e) => set({ yolo: e.currentTarget.checked })} />
              <span>
                YOLO <span class={k['muted']}>skip the ablations: +{Math.round((1 / (1 - t.ablationShare) - 1) * 100)}% effective compute, wider spread, more loss spikes</span>
              </span>
            </label>
            <dl class={css['preview']} data-testid="pretrain-preview">
              <div>
                <dt>Forecast AI Index</dt>
                <dd class={k['num']}>{aiForecast}</dd>
              </div>
              <div>
                <dt>World bar at end</dt>
                <dd class={k['num']}>{barText}</dd>
              </div>
              <div>
                <dt>Data</dt>
                <dd data-tone={short ? 'bad' : undefined}>
                  {short && <span aria-hidden="true">▼ </span>}
                  {data}
                </dd>
              </div>
              <div>
                <dt>Compute</dt>
                <dd class={k['num']}>{rate}</dd>
              </div>
              <div>
                <dt>Est. task price</dt>
                <dd class={k['num']}>{estPriceText}</dd>
              </div>
              <div>
                <dt>Serve / Tok eff</dt>
                <dd class={k['num']}>{serveCostText}</dd>
              </div>
              <div>
                <dt>Done in</dt>
                <dd class={k['num']}>{eta}</dd>
              </div>
            </dl>
            <div class={css['actions']}>
              <button type="button" class={`${k['btn']} ${k['primary']}`} disabled={full} onClick={queue} data-testid="queue-run">
                Queue run
              </button>
              {hasLast && (
                <button type="button" class={k['btn']} disabled={full} onClick={() => command('models/repeatLast', {})}>
                  Repeat last
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
