/**
 * Simplified competitor AI lab simulation (pure, deterministic, dt-invariant).
 *
 * Each rival lab runs a simplified version of the player's loop:
 * - Distinct playstyle (frontier, efficiency, specialist, product, research, academic)
 * - Seeded individual buffs & debuffs biased by playthrough difficulty
 *   (tending negative on Chill, balanced on Standard, positive on Hard/Brutal)
 * - Ongoing research compounding its own `algoEff` & `serveEff`
 * - Cash flow (market revenue + funding rounds − compute/staff burn)
 * - Training runs with lucky/unlucky rolls and occasional bankruptcy!
 */
import { yearAtDay } from '#engine/core/calendar.ts';
import type { CalendarDef, Content, RivalDef } from '#engine/core/content.ts';
import { rngFrom, seedStream } from '#engine/core/rng.ts';
import type { Difficulty } from '#engine/core/state.ts';
import type { SystemCtx } from '#engine/core/system.ts';
import type { AreaId } from '#engine/core/types.ts';
import type { ModelsState } from './state.ts';

export type RivalPlaystyle = 'frontier' | 'efficiency' | 'specialist' | 'product' | 'research' | 'academic';
export type RivalLabStatus = 'active' | 'struggling' | 'bankrupt' | 'exited';

/** Simplified simulated state for a competitor AI lab (cash, research, compute, runs, bankruptcy). */
export interface RivalLabState {
  id: string;
  playstyle: RivalPlaystyle;
  status: RivalLabStatus;
  cash: number;
  burnRate: number;
  revenueRate: number;
  compute: number;
  researchLvl: number;
  algoEff: number;
  serveEff: number;
  runProgress: number;
  runArea: AreaId;
  runKind: 'pretrain' | 'yolo' | 'distill';
  lastLuck: number;
  runsDone: number;
  bankruptDay: number;
  traitLabel: string;
  capBonus: number;
  researchMult: number;
  burnMult: number;
  serveTraitMult: number;
}

export const RIVAL_LAB: RivalLabState = {
  id: '',
  playstyle: 'research',
  status: 'active',
  cash: 0,
  burnRate: 0,
  revenueRate: 0,
  compute: 1,
  researchLvl: 0,
  algoEff: 1,
  serveEff: 1,
  runProgress: 0,
  runArea: 'vision',
  runKind: 'pretrain',
  lastLuck: 0,
  runsDone: 0,
  bankruptDay: -1,
  traitLabel: '',
  capBonus: 0,
  researchMult: 1,
  burnMult: 1,
  serveTraitMult: 1,
};

interface TraitDef {
  label: string;
  polarity: 'buff' | 'debuff';
  capBonus?: number;
  researchMult?: number;
  burnMult?: number;
  serveTraitMult?: number;
}

const BUFFS: readonly TraitDef[] = [
  { label: 'Star researchers', polarity: 'buff', researchMult: 1.35, capBonus: 0.08 },
  { label: 'Deep pockets', polarity: 'buff', burnMult: 0.7 },
  { label: 'Inference wizards', polarity: 'buff', serveTraitMult: 0.7 },
  { label: 'Lucky scaling', polarity: 'buff', capBonus: 0.14 },
  { label: 'Hardware deal', polarity: 'buff', burnMult: 0.8, capBonus: 0.06 },
];

const DEBUFFS: readonly TraitDef[] = [
  { label: 'Overstaffed', polarity: 'debuff', burnMult: 1.45 },
  { label: 'Buggy infra', polarity: 'debuff', capBonus: -0.15 },
  { label: 'Slow research', polarity: 'debuff', researchMult: 0.72 },
  { label: 'Pricey serving', polarity: 'debuff', serveTraitMult: 1.35 },
  { label: 'Exec drama', polarity: 'debuff', capBonus: -0.1, burnMult: 1.25 },
];

const PLAYSTYLE_BY_ID: Readonly<Record<string, RivalPlaystyle>> = {
  uni_team: 'academic',
  pondmind: 'research',
  ajar: 'product',
  para: 'efficiency',
  caveat: 'specialist',
  deepseep: 'efficiency',
  xenon: 'frontier',
};

export const PLAYSTYLE_LABEL: Readonly<Record<RivalPlaystyle, string>> = {
  frontier: 'Frontier',
  efficiency: 'Efficiency',
  specialist: 'Specialist',
  product: 'Product',
  research: 'Research',
  academic: 'Academic',
};

const DIFFICULTY_BUFF_CHANCE: Readonly<Record<Difficulty, [number, number]>> = {
  // [first trait buff chance, second trait buff chance]
  chill: [0.15, 0.1],
  standard: [0.5, 0.45],
  hard: [0.8, 0.7],
  brutal: [0.95, 0.9],
};

const DIFFICULTY_CAP_BIAS: Readonly<Record<Difficulty, number>> = {
  chill: -0.18,
  standard: 0,
  hard: 0.22,
  brutal: 0.42,
};

/** How strongly rivals chase a player who runs ahead of historical W(t), scaled by difficulty. */
export const DIFFICULTY_CATCHUP: Readonly<Record<Difficulty, number>> = {
  chill: 0.55,
  standard: 0.78,
  hard: 0.9,
  brutal: 0.98,
};

/** Deterministically creates a competitor lab's initial simulated state from seed + difficulty. */
export function initRivalLab(def: RivalDef, seed: number, difficulty: Difficulty): RivalLabState {
  const rng = rngFrom(seedStream(seed, `rival-sim:${def.id}`));
  const playstyle: RivalPlaystyle = PLAYSTYLE_BY_ID[def.id] ?? (def.priceMult <= 0.3 ? 'efficiency' : def.aggr >= 0.75 ? 'frontier' : 'research');
  const [p1, p2] = DIFFICULTY_BUFF_CHANCE[difficulty] ?? DIFFICULTY_BUFF_CHANCE.standard;
  const pick = (prob: number, avoid?: string): TraitDef => {
    const pool = (rng.next() < prob ? BUFFS : DEBUFFS).filter((x) => x.label !== avoid);
    return pool[Math.floor(rng.next() * pool.length)] ?? BUFFS[0]!;
  };
  const t1 = pick(p1);
  const t2 = pick(p2, t1.label);
  const traits = playstyle === 'academic' ? [t1] : [t1, t2];

  let capBonus = DIFFICULTY_CAP_BIAS[difficulty] ?? 0;
  let researchMult = 1;
  let burnMult = 1;
  let serveTraitMult = 1;
  for (const tr of traits) {
    capBonus += tr.capBonus ?? 0;
    researchMult *= tr.researchMult ?? 1;
    burnMult *= tr.burnMult ?? 1;
    serveTraitMult *= tr.serveTraitMult ?? 1;
  }

  const startCash =
    playstyle === 'academic'
      ? 2e6
      : playstyle === 'research'
        ? 4e7
        : playstyle === 'frontier'
          ? 2.5e7
          : playstyle === 'product'
            ? 3e7
            : 1.5e7;
  const baseBurn =
    playstyle === 'academic'
      ? 4e5
      : playstyle === 'frontier'
        ? 2.2e7
        : playstyle === 'efficiency'
          ? 6e6
          : 1.2e7;

  return {
    id: def.id,
    playstyle,
    status: 'active',
    cash: startCash,
    burnRate: baseBurn * burnMult,
    revenueRate: 0,
    compute: playstyle === 'frontier' ? 1.4 : playstyle === 'efficiency' ? 0.8 : 1,
    researchLvl: 0,
    algoEff: 1,
    serveEff: serveTraitMult,
    runProgress: 0,
    runArea: def.areas[0]?.area ?? 'vision',
    runKind: playstyle === 'frontier' ? 'yolo' : playstyle === 'efficiency' ? 'distill' : 'pretrain',
    lastLuck: 0,
    runsDone: 0,
    bankruptDay: -1,
    traitLabel: traits.map((x) => x.label).join(' · '),
    capBonus: Math.round(capBonus * 100) / 100,
    researchMult: Math.round(researchMult * 100) / 100,
    burnMult: Math.round(burnMult * 100) / 100,
    serveTraitMult: Math.round(serveTraitMult * 100) / 100,
  };
}

/** Ensures every rival lab in content has a simulated RivalLabState (used on init & save repair). */
export function ensureRivalLabs(slice: ModelsState, content: Content, seed: number, difficulty: Difficulty): void {
  for (const def of content.rivals) {
    if (!slice.rivalLabs[def.id] || !slice.rivalLabs[def.id]?.id) {
      slice.rivalLabs[def.id] = initRivalLab(def, seed, difficulty);
    }
  }
}

/** True when this rival lab has gone bankrupt (exited labs are handled by `leaveYear` at exact dates). */
export function isRivalInactive(slice: Readonly<ModelsState>, labId: string): boolean {
  return slice.rivalLabs[labId]?.status === 'bankrupt';
}

/** Advances each active rival lab's research, cash, compute, training progress, and bankruptcy state. */
export function rivalSimTick(ctx: SystemCtx<ModelsState>): void {
  const s = ctx.slice;
  const cal = ctx.content.pacing.calendar;
  const day = ctx.state.time.day;
  const year = yearAtDay(day, cal);
  const dtYears = ctx.dtYears;
  const difficulty: Difficulty = ctx.state.info.difficulty ?? 'standard';
  ensureRivalLabs(s, ctx.content, ctx.state.info.seed, difficulty);
  if (!(dtYears > 0)) return;

  // Estimate rival market revenue pool from live market flows.
  const totalRivalMarket = s.flows.market.segs.reduce((acc, seg) => acc + Math.max(0, seg.all - seg.mine), 0);
  const activeCommercial = ctx.content.rivals.filter((def) => {
    const founded = Math.min(...def.areas.map((a) => a.from));
    const lab = s.rivalLabs[def.id];
    return year >= founded && lab && lab.playstyle !== 'academic' && lab.status !== 'bankrupt' && lab.status !== 'exited';
  });
  const totalWeight = activeCommercial.reduce((acc, def) => acc + Math.max(0.2, def.aggr + (def.priceMult > 0 ? 0.5 : 0)), 0);

  for (const def of ctx.content.rivals) {
    const lab = s.rivalLabs[def.id];
    if (!lab || lab.status === 'bankrupt' || lab.status === 'exited') continue;
    const founded = Math.min(...def.areas.map((a) => a.from));
    if (year < founded) continue;
    if (def.leaveYear !== undefined && year >= def.leaveYear) {
      lab.status = 'exited';
      continue;
    }

    // 1. Research progression (playstyle-weighted, dt-invariant).
    const styleResearch = lab.playstyle === 'research' ? 1.35 : lab.playstyle === 'efficiency' ? 1.15 : lab.playstyle === 'frontier' ? 0.9 : 1;
    const strugglePenalty = lab.status === 'struggling' ? 0.65 : 1;
    lab.researchLvl += dtYears * styleResearch * lab.researchMult * strugglePenalty;
    const effExp = lab.playstyle === 'efficiency' ? 0.14 : 0.06;
    const algoExp = lab.playstyle === 'research' ? 0.16 : 0.09;
    lab.algoEff = Math.min(8, Math.round(Math.exp(algoExp * lab.researchLvl) * 100) / 100);
    lab.serveEff = Math.max(0.18, Math.round(lab.serveTraitMult * Math.exp(-effExp * lab.researchLvl) * 100) / 100);

    // 2. Cash flow, funding & bankruptcy (non-academic labs).
    if (lab.playstyle !== 'academic') {
      const shareW = totalWeight > 0 ? (def.aggr + (def.priceMult > 0 ? 0.5 : 0)) / totalWeight : 0;
      // Rival revenue scales with live market + baseline enterprise/backing contracts.
      const eraScale = Math.pow(1.42, Math.max(0, year - 2012));
      const baseContracts = (lab.playstyle === 'research' ? 1.4e7 : lab.playstyle === 'product' ? 1.1e7 : 8e6) * eraScale;
      const luckBonus = lab.lastLuck > 0.1 ? 1.2 : lab.lastLuck < -0.15 ? 0.75 : 1;
      lab.revenueRate = (totalRivalMarket * shareW + baseContracts) * luckBonus;

      const styleBurn = lab.playstyle === 'frontier' ? 2.1 : lab.playstyle === 'efficiency' ? 0.72 : lab.playstyle === 'product' ? 1.25 : 1.05;
      const cut = lab.status === 'struggling' ? 0.75 : 1;
      lab.burnRate = 9e6 * eraScale * styleBurn * lab.burnMult * cut;
      lab.cash += (lab.revenueRate - lab.burnRate) * dtYears;

      // Compute grows when cash-positive, stalls when struggling.
      if (lab.cash > 0) lab.compute = Math.min(100, lab.compute * Math.exp(0.18 * dtYears * (lab.playstyle === 'frontier' ? 1.3 : 1)));

      // Check struggling & bankruptcy (aggressive/unlucky/debuffed labs can genuinely go bankrupt!).
      if (lab.cash < -lab.burnRate * 0.35 && lab.status === 'active') {
        lab.status = 'struggling';
      } else if (lab.cash > lab.burnRate * 0.5 && lab.status === 'struggling') {
        lab.status = 'active';
      }
      if (lab.cash < -lab.burnRate * 1.1) {
        lab.status = 'bankrupt';
        lab.bankruptDay = day;
        ctx.log(`${def.name} filed for bankruptcy after burning through its compute budget.`);
        ctx.markDirty();
        continue;
      }
    }

    // 3. Live progress toward its next scheduled release.
    let soonestArea: AreaId = lab.runArea;
    let soonestNext = Infinity;
    for (const a of def.areas) {
      const nxt = s.rivalNext[`${def.id}/${a.area}`];
      if (nxt !== undefined && nxt < soonestNext) {
        soonestNext = nxt;
        soonestArea = a.area;
      }
    }
    lab.runArea = soonestArea;
    if (Number.isFinite(soonestNext)) {
      const rem = Math.max(0, soonestNext - day);
      lab.runProgress = Math.max(0, Math.min(0.99, Math.round((1 - rem / Math.max(30, def.cadence)) * 100) / 100));
    }
  }
}

/**
 * Exact dt-invariant capability adjustment for a rival release at `day`,
 * combining seeded difficulty traits and research edge relative to the field's
 * baseline world standard W(t) (so `standard` difficulty stays centered at 0).
 */
export function rivalSimCapBonus(def: RivalDef, lab: RivalLabState | undefined, day: number, cal: CalendarDef): number {
  if (!lab) return 0;
  const founded = Math.min(...def.areas.map((a) => a.from));
  const years = Math.max(0, yearAtDay(day, cal) - founded);
  const styleResearch = lab.playstyle === 'research' ? 1.25 : lab.playstyle === 'efficiency' ? 1.05 : lab.playstyle === 'frontier' ? 0.92 : 1;
  const ramp = Math.min(1, years / 5);
  const researchEdge = Math.log10(Math.max(0.4, styleResearch * lab.researchMult)) * 0.25 * ramp;
  return lab.capBonus + researchEdge;
}
