/**
 * Capability formulas for the model portfolio (GDD §2.5). Pure functions;
 * every constant comes from content (`tuning.models`, sizes, RL methods).
 *
 * Everything is in log10 space like C: "×10 compute" is "+1".
 */
import type { ModelsDef, RlMethodDef, SizeTierDef } from '#engine/core/content.ts';
import { fnv1a, rngFrom, seedStream, type Rng } from '#engine/core/rng.ts';
import type { Id, SizeTier } from '#engine/core/types.ts';
import { SIZE_TIERS } from '#engine/core/types.ts';
import { safeLog10 } from '#shared/num.ts';
import { sizeProfile } from './params.ts';
import type { ModelEntry } from './state.ts';

/** In-game seconds per in-game day: a run gathers FLOP/s × days × this (GDD §1). */
export const SEC_PER_DAY = 86_400;

/** Effective share of pre-training FLOP after ablations (a YOLO run skips them). */
export const ablationKeep = (t: ModelsDef, yolo: boolean): number => (yolo ? 1 : 1 - t.ablationShare);

/** runC = log10(F × keep × algo × quality) − dataPenalty − spike. 0 before any FLOP. */
export function runC(F: number, keep: number, algo: number, quality: number, penalty = 0): number {
  const eff = F * keep * algo * quality;
  return eff > 0 ? safeLog10(eff) - penalty : 0;
}

/** Tokens a run of F FLOP needs: sqrt(k × F) × the size's data multiplier. */
export const dataNeed = (t: ModelsDef, F: number, dataMult: number): number => (F > 0 ? Math.sqrt(t.dataNeedK * F) * dataMult : 0);

/** Tokens available: fresh + reusedWeight × reused. */
export const dataHave = (t: ModelsDef, fresh: number, reused: number): number => Math.max(0, fresh) + t.reusedWeight * Math.max(0, reused);

/** dataPenalty = slope × log10(need / have) when short, else 0. With nothing at all the penalty is capped. */
export function dataPenalty(t: ModelsDef, need: number, have: number): number {
  if (!(need > 0) || have >= need) return 0;
  return t.penaltySlope * Math.min(6, safeLog10(need / Math.max(have, need * 1e-6)));
}

/** Display loss for a C (the loss curve). */
export const lossAt = (t: ModelsDef, C: number): number => t.loss.floor + t.loss.scale * 10 ** (-t.loss.slope * (C - t.loss.pivot));

type Sizes = ReadonlyMap<string, SizeTierDef>;

/** Base capability straight out of pre-training: runC shifted by the size tier or custom parameter count. */
export const baseCapability = (run: number, size: string, sizes: Sizes, paramsB = 0): number => run + sizeProfile(size, paramsB, sizes).capabilityOffset;

/** Benchmark capability: base + Σ gain (what leaderboards see). */
export function benchCap(m: Pick<ModelEntry, 'base' | 'post'>): number {
  let cap = m.base.cap;
  for (const r of m.post) cap += r.gain;
  return cap;
}

/** Real capability: base + Σ (gain − hack) (what customers and incidents see). */
export function realCap(m: Pick<ModelEntry, 'base' | 'post'>): number {
  let cap = m.base.cap;
  for (const r of m.post) cap += r.gain - r.rewardHack;
  return cap;
}

/** Share of the headroom closed so far, (bench − base) / H. */
export const closedShare = (m: Pick<ModelEntry, 'base' | 'post'>): number => (m.base.headroom > 0 ? (benchCap(m) - m.base.cap) / m.base.headroom : 1);

export interface RlResult {
  gain: number;
  hack: number;
  /** The method's ceiling for this base: cap + H × methodShare. */
  methodCeiling: number;
}

/**
 * One RL run (GDD §2.5): the gain closes `1 − e^(−eff × share)` of the gap to the
 * method's ceiling, so repeated runs flatten out ("squeeze or start fresh", §5d).
 * Reward hacking grows with how much of the headroom is already closed.
 */
export function rlOutcome(m: Pick<ModelEntry, 'base' | 'post'>, method: RlMethodDef, F: number, safetyCoverage: number, hackMult: number): RlResult {
  const H = m.base.headroom;
  const methodCeiling = m.base.cap + H * method.methodShare;
  const current = benchCap(m);
  const share = F > 0 ? F / 10 ** m.base.runC : 0;
  const gap = Math.max(0, methodCeiling - current);
  const gain = gap * (1 - Math.exp(-method.eff * share));
  const closed = H > 0 ? Math.max(0, (current - m.base.cap) / H) : 1;
  const cover = Math.min(1, Math.max(0, safetyCoverage));
  const hack = Math.min(gain, gain * method.hackiness * (1 + 2 * closed * closed) * (1 - 0.5 * cover) * Math.max(0, hackMult));
  return { gain, hack, methodCeiling };
}

/** A size tier is smaller than another (students must be). */
export const smallerThan = (a: SizeTier, b: SizeTier): boolean => SIZE_TIERS.indexOf(a) < SIZE_TIERS.indexOf(b);

/** Student base capability: teacher real capability + the student size's gap. Null when the size can't be a student. */
export function distillBase(teacher: Pick<ModelEntry, 'base' | 'post'>, size: string, sizes: Sizes): number | null {
  const gap = sizes.get(size)?.distillGap;
  return gap === undefined ? null : realCap(teacher) + gap;
}

/** Scales shares to sum to 1. Returns null when nothing positive was allocated. */
export function normaliseFocus(focus: Record<Id, number>): Record<Id, number> | null {
  let total = 0;
  for (const v of Object.values(focus)) if (v > 0 && Number.isFinite(v)) total += v;
  if (total <= 0) return null;
  const out: Record<Id, number> = {};
  for (const [id, v] of Object.entries(focus)) if (v > 0 && Number.isFinite(v)) out[id] = v / total;
  return out;
}

/** The lab's headline C: its largest non-distilled pre-training run (0 before the first). */
export function labC(list: readonly Pick<ModelEntry, 'base' | 'teacher'>[]): number {
  let best = 0;
  // Distilled students reuse a teacher's compute, so they don't raise the frontier.
  for (const m of list) if (m.teacher === null && m.base.runC > best) best = m.base.runC;
  return best;
}

/** Launch-style review score, 1–10 (GDD §2.6), before price adjustments. */
export const launchScore = (bench: number, bar: number): number => Math.min(10, Math.max(1, 7 + 4 * (bench - bar)));

/** World standard W at a year: linear between [year, W] anchors, held at the ends. 0 without anchors. */
export function worldAt(points: readonly [number, number][], year: number): number {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return 0;
  if (year <= first[0]) return first[1];
  if (year >= last[0]) return last[1];
  let i = 1;
  while (i < points.length - 1 && (points[i]?.[0] ?? Infinity) <= year) i++;
  const [x0, y0] = points[i - 1] ?? first;
  const [x1, y1] = points[i] ?? last;
  return x1 === x0 ? y1 : y0 + ((y1 - y0) * (year - x0)) / (x1 - x0);
}

// ── seeded training noise & hidden headroom (GDD §2.5) ───────────────────────

/** Standard normal draw via Box-Muller, clamped to ±3.5σ so runs stay finite and bounded. */
export function sampleNormal(rng: Rng): number {
  const u1 = Math.max(1e-12, rng.next());
  const u2 = rng.next();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.max(-3.5, Math.min(3.5, z));
}

/** Zero-mean, unit-variance skewed transform of a standard normal z (shifted lognormal). */
export function skewedZ(z: number, skew: number): number {
  if (!(skew > 0)) return z;
  const a2 = skew * skew;
  const mean = Math.exp(a2 / 2);
  const sd = Math.sqrt((Math.exp(a2) - 1) * Math.exp(a2));
  return (Math.exp(skew * z) - mean) / sd;
}

/** Seeded pre-training C noise: zero mean, σ = pretrainSigma (× yoloMult on YOLO), mildly right-skewed. */
export function samplePretrainNoise(rng: Rng, t: ModelsDef, yolo: boolean): number {
  const sigma = t.noise.pretrainSigma * (yolo ? t.noise.yoloMult : 1);
  return sigma > 0 ? sigma * skewedZ(sampleNormal(rng), t.noise.pretrainSkew) : 0;
}

/** 10th–90th percentile C offsets around the expected forecast (z = ±1.2816) for the RunConfig preview. */
export function pretrainBand(t: ModelsDef, yolo: boolean): { low: number; high: number } {
  const sigma = t.noise.pretrainSigma * (yolo ? t.noise.yoloMult : 1);
  if (!(sigma > 0)) return { low: 0, high: 0 };
  const Z90 = 1.2816;
  return { low: sigma * skewedZ(-Z90, t.noise.pretrainSkew), high: sigma * skewedZ(Z90, t.noise.pretrainSkew) };
}

/** Lognormal parameters (mu, sigma) for a positive multiplier with given mean and relative spread (CV). */
function lognormalParams(mean: number, spread: number): { mu: number; s: number } {
  const s2 = Math.log(1 + spread * spread);
  return { mu: Math.log(Math.max(1e-9, mean)) - s2 / 2, s: Math.sqrt(s2) };
}

/** Per-model hidden RL headroom multiplier (lognormal, mean ≈ multMean, spread ≈ multSpread). */
export function sampleHeadroomMult(rng: Rng, t: ModelsDef): number {
  const { multMean, multSpread } = t.headroom;
  if (!(multSpread > 0)) return multMean;
  const { mu, s } = lognormalParams(multMean, multSpread);
  const z = Math.max(-2.5, Math.min(2.5, sampleNormal(rng)));
  return Math.exp(mu + s * z);
}

/** 15th–85th percentile prior range of the headroom multiplier (for fuzzy RL previews before any RL run). */
export function headroomQuantiles(t: ModelsDef): { low: number; high: number } {
  const { multMean, multSpread } = t.headroom;
  if (!(multSpread > 0)) return { low: multMean, high: multMean };
  const { mu, s } = lognormalParams(multMean, multSpread);
  const Z85 = 1.0364;
  return { low: Math.exp(mu - s * Z85), high: Math.exp(mu + s * Z85) };
}

/** Deterministic headroom multiplier for legacy saves that predate random ceilings, hashed from model id. */
export function defaultHeadroomMult(modelId: string, t: ModelsDef): number {
  return sampleHeadroomMult(rngFrom(seedStream(fnv1a(modelId), 'headroom')), t);
}

/** Multiplicative RL gain noise: strictly positive lognormal with mean 1 and relative spread rlSigma. */
export function sampleRlMult(rng: Rng, t: ModelsDef): number {
  const s = t.noise.rlSigma;
  if (!(s > 0)) return 1;
  const z = Math.max(-2.5, Math.min(2.5, sampleNormal(rng)));
  return Math.exp(s * z - 0.5 * s * s);
}

/** Additive C noise for distillation (zero mean, σ = distillSigma). */
export function sampleDistillNoise(rng: Rng, t: ModelsDef): number {
  return t.noise.distillSigma > 0 ? t.noise.distillSigma * sampleNormal(rng) : 0;
}
