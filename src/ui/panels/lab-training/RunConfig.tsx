/**
 * Plan the next pre-training run (GDD §3.7 Training config): area, size and
 * focus (once `sizes_focus` opens), length and YOLO, with a preview of the
 * forecast C, data need vs. have, ETA and the bar at the ETA. [NEON] copy.
 */
import { useState } from 'preact/hooks';
import { simSecForDays, yearAtDay } from '#engine/core/calendar.ts';
import type { AreaId, SizeTier } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { ablationKeep, baseCapability, dataHave, dataNeed, dataPenalty, runC, SEC_PER_DAY, worldAt } from '#engine/systems/models/formula.ts';
import { defaultModelName, MAX_MODEL_NAME, nextModelNumber, openAreas, openLengths, type QueueRun } from '#engine/systems/models/index.ts';
import { ratePerJob, trainCompute } from '#engine/systems/models/training.ts';
import { command } from '#ui/bridge/command.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { game, shallowEq, useView } from '#ui/bridge/session.ts';
import k from '#ui/kit/kit.module.css';
import css from './training.module.css';

interface Cfg {
  area: string;
  size: string;
  focus: Record<string, number>;
  days: number;
  yolo: boolean;
}

/** [forecast C, capability, data text, data short (0/1), ETA, bar text, compute text]. */
function preview(g: Game, cfg: Cfg): string[] {
  const t = g.content.tuning.models;
  if (!t) return [];
  const area = g.content.byId.areas.get(cfg.area);
  const tc = trainCompute({ stat: (s) => g.stat(s), state: g.state, content: g.content }, t);
  const rate = ratePerJob(tc, 1);
  const F = rate * cfg.days * SEC_PER_DAY;
  const algo = g.stat(`algo.eff.${cfg.area}`) || 1;
  const quality = area?.data ? g.stat('data.quality') || 1 : 1;
  const size = g.content.byId.sizes.get(cfg.size);
  const need = area?.data ? dataNeed(t, F, size?.dataMult ?? 1) : 0;
  const fresh = g.state.resources[t.freshData] ?? 0;
  const reused = g.state.resources[t.reusedData] ?? 0;
  const have = dataHave(t, fresh, reused);
  const c = runC(F, ablationKeep(t, cfg.yolo), algo, quality, dataPenalty(t, need, have));
  // The job starts after whatever is queued ahead of it.
  const wait = g.state.models.queue.reduce((d, j) => d + Math.max(0, j.startDay >= 0 ? j.endDay - g.state.time.day : j.days), 0);
  const endDay = g.state.time.day + wait + cfg.days;
  const sec = simSecForDays(wait + cfg.days, g.state.time.era, g.content.pacing.calendar) / g.state.clock.speed;
  const w = g.content.byId.worldStandard.get(cfg.area);
  const bar = w ? worldAt(w.points, yearAtDay(endDay, g.content.pacing.calendar)) : 0;
  const cap = baseCapability(c, cfg.size, g.content.byId.sizes);
  return [
    F > 0 ? fmt.c(c) : '—',
    F > 0 ? fmt.c(cap) : '—',
    area?.data ? `${fmt.unit('tokens', have)} of ${fmt.unit('tokens', need)}` : 'public sets, none needed',
    need > have ? '1' : '',
    fmt.duration(Math.ceil(sec)),
    bar > 0 ? `${fmt.c(bar)} (${fmt.cDelta(cap - bar)})` : '—',
    fmt.unit('flopsRate', rate),
  ];
}

function Seg<T extends string | number>({ label, options, value, onPick }: { label: string; options: { id: T; name: string }[]; value: T; onPick: (v: T) => void }) {
  return (
    <div class={css['field']}>
      <span class={css['fieldLabel']} id={`seg-${label}`}>
        {label}
      </span>
      <fieldset class={k['seg']} aria-labelledby={`seg-${label}`}>
        {options.map((o) => (
          <button key={String(o.id)} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>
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
      return [isUnlocked(g.state, t.gates.sizesFocus) ? '1' : '', String(g.state.models.queue.length), String(t.maxQueue), g.state.models.hasLast ? '1' : '', ...openAreas(g), '|', ...openLengths(g, t).map(String)];
    },
    [],
    shallowEq,
  ).value;
  const [free, queued, max, hasLast, ...rest] = open;
  const bar = rest.indexOf('|');
  const areas = rest.slice(0, bar);
  const lengths = rest.slice(bar + 1).map(Number);
  const [cfg, setCfg] = useState<Cfg>(() => ({ area: 'vision', size: 'pro', focus: Object.fromEntries(g0.content.focus.map((f) => [f.id, 1])), days: 7, yolo: false }));
  const [name, setName] = useState('');
  const area = areas.includes(cfg.area) ? cfg.area : (areas[0] ?? 'vision');
  const days = lengths.includes(cfg.days) ? cfg.days : (lengths[0] ?? 7);
  const live: Cfg = { ...cfg, area, days, size: free ? cfg.size : 'pro' };
  const [fc, cap, data, short, eta, barText, rate] = useView((g) => preview(g, live), [JSON.stringify(live)], shallowEq).value;
  const fallback = useView((g) => defaultModelName(g.content.byId.areas.get(area)?.name ?? area, nextModelNumber(g.state.models, area)), [area]).value;
  if (!t) return null;
  const set = (patch: Partial<Cfg>): void => setCfg({ ...live, ...patch });
  const full = Number(queued) >= Number(max);
  const queue = (): void => {
    const p: QueueRun = { kind: 'pretrain', area: live.area as AreaId, days: live.days, yolo: live.yolo, ...(name.trim() ? { name: name.trim() } : {}), ...(free ? { size: live.size as SizeTier, focus: live.focus } : {}) };
    if (command('models/queueRun', p).ok) setName('');
  };

  return (
    <section class={`${k['card']} ${css['config']}`} aria-label="Plan a run">
      <div class={k['cardHead']}>
        <h3>Plan a run</h3>
        <span class={k['muted']}>
          {queued} / {max} queued
        </span>
      </div>
      <div class={css['configBody']}>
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
        {areas.length > 1 && <Seg label="Area" options={areas.map((a) => ({ id: a, name: g0.content.byId.areas.get(a)?.name ?? a }))} value={area} onPick={(a) => set({ area: a })} />}
        {free && <Seg label="Size" options={g0.content.sizes.map((s) => ({ id: s.id as string, name: s.name }))} value={live.size} onPick={(s) => set({ size: s })} />}
        <Seg label="Length" options={lengths.map((d) => ({ id: d, name: `${d} d` }))} value={days} onPick={(d) => set({ days: d })} />
        {free && (
          <fieldset class={css['focus']}>
            <legend class={css['fieldLabel']}>Focus</legend>
            {g0.content.focus.map((f) => (
              <label key={f.id}>
                <span>{f.name}</span>
                <input type="range" min={0} max={4} step={1} value={live.focus[f.id] ?? 0} onInput={(e) => set({ focus: { ...live.focus, [f.id]: Number(e.currentTarget.value) } })} />
                <span class={k['num']}>{live.focus[f.id] ?? 0}</span>
              </label>
            ))}
          </fieldset>
        )}
        <label class={css['yolo']}>
          <input type="checkbox" checked={live.yolo} onChange={(e) => set({ yolo: e.currentTarget.checked })} />
          <span>
            YOLO <span class={k['muted']}>skip the ablations: +{fmt.c(Math.log10(1 / (1 - t.ablationShare)))} C, more loss spikes</span>
          </span>
        </label>
        <dl class={css['preview']}>
          <div>
            <dt>Forecast C</dt>
            <dd class={k['num']}>{fc}</dd>
          </div>
          <div>
            <dt>Capability</dt>
            <dd class={k['num']}>{cap}</dd>
          </div>
          <div>
            <dt>Bar at the end</dt>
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
      </div>
    </section>
  );
}
