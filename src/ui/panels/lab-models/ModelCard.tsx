/**
 * A model card (GDD §3.7 Portfolio): before RL unlocks, shows only the model's
 * base/benchmark info. Once RL is unlocked, shows the base plus each RL layer
 * on a fixed visual scale (never revealing the hidden ceiling), with reward
 * hacking marked inside each layer.
 */
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { capToAiIndex, modelAiIndex, modelContender } from '#engine/systems/models/bench.ts';
import { realCap } from '#engine/systems/models/formula.ts';
import { modelTokenEfficiency, sizeProfile } from '#engine/systems/models/params.ts';
import { areaRefPrice, effectiveModelPrice, PRICE_CLASS_LABEL, priceClassOf } from '#engine/systems/models/pricing.ts';
import { modelStandings } from '#engine/systems/models/standing.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import { select } from '#ui/app/ui-state.ts';
import k from '#ui/kit/kit.module.css';
import css from './models.module.css';

/** Share of the bar the base takes; RL layers fill the rest on a fixed C scale (never leaking headroom). */
const BASE_SHARE = 0.34;
const VISUAL_RL_SPAN = 1.8;

/**
 * [name, kind line, aiIndex, realAiIndex, bar gap text, gap sign, layer count, retired, baseAi text, rlGain text, showRl (0/1), price text, serve text, standingTier, standingText, …layers as method name, gain, hack share].
 * Flat primitives so the view only re-renders when something shown changes.
 */
export function cardView(g: Game, id: string): (string | number)[] {
  const m = g.state.models.list.find((x) => x.id === id);
  if (!m) return [];
  const area = g.content.byId.areas.get(m.area)?.name ?? m.area;
  const sp = sizeProfile(m.size, m.paramsB ?? 0, g.content.byId.sizes);
  const teacher = m.teacher ? g.state.models.list.find((x) => x.id === m.teacher)?.name : undefined;
  const kind = `${area} · ${sp.label}${teacher ? ` · from ${teacher}` : ''}`; // [NEON]
  const methods = g.content.tuning.models?.rlMethods ?? [];
  const ai = modelAiIndex(g.content, g.state.models.bench, m);
  const extra = modelContender(m, methods).extra;
  const realAi = capToAiIndex(g.content, g.state.models.bench, m.area, realCap(m), m.focus, extra);
  const baseAi = capToAiIndex(g.content, g.state.models.bench, m.area, m.base.cap, m.focus);
  const bar = g.stat(`bar.${m.area}`);
  const barAi = Number.isFinite(bar) && bar > 0 ? capToAiIndex(g.content, g.state.models.bench, m.area, bar) : Number.NaN;
  const gap = Number.isFinite(barAi) ? ai - barAi : Number.NaN;
  const rlOpen = methods.some((x) => isUnlocked(g.state, x.unlock));
  const showRl = rlOpen || m.post.length > 0 ? 1 : 0;
  const totalGain = ai - baseAi;
  const refPrice = areaRefPrice(g.content, m.area);
  const serveEff = g.stat('serve.eff') || 1;
  const labTokEff = g.content.byId.stats.has('token.eff') ? g.stat('token.eff') || 1 : 1;
  const { price, estimated } = effectiveModelPrice(g.content, m, g.state.models, serveEff);
  const tokEff = modelTokenEfficiency(m.size, m.paramsB ?? 0, m.focus['speed'] ?? 0, labTokEff, g.content.byId.sizes);
  const taskPrice = price / tokEff;
  const tier = PRICE_CLASS_LABEL[priceClassOf(taskPrice, refPrice)];
  const priceText = `${tier} · ${estimated ? '~' : ''}${fmt.unit('money', price)}/M${tokEff !== 1 ? ` (${fmt.unit('money', taskPrice)}/task)` : ''}`;
  const serveText = `${fmt.mult(sp.serveCost)} serve${tokEff !== 1 ? ` · ${fmt.mult(tokEff)} tok eff` : ''}`;
  let standingTier = '';
  let standingText = '';
  if (!m.retired) {
    const st = modelStandings(g.content, g.state, g.state.models, serveEff, labTokEff).get(m.id);
    if (st) {
      standingTier = st.tier;
      const prefix = m.internal ? 'Preview: ' : '';
      if (st.tier === 'world_top') standingText = `${prefix}♛ #1 worldwide · ${st.worldLists.slice(0, 3).join(' · ')}`;
      else if (st.tier === 'lab_top') standingText = `${prefix}★ Best in your lab · ${st.labLists.slice(0, 3).join(' · ')}`;
      else if (st.tier === 'outclassed') standingText = `▼ Outclassed by ${st.outclassedBy}${st.inUse ? ' (in use)' : ''}`;
      else standingText = `${prefix}Not #1 in any category`;
    }
  }
  const ageDays = m.internal && !m.retired ? Math.max(0, Math.floor(g.state.time.day - m.day)) : 0;
  const layers = showRl ? m.post.flatMap((r) => [methods.find((x) => x.id === r.method)?.name ?? r.method, r.gain, r.gain > 0 ? r.rewardHack / r.gain : 0]) : [];
  return [
    m.name,
    kind,
    fmt.ai(ai),
    fmt.ai(realAi),
    Number.isNaN(gap) ? '' : fmt.aiDelta(gap),
    Math.sign(gap) || 0,
    m.post.length,
    m.retired ? 1 : m.internal ? 2 : 0,
    fmt.ai(baseAi),
    totalGain >= 0.05 ? fmt.aiDelta(totalGain) : '',
    showRl,
    priceText,
    serveText,
    standingTier,
    standingText,
    ageDays,
    ...layers,
  ];
}

/** Stacked base + RL bar on a fixed visual scale (never hints at the hidden ceiling). */
export function StackBar({ layers, label }: { layers: { name: string; gain: number; hack: number }[]; label: string }) {
  const total = layers.reduce((s, l) => s + l.gain, 0);
  const span = Math.max(VISUAL_RL_SPAN, total);
  const spans = layers.reduce<{ left: number; w: number; hack: number }[]>((out, l) => {
    const left = out.length > 0 ? out[out.length - 1]!.left + out[out.length - 1]!.w : BASE_SHARE;
    out.push({ left, w: Math.max(0, Math.min(1 - left, (l.gain / span) * (1 - BASE_SHARE))), hack: l.hack });
    return out;
  }, []);
  const p = (x: number): string => `${(x * 100).toFixed(2)}%`;
  return (
    <span class={css['stackWrap']}>
      <svg class={css['stack']} role="img" aria-label={label}>
        <rect class={css['track']} x="0" y="0" width="100%" height="100%" rx="4" />
        <rect class={css['base']} x="0" y="0" width={p(BASE_SHARE)} height="100%" />
        <text class={css['baseText']} x="6" y="50%" dominant-baseline="central">
          base
        </text>
        {spans.map((s, i) => (
          <g key={i}>
            <rect class={css['layer']} data-alt={i % 2 === 1 || undefined} x={p(s.left)} y="0" width={p(s.w)} height="100%" />
            {s.hack > 0 && <rect class={css['hack']} x={p(s.left + s.w * (1 - s.hack))} y="0" width={p(s.w * s.hack)} height="100%" />}
          </g>
        ))}
      </svg>
    </span>
  );
}

export function ModelCard({ id, interactive = true }: { id: string; interactive?: boolean }) {
  const v = useView((g) => cardView(g, id), [id], shallowEq).value;
  if (v.length === 0) return null;
  const [name, kind, bench, real, gapText, gapSign, count, retired, capText, rlGainText, showRl, priceText, serveText, standingTier, standingText, ageDays, ...rest] = v as [
    string,
    string,
    string,
    string,
    string,
    number,
    number,
    number,
    string,
    string,
    number,
    string,
    string,
    string,
    string,
    number,
    ...(string | number)[],
  ];
  const layers: { name: string; gain: number; hack: number }[] = [];
  for (let i = 0; i + 2 < rest.length; i += 3) layers.push({ name: String(rest[i]), gain: Number(rest[i + 1]), hack: Number(rest[i + 2]) });
  const summary = showRl ? `${name}: base ${capText}, ${count} RL ${count === 1 ? 'layer' : 'layers'}, AI Index ${bench}.` : `${name}: AI Index ${bench}.`;
  const ageLabel = ageDays >= 60 ? ` · ${Math.floor(ageDays / 30)} mo` : ageDays >= 30 ? ' · 1 mo' : '';
  const body = (
    <>
      <span class={css['title']}>
        <b>{name}</b>
        {retired === 1 && <span class={css['tag']}>retired</span>}
        {retired === 2 && (
          <span class={css['tagInternal']} data-stale={ageDays >= 60 || undefined} data-testid="internal-badge">
            UNRELEASED{ageLabel}
          </span>
        )}
      </span>
      <span class={css['kind']}>{kind}</span>
      {retired === 2 && (
        <span class={css['internalNote']}>
          Internal only — off public leaderboards. Tap to release, keep internal, or retire.
        </span>
      )}
      {standingText && (
        <span class={css['banner']} data-standing={standingTier}>
          {standingText}
        </span>
      )}
      {showRl === 1 && (
        <>
          <StackBar layers={layers} label={summary} />
          <span class={css['scale']}>
            <span>
              base <b class={k['num']}>{capText}</b>
            </span>
            {rlGainText && (
              <span>
                RL <b class={k['num']}>{rlGainText}</b>
              </span>
            )}
          </span>
        </>
      )}
      <span class={css['chips']}>
        <span class={css['chip']}>
          AI Index <b class={k['num']}>{bench}</b>
        </span>
        {showRl === 1 && real !== bench && (
          <span class={css['chip']}>
            real <b class={k['num']}>{real}</b>
          </span>
        )}
        {gapText && (
          <span class={css['chip']} data-tone={gapSign > 0 ? 'good' : gapSign < 0 ? 'bad' : undefined}>
            <span aria-hidden="true">{gapSign > 0 ? '▲' : gapSign < 0 ? '▼' : '='} </span>
            {gapText} vs bar
          </span>
        )}
        <span class={css['chip']}>{priceText}</span>
        <span class={css['chip']}>{serveText}</span>
        {showRl === 1 && <span class={css['chip']}>{count === 0 ? 'no RL yet' : `${count} RL ${count === 1 ? 'run' : 'runs'}`}</span>}
      </span>
    </>
  );
  return interactive ? (
    <button
      type="button"
      class={`${k['card']} ${css['card']}`}
      data-internal={retired === 2 || undefined}
      onClick={() => select({ kind: 'model', id })}
      aria-label={`${name}: details`}
      data-testid={`model-${id}`}
    >
      {body}
    </button>
  ) : (
    <div class={`${k['card']} ${css['card']}`} data-internal={retired === 2 || undefined}>
      {body}
    </div>
  );
}
