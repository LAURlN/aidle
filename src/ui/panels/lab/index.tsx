/**
 * Lab hub panels (demo content). Panel metadata (hub, order, unlock) lives in
 * content; this file only maps panel ids to components.
 */
import { capability, labC } from '#engine/systems/models/formula.ts';
import { utilization } from '#engine/systems/compute/index.ts';
import { fmt } from '#ui/bridge/fmt.ts';
import { shallowEq, useView } from '#ui/bridge/session.ts';
import { ActionButton } from '#ui/kit/ActionButton.tsx';
import { BuyList } from '#ui/kit/BuyList.tsx';
import k from '#ui/kit/kit.module.css';
import { Meter } from '#ui/kit/Meter.tsx';
import { StatTile, ValueTile } from '#ui/kit/StatTile.tsx';
import type { PanelComponents } from '../types.ts';
import css from '../panels.module.css';

function Training() {
  return (
    <>
      <section class={`${k['card']} ${css['hero']}`} aria-label="Experiments">
        <ActionButton id="run_experiment" />
        <div class={css['tiles']}>
          <StatTile stat="insight.rate" label="Insight" rate />
          <StatTile stat="experiment.yield" />
        </div>
      </section>
      <BuyList panel="lab_training" title="Lab" />
    </>
  );
}

function Split() {
  const flat = useView(
    (g) =>
      utilization(g.state.compute, g.content, (s) => g.stat(s)).flatMap((u) => [
        g.content.split.find((d) => d.id === u.slice)?.name ?? u.slice,
        fmt.unit('flopsRate', u.allocated),
        fmt.pct(u.utilization),
        u.utilization.toFixed(2),
      ]),
    [],
    shallowEq,
  ).value;
  const rows: string[][] = [];
  for (let i = 0; i + 3 < flat.length; i += 4) rows.push(flat.slice(i, i + 4));
  return (
    <section class={k['card']} aria-label="The Split">
      <div class={k['cardHead']}>
        <h3>The Split</h3>
        <span class={k['muted']}>used ÷ allocated</span>
      </div>
      <ul class={css['split']}>
        {rows.map(([name, alloc, pct, value]) => (
          <li key={name}>
            <span>{name}</span>
            <span class={k['num']}>{alloc}</span>
            <Meter value={Number(value)} label={`${name} utilization`} />
            <span class={k['num']}>{pct}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Frontier() {
  const [c, count] = useView((g) => [labC(g.state.models.list), g.state.models.list.length], [], shallowEq).value;
  return (
    <>
      <section class={`${k['card']} ${css['hero']}`} aria-label="Frontier">
        <div class={css['tiles']}>
          <ValueTile label="Lab C (best pre-training run)" value={c && c > 0 ? `C ${c.toFixed(1)}` : 'C —'} />
          <ValueTile label="Models" value={String(count)} />
          <StatTile stat="compute.flops" label="Compute" />
        </div>
        <p class={css['note']}>Placeholder: the frontier chart (the hero visual) arrives in M1.</p>
      </section>
      <Split />
    </>
  );
}

function Models() {
  const rows = useView(
    (g) => {
      const sizes = g.content.byId.sizes;
      return g.state.models.list.flatMap((m) => [m.name, `${g.content.byId.areas.get(m.area)?.name ?? m.area} · ${sizes.get(m.size)?.name ?? m.size}`, `C ${capability(m, sizes).toFixed(1)}`, String(m.post.length)]);
    },
    [],
    shallowEq,
  ).value;
  if (rows.length === 0) return <p class={`${k['card']} ${k['empty']}`}>No models yet. Training runs arrive in M1.</p>;
  const list: string[][] = [];
  for (let i = 0; i + 3 < rows.length; i += 4) list.push(rows.slice(i, i + 4));
  return (
    <section class={k['card']} aria-label="Models">
      <div class={k['cardHead']}>
        <h3>Portfolio</h3>
      </div>
      <ul class={css['models']}>
        {list.map(([name, kind, cap, rl]) => (
          <li key={name}>
            <b>{name}</b>
            <span class={k['muted']}>{kind}</span>
            <span class={k['num']}>{cap}</span>
            <span class={k['muted']}>{rl} RL runs</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Evals() {
  return <p class={`${k['card']} ${k['empty']}`}>Placeholder: model cards and evals arrive in a later milestone.</p>;
}

export const panels: PanelComponents = {
  lab_frontier: Frontier,
  lab_training: Training,
  lab_models: Models,
  lab_evals: Evals,
};
