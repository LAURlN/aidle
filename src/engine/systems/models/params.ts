/**
 * Continuous parameter-count scaling and token efficiency (pure helpers).
 *
 * Preset tiers (`nano` 1B, `mini` 7B, `pro` 70B, `ultra` 300B) keep their exact
 * content tuning when `paramsB === 0`. Any custom `paramsB > 0` (from 0.001B = 1M
 * up to 2000B = 2T) smoothly scales capability, serving cost/speed, training time
 * and data need, and token efficiency — with tiny param counts falling off a cliff.
 */
import type { SizeTierDef } from '#engine/core/content.ts';
import type { SizeTier } from '#engine/core/types.ts';

/** Minimum custom parameter count in billions (0.001B = 1M params; effectively uncapped below). */
export const MIN_PARAMS_B = 0.001;
/** Maximum custom parameter count in billions (2000B = 2T params). */
export const MAX_PARAMS_B = 2000;

export const PRESET_PARAMS_B: Readonly<Record<SizeTier, number>> = {
  nano: 1,
  mini: 7,
  pro: 70,
  ultra: 300,
};

export interface SizeProfile {
  paramsB: number;
  serveCost: number;
  capabilityOffset: number;
  dataMult: number;
  /** Multiplier on training duration for very large custom models (> 70B). */
  timeMult: number;
  /** Intrinsic conciseness multiplier from model size (smaller models emit fewer tokens/task). */
  tokenEffSize: number;
  label: string;
}

type Sizes = ReadonlyMap<string, SizeTierDef>;

/** Human-readable parameter count: "10M", "7B", "70B", "1.5T". */
export function formatParamsB(b: number): string {
  if (!(b > 0) || !Number.isFinite(b)) return '70B';
  if (b < 1) {
    const m = b * 1000;
    return `${m >= 10 ? Math.round(m) : Number(m.toFixed(1))}M`;
  }
  if (b >= 1000) {
    const t = b / 1000;
    return `${Number(t.toFixed(t >= 10 ? 1 : 2))}T`;
  }
  return `${b >= 10 ? Math.round(b) : Number(b.toFixed(1))}B`;
}

/** Nearest size tier classification for a custom parameter count. */
export function nearestSizeTier(paramsB: number): SizeTier {
  if (paramsB <= 2.5) return 'nano';
  if (paramsB <= 25) return 'mini';
  if (paramsB <= 160) return 'pro';
  return 'ultra';
}

/** Clamps a custom parameter count to [MIN_PARAMS_B, MAX_PARAMS_B], returning 0 for invalid/unset. */
export function clampParamsB(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw) || raw <= 0) return 0;
  return Math.max(MIN_PARAMS_B, Math.min(MAX_PARAMS_B, Math.round(raw * 1000) / 1000));
}

/**
 * Resolves the effective scaling profile for a model/job.
 * When `paramsB <= 0`, preserves the exact content `SizeTierDef` values for 100% compatibility.
 */
export function sizeProfile(size: string, paramsB: number, sizes: Sizes): SizeProfile {
  const def = sizes.get(size);
  if (!(paramsB > 0)) {
    const b = PRESET_PARAMS_B[size as SizeTier] ?? 70;
    const tokenEffSize = size === 'nano' ? 1.2 : size === 'mini' ? 1.1 : size === 'ultra' ? 0.9 : 1;
    return {
      paramsB: b,
      serveCost: def?.serveCost ?? 1,
      capabilityOffset: def?.capabilityOffset ?? 0,
      dataMult: def?.dataMult ?? 1,
      timeMult: 1,
      tokenEffSize,
      label: `${def?.name ?? size} (${formatParamsB(b)})`,
    };
  }
  const b = clampParamsB(paramsB);
  const ratio = b / 70;
  const lr = Math.log10(ratio); // 0 at 70B, -1 at 7B, -1.845 at 1B, +0.632 at 300B, +1.456 at 2000B
  // Below 1B, capability falls off a steep cliff so tiny models are genuinely terrible.
  const capabilityOffset = lr >= 0 ? 0.4 * lr : lr >= -1.845 ? 0.54 * lr : -1.0 + 1.35 * (lr + 1.845);
  const serveCost = Math.max(0.0015, ratio ** 0.72);
  const dataMult = Math.min(8, Math.max(0.45, (1 / ratio) ** 0.27));
  // Larger models (> 70B) take proportionally longer to train; smaller models train faster (down to 0.5×).
  const timeMult = lr >= 0 ? Math.min(3.5, ratio ** 0.35) : Math.max(0.5, ratio ** 0.16);
  const tokenEffSize = Math.min(1.35, Math.max(0.8, ratio ** -0.08));
  return {
    paramsB: b,
    serveCost,
    capabilityOffset,
    dataMult,
    timeMult,
    tokenEffSize,
    label: formatParamsB(b),
  };
}

/**
 * Combined token efficiency multiplier for a model (1.0 = baseline tokens/task;
 * higher = fewer tokens needed per task → lower effective price/task & less Serve FLOPs).
 */
export function modelTokenEfficiency(
  size: string,
  paramsB: number,
  speedShare: number,
  labTokenEff: number,
  sizes: Sizes,
): number {
  const sp = sizeProfile(size, paramsB, sizes);
  const speedBoost = 1 + 0.35 * Math.min(1, Math.max(0, speedShare));
  const lab = Math.max(0.5, Number.isFinite(labTokenEff) && labTokenEff > 0 ? labTokenEff : 1);
  return Math.max(0.5, Math.round(sp.tokenEffSize * speedBoost * lab * 100) / 100);
}
