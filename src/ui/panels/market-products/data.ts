/**
 * Market › Products and Contracts view data: pure functions of the game,
 * flattened to plain JSON so `useView` can compare them as strings. Numbers
 * are rounded to 3 significant figures so ticking noise doesn't re-render.
 */
import { describe, unlockRequirement } from '#engine/core/cond.ts';
import type { LaunchOptionDef } from '#engine/core/content.ts';
import { isUnlocked } from '#engine/core/unlocks.ts';
import type { Game } from '#engine/game.ts';
import { formOpen, productPrice, segmentOpen } from '#engine/systems/models/market.ts';
import { modelTokenEfficiency } from '#engine/systems/models/params.ts';
import { launchPreview, productCap, type LaunchDraft } from '#engine/systems/models/products.ts';

const sig = (x: number): number => (Number.isFinite(x) && x !== 0 ? Number(x.toPrecision(3)) : 0);

export interface ProductRowView {
  id: string;
  name: string;
  modelId: string;
  formName: string;
  price: string;
  customPrice: number;
  pricePerM: number;
  /** Served share of demand, 0–1. */
  fill: number;
  tokens: number;
  revenue: number;
  margin: number;
  incident: number;
  share: number;
  score: number;
}

export interface SegmentRowView {
  id: string;
  name: string;
  areaName: string;
  focusLabel: string;
  priceSensitivity: 'economy' | 'balanced' | 'quality';
  size: number;
  adoption: number;
  mine: number;
  all: number;
  expansion: number;
  driver: string;
}

export interface ProductsView {
  rows: ProductRowView[];
  segments: SegmentRowView[];
  live: number;
  cap: number;
  open: boolean;
}

const formOf = (g: Game, id: string): LaunchOptionDef | undefined => g.content.byId.launchOptions.get(id);

/** Live products (licences excluded: they live in Contracts) plus open market segments. */
export function productsView(g: Game): ProductsView {
  const t = g.content.tuning.market;
  const s = g.state.models;
  const rows = s.products
    .filter((p) => p.model !== '')
    .map((p): ProductRowView => {
      const f = s.flows.market.products.find((x) => x.id === p.id);
      return {
        id: p.id,
        name: p.name,
        modelId: p.model,
        formName: formOf(g, p.form)?.name ?? p.form,
        price: p.price,
        customPrice: p.customPrice,
        pricePerM: sig(productPrice(g.content, p) || f?.price || 0),
        fill: f && f.tokens > 0 ? Math.round((f.served / f.tokens) * 1000) / 1000 : 1,
        tokens: sig(f?.tokens ?? 0),
        revenue: sig(f?.revenue ?? 0),
        margin: Math.round((f?.margin ?? 1) * 1000) / 1000,
        incident: sig(f?.incident ?? 0),
        share: Math.round((f?.share ?? 0) * 1000) / 1000,
        score: Math.round(p.score * 10) / 10,
      };
    });
  const env = { check: (c: Parameters<Game['check']>[0]) => g.check(c), unlocked: (id: string) => isUnlocked(g.state, id) };
  const segments: SegmentRowView[] = g.content.segments
    .filter((seg) => seg.b > 0 && segmentOpen(env, seg))
    .map((seg): SegmentRowView => {
      const sf = s.flows.market.segs.find((x) => x.id === seg.id);
      const axes = seg.focus
        .filter((f) => f.when === undefined || g.check(f.when))
        .map((f) => g.content.byId.focus.get(f.axis)?.name ?? f.axis);
      const priceSensitivity = seg.b >= 4.5 ? 'economy' : seg.b >= 2.5 ? 'balanced' : 'quality';
      return {
        id: seg.id,
        name: seg.name,
        areaName: g.content.byId.areas.get(seg.area)?.name ?? seg.area,
        focusLabel: axes.join(' + ') || 'General',
        priceSensitivity,
        size: sig(sf?.size ?? 0),
        adoption: Math.round((sf?.adoption ?? 0) * 1000) / 1000,
        mine: Math.round((sf?.mine ?? 0) * 1000) / 1000,
        all: Math.round((sf?.all ?? 0) * 1000) / 1000,
        expansion: sf?.expansion ?? 1,
        driver: sf?.driver ?? '',
      };
    });
  const view = { stat: (id: string) => g.stat(id), content: g.content };
  return { rows, segments, live: rows.length, cap: t ? productCap(view, t) : 0, open: !!t && isUnlocked(g.state, t.gates.launch) };
}

export interface ChoiceView {
  id: string;
  name: string;
  /** Why it can't be picked ('' when it can). */
  why: string;
}

export interface TableView {
  forms: (ChoiceView & { personality: boolean; needsRl: string })[];
  models: (ChoiceView & { area: string })[];
}

/** Forms the Launch Table offers (not licences) and live models for each. */
export function tableView(g: Game, form: string): TableView {
  const env = { check: (c: Parameters<Game['check']>[0]) => g.check(c), unlocked: (id: string) => isUnlocked(g.state, id) };
  const forms = g.content.launchOptions
    .filter((o) => o.kind === 'form' && !o.licence)
    .map((o) => {
      let why = '';
      if (!formOpen(env, o)) {
        if (o.when && !g.check(o.when)) why = `Needs ${describe(o.when, g.content)}`;
        else why = `Needs ${unlockRequirement(o.unlock, g.content) || 'later unlock'}`;
      }
      return { id: o.id, name: o.name, why, personality: !!o.personality, needsRl: o.needsRl ?? '' };
    });
  const f = formOf(g, form);
  const area = f ? g.content.byId.segments.get(Object.keys(f.fit ?? {})[0] ?? '')?.area : undefined;
  const models = g.state.models.list
    .filter((m) => !m.retired && m.area === area)
    .map((m) => ({ id: m.id, name: m.name, area: m.area, why: f?.needsRl && !m.post.some((r) => r.method === f.needsRl) ? 'needs post-training' : '' })); // [NEON]
  return { forms, models };
}

export interface PreviewView {
  error: string;
  score: number;
  tokens: number;
  fill: number;
  flops: number;
  revenue: number;
  margin: number;
  incident: number;
  pick: number;
  price: number;
  tokenEff: number;
  taskPrice: number;
  cost: number;
  hype: number;
  heat: number;
  board: number;
}

/** The Launch Table preview for a draft, or the reason it can't launch. */
export function previewView(g: Game, d: LaunchDraft): PreviewView {
  const v = { state: g.state, content: g.content, stat: (id: string) => g.stat(id), check: (c: Parameters<Game['check']>[0]) => g.check(c), slice: g.state.models };
  const p = launchPreview(v, d);
  if (typeof p === 'string') return { error: p, score: 0, tokens: 0, fill: 0, flops: 0, revenue: 0, margin: 0, incident: 0, pick: 0, price: 0, tokenEff: 1, taskPrice: 0, cost: 0, hype: 0, heat: 0, board: 0 };
  const f = p.flow;
  const m = g.state.models.list.find((x) => x.id === p.product.model);
  const labTokEff = g.content.byId.stats.has('token.eff') ? g.stat('token.eff') || 1 : 1;
  const tokenEff = m ? modelTokenEfficiency(m.size, m.paramsB ?? 0, m.focus['speed'] ?? 0, labTokEff, g.content.byId.sizes) : 1;
  return {
    error: '',
    score: Math.round(p.product.score * 10) / 10,
    tokens: sig(f.tokens),
    fill: Math.round(p.market.fill * 1000) / 1000,
    flops: sig(f.flops),
    revenue: sig(f.revenue),
    margin: Math.round(f.margin * 1000) / 1000,
    incident: sig(f.incident),
    pick: Math.round(f.pick * 1000) / 1000,
    price: sig(f.price),
    tokenEff,
    taskPrice: sig(f.price / tokenEff),
    cost: sig(p.cost),
    hype: Math.round(p.hype * 10) / 10,
    heat: p.heat,
    board: p.board,
  };
}

export interface ContractView {
  form: string;
  name: string;
  area: string;
  signed: boolean;
  productId: string;
  /** The model the licence sells today ('' for none). */
  model: string;
  revenue: number;
  share: number;
  size: number;
  adoption: number;
  rivals: number;
  why: string;
}

/** Licence contracts (Era 1): one per licence form. */
export function contractsView(g: Game): ContractView[] {
  const s = g.state.models;
  const env = { check: (c: Parameters<Game['check']>[0]) => g.check(c), unlocked: (id: string) => isUnlocked(g.state, id) };
  return g.content.launchOptions
    .filter((o) => o.kind === 'form' && o.licence)
    .map((o): ContractView => {
      const segId = Object.keys(o.fit ?? {})[0] ?? '';
      const seg = g.content.byId.segments.get(segId);
      const area = seg?.area ?? '';
      const p = s.products.find((x) => x.form === o.id && x.area === area);
      const f = p ? s.flows.market.products.find((x) => x.id === p.id) : undefined;
      const sf = s.flows.market.segs.find((x) => x.id === segId);
      const hasModel = s.list.some((m) => !m.retired && m.area === area);
      return {
        form: o.id,
        name: seg?.name ?? o.name,
        area: g.content.byId.areas.get(area)?.name ?? area,
        signed: !!p,
        productId: p?.id ?? '',
        model: f ? (s.list.find((m) => m.id === f.model)?.name ?? '') : '',
        revenue: sig(f?.revenue ?? 0),
        share: Math.round((f?.share ?? 0) * 1000) / 1000,
        size: sig(sf?.size ?? 0),
        adoption: Math.round((sf?.adoption ?? 0) * 1000) / 1000,
        rivals: sf?.rivals ?? 0,
        why: !formOpen(env, o)
          ? `Needs ${unlockRequirement(o.unlock, g.content) || 'later unlock'}`
          : !hasModel
            ? 'Train a model in this area first'
            : '', // [NEON]
      };
    });
}
