/**
 * Market › Rivals — Specialization benchmark leaderboards (pure selectors).
 * Scores every lab's best model per specialization track (General, Coding,
 * Creative, Fast, Economy) using focus-adjusted benchmark scores so specialized
 * models genuinely shine on their own leaderboards while a stronger supermodel
 * can still dominate across all tracks.
 */
import type { BenchmarkDef } from '#engine/core/content.ts';
import type { AreaId } from '#engine/core/types.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { benchScore, modelContender, rivalContender } from '#engine/systems/models/bench.ts';
import { areaRefPrice, estimatedModelPrice, priceClassOf } from '#engine/systems/models/pricing.ts';
import { rivalPrice, YOU } from '#engine/systems/models/rivals.ts';

export type SpecId = 'general' | 'coding' | 'creative' | 'fast' | 'cheap';

export interface SpecRow {
  lab: string;
  labName: string;
  modelName: string;
  modelId: string;
  size: string;
  score: number;
  price: number;
  estimated: boolean;
  you: boolean;
}

export interface SpecTrackView {
  id: SpecId;
  name: string;
  blurb: string;
  benchmarks: string[];
  rows: SpecRow[];
  youRank: number;
}

export interface SpecAreaView {
  area: AreaId;
  name: string;
  tracks: SpecTrackView[];
}

const SPEC_DEFS: readonly { id: SpecId; name: string; blurb: string; axes: readonly string[] }[] = [
  { id: 'general', name: 'General', blurb: 'Reasoning and broad knowledge benchmarks.', axes: ['reasoning'] },
  { id: 'coding', name: 'Coding', blurb: 'Programming and agentic software engineering.', axes: ['coding', 'agentic'] },
  { id: 'creative', name: 'Creative', blurb: 'Writing, aesthetics and visual style.', axes: ['creative'] },
  { id: 'fast', name: 'Fast', blurb: 'Low-latency, high-throughput benchmarks.', axes: ['speed'] },
  { id: 'cheap', name: 'Economy', blurb: 'Best benchmark score among Economy & Budget models.', axes: [] },
];

const round1 = (x: number): number => Math.round(x * 10) / 10;

function activeBenchesFor(g: Game, area: AreaId, axes: readonly string[]): BenchmarkDef[] {
  const all = g.content.benchmarks.filter((b) => b.area === area && (axes.length === 0 || axes.includes(b.axis)));
  if (all.length === 0) return [];
  const s = g.state.models.bench;
  const on = all.filter((b) => s.on[b.id] !== undefined);
  const live = on.filter((b) => s.off[b.id] === undefined);
  if (live.length > 0) return live;
  if (on.length > 0) return on.slice(-2);
  // Before any benchmark in this axis activates, still score against the earliest one so focus choices are visible right away.
  return [all[0]!];
}

export function specBenchmarksOf(g: Game): SpecAreaView[] {
  const t = g.content.tuning.rivals;
  if (!t) return [];
  const s = g.state.models;
  const methods = g.content.tuning.models?.rlMethods ?? [];
  const day = g.state.time.day;
  const serveEff = g.stat('serve.eff') || 1;
  const out: SpecAreaView[] = [];

  for (const a of g.content.areas) {
    if (!isUnlocked(g.state, a.unlock)) continue;
    const refPrice = areaRefPrice(g.content, a.id);
    const liveModels = s.list.filter((m) => !m.retired && m.area === a.id);
    const rivals = s.rivals[a.id] ?? [];
    const tracks: SpecTrackView[] = [];

    for (const spec of SPEC_DEFS) {
      const benches = activeBenchesFor(g, a.id, spec.axes);
      if (benches.length === 0) continue;
      const cheapOnly = spec.id === 'cheap';
      const byLab = new Map<string, SpecRow>();

      // Score every rival release; keep each rival lab's highest-scoring eligible model on this track.
      for (const r of rivals) {
        const def = g.content.byId.rivals.get(r.lab);
        const price = r.price > 0 ? rivalPrice(t, r, day) : 0;
        if (cheapOnly) {
          if (!(price > 0)) continue;
          const pc = priceClassOf(price, refPrice);
          if (pc !== 'economy' && pc !== 'budget') continue;
        }
        const contender = rivalContender(r, def, g.content);
        const score = benches.reduce((acc, b) => acc + benchScore(t, b, contender), 0) / benches.length;
        const prev = byLab.get(r.lab);
        if (!prev || score > prev.score) {
          byLab.set(r.lab, {
            lab: r.lab,
            labName: def?.name ?? r.lab,
            modelName: r.name,
            modelId: '',
            size: '',
            score: round1(score),
            price: Math.round(price * 1000) / 1000,
            estimated: false,
            you: false,
          });
        }
      }

      // Score every live player model; keep your strongest specialist on this track.
      for (const m of liveModels) {
        const sizeDef = g.content.byId.sizes.get(m.size);
        const liveProd = s.products.find((p) => p.model === m.id);
        const liveFlow = liveProd ? s.flows.market.products.find((f) => f.id === liveProd.id && f.price > 0) : undefined;
        const price = liveFlow ? liveFlow.price : estimatedModelPrice(g.content, m.area, m.size, m.focus, serveEff);
        if (cheapOnly) {
          const pc = priceClassOf(price, refPrice);
          if (pc !== 'economy' && pc !== 'budget') continue;
        }
        const contender = modelContender(m, methods);
        const score = benches.reduce((acc, b) => acc + benchScore(t, b, contender), 0) / benches.length;
        const prev = byLab.get(YOU);
        if (!prev || score > prev.score) {
          byLab.set(YOU, {
            lab: YOU,
            labName: g.state.info.labName,
            modelName: m.name,
            modelId: m.id,
            size: sizeDef?.name ?? m.size,
            score: round1(score),
            price: Math.round(price * 1000) / 1000,
            estimated: !liveFlow,
            you: true,
          });
        }
      }

      const rows = [...byLab.values()].toSorted((x, y) => y.score - x.score || (x.you ? 1 : 0) - (y.you ? 1 : 0));
      if (rows.length === 0 && cheapOnly) continue;
      const youRank = rows.findIndex((r) => r.you) + 1;
      tracks.push({
        id: spec.id,
        name: spec.name,
        blurb: spec.blurb,
        benchmarks: benches.map((b) => b.name),
        rows,
        youRank,
      });
    }

    if (tracks.length > 0) out.push({ area: a.id, name: a.name, tracks });
  }
  return out;
}
